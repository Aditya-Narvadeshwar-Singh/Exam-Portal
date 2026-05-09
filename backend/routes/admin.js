const express = require('express');
const { Op } = require('sequelize');
const { adminAuth } = require('../middleware/auth');
const User = require('../models/User');
const Exam = require('../models/Exam');
const Attempt = require('../models/Attempt');
const ExamResponse = require('../models/ExamResponse');
const ExamRegistration = require('../models/ExamRegistration');
const ExamApplication = require('../models/ExamApplication');
const Notification = require('../models/Notification');
const Question = require('../models/Question');
const Result = require('../models/Result');
const { assertRegistrationEligibility } = require('../utils/examEligibility');
const { sendApplicationStatusEmail, sendExamReminderEmail, sendResultDeclaredEmail } = require('../utils/emailService');
const { round2 } = require('../services/questionWeightageService');

const router = express.Router();

function normalizeAnswerForGrouping(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^a-z0-9 ]/g, '')
    .trim();
}

function isLowConfidenceResponse(row) {
  const marks = Number(row?.question?.marks || 0);
  const aiScore = Number(row?.ai_suggested_score || 0);

  // Heuristic exceptions for manual review:
  // - Very low AI score (0 or 1)
  // - Very high score on a complex question (large marks)
  if (aiScore <= 1) return true;
  if (marks >= 5 && aiScore >= Math.max(4, marks - 1)) return true;
  return false;
}

