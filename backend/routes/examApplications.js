const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { body, validationResult } = require('express-validator');
const { auth } = require('../middleware/auth');
const ExamApplication = require('../models/ExamApplication');
const Exam = require('../models/Exam');
const ExamRegistration = require('../models/ExamRegistration');
const Notification = require('../models/Notification');
const CandidateProfile = require('../models/CandidateProfile');
const { isProfileComplete } = require('../utils/candidateProfile');
const { assertRegistrationEligibility } = require('../utils/examEligibility');
const { sendApplicationSubmissionEmail } = require('../utils/emailService');

const router = express.Router();

// Ensure uploads directory exists
const uploadsRoot = path.join(process.cwd(), 'uploads', 'applications');
if (!fs.existsSync(uploadsRoot)) {
  fs.mkdirSync(uploadsRoot, { recursive: true });
}
// Multer config for photo/signature (exam-specific docs)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsRoot);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const safeName = file.fieldname + '-' + Date.now() + '-' + Math.round(Math.random() * 1e9) + ext;
    cb(null, safeName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 2 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const isImage = file.mimetype.startsWith('image/');
    const isPdf = file.mimetype === 'application/pdf';
    if (!isImage && !isPdf) {
      return cb(new Error('Only image or PDF files are allowed'));
    }
    cb(null, true);
  }
});

const uploadDocuments = upload.fields([
  { name: 'photo', maxCount: 1 },
  { name: 'signature', maxCount: 1 },
  { name: 'marksheet_10th', maxCount: 1 },
  { name: 'marksheet_12th', maxCount: 1 }
]);

function uploadDocumentsMiddleware(req, res, next) {
  uploadDocuments(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Each file must be <= 2MB' });
    }
    return res.status(400).json({ error: error.message || 'Invalid document upload' });
  });
}

function generateApplicationNumber() {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(Math.random() * 1e6)
    .toString()
    .padStart(6, '0');
  return `APP${y}${m}${d}${rand}`;
}

function extractExamPrefix(title) {
  const raw = String(title || '').trim();
  if (!raw) return 'EXAM';

  // Prefer acronyms in parentheses: "Joint Entrance Examination (JEE)" -> "JEE"
  const m = raw.match(/\(([A-Za-z0-9]{2,12})\)\s*$/);
  if (m && m[1]) return m[1].toUpperCase();

  // Else take first token and sanitize: "GATE 2026" -> "GATE"
  const first = raw.split(/\s+/)[0] || raw;
  const cleaned = first.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return cleaned.slice(0, 12) || 'EXAM';
}

function generatePortalApplicationId(examTitle) {
  const year = new Date().getFullYear();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const prefix = extractExamPrefix(examTitle);
  return `${prefix}-${year}-${suffix}`;
}

