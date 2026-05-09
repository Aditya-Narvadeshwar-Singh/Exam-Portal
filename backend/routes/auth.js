const express = require('express');
const { Op } = require('sequelize');
const nodemailer = require('nodemailer');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const OTP = require('../models/OTP');
const ExamRegistration = require('../models/ExamRegistration');
const Exam = require('../models/Exam');
const CandidateProfile = require('../models/CandidateProfile');
const { isProfileComplete } = require('../utils/candidateProfile');

const OTP_TTL_MS = 5 * 60 * 1000;

function generateSixDigitOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function purgeExpiredOtps() {
  const cutoff = new Date(Date.now() - OTP_TTL_MS);
  await OTP.destroy({ where: { createdAt: { [Op.lt]: cutoff } } });
}

async function sendOtpEmail(to, code) {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@examportal.local';
  const subject = process.env.OTP_EMAIL_SUBJECT || 'Your exam registration verification code';

  if (!process.env.SMTP_HOST) {
    console.log(`[OTP] No SMTP_HOST — code for ${to}: ${code}`);
    return;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined
  });

  await transporter.sendMail({
    from,
    to,
    subject,
    text: `Your verification code is: ${code}. It expires in 5 minutes.`,
    html: `<p>Your verification code is: <strong>${code}</strong></p><p>It expires in 5 minutes.</p>`
  });
}

// Register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Create user
    const user = await User.create({
      name,
      email,
      password,
      role: role || 'Student'
    });

    // Generate token
    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        plan: user.plan,
        profileComplete: user.role !== 'Student'
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user
    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate token
    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    const candidateProfile = user.role === 'Student'
      ? await CandidateProfile.findOne({ where: { user_id: user.id } })
      : null;

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        plan: user.plan,
        profileComplete: user.role !== 'Student' || isProfileComplete(candidateProfile)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/entrance-login', async (req, res) => {
  try {
    const { applicationId, password } = req.body;
    if (!applicationId || !password) {
      return res.status(400).json({ error: 'Application ID and password are required' });
    }

    const registration = await ExamRegistration.findOne({
      where: { application_id: String(applicationId).trim() },
      include: [{ model: User, as: 'user' }, { model: Exam, as: 'exam' }]
    });
    if (!registration || !registration.user || !registration.exam) {
      return res.status(401).json({ error: 'Invalid Application ID or password' });
    }

    const allowedStatuses = new Set(['Approved', 'Eligible']);
    if (!allowedStatuses.has(registration.status)) {
      return res.status(403).json({ error: 'Application is not approved for entrance login yet.' });
    }

    const isMatch = await registration.user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid Application ID or password' });
    }

    const now = new Date();
    const start = registration.exam.start_time ? new Date(registration.exam.start_time) : null;
    const end =
      start && registration.exam.duration
        ? new Date(start.getTime() + Number(registration.exam.duration) * 60 * 1000)
        : null;
    if (end && now > end) {
      return res.status(403).json({ error: 'Exam window has ended.' });
    }

    const token = jwt.sign(
      { userId: registration.user.id, role: registration.user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Entrance login successful',
      token,
      user: {
        id: registration.user.id,
        name: registration.user.name,
        email: registration.user.email,
        role: registration.user.role,
        plan: registration.user.plan
      },
      entrance: {
        application_id: registration.application_id,
        exam_id: registration.exam_id,
        exam_title: registration.exam.title,
        start_time: registration.exam.start_time,
        duration: registration.exam.duration,
        server_now: now.toISOString(),
        can_start: !start || now >= start
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Send email OTP (exam registration, etc.)
router.post('/send-otp', async (req, res) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }

    await purgeExpiredOtps();

    const otp = generateSixDigitOtp();
    await sendOtpEmail(email, otp);

    await OTP.destroy({ where: { email } });
    await OTP.create({ email, otp });

    res.json({
      message: 'OTP sent successfully',
      email
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/verify-otp', async (req, res) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const code = (req.body.otp != null ? String(req.body.otp) : '').replace(/\D/g, '').slice(0, 6);

    if (!email || !code) {
      return res.status(400).json({ error: 'Email and 6-digit OTP are required' });
    }

    if (code.length !== 6) {
      return res.status(400).json({ error: 'OTP must be 6 digits' });
    }

    await purgeExpiredOtps();

    const record = await OTP.findOne({ where: { email } });
    if (!record) {
      return res.status(400).json({ error: 'Invalid or expired OTP. Request a new code.' });
    }

    const age = Date.now() - new Date(record.createdAt).getTime();
    if (age > OTP_TTL_MS) {
      await record.destroy();
      return res.status(400).json({ error: 'OTP has expired. Request a new code.' });
    }

    if (record.otp !== code) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    await record.destroy();

    res.json({ message: 'Email verified successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
