const express = require('express');
const router = express.Router();
const { auth, adminAuth } = require('../middleware/auth');
const User = require('../models/User');
const CandidateProfile = require('../models/CandidateProfile');
const { isProfileComplete } = require('../utils/candidateProfile');

// Get current user
router.get('/me', auth, async (req, res) => {
  try {
    const profile = req.user.role === 'Student'
      ? await CandidateProfile.findOne({ where: { user_id: req.user.id } })
      : null;
    res.json({
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      profileComplete: req.user.role !== 'Student' || isProfileComplete(profile)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all users (Admin only)
router.get('/', adminAuth, async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: ['id', 'name', 'email', 'role', 'createdAt']
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
