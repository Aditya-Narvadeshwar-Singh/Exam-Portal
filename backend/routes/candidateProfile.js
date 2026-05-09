const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { body, validationResult } = require('express-validator');
const { auth } = require('../middleware/auth');
const CandidateProfile = require('../models/CandidateProfile');
const { isProfileComplete } = require('../utils/candidateProfile');

const router = express.Router();
const profileDocsRoot = path.join(process.cwd(), 'uploads', 'profile-documents');
if (!fs.existsSync(profileDocsRoot)) {
  fs.mkdirSync(profileDocsRoot, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, profileDocsRoot),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${file.fieldname}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'image/jpeg', 'image/jpg'];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error('Marksheet must be PDF/JPG and <= 500KB'));
    }
    cb(null, true);
  }
});

router.get('/me', auth, async (req, res) => {
  try {
    const profile = await CandidateProfile.findOne({ where: { user_id: req.user.id } });
    res.json({
      profile,
      profileComplete: isProfileComplete(profile)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put(
  '/me',
  auth,
  upload.fields([
    { name: 'marksheet_10', maxCount: 1 },
    { name: 'marksheet_12', maxCount: 1 }
  ]),
  [
    body('full_name').trim().notEmpty().withMessage('Full name is required'),
    body('gender').trim().notEmpty().withMessage('Gender is required'),
    body('category').trim().notEmpty().withMessage('Category is required'),
    body('dob').notEmpty().withMessage('Date of birth is required'),
    body('roll_10th').trim().notEmpty().withMessage('10th roll number is required'),
    body('roll_12th').trim().notEmpty().withMessage('12th roll number is required'),
    body('marks_10th').isFloat({ min: 0, max: 100 }).withMessage('10th percentage must be 0-100'),
    body('marks_12th').isFloat({ min: 0, max: 100 }).withMessage('12th percentage must be 0-100')
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const payload = {
        user_id: req.user.id,
        full_name: req.body.full_name.trim(),
        gender: req.body.gender.trim(),
        category: req.body.category.trim(),
        dob: req.body.dob,
        roll_10th: req.body.roll_10th.trim(),
        roll_12th: req.body.roll_12th.trim(),
        marks_10th: req.body.marks_10th,
        marks_12th: req.body.marks_12th
      };

      const existing = await CandidateProfile.findOne({ where: { user_id: req.user.id } });
      if (req.files?.marksheet_10?.[0]) {
        payload.marksheet_10_url = path.join('uploads', 'profile-documents', req.files.marksheet_10[0].filename);
      } else if (existing?.marksheet_10_url) {
        payload.marksheet_10_url = existing.marksheet_10_url;
      }
      if (req.files?.marksheet_12?.[0]) {
        payload.marksheet_12_url = path.join('uploads', 'profile-documents', req.files.marksheet_12[0].filename);
      } else if (existing?.marksheet_12_url) {
        payload.marksheet_12_url = existing.marksheet_12_url;
      }
      const profile = existing ? await existing.update(payload) : await CandidateProfile.create(payload);

      res.json({
        message: 'Candidate profile saved successfully',
        profile,
        profileComplete: isProfileComplete(profile)
      });
    } catch (error) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Each marksheet must be <= 500KB' });
      }
      res.status(500).json({ error: error.message });
    }
  }
);

module.exports = router;
