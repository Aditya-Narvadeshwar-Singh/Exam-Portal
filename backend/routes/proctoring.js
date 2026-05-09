const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const Attempt = require('../models/Attempt');
const ProctorEvent = require('../models/ProctorEvent');
const { computeCredibilityScore } = require('../config/integrity');

// Log a proctoring event
router.post('/event', auth, async (req, res) => {
  try {
    const { attempt_id, type, payload } = req.body;
    if (!attempt_id || !type) return res.status(400).json({ error: 'attempt_id and type are required' });

    const attempt = await Attempt.findByPk(attempt_id);
    if (!attempt || attempt.user_id !== req.user.id) return res.status(404).json({ error: 'Attempt not found' });

    const event = await ProctorEvent.create({
      attempt_id: attempt.id,
      type,
      payload: payload || null
    });

    res.status(201).json(event);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get proctoring report (timeline + computed credibility from events only)
router.get('/report/:attemptId', auth, async (req, res) => {
  try {
    const attempt = await Attempt.findByPk(req.params.attemptId);
    if (!attempt || attempt.user_id !== req.user.id) return res.status(404).json({ error: 'Attempt not found' });

    const events = await ProctorEvent.findAll({
      where: { attempt_id: attempt.id },
      order: [['createdAt', 'ASC']]
    });

    const { score, summary } = computeCredibilityScore(events);

    res.json({
      attempt: {
        id: attempt.id,
        exam_id: attempt.exam_id,
        status: attempt.status
      },
      integrity: {
        credibility_score: score,
        flags_summary: summary
      },
      events
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
