const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const ExamRegistration = require('../models/ExamRegistration');
const Exam = require('../models/Exam');
const Subject = require('../models/Subject');
const User = require('../models/User');
const Notification = require('../models/Notification');
const ExamApplication = require('../models/ExamApplication');
const { htmlToPdfBuffer } = require('../utils/pdf/htmlToPdf');
const { renderHallTicketHtml } = require('../utils/pdf/renderHallTicketHtml');

// Student: register for an exam
router.post('/:examId', auth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId);
    if (!examId) return res.status(400).json({ error: 'Invalid exam id' });

    const [reg] = await ExamRegistration.findOrCreate({
      where: { user_id: req.user.id, exam_id: examId },
      defaults: { user_id: req.user.id, exam_id: examId, status: 'Pending' }
    });
    res.status(201).json(reg);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Student: my registrations
router.get('/my', auth, async (req, res) => {
  try {
    const regs = await ExamRegistration.findAll({
      where: { user_id: req.user.id },
      include: [{
        model: Exam,
        as: 'exam',
        include: [{ model: Subject, as: 'subject', attributes: ['id', 'name', 'code'] }]
      }],
      order: [['createdAt', 'DESC']]
    });
    res.json(regs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Student: withdraw pending/rejected application.
router.delete('/:registrationId/withdraw', auth, async (req, res) => {
  try {
    const registrationId = parseInt(req.params.registrationId, 10);
    if (!Number.isFinite(registrationId) || registrationId < 1) {
      return res.status(400).json({ error: 'Invalid registration id' });
    }

    const reg = await ExamRegistration.findOne({
      where: { id: registrationId, user_id: req.user.id }
    });
    if (!reg) return res.status(404).json({ error: 'Registration not found' });

    const exam = await Exam.findByPk(reg.exam_id);
    if (exam && exam.withdrawal_last_date) {
      const last = new Date(exam.withdrawal_last_date).getTime();
      if (!Number.isNaN(last) && Date.now() > last) {
        return res.status(403).json({ error: 'Withdrawal deadline has passed for this exam.' });
      }
    }

    const status = String(reg.status || '').toLowerCase();
    if (!['pending', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Only pending or rejected applications can be withdrawn.' });
    }

    const ExamApplication = require('../models/ExamApplication');

    await ExamApplication.destroy({
      where: { user_id: req.user.id, exam_id: reg.exam_id }
    });
    await reg.destroy();

    return res.json({ message: 'Application withdrawn successfully.' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Student/Admin: hall ticket download (approved only).
router.get('/:registrationId/hall-ticket', auth, async (req, res) => {
  try {
    const registrationId = parseInt(req.params.registrationId, 10);
    if (!Number.isFinite(registrationId) || registrationId < 1) {
      return res.status(400).json({ error: 'Invalid registration id' });
    }

    const reg = await ExamRegistration.findByPk(registrationId, {
      include: [{ model: Exam, as: 'exam', attributes: ['id', 'title', 'start_time', 'duration', 'admit_card_release_date'] }]
    });
    if (!reg) return res.status(404).json({ error: 'Registration not found' });

    const isAdmin = req.user?.role === 'Admin';
    if (!isAdmin && reg.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Not allowed to download this hall ticket' });
    }
    if (String(reg.status || '').toLowerCase() !== 'approved') {
      return res.status(403).json({ error: 'Admit card is available only after approval.' });
    }
    const releaseRaw = reg.exam?.admit_card_release_date;
    if (releaseRaw) {
      const rel = new Date(releaseRaw).getTime();
      if (!Number.isNaN(rel) && Date.now() < rel) {
        return res.status(403).json({ error: 'Admit card has not been released yet for this exam.' });
      }
    }

    const app = await ExamApplication.findOne({
      where: { user_id: reg.user_id, exam_id: reg.exam_id, is_submitted: true },
      order: [['updatedAt', 'DESC']]
    });
    if (!app) return res.status(404).json({ error: 'Application not found for hall ticket generation.' });

    const html = await renderHallTicketHtml({
      registration: reg.toJSON ? reg.toJSON() : reg,
      application: app.toJSON ? app.toJSON() : app,
      exam: reg.exam?.toJSON ? reg.exam.toJSON() : reg.exam
    });
    const pdfBuffer = await htmlToPdfBuffer(html, {
      title: `HallTicket-${reg.application_id || reg.id}`
    });

    const safeBase = String(reg.application_id || `REG-${reg.id}`).replace(/[^a-zA-Z0-9._-]+/g, '-');
    const filename = `${safeBase}-Hall-Ticket.pdf`;

    res.status(200);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    return res.end(pdfBuffer);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Admin: list all registrations
router.get('/all', auth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin only' });
    const regs = await ExamRegistration.findAll({
      include: [
        { model: User, as: 'user', attributes: ['id', 'name', 'email'] },
        { model: Exam, as: 'exam', include: [{ model: Subject, as: 'subject', attributes: ['id', 'name', 'code'] }] }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json(regs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Admin: approve/reject
router.post('/:registrationId/status', auth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin only' });
    const { status } = req.body;
    if (!status) return res.status(400).json({ error: 'status is required' });

    const reg = await ExamRegistration.findByPk(req.params.registrationId);
    if (!reg) return res.status(404).json({ error: 'Registration not found' });

    await reg.update({ status });

    // Notify student
    await Notification.create({
      user_id: reg.user_id,
      type: 'registration_status',
      title: 'Exam registration updated',
      message: `Your registration has been ${status}.`,
      meta: { registration_id: reg.id, exam_id: reg.exam_id, status }
    });

    res.json(reg);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

