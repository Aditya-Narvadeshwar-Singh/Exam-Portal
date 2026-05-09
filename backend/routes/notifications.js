const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const Notification = require('../models/Notification');

// Get my notifications
router.get('/my', auth, async (req, res) => {
  try {
    const items = await Notification.findAll({
      where: { user_id: req.user.id },
      order: [['createdAt', 'DESC']],
      limit: 50
    });
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Mark as read
router.post('/:id/read', auth, async (req, res) => {
  try {
    const n = await Notification.findByPk(req.params.id);
    if (!n || n.user_id !== req.user.id) return res.status(404).json({ error: 'Not found' });
    await n.update({ read_at: new Date() });
    res.json({ message: 'OK' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

