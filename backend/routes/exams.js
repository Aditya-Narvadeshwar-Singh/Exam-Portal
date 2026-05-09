const express = require('express');
const { Op, fn, col } = require('sequelize');
const router = express.Router();
const { auth, adminAuth } = require('../middleware/auth');
const Exam = require('../models/Exam');
const Question = require('../models/Question');
const Subject = require('../models/Subject');
const Attempt = require('../models/Attempt');
const ExamRegistration = require('../models/ExamRegistration');
const ExamApplication = require('../models/ExamApplication');
const CandidateProfile = require('../models/CandidateProfile');
const { assertRegistrationEligibility } = require('../utils/examEligibility');
const { fetchQuestionsForExam } = require('../controllers/examController');
const { calculateQuestionWeights, calculateWeightsForQuestionSet, round2 } = require('../services/questionWeightageService');

function parseOptionalAge(value) {
  if (value === '' || value == null) return null;
  const n = parseInt(String(value), 10);
  return Number.isFinite(n) ? n : null;
}

function parseStartDateTime(value) {
  if (value === '' || value == null) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseOptionalDateTime(value) {
  if (value === '' || value == null) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isAfter(a, b) {
  return Boolean(a && b && a.getTime() > b.getTime());
}

function validateTimelineSequence({
  regStart,
  regEnd,
  correctionStart,
  correctionEnd,
  withdrawalLast,
  admitRelease,
  examStart
}) {
  const errors = [];

  if (regStart && regEnd && !isAfter(regEnd, regStart)) {
    errors.push('Registration End must be after Registration Start.');
  }

  if (correctionStart && regEnd && !isAfter(correctionStart, regEnd)) {
    errors.push('Correction Start must be after Registration End.');
  }

  if (correctionStart && correctionEnd && !isAfter(correctionEnd, correctionStart)) {
    errors.push('Correction End must be after Correction Start.');
  }

  if (correctionEnd && regEnd && !isAfter(correctionEnd, regEnd)) {
    errors.push('Correction End must be after Registration End.');
  }

  if (withdrawalLast && regEnd && !isAfter(withdrawalLast, regEnd)) {
    errors.push('Withdrawal Last Date must be after Registration End.');
  }

  if (admitRelease && correctionEnd && !isAfter(admitRelease, correctionEnd)) {
    errors.push('Admit Card Release Date must be after Correction End.');
  }

  if (admitRelease && withdrawalLast && !isAfter(admitRelease, withdrawalLast)) {
    errors.push('Admit Card Release Date must be after Withdrawal Last Date.');
  }

  if (examStart && admitRelease && !isAfter(examStart, admitRelease)) {
    errors.push('Exam Date must be after the Admit Card release date.');
  }

  return errors;
}

// Get all exams
router.get('/', auth, async (req, res) => {
  try {
    const exams = await Exam.findAll({
      include: [{
        model: Subject,
        as: 'subject',
        attributes: ['id', 'name', 'code']
      }],
      order: [['createdAt', 'DESC']]
    });
    const examIds = exams.map((e) => e.id);
    const startedRows =
      examIds.length > 0
        ? await Attempt.findAll({
            where: {
              exam_id: examIds,
              started_at: { [Op.ne]: null }
            },
            attributes: ['exam_id', [fn('COUNT', col('id')), 'count']],
            group: ['exam_id'],
            raw: true
          })
        : [];
    const completedRows =
      examIds.length > 0
        ? await Attempt.findAll({
            where: {
              exam_id: examIds,
              status: 'Submitted'
            },
            attributes: ['exam_id', [fn('COUNT', col('id')), 'count']],
            group: ['exam_id'],
            raw: true
          })
        : [];
    const startedSet = new Set(startedRows.map((r) => Number(r.exam_id)));
    const completedSet = new Set(completedRows.map((r) => Number(r.exam_id)));
    const serverNow = new Date().toISOString();
    res.json(
      exams.map((exam) => ({
        ...exam.toJSON(),
        has_started: startedSet.has(exam.id) || (exam.start_time ? new Date() >= new Date(exam.start_time) : false),
        has_completed: completedSet.has(exam.id),
        server_now: serverNow
      }))
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get exam questions (randomized based on difficulty) — before generic GET /:id
router.get('/:id/questions', auth, async (req, res) => {
  try {
    const exam = await Exam.findByPk(req.params.id, {
      include: [{
        model: Subject,
        as: 'subject'
      }]
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }
    if (exam.start_time && new Date() < new Date(exam.start_time)) {
      return res.status(403).json({ error: 'Exam has not started yet. Please wait until the scheduled start time.' });
    }

    const questionsWithoutAnswers = await fetchQuestionsForExam(exam);

    res.json({
      exam: {
        id: exam.id,
        title: exam.title,
        total_marks: exam.total_marks,
        duration: exam.duration,
        passing_marks: exam.passing_marks,
        subject: exam.subject
      },
      questions: questionsWithoutAnswers
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single exam (eligibility fields included for registration UI)
router.get('/:id', auth, async (req, res) => {
  try {
    const exam = await Exam.findByPk(req.params.id, {
      include: [
        {
          model: Subject,
          as: 'subject',
          attributes: ['id', 'name', 'code']
        }
      ]
    });
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }
    res.json(exam);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Admin: preview dynamic question weightage before saving updates.
router.post('/:id/weightage-preview', adminAuth, async (req, res) => {
  try {
    const exam = await Exam.findByPk(req.params.id);
    if (!exam) return res.status(404).json({ error: 'Exam not found' });

    const draft = {
      ...exam.toJSON(),
      total_marks: req.body?.total_marks ?? exam.total_marks,
      num_objective: req.body?.num_objective ?? exam.num_objective,
      num_subjective: req.body?.num_subjective ?? exam.num_subjective,
      easy_count: req.body?.easy_count ?? exam.easy_count,
      medium_count: req.body?.medium_count ?? exam.medium_count,
      hard_count: req.body?.hard_count ?? exam.hard_count,
      subjective_easy_count: req.body?.subjective_easy_count ?? exam.subjective_easy_count,
      subjective_medium_count: req.body?.subjective_medium_count ?? exam.subjective_medium_count,
      subjective_hard_count: req.body?.subjective_hard_count ?? exam.subjective_hard_count
    };

    const selectedQuestions = await fetchQuestionsForExam(draft);
    const rows = calculateWeightsForQuestionSet({
      totalMarks: draft.total_marks,
      questions: selectedQuestions,
      mcq_weight: req.body?.mcq_weight ?? exam.mcq_weight,
      subjective_weight: req.body?.subjective_weight ?? exam.subjective_weight
    });
    const sumMaxMarks = rows.reduce((sum, row) => sum + Number(row.max_marks || 0), 0);
    return res.json({
      exam_id: exam.id,
      total_marks: round2(draft.total_marks),
      question_count: rows.length,
      distributed_total: round2(sumMaxMarks),
      rows
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Registration eligibility check (same rules as POST /api/exam-applications/:id/submit)
router.post('/:id/register', auth, async (req, res) => {
  try {
    const exam = await Exam.findByPk(req.params.id);
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }
    const pseudo = {
      dob: req.body.dob,
      marks_10th: req.body.marks_10th,
      marks_12th: req.body.marks_12th
    };
    const result = assertRegistrationEligibility(exam, pseudo);
    if (!result.ok) {
      return res.status(403).json({
        error: result.reasons[0] || 'Not eligible to register for this exam.',
        reasons: result.reasons
      });
    }
    res.json({ eligible: true, message: 'Eligibility checks passed.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create exam (Admin only)
router.post('/', adminAuth, async (req, res) => {
  try {
    const {
      title,
      subject_id,
      total_marks,
      duration,
      passing_marks,
      easy_count,
      medium_count,
      hard_count,
      num_objective,
      num_subjective,
      mcq_weight,
      subjective_weight,
      subjective_easy_count,
      subjective_medium_count,
      subjective_hard_count,
      start_datetime,
      reg_start_date,
      reg_end_date,
      correction_start_date,
      correction_end_date,
      withdrawal_last_date,
      admit_card_release_date,
      minAge,
      maxAge,
      require10th,
      require12th
    } = req.body;
    const parsedStartTime = parseStartDateTime(start_datetime);
    const parsedRegStart = parseOptionalDateTime(reg_start_date);
    const parsedRegEnd = parseOptionalDateTime(reg_end_date);
    const parsedCorrectionStart = parseOptionalDateTime(correction_start_date);
    const parsedCorrectionEnd = parseOptionalDateTime(correction_end_date);
    const parsedWithdrawalLast = parseOptionalDateTime(withdrawal_last_date);
    const parsedAdmitRelease = parseOptionalDateTime(admit_card_release_date);
    const timelineErrors = validateTimelineSequence({
      regStart: parsedRegStart,
      regEnd: parsedRegEnd,
      correctionStart: parsedCorrectionStart,
      correctionEnd: parsedCorrectionEnd,
      withdrawalLast: parsedWithdrawalLast,
      admitRelease: parsedAdmitRelease,
      examStart: parsedStartTime
    });
    if (timelineErrors.length > 0) {
      return res.status(400).json({
        error: timelineErrors[0],
        errors: timelineErrors
      });
    }
    const nObj =
      num_objective !== undefined && num_objective !== '' ? parseInt(num_objective, 10) : 0;
    const nSub =
      num_subjective !== undefined && num_subjective !== '' ? parseInt(num_subjective, 10) : 0;

    const mcqWeightParsed = mcq_weight === undefined || mcq_weight === null || mcq_weight === '' ? null : Number(mcq_weight);
    const subjectiveWeightParsed =
      subjective_weight === undefined || subjective_weight === null || subjective_weight === '' ? null : Number(subjective_weight);
    const exam = await Exam.create({
      title,
      subject_id,
      total_marks,
      duration,
      passing_marks,
      easy_count: easy_count || 5,
      medium_count: medium_count || 10,
      hard_count: hard_count || 5,
      num_objective: Number.isFinite(nObj) ? Math.max(0, nObj) : 0,
      num_subjective: Number.isFinite(nSub) ? Math.max(0, nSub) : 0,
      mcq_weight: Number.isFinite(mcqWeightParsed) ? mcqWeightParsed : null,
      subjective_weight: Number.isFinite(subjectiveWeightParsed) ? subjectiveWeightParsed : null,
      subjective_easy_count:
        subjective_easy_count === undefined || subjective_easy_count === ''
          ? 0
          : Math.max(0, parseInt(subjective_easy_count, 10) || 0),
      subjective_medium_count:
        subjective_medium_count === undefined || subjective_medium_count === ''
          ? 0
          : Math.max(0, parseInt(subjective_medium_count, 10) || 0),
      subjective_hard_count:
        subjective_hard_count === undefined || subjective_hard_count === ''
          ? 0
          : Math.max(0, parseInt(subjective_hard_count, 10) || 0),
      start_time: parsedStartTime,
      reg_start_date: parsedRegStart,
      reg_end_date: parsedRegEnd,
      correction_start_date: parsedCorrectionStart,
      correction_end_date: parsedCorrectionEnd,
      withdrawal_last_date: parsedWithdrawalLast,
      admit_card_release_date: parsedAdmitRelease,
      minAge: parseOptionalAge(minAge),
      maxAge: parseOptionalAge(maxAge),
      require10th: Boolean(require10th),
      require12th: Boolean(require12th)
    });
    try {
      await calculateQuestionWeights(exam.id, { persist: true, mcq_weight: exam.mcq_weight, subjective_weight: exam.subjective_weight });
    } catch (err) {
      if (err?.code === 'MCQ_WEIGHT_EXCEEDS_TOTAL') {
        return res.status(400).json({ error: err.message });
      }
      throw err;
    }
    res.status(201).json(exam);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update exam (Admin only)
router.put('/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const exam = await Exam.findByPk(id);

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    const updates = { ...req.body };
    const now = new Date();
    const newStart =
      Object.prototype.hasOwnProperty.call(updates, 'start_datetime')
        ? parseStartDateTime(updates.start_datetime)
        : Object.prototype.hasOwnProperty.call(updates, 'start_time')
          ? parseStartDateTime(updates.start_time)
          : exam.start_time;

    if ((Object.prototype.hasOwnProperty.call(updates, 'start_datetime') ||
      Object.prototype.hasOwnProperty.call(updates, 'start_time')) &&
      !newStart) {
      return res.status(400).json({ error: 'Invalid start date/time.' });
    }

    if (newStart && newStart <= now) {
      return res.status(400).json({ error: 'Start time must be in the future.' });
    }

    const hasStarted =
      (exam.start_time && new Date(exam.start_time) <= now) ||
      (await Attempt.count({
        where: { exam_id: id, started_at: { [Op.ne]: null } }
      })) > 0;
    const hasCompleted =
      (await Attempt.count({
        where: { exam_id: id, status: 'Submitted' }
      })) > 0;

    const lockedFields = [
      'total_marks',
      'easy_count',
      'medium_count',
      'hard_count',
      'num_objective',
      'num_subjective',
      'subjective_easy_count',
      'subjective_medium_count',
      'subjective_hard_count'
    ];
    if ((hasStarted || hasCompleted) && lockedFields.some((f) => Object.prototype.hasOwnProperty.call(updates, f))) {
      return res.status(400).json({
        error: 'Cannot update marks or question distribution after exam has started/completed.'
      });
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'start_datetime')) {
      updates.start_time = parseStartDateTime(updates.start_datetime);
      delete updates.start_datetime;
    } else if (Object.prototype.hasOwnProperty.call(updates, 'start_time')) {
      updates.start_time = parseStartDateTime(updates.start_time);
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'minAge')) {
      updates.minAge = parseOptionalAge(updates.minAge);
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'maxAge')) {
      updates.maxAge = parseOptionalAge(updates.maxAge);
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'num_objective')) {
      const nObj = parseInt(updates.num_objective, 10);
      updates.num_objective = Number.isFinite(nObj) ? Math.max(0, nObj) : 0;
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'num_subjective')) {
      const nSub = parseInt(updates.num_subjective, 10);
      updates.num_subjective = Number.isFinite(nSub) ? Math.max(0, nSub) : 0;
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'subjective_easy_count')) {
      const v = parseInt(updates.subjective_easy_count, 10);
      updates.subjective_easy_count = Number.isFinite(v) ? Math.max(0, v) : 0;
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'subjective_medium_count')) {
      const v = parseInt(updates.subjective_medium_count, 10);
      updates.subjective_medium_count = Number.isFinite(v) ? Math.max(0, v) : 0;
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'subjective_hard_count')) {
      const v = parseInt(updates.subjective_hard_count, 10);
      updates.subjective_hard_count = Number.isFinite(v) ? Math.max(0, v) : 0;
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'mcq_weight')) {
      const raw = updates.mcq_weight;
      updates.mcq_weight = raw === '' || raw === null || raw === undefined ? null : Number(raw);
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'subjective_weight')) {
      const raw = updates.subjective_weight;
      updates.subjective_weight = raw === '' || raw === null || raw === undefined ? null : Number(raw);
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'subject_id')) {
      updates.subject_id = parseInt(updates.subject_id, 10);
    }

    // Timeline fields
    const timelineFields = [
      'reg_start_date',
      'reg_end_date',
      'correction_start_date',
      'correction_end_date',
      'withdrawal_last_date',
      'admit_card_release_date'
    ];
    for (const f of timelineFields) {
      if (Object.prototype.hasOwnProperty.call(updates, f)) {
        updates[f] = parseOptionalDateTime(updates[f]);
      }
    }

    const effectiveTimeline = {
      regStart:
        Object.prototype.hasOwnProperty.call(updates, 'reg_start_date') ? updates.reg_start_date : exam.reg_start_date,
      regEnd: Object.prototype.hasOwnProperty.call(updates, 'reg_end_date') ? updates.reg_end_date : exam.reg_end_date,
      correctionStart: Object.prototype.hasOwnProperty.call(updates, 'correction_start_date')
        ? updates.correction_start_date
        : exam.correction_start_date,
      correctionEnd: Object.prototype.hasOwnProperty.call(updates, 'correction_end_date')
        ? updates.correction_end_date
        : exam.correction_end_date,
      withdrawalLast: Object.prototype.hasOwnProperty.call(updates, 'withdrawal_last_date')
        ? updates.withdrawal_last_date
        : exam.withdrawal_last_date,
      admitRelease: Object.prototype.hasOwnProperty.call(updates, 'admit_card_release_date')
        ? updates.admit_card_release_date
        : exam.admit_card_release_date,
      examStart: Object.prototype.hasOwnProperty.call(updates, 'start_time') ? updates.start_time : exam.start_time
    };
    const timelineErrors = validateTimelineSequence(effectiveTimeline);
    if (timelineErrors.length > 0) {
      return res.status(400).json({
        error: timelineErrors[0],
        errors: timelineErrors
      });
    }

    await exam.update(updates);
    if (!hasStarted && !hasCompleted) {
      try {
        await calculateQuestionWeights(exam.id, { persist: true, mcq_weight: exam.mcq_weight, subjective_weight: exam.subjective_weight });
      } catch (err) {
        if (err?.code === 'MCQ_WEIGHT_EXCEEDS_TOTAL') {
          return res.status(400).json({ error: err.message });
        }
        throw err;
      }
    }
    res.json(exam);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete exam (Admin only)
router.delete('/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const exam = await Exam.findByPk(id);
    
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    await exam.destroy();
    res.json({ message: 'Exam deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Admin: exam registrations + eligibility + appeared status
router.get('/:examId/registrations', adminAuth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!examId) return res.status(400).json({ error: 'Invalid exam id' });

    const exam = await Exam.findByPk(examId);
    if (!exam) return res.status(404).json({ error: 'Exam not found' });

    const regs = await ExamRegistration.findAll({
      where: { exam_id: examId },
      include: [{ model: require('../models/User'), as: 'user', attributes: ['id', 'name', 'email'] }],
      order: [['registered_at', 'DESC']]
    });

    const userIds = regs.map((r) => r.user_id);
    const attempts =
      userIds.length > 0
        ? await Attempt.findAll({
            where: {
              exam_id: examId,
              user_id: userIds,
              started_at: { [Op.ne]: null }
            },
            attributes: ['user_id']
          })
        : [];
    const appearedSet = new Set(attempts.map((a) => a.user_id));

    const apps =
      userIds.length > 0
        ? await ExamApplication.findAll({
            where: { exam_id: examId, user_id: userIds, is_submitted: true },
            attributes: [
              'id',
              'user_id',
              'application_number',
              'name',
              'email',
              'phone',
              'dob',
              'category',
              'gender',
              'roll_10th',
              'roll_12th',
              'marks_10th',
              'marks_12th',
              'photo_path',
              'signature_path',
              'marksheet_10th_path',
              'marksheet_12th_path',
              'rectified_fields',
              'updatedAt'
            ],
            order: [['createdAt', 'DESC']]
          })
        : [];
    const appMap = new Map();
    for (const app of apps) {
      if (!appMap.has(app.user_id)) appMap.set(app.user_id, app);
    }

    const profiles =
      userIds.length > 0
        ? await CandidateProfile.findAll({
            where: { user_id: userIds },
            attributes: ['user_id', 'marksheet_10_url', 'marksheet_12_url']
          })
        : [];
    const profileMap = new Map(profiles.map((p) => [p.user_id, p]));

    const rows = regs.map((reg) => {
      const app = appMap.get(reg.user_id);
      const eligibility = app ? assertRegistrationEligibility(exam, app) : { ok: false, reasons: ['No application data'] };
      const profile = profileMap.get(reg.user_id);
      return {
        id: reg.id,
        user: reg.user,
        registered_at: reg.registered_at,
        status: reg.status,
        rejection_reason: reg.rejection_reason || null,
        rectified_fields: (() => {
          try {
            return reg.rectified_fields ? JSON.parse(reg.rectified_fields) : [];
          } catch (_e) {
            return [];
          }
        })(),
        portal_application_id: reg.application_id || null,
        application: app
          ? {
              id: app.id,
              application_number: app.application_number,
              name: app.name,
              email: app.email,
              phone: app.phone,
              dob: app.dob,
              category: app.category,
              gender: app.gender,
              roll_10th: app.roll_10th,
              roll_12th: app.roll_12th,
              marks_10th: app.marks_10th,
              marks_12th: app.marks_12th,
              photo_path: app.photo_path,
              signature_path: app.signature_path,
              marksheet_10th_path: app.marksheet_10th_path,
              marksheet_12th_path: app.marksheet_12th_path,
              submitted_at: app.updatedAt,
              rectified_fields: (() => {
                try {
                  return app.rectified_fields ? JSON.parse(app.rectified_fields) : [];
                } catch (_e) {
                  return [];
                }
              })()
            }
          : null,
        eligible: eligibility.ok,
        eligibility_reasons: eligibility.reasons,
        appeared: appearedSet.has(reg.user_id),
        documents: {
          photo_url: app?.photo_path || null,
          signature_url: app?.signature_path || null,
          marksheet_10_url: profile?.marksheet_10_url || reg.marksheet_10_url || null,
          marksheet_12_url: profile?.marksheet_12_url || reg.marksheet_12_url || null
        }
      };
    });

    res.json({ exam: { id: exam.id, title: exam.title }, registrations: rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