async function buildUniquePortalApplicationId(examTitle) {
  for (let i = 0; i < 20; i += 1) {
    const candidate = generatePortalApplicationId(examTitle);
    // eslint-disable-next-line no-await-in-loop
    const exists = await ExamRegistration.findOne({ where: { application_id: candidate } });
    if (!exists) return candidate;
  }
  const prefix = extractExamPrefix(examTitle);
  return `${prefix}-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
}

function safeJsonParse(value, fallback) {
  try {
    if (!value) return fallback;
    return JSON.parse(value);
  } catch (_e) {
    return fallback;
  }
}

function buildRectificationSnapshot(app, profile) {
  return {
    name: app.name || null,
    email: app.email || null,
    phone: app.phone || null,
    dob: app.dob || null,
    roll_10th: app.roll_10th || null,
    roll_12th: app.roll_12th || null,
    marks_10th: app.marks_10th != null ? String(app.marks_10th) : null,
    marks_12th: app.marks_12th != null ? String(app.marks_12th) : null,
    photo_path: app.photo_path || null,
    signature_path: app.signature_path || null,
    marksheet_10_url: profile?.marksheet_10_url || null,
    marksheet_12_url: profile?.marksheet_12_url || null
  };
}

function toMs(value) {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? null : t;
}

function getExamTimeline(exam) {
  // prefer new fields, fallback to legacy ones
  return {
    regStart: toMs(exam?.reg_start_date || exam?.registration_start_date),
    regEnd: toMs(exam?.reg_end_date || exam?.registration_end_date),
    correctionStart: toMs(exam?.correction_start_date),
    correctionEnd: toMs(exam?.correction_end_date || exam?.correction_last_date)
  };
}

function assertWithinWindow(nowMs, startMs, endMs) {
  if (startMs != null && nowMs < startMs) return false;
  if (endMs != null && nowMs > endMs) return false;
  return true;
}

router.get('/eligibility-precheck/:examId', auth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!examId) return res.status(400).json({ error: 'Invalid exam id' });

    const exam = await Exam.findByPk(examId, {
      attributes: ['id', 'title', 'minAge', 'maxAge', 'require10th', 'require12th']
    });
    if (!exam) return res.status(404).json({ error: 'Exam not found' });

    const profile = await CandidateProfile.findOne({ where: { user_id: req.user.id } });
    if (!isProfileComplete(profile)) {
      return res.json({
        eligible: false,
        reasons: ['Complete your Candidate Profile before applying.'],
        exam,
        profileKnown: false
      });
    }

    const result = assertRegistrationEligibility(exam, profile);
    res.json({
      eligible: result.ok,
      reasons: result.reasons,
      exam,
      profileKnown: true
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get existing in-progress application for a user+exam
router.get('/current/:examId', auth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!examId) {
      return res.status(400).json({ error: 'Invalid exam id' });
    }

    const app = await ExamApplication.findOne({
      where: {
        user_id: req.user.id,
        exam_id: examId,
        is_submitted: false
      }
    });

    if (!app) {
      return res.status(404).json({ error: 'No in-progress application' });
    }

    const registration = await ExamRegistration.findOne({
      where: { user_id: req.user.id, exam_id: examId },
      attributes: ['id', 'status', 'rejection_reason']
    });

    res.json({
      ...app.toJSON(),
      registration: registration
        ? {
            id: registration.id,
            status: registration.status,
            rejection_reason: registration.rejection_reason || null
          }
        : null
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Re-open a rejected application for rectification.
router.post('/rectify-init/:examId', auth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!examId) return res.status(400).json({ error: 'Invalid exam id' });

    const registration = await ExamRegistration.findOne({
      where: { user_id: req.user.id, exam_id: examId }
    });
    if (!registration) {
      return res.status(404).json({ error: 'Registration not found for this exam.' });
    }
    if (String(registration.status || '').toLowerCase() !== 'rejected') {
      return res.status(400).json({ error: 'Only rejected applications can be rectified.' });
    }

    const exam = await Exam.findByPk(examId);
    if (!exam) return res.status(404).json({ error: 'Exam not found' });
    const { correctionStart, correctionEnd } = getExamTimeline(exam);
    const nowMs = Date.now();
    if (!assertWithinWindow(nowMs, correctionStart, correctionEnd)) {
      return res.status(403).json({ error: 'Correction window is closed for this exam.' });
    }

    const latestSubmitted = await ExamApplication.findOne({
      where: { user_id: req.user.id, exam_id: examId, is_submitted: true },
      order: [['updatedAt', 'DESC']]
    });
    if (!latestSubmitted) {
      return res.status(404).json({ error: 'No submitted application found to rectify.' });
    }

    const profile = await CandidateProfile.findOne({ where: { user_id: req.user.id } });
    const baseline = buildRectificationSnapshot(latestSubmitted, profile || {});

    await latestSubmitted.update({
      is_submitted: false,
      current_step: 1,
      rectification_baseline: JSON.stringify(baseline),
      rectified_fields: JSON.stringify([])
    });

    return res.json(latestSubmitted);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Step 1: start / basic details
router.post(
  '/start/:examId',
  auth,
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('phone').matches(/^[0-9]{10}$/).withMessage('Phone must be 10 digits')
  ],
  async (req, res) => {
    try {
      const isRectification = Boolean(req.body?.is_rectification);
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const examId = parseInt(req.params.examId, 10);
      const profile = await CandidateProfile.findOne({ where: { user_id: req.user.id } });
      if (!isProfileComplete(profile)) {
        return res.status(403).json({ error: 'Complete your Candidate Profile before applying for exams.' });
      }

      const exam = await Exam.findByPk(examId);
      if (!exam) {
        return res.status(404).json({ error: 'Exam not found' });
      }
      const { regStart, regEnd } = getExamTimeline(exam);
      const nowMs = Date.now();
      if (!isRectification && !assertWithinWindow(nowMs, regStart, regEnd)) {
        return res.status(403).json({ error: 'Registration window is closed for this exam.' });
      }
      const eligibility = assertRegistrationEligibility(exam, profile);
      if (!eligibility.ok) {
        return res.status(403).json({
          error: eligibility.reasons[0] || 'You are not eligible to register for this exam.',
          reasons: eligibility.reasons
        });
      }

      if (!examId) {
        return res.status(400).json({ error: 'Invalid exam id' });
      }

      // If a registration already exists, do not allow a new application
      const existingRegistration = await ExamRegistration.findOne({
        where: { user_id: req.user.id, exam_id: examId }
      });
      if (existingRegistration && !isRectification) {
        return res
          .status(400)
          .json({ error: 'You have already registered for this exam.' });
      }

      // If there is already an in-progress application, update it
      let app = await ExamApplication.findOne({
        where: { user_id: req.user.id, exam_id: examId, is_submitted: false }
      });

      if (!app) {
        const applicationNumber = generateApplicationNumber();
        app = await ExamApplication.create({
          application_number: applicationNumber,
          user_id: req.user.id,
          exam_id: examId,
          current_step: 1,
          name: req.body.name,
          email: req.body.email,
          phone: req.body.phone,
          password_hash: ''
        });
      } else {
        await app.update({
          name: req.body.name,
          email: req.body.email,
          phone: req.body.phone,
          current_step: Math.max(app.current_step, 1)
        });
      }

      await app.update({
        dob: profile.dob,
        category: profile.category,
        gender: profile.gender,
        roll_10th: profile.roll_10th,
        roll_12th: profile.roll_12th,
        marks_10th: profile.marks_10th,
        marks_12th: profile.marks_12th
      });

      res.status(201).json(app);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Step 1 (rectification): update existing in-progress application instead of creating a new one.
router.put(
  '/:id/step1',
  auth,
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('phone').matches(/^[0-9]{10}$/).withMessage('Phone must be 10 digits')
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const app = await ExamApplication.findOne({
        where: { id: req.params.id, user_id: req.user.id, is_submitted: false }
      });
      const exam = await Exam.findByPk(app.exam_id);
      if (exam) {
        const { correctionStart, correctionEnd } = getExamTimeline(exam);
        const nowMs = Date.now();
        if (!assertWithinWindow(nowMs, correctionStart, correctionEnd)) {
          return res.status(403).json({ error: 'Correction window is closed for this exam.' });
        }
      }
      if (!app) {
        return res.status(404).json({ error: 'In-progress application not found for rectification.' });
      }

      await app.update({
        name: req.body.name,
        email: req.body.email,
        phone: req.body.phone,
        current_step: Math.max(app.current_step, 1)
      });

      return res.json(app);
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  }
);

// Step 2 now only confirms persisted candidate profile details for this application.
router.put('/:id/step2', auth, async (req, res) => {
  try {
    const app = await ExamApplication.findOne({
      where: { id: req.params.id, user_id: req.user.id }
    });

    if (!app) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const profile = await CandidateProfile.findOne({ where: { user_id: req.user.id } });
    if (!isProfileComplete(profile)) {
      return res.status(403).json({ error: 'Complete your Candidate Profile before proceeding.' });
    }

    const exam = await Exam.findByPk(app.exam_id);
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }
    // enforce correction window if this is a rectification attempt (existing rejected registration)
    const reg = await ExamRegistration.findOne({ where: { user_id: req.user.id, exam_id: app.exam_id } });
    if (reg && String(reg.status || '').toLowerCase() === 'rejected') {
      const { correctionStart, correctionEnd } = getExamTimeline(exam);
      const nowMs = Date.now();
      if (!assertWithinWindow(nowMs, correctionStart, correctionEnd)) {
        return res.status(403).json({ error: 'Correction window is closed for this exam.' });
      }
    }
    const eligibility = assertRegistrationEligibility(exam, profile);
    if (!eligibility.ok) {
      return res.status(403).json({
        error: eligibility.reasons[0] || 'You are not eligible to register for this exam.',
        reasons: eligibility.reasons
      });
    }

    await app.update({
      dob: profile.dob,
      category: profile.category,
      gender: profile.gender,
      roll_10th: profile.roll_10th,
      roll_12th: profile.roll_12th,
      marks_10th: profile.marks_10th,
      marks_12th: profile.marks_12th,
      current_step: Math.max(app.current_step, 2)
    });

    res.json(app);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Step 3: document upload
router.put(
  '/:id/documents',
  auth,
  uploadDocumentsMiddleware,
  async (req, res) => {
    try {
      const app = await ExamApplication.findOne({
        where: { id: req.params.id, user_id: req.user.id }
      });

      if (!app) {
        return res.status(404).json({ error: 'Application not found' });
      }
      const exam = await Exam.findByPk(app.exam_id);
      if (exam) {
        const reg = await ExamRegistration.findOne({ where: { user_id: req.user.id, exam_id: app.exam_id } });
        if (reg && String(reg.status || '').toLowerCase() === 'rejected') {
          const { correctionStart, correctionEnd } = getExamTimeline(exam);
          const nowMs = Date.now();
          if (!assertWithinWindow(nowMs, correctionStart, correctionEnd)) {
            return res.status(403).json({ error: 'Correction window is closed for this exam.' });
          }
        }
      }

      const updates = {};

      if (req.files && req.files.photo && req.files.photo[0]) {
        updates.photo_path = path.join('uploads', 'applications', req.files.photo[0].filename);
      }
      if (req.files && req.files.signature && req.files.signature[0]) {
        updates.signature_path = path.join('uploads', 'applications', req.files.signature[0].filename);
      }
      if (req.files && req.files.marksheet_10th && req.files.marksheet_10th[0]) {
        updates.marksheet_10th_path = path.join('uploads', 'applications', req.files.marksheet_10th[0].filename);
      }
      if (req.files && req.files.marksheet_12th && req.files.marksheet_12th[0]) {
        updates.marksheet_12th_path = path.join('uploads', 'applications', req.files.marksheet_12th[0].filename);
      }
      if (!updates.photo_path && !updates.signature_path && !updates.marksheet_10th_path && !updates.marksheet_12th_path) {
        return res.status(400).json({ error: 'At least one document upload is required' });
      }

      updates.current_step = Math.max(app.current_step, 3);

      await app.update(updates);

      res.json(app);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Final submit
router.post('/:id/submit', auth, async (req, res) => {
  try {
    const app = await ExamApplication.findOne({
      where: { id: req.params.id, user_id: req.user.id }
    });

    if (!app) {
      return res.status(404).json({ error: 'Application not found' });
    }

    // Idempotency: if already submitted, do not create duplicate notifications/registrations
    if (app.is_submitted) {
      const registration = await ExamRegistration.findOne({
        where: { user_id: app.user_id, exam_id: app.exam_id }
      });
      return res.json({ application: app, registration });
    }

    if (!app.dob || !app.category || !app.gender || !app.roll_10th || !app.roll_12th || !app.marks_10th || !app.marks_12th) {
      return res.status(400).json({ error: 'Personal and academic details are incomplete' });
    }
    if (!app.photo_path || !app.signature_path) {
      return res.status(400).json({ error: 'Document uploads are incomplete' });
    }
    const profile = await CandidateProfile.findOne({ where: { user_id: app.user_id } });
    if (!profile || !profile.marksheet_10_url || !profile.marksheet_12_url) {
      return res.status(400).json({ error: 'Candidate profile marksheets are incomplete' });
    }

    const exam = await Exam.findByPk(app.exam_id);
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }
    const finalProfile = await CandidateProfile.findOne({ where: { user_id: app.user_id } });
    const eligibility = assertRegistrationEligibility(exam, finalProfile || {});
    if (!eligibility.ok) {
      return res.status(400).json({
        error: 'Final eligibility validation failed.',
        reasons: eligibility.reasons
      });
    }

    const baseline = safeJsonParse(app.rectification_baseline, null);
    const snapshotNow = buildRectificationSnapshot(app, profile || {});
    const rectifiedFields = [];
    if (baseline && typeof baseline === 'object') {
      for (const k of Object.keys(snapshotNow)) {
        if ((baseline[k] ?? null) !== (snapshotNow[k] ?? null)) {
          rectifiedFields.push(k);
        }
      }
    }

    await app.update({
      is_submitted: true,
      current_step: 4,
      rectified_fields: JSON.stringify(rectifiedFields)
    });

    // Create/update exam registration row; keep status pending until admin approval.
    const applicationId = await buildUniquePortalApplicationId(exam.title);
    const [registration] = await ExamRegistration.findOrCreate({
      where: { user_id: app.user_id, exam_id: app.exam_id },
      defaults: {
        user_id: app.user_id,
        exam_id: app.exam_id,
        application_id: applicationId,
        marksheet_10_url: profile.marksheet_10_url,
        marksheet_12_url: profile.marksheet_12_url,
        status: 'Pending',
        rejection_reason: null
      }
    });

    // Any resubmission moves status back to pending for admin re-review.
    if (registration.status !== 'Pending' || registration.rejection_reason || !registration.application_id) {
      await registration.update({
        status: 'Pending',
        rejection_reason: null,
        rectified_fields: JSON.stringify(rectifiedFields),
        application_id: registration.application_id || applicationId,
        marksheet_10_url: profile.marksheet_10_url || registration.marksheet_10_url || null,
        marksheet_12_url: profile.marksheet_12_url || registration.marksheet_12_url || null
      });
    } else if (registration.rectified_fields !== JSON.stringify(rectifiedFields)) {
      await registration.update({ rectified_fields: JSON.stringify(rectifiedFields) });
    }

    // Notify student about successful submission
    await Notification.create({
      user_id: app.user_id,
      type: 'application_submitted',
      title: 'Application submitted',
      message: `Your application ${app.application_number} has been submitted successfully.`,
      meta: {
        application_id: app.id,
        application_number: app.application_number,
        portal_application_id: registration.application_id || applicationId,
        exam_id: app.exam_id,
        registration_id: registration.id,
        registration_status: registration.status
      }
    });

    try {
      await sendApplicationSubmissionEmail({
        to: app.email,
        studentName: app.name,
        examTitle: exam.title,
        applicationId: registration.application_id || applicationId
      });
    } catch (emailError) {
      console.error('Failed to send application submission email:', emailError);
    }

    res.json({
      application: app,
      registration
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id/receipt', auth, async (req, res) => {
  try {
    const app = await ExamApplication.findOne({
      where: { id: req.params.id, user_id: req.user.id },
      include: [{ model: Exam, as: 'exam', attributes: ['id', 'title', 'start_time', 'duration'] }]
    });
    if (!app) return res.status(404).json({ error: 'Application not found' });

    const registration = await ExamRegistration.findOne({
      where: { user_id: req.user.id, exam_id: app.exam_id }
    });
    if (!registration) return res.status(404).json({ error: 'Registration not found' });

    res.json({
      application_number: app.application_number,
      portal_application_id: registration.application_id,
      exam: app.exam,
      candidate: {
        name: app.name,
        email: app.email,
        phone: app.phone
      },
      submitted_at: app.updatedAt,
      status: registration.status
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

