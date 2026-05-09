const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const { Op } = require('sequelize');
const Result = require('../models/Result');
const Exam = require('../models/Exam');
const Subject = require('../models/Subject');
const User = require('../models/User');
const ExamResponse = require('../models/ExamResponse');

// Student analytics summary (my performance)
router.get('/me/summary', auth, async (req, res) => {
  try {
    const results = await Result.findAll({
      where: { user_id: req.user.id },
      include: [{
        model: Exam,
        as: 'exam',
        include: [{ model: Subject, as: 'subject', attributes: ['id', 'name', 'code'] }]
      }],
      order: [['createdAt', 'DESC']]
    });

    const total = results.length;
    const pass = results.filter(r => r.status === 'Pass').length;
    const avgScore = total ? Math.round(results.reduce((s, r) => s + r.score, 0) / total) : 0;

    const bySubject = {};
    for (const r of results) {
      const subj = r.exam?.subject?.name || 'Unknown';
      bySubject[subj] = bySubject[subj] || { attempts: 0, pass: 0, avgScore: 0, totalScore: 0 };
      bySubject[subj].attempts += 1;
      bySubject[subj].pass += r.status === 'Pass' ? 1 : 0;
      bySubject[subj].totalScore += r.score;
    }
    for (const subj of Object.keys(bySubject)) {
      const s = bySubject[subj];
      s.avgScore = Math.round(s.totalScore / s.attempts);
      delete s.totalScore;
    }

    res.json({ totalAttempts: total, passCount: pass, avgScore, bySubject });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Exam leaderboard: rank + percentile for current user
router.get('/exam/:examId/leaderboard', auth, async (req, res) => {
  try {
    const examId = parseInt(req.params.examId);
    if (!examId) return res.status(400).json({ error: 'Invalid exam id' });

    const results = await Result.findAll({
      where: { exam_id: examId },
      attributes: ['id', 'user_id', 'score', 'createdAt'],
      order: [['score', 'DESC'], ['createdAt', 'ASC']]
    });

    const total = results.length;
    const idx = results.findIndex(r => r.user_id === req.user.id);
    const rank = idx >= 0 ? idx + 1 : null;
    const percentile = rank ? Math.round(((total - rank) / total) * 100) : null;

    res.json({
      exam_id: examId,
      totalParticipants: total,
      myRank: rank,
      myPercentile: percentile,
      top10: results.slice(0, 10)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Admin/global: exam stats distribution
router.get('/exam/:examId/stats', auth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin only' });

    const examId = parseInt(req.params.examId);
    const results = await Result.findAll({
      where: { exam_id: examId },
      attributes: ['score', 'status']
    });
    const total = results.length;
    const pass = results.filter(r => r.status === 'Pass').length;
    const avgScore = total ? Math.round(results.reduce((s, r) => s + r.score, 0) / total) : 0;

    const buckets = { '0-20': 0, '21-40': 0, '41-60': 0, '61-80': 0, '81-100': 0 };
    for (const r of results) {
      const s = r.score;
      if (s <= 20) buckets['0-20']++;
      else if (s <= 40) buckets['21-40']++;
      else if (s <= 60) buckets['41-60']++;
      else if (s <= 80) buckets['61-80']++;
      else buckets['81-100']++;
    }

    res.json({ exam_id: examId, total, passCount: pass, avgScore, buckets });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Admin: comprehensive exam analytics (results + integrity + AI usage)
router.get('/admin/exams/:examId/analytics', auth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin only' });

    const examId = parseInt(req.params.examId, 10);
    if (!Number.isFinite(examId) || examId < 1) {
      return res.status(400).json({ error: 'Invalid exam id' });
    }

    const exam = await Exam.findByPk(examId);
    if (!exam) return res.status(404).json({ error: 'Exam not found' });

    const results = await Result.findAll({
      where: { exam_id: examId, is_result_declared: true },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }],
      order: [['score', 'DESC'], ['createdAt', 'ASC']]
    });

    const totalParticipants = results.length;
    const passCount = results.filter((r) => r.status === 'Pass').length;
    const avgScore = totalParticipants
      ? results.reduce((sum, r) => sum + Number(r.score || 0), 0) / totalParticipants
      : 0;
    const highestScore = totalParticipants ? Number(results[0].score || 0) : 0;
    const lowestScore = totalParticipants
      ? Number(results[results.length - 1].score || 0)
      : 0;

    const avgTabSwitches = totalParticipants
      ? results.reduce((sum, r) => sum + Number(r.tab_switches || 0), 0) / totalParticipants
      : 0;
    const avgViolations = totalParticipants
      ? results.reduce((sum, r) => sum + Number(r.violation_count || 0), 0) / totalParticipants
      : 0;

    const passPercentage =
      totalParticipants > 0 ? (passCount / totalParticipants) * 100 : 0;

    // Score distribution buckets based on percentage.
    const buckets = {
      '0-20': 0,
      '21-40': 0,
      '41-60': 0,
      '61-80': 0,
      '81-100': 0
    };

    for (const r of results) {
      const perc =
        exam.total_marks > 0
          ? (Number(r.score || 0) / Number(exam.total_marks)) * 100
          : 0;
      if (perc <= 20) buckets['0-20'] += 1;
      else if (perc <= 40) buckets['21-40'] += 1;
      else if (perc <= 60) buckets['41-60'] += 1;
      else if (perc <= 80) buckets['61-80'] += 1;
      else buckets['81-100'] += 1;
    }

    // AI vs system vs overridden stats from exam_responses.
    const responses = await ExamResponse.findAll({
      where: { exam_id: examId },
      attributes: [
        'evaluation_method',
        'admin_overridden_score',
        'final_score',
        'system_score',
        'ai_suggested_score'
      ]
    });

    const totalResponses = responses.length || 1; // avoid divide by zero
    const counts = {
      system: 0,
      ai: 0,
      overridden: 0
    };

    for (const r of responses) {
      if (r.evaluation_method === 'exact_match') {
        counts.system += 1;
      } else {
        counts.ai += 1;
        if (r.admin_overridden_score != null) counts.overridden += 1;
      }
    }

    const aiBreakdown = {
      systemPercent: (counts.system / totalResponses) * 100,
      aiPercent: (counts.ai / totalResponses) * 100,
      overriddenPercent: (counts.overridden / totalResponses) * 100
    };

    // Merit list (ranked).
    const meritList = results.map((r, index) => {
      const score = Number(r.score || 0);
      const percentage =
        exam.total_marks > 0
          ? (score / Number(exam.total_marks)) * 100
          : 0;
      return {
        rank: index + 1,
        user_id: r.user_id,
        name: r.user?.name || `User #${r.user_id}`,
        email: r.user?.email || null,
        score,
        percentage,
        status: r.status,
        tab_switches: Number(r.tab_switches || 0),
        violations: Number(r.violation_count || 0)
      };
    });

    res.json({
      exam: {
        id: exam.id,
        title: exam.title,
        total_marks: exam.total_marks,
        passing_marks: exam.passing_marks
      },
      summary: {
        totalParticipants,
        passCount,
        passPercentage,
        avgScore,
        highestScore,
        lowestScore,
        avgTabSwitches,
        avgViolations
      },
      distribution: buckets,
      ai: aiBreakdown,
      meritList
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

