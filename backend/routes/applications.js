const express = require('express');
const ExamApplication = require('../models/ExamApplication');
const Exam = require('../models/Exam');
const ExamRegistration = require('../models/ExamRegistration');
const { auth } = require('../middleware/auth');
const { htmlToPdfBuffer } = require('../utils/pdf/htmlToPdf');
const { renderApplicationFormHtml } = require('../utils/pdf/renderApplicationFormHtml');

const router = express.Router();

// GET /api/applications/:id/download
// Student: can download own application; Admin: can download any.
router.get('/:id/download', auth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id < 1) return res.status(400).json({ error: 'Invalid application id' });

    const app = await ExamApplication.findByPk(id, {
      include: [{ model: Exam, as: 'exam', attributes: ['id', 'title', 'start_time', 'duration'] }]
    });
    if (!app) return res.status(404).json({ error: 'Application not found' });

    const isAdmin = req.user?.role === 'Admin';
    if (!isAdmin && app.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Not allowed to download this application' });
    }

    const reg = await ExamRegistration.findOne({
      where: { user_id: app.user_id, exam_id: app.exam_id }
    });

    const portalApplicationId = reg?.application_id || null;
    const examPrefix = portalApplicationId ? String(portalApplicationId).split('-')[0] : null;

    const html = renderApplicationFormHtml({
      portalApplicationId,
      app: app.toJSON ? app.toJSON() : app,
      exam: app.exam,
      examPrefix
    });

    let pdfBuffer;
    try {
      pdfBuffer = await htmlToPdfBuffer(html, { title: portalApplicationId || app.application_number });
    } catch (pdfErr) {
      // Important: return JSON error (not a corrupt PDF) so the client doesn't show "Failed to load PDF document".
      // Also log the underlying error for server-side debugging.
      // eslint-disable-next-line no-console
      console.error('PDF generation failed', {
        applicationId: id,
        portalApplicationId,
        message: pdfErr?.message,
        stack: pdfErr?.stack
      });
      return res.status(500).json({
        error: 'PDF generation failed',
        details: pdfErr?.message || String(pdfErr)
      });
    }

    const safeBase =
      (portalApplicationId || app.application_number || 'Application')
        .toString()
        .replace(/[^a-zA-Z0-9._-]+/g, '-');
    const filename = `${safeBase}-Application-Form.pdf`;

    // Set headers only after we have a valid PDF buffer.
    res.status(200);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    return res.end(pdfBuffer);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Application PDF download failed', { message: error?.message, stack: error?.stack });
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