// PUT /api/admin/applications/update-status
// Body: { registrationId?, applicationId?, status, rejection_reason? }
// - status accepted: 'approved' | 'rejected' | 'pending'
// - If rejected: rejection_reason is required (non-empty)
// - If approved: clears rejection_reason
router.put('/applications/update-status', adminAuth, async (req, res) => {
  try {
    const registrationIdRaw = req.body?.registrationId;
    const applicationIdRaw = req.body?.applicationId;
    const statusRaw = String(req.body?.status || '').trim().toLowerCase();
    const rejectionReasonRaw = req.body?.rejection_reason;

    if (!registrationIdRaw && !applicationIdRaw) {
      return res.status(400).json({ error: 'registrationId or applicationId is required' });
    }
    if (!statusRaw) {
      return res.status(400).json({ error: 'status is required' });
    }

    const allowed = new Set(['pending', 'approved', 'rejected']);
    if (!allowed.has(statusRaw)) {
      return res.status(400).json({ error: "Invalid status. Use 'pending', 'approved', or 'rejected'." });
    }

    const registrationIdNum = parseInt(registrationIdRaw, 10);
    const applicationId = applicationIdRaw != null ? String(applicationIdRaw).trim() : '';
    const applicationIdNum = parseInt(applicationId, 10);

    let reg = null;
    if (Number.isFinite(registrationIdNum)) {
      reg = await ExamRegistration.findByPk(registrationIdNum);
    }
    if (!reg && applicationId) {
      reg = await ExamRegistration.findOne({ where: { application_id: applicationId } });
    }
    if (!reg && Number.isFinite(applicationIdNum)) {
      reg = await ExamRegistration.findByPk(applicationIdNum);
    }
    if (!reg) {
      return res.status(404).json({ error: 'Registration not found for given identifier' });
    }
    reg = await ExamRegistration.findByPk(reg.id, {
      include: [
        { model: User, as: 'user', attributes: ['id', 'name', 'email'] },
        { model: Exam, as: 'exam', attributes: ['id', 'title', 'start_time', 'duration'] }
      ]
    });

    const mappedStatus =
      statusRaw === 'approved' ? 'Approved' : statusRaw === 'rejected' ? 'Rejected' : 'Pending';

    const updates = { status: mappedStatus };
    if (statusRaw === 'rejected') {
      const reason = String(rejectionReasonRaw || '').trim();
      if (!reason) {
        return res.status(400).json({ error: 'rejection_reason is required when rejecting' });
      }
      updates.rejection_reason = reason;
    } else if (statusRaw === 'approved') {
      updates.rejection_reason = null;
    }

    await reg.update(updates);

    // Notify student
    await Notification.create({
      user_id: reg.user_id,
      type: 'application_status',
      title: 'Application status updated',
      message:
        mappedStatus === 'Rejected'
          ? `Your application has been rejected.`
          : mappedStatus === 'Approved'
            ? `Your application has been approved.`
            : `Your application status is pending review.`,
      meta: {
        registration_id: reg.id,
        exam_id: reg.exam_id,
        portal_application_id: reg.application_id,
        status: reg.status,
        rejection_reason: reg.rejection_reason || null
      }
    });

    try {
      if (mappedStatus === 'Approved' || mappedStatus === 'Rejected') {
        await sendApplicationStatusEmail({
          to: reg.user?.email,
          studentName: reg.user?.name,
          examTitle: reg.exam?.title || 'Exam',
          status: mappedStatus,
          rejectionReason: reg.rejection_reason || null
        });
      }
    } catch (emailError) {
      console.error('Failed to send application status email:', emailError);
    }

    return res.json({
      id: reg.id,
      exam_id: reg.exam_id,
      user_id: reg.user_id,
      application_id: reg.application_id,
      status: reg.status,
      rejection_reason: reg.rejection_reason || null
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

router.post('/exams/:examId/send-reminders', adminAuth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!Number.isFinite(examId) || examId < 1) {
      return res.status(400).json({ error: 'Invalid exam id' });
    }

    const exam = await Exam.findByPk(examId, {
      attributes: ['id', 'title', 'start_time', 'duration']
    });
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }
    if (!exam.start_time) {
      return res.status(400).json({ error: 'Exam start time is not configured.' });
    }

    const now = Date.now();
    const examTime = new Date(exam.start_time).getTime();
    const diffMs = examTime - now;
    if (diffMs <= 0) {
      return res.status(400).json({ error: 'Exam has already started or completed.' });
    }
    if (diffMs > 24 * 60 * 60 * 1000) {
      return res.status(400).json({ error: 'Reminder emails can only be sent within 24 hours of the exam start time.' });
    }

    const approvedRegs = await ExamRegistration.findAll({
      where: { exam_id: examId, status: 'Approved' },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
    });

    let sentCount = 0;
    for (const reg of approvedRegs) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const result = await sendExamReminderEmail({
          to: reg.user?.email,
          studentName: reg.user?.name,
          examTitle: exam.title,
          examStart: exam.start_time,
          applicationId: reg.application_id
        });
        if (!result?.skipped) sentCount += 1;
      } catch (emailError) {
        console.error(`Failed to send reminder email for registration ${reg.id}:`, emailError);
      }
    }

    return res.json({
      exam: { id: exam.id, title: exam.title, start_time: exam.start_time },
      eligible_recipients: approvedRegs.length,
      emails_sent: sentCount
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// Admin dashboard stats
router.get('/dashboard-stats', adminAuth, async (req, res) => {
  try {
    const totalRegistered = await User.count({ where: { role: 'Student' } });
    const totalExams = await Exam.count();
    const totalAppeared = await Attempt.count({ distinct: true, col: 'user_id' });

    const regs = await ExamRegistration.findAll({
      attributes: ['user_id', 'exam_id']
    });

    const pairs = regs.map((r) => ({
      user_id: r.user_id,
      exam_id: r.exam_id
    }));

    const apps = await ExamApplication.findAll({
      where: { is_submitted: true },
      attributes: ['user_id', 'exam_id', 'dob', 'marks_10th', 'marks_12th']
    });
    const appMap = new Map(apps.map((a) => [`${a.user_id}:${a.exam_id}`, a]));

    const examIds = [...new Set(pairs.map((p) => p.exam_id))];
    const exams = await Exam.findAll({
      where: { id: examIds },
      attributes: ['id', 'minAge', 'maxAge', 'require10th', 'require12th']
    });
    const examMap = new Map(exams.map((e) => [e.id, e]));

    const eligibleUsers = new Set();
    for (const p of pairs) {
      const exam = examMap.get(p.exam_id);
      if (!exam) continue;
      const app = appMap.get(`${p.user_id}:${p.exam_id}`);
      if (!app) continue;
      const { ok } = assertRegistrationEligibility(exam, app);
      if (ok) eligibleUsers.add(p.user_id);
    }

    res.json({
      totalRegistered,
      totalEligible: eligibleUsers.size,
      totalAppeared,
      totalExams
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Per-exam analytics (registrations, eligibility, appeared with started_at)
router.get('/exam-stats/:examId', adminAuth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!Number.isFinite(examId) || examId < 1) {
      return res.status(400).json({ error: 'Invalid exam id' });
    }

    const exam = await Exam.findByPk(examId);
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    const totalRegistered = await ExamRegistration.count({ where: { exam_id: examId } });

    const regs = await ExamRegistration.findAll({
      where: { exam_id: examId },
      attributes: ['user_id']
    });
    const userIds = regs.map((r) => r.user_id);

    const apps =
      userIds.length > 0
        ? await ExamApplication.findAll({
            where: { exam_id: examId, user_id: userIds, is_submitted: true },
            attributes: ['user_id', 'dob', 'marks_10th', 'marks_12th']
          })
        : [];
    const appMap = new Map(apps.map((a) => [a.user_id, a]));

    let totalEligible = 0;
    for (const uid of userIds) {
      const app = appMap.get(uid);
      if (!app) continue;
      const { ok } = assertRegistrationEligibility(exam, app);
      if (ok) totalEligible += 1;
    }

    const totalAppeared = await Attempt.count({
      where: {
        exam_id: examId,
        started_at: { [Op.ne]: null }
      },
      distinct: true,
      col: 'user_id'
    });

    res.json({
      exam: { id: exam.id, title: exam.title },
      totalRegistered,
      totalEligible,
      totalAppeared
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ---------------------------
// Result Audit + Declaration
// ---------------------------

// GET /api/admin/result-audit/:examId
// Returns only AI-evaluated responses for admin review.
router.get('/result-audit/:examId', adminAuth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!Number.isFinite(examId) || examId < 1) return res.status(400).json({ error: 'Invalid exam id' });
    const riskOnly = String(req.query?.riskOnly || '').toLowerCase() === 'true';

    const rawRows = await ExamResponse.findAll({
      where: { exam_id: examId, evaluation_method: 'ai_evaluated' },
      include: [
        {
          model: Attempt,
          as: 'attempt',
          attributes: ['id', 'user_id'],
          include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
        },
        {
          model: Question,
          as: 'question',
          attributes: ['id', 'text', 'question_type', 'marks']
        }
      ],
      order: [['createdAt', 'ASC']]
    });

    // Build similarity groups: same question + near-identical normalized answer.
    const groupMap = new Map();
    const enrichedRows = rawRows.map((row) => {
      const json = row.toJSON ? row.toJSON() : row;
      const normalized = normalizeAnswerForGrouping(json.student_answer);
      const groupKey =
        normalized.length >= 10
          ? `${json.question_id}::${normalized}`
          : null;

      if (groupKey) {
        if (!groupMap.has(groupKey)) {
          groupMap.set(groupKey, {
            groupKey,
            question_id: json.question_id,
            question_text: json.question?.text || '',
            normalized_answer: normalized,
            response_ids: []
          });
        }
        groupMap.get(groupKey).response_ids.push(json.id);
      }

      return {
        ...json,
        is_low_confidence: isLowConfidenceResponse(json),
        similarity_group_key: groupKey
      };
    });

    const filteredRows = riskOnly
      ? enrichedRows.filter((r) => r.is_low_confidence)
      : enrichedRows;

    const groups = [...groupMap.values()]
      .filter((g) => g.response_ids.length >= 2)
      .map((g) => ({
        ...g,
        size: g.response_ids.length
      }))
      .sort((a, b) => b.size - a.size);

    res.json({ rows: filteredRows, groups });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/admin/result-audit/:examId/responses/:responseId
// Body: { action: 'verify' | 'override', score?: number }
router.put('/result-audit/:examId/responses/:responseId', adminAuth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    const responseId = parseInt(req.params.responseId, 10);
    if (!Number.isFinite(examId) || examId < 1) return res.status(400).json({ error: 'Invalid exam id' });
    if (!Number.isFinite(responseId) || responseId < 1) return res.status(400).json({ error: 'Invalid response id' });

    const action = String(req.body?.action || '').trim().toLowerCase();
    const scoreRaw = req.body?.score;
    const scoreNum = scoreRaw == null ? null : Number(scoreRaw);

    if (!['verify', 'override'].includes(action)) {
      return res.status(400).json({ error: "Invalid action. Use 'verify' or 'override'." });
    }
    if (action === 'override' && !Number.isFinite(scoreNum)) {
      return res.status(400).json({ error: 'score must be a valid number for override.' });
    }

    const row = await ExamResponse.findByPk(responseId);
    if (!row || row.exam_id !== examId) return res.status(404).json({ error: 'Response not found' });

    if (row.evaluation_method !== 'ai_evaluated') {
      return res.status(400).json({ error: 'Only AI-evaluated responses can be verified/overridden.' });
    }

    if (action === 'verify') {
      const maxMarks = Number(row.max_marks || 0);
      const aiScore = Number(row.ai_suggested_score || 0);
      await row.update({
        admin_verified: true,
        admin_verified_by: req.user.id,
        admin_overridden_score: null,
        final_score: round2(Math.max(0, Math.min(maxMarks, aiScore)))
      });
    } else {
      const maxMarks = Number(row.max_marks || 0);
      const bounded = Number.isFinite(scoreNum) ? Math.max(0, Math.min(maxMarks, scoreNum)) : 0;
      await row.update({
        admin_verified: true,
        admin_verified_by: req.user.id,
        admin_overridden_score: round2(bounded),
        final_score: round2(bounded)
      });
    }

    res.json(row);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/result-audit/:examId/bulk-verify-all
// Marks all currently unverified AI rows as verified (accept AI score).
router.post('/result-audit/:examId/bulk-verify-all', adminAuth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!Number.isFinite(examId) || examId < 1) {
      return res.status(400).json({ error: 'Invalid exam id' });
    }

    const [updatedCount] = await ExamResponse.update(
      {
        admin_verified: true,
        admin_verified_by: req.user.id,
        admin_overridden_score: null,
        final_score: require('sequelize').literal('ROUND(GREATEST(0, LEAST(max_marks, COALESCE(ai_suggested_score, 0))), 2)')
      },
      {
        where: {
          exam_id: examId,
          evaluation_method: 'ai_evaluated',
          admin_verified: false
        }
      }
    );

    res.json({ updated: updatedCount || 0 });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/result-audit/:examId/bulk-action
// Body: { responseIds: number[], action: 'verify'|'override', score?: number }
router.post('/result-audit/:examId/bulk-action', adminAuth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!Number.isFinite(examId) || examId < 1) {
      return res.status(400).json({ error: 'Invalid exam id' });
    }

    const action = String(req.body?.action || '').trim().toLowerCase();
    const responseIds = Array.isArray(req.body?.responseIds)
      ? req.body.responseIds.map((id) => parseInt(id, 10)).filter((id) => Number.isFinite(id))
      : [];
    const score = req.body?.score == null ? null : Number(req.body.score);

    if (!['verify', 'override'].includes(action)) {
      return res.status(400).json({ error: "Invalid action. Use 'verify' or 'override'." });
    }
    if (responseIds.length === 0) {
      return res.status(400).json({ error: 'responseIds is required.' });
    }
    if (action === 'override' && !Number.isFinite(score)) {
      return res.status(400).json({ error: 'score must be a valid number for override.' });
    }

    const where = {
      exam_id: examId,
      id: responseIds,
      evaluation_method: 'ai_evaluated'
    };

    const values =
      action === 'verify'
        ? {
            admin_verified: true,
            admin_verified_by: req.user.id,
            admin_overridden_score: null,
            final_score: require('sequelize').literal('ROUND(GREATEST(0, LEAST(max_marks, COALESCE(ai_suggested_score, 0))), 2)')
          }
        : {
            admin_verified: true,
            admin_verified_by: req.user.id,
            admin_overridden_score: require('sequelize').literal(
              `ROUND(GREATEST(0, LEAST(max_marks, ${Number(score)})), 2)`
            ),
            final_score: require('sequelize').literal(
              `ROUND(GREATEST(0, LEAST(max_marks, ${Number(score)})), 2)`
            )
          };

    const [updated] = await ExamResponse.update(values, { where });
    res.json({ updated: updated || 0 });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/exams/:examId/declare-results
// Finalizes totals for all students in the exam and emails students.
router.post('/exams/:examId/declare-results', adminAuth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!Number.isFinite(examId) || examId < 1) return res.status(400).json({ error: 'Invalid exam id' });

    const exam = await Exam.findByPk(examId, { attributes: ['id', 'title', 'total_marks', 'passing_marks'] });
    if (!exam) return res.status(404).json({ error: 'Exam not found' });

    // Attempts whose Result rows exist
    const attempts = await Attempt.findAll({
      where: { exam_id: examId, status: 'Submitted', result_id: { [require('sequelize').Op.ne]: null } },
      attributes: ['id', 'user_id', 'result_id']
    });

    if (attempts.length === 0) {
      return res.status(400).json({ error: 'No submitted attempts found for this exam.' });
    }

    // Guard: ensure all AI-evaluated responses are verified.
    const allAiRows = await ExamResponse.findAll({
      where: { exam_id: examId, evaluation_method: 'ai_evaluated' },
      attributes: ['id', 'attempt_id', 'admin_verified']
    });

    const unverified = allAiRows.filter((r) => !r.admin_verified);
    if (unverified.length > 0) {
      return res.status(400).json({
        error: 'Some AI responses are not verified yet.',
        pending_count: unverified.length,
        pending_attempt_ids: [...new Set(unverified.map((r) => r.attempt_id))].slice(0, 20)
      });
    }

    const declaredAt = new Date();

    // Compute totals per attempt and update Result records.
    const userIdsNotified = new Set();
    for (const attempt of attempts) {
      const responses = await ExamResponse.findAll({
        where: { attempt_id: attempt.id },
        attributes: [
          'evaluation_method',
          'system_score',
          'ai_suggested_score',
          'max_marks',
          'admin_overridden_score',
          'final_score',
          'admin_verified'
        ]
      });

      let totalScore = 0;
      for (const r of responses) {
        const maxMarks = Number(r.max_marks || 0);
        if (r.evaluation_method === 'exact_match') {
          const exactRaw = Number(r.final_score ?? r.system_score ?? 0);
          const exactScore = Number.isFinite(exactRaw)
            ? Math.max(0, Math.min(maxMarks, exactRaw))
            : 0;
          totalScore += exactScore;
        } else {
          // AI-evaluated: either overridden score or the AI suggested score.
          const chosen = r.admin_overridden_score ?? r.final_score ?? r.ai_suggested_score ?? 0;
          const aiRaw = Number(chosen);
          const aiScore = Number.isFinite(aiRaw)
            ? Math.max(0, Math.min(maxMarks, aiRaw))
            : 0;
          totalScore += aiScore;
        }
      }

      const status = totalScore >= exam.passing_marks ? 'Pass' : 'Fail';

      await Result.update(
        {
          score: round2(totalScore),
          total_marks: exam.total_marks,
          status,
          is_result_declared: true,
          declared_at: declaredAt
        },
        { where: { id: attempt.result_id } }
      );
      // We'll notify users once per exam.
      userIdsNotified.add(attempt.user_id);
    }

    // Email notification to students (once per distinct user).
    const usersToNotify = await User.findAll({
      where: { id: [...userIdsNotified] },
      attributes: ['id', 'email', 'name']
    });

    for (const u of usersToNotify) {
      try {
        await sendResultDeclaredEmail({
          to: u.email,
          studentName: u.name,
          examTitle: exam.title
        });

        await Notification.create({
          user_id: u.id,
          type: 'result_declared',
          title: 'Result declared',
          message: `Your results for ${exam.title} are now live!`,
          meta: { exam_id: exam.id }
        });
      } catch (emailError) {
        // Don't block declaration if email fails.
        console.error('Failed to send result email to user:', u.id, emailError);
      }
    }

    res.json({ message: 'Results declared successfully', exam_id: examId, students_notified: usersToNotify.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

