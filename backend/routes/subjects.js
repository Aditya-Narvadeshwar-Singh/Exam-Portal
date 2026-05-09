const express = require('express');
const router = express.Router();
const { auth, adminAuth } = require('../middleware/auth');
const Subject = require('../models/Subject');

function makeSubjectCode(name) {
  const base = String(name || 'SUBJ')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 12) || 'SUBJ';
  return `${base}-${Date.now().toString(36)}`.slice(0, 20);
}

// Get all subjects
router.get('/', auth, async (req, res) => {
  try {
    const subjects = await Subject.findAll({
      order: [['name', 'ASC']]
    });
    res.json(subjects);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create subject (Admin only)
router.post('/', adminAuth, async (req, res) => {
  try {
    const { name, description } = req.body;
    const code = makeSubjectCode(name);
    const subject = await Subject.create({ name, code, description });
    res.status(201).json(subject);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update subject (Admin only)
router.put('/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;
    const subject = await Subject.findByPk(id);
    
    if (!subject) {
      return res.status(404).json({ error: 'Subject not found' });
    }

    await subject.update({ name, description });
    res.json(subject);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete subject (Admin only)
router.delete('/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const subject = await Subject.findByPk(id);
    
    if (!subject) {
      return res.status(404).json({ error: 'Subject not found' });
    }

    await subject.destroy();
    res.json({ message: 'Subject deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
