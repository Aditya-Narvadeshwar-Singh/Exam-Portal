const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const Result = require('../models/Result');
const Exam = require('../models/Exam');
const Question = require('../models/Question');
const Subject = require('../models/Subject');
const User = require('../models/User');
const Attempt = require('../models/Attempt');
const ExamResponse = require('../models/ExamResponse');
const CandidateProfile = require('../models/CandidateProfile');
const { getPlanDef } = require('../config/plans');
const { htmlToPdfBuffer } = require('../utils/pdf/htmlToPdf');
const { renderResultMarksheetHtml } = require('../utils/pdf/renderResultMarksheetHtml');
const { round2 } = require('../services/questionWeightageService');

// Submit exam answers and calculate score
router.post('/submit', auth, async (req, res) => {
  try {
    const { exam_id, answers, violation_count = 0 } = req.body; // answers: [{question_id, selected_option}]

    const exam = await Exam.findByPk(exam_id);
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    // Plan-based monthly results limit (Testportal-style)
    const planDef = getPlanDef(req.user.plan);
    if (planDef.monthlyResultsLimit != null) {
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);

      const usedThisMonth = await Result.count({
        where: {
          user_id: req.user.id,
          createdAt: {
            [require('sequelize').Op.gte]: startOfMonth,
            [require('sequelize').Op.lt]: endOfMonth
          }
        }
      });

      if (usedThisMonth >= planDef.monthlyResultsLimit) {
        return res.status(402).json({
          error: 'Monthly results limit reached for your plan',
          plan: planDef.code,
          limit: planDef.monthlyResultsLimit,
          used: usedThisMonth
        });
      }
    }

    // Get correct answers from database
    const questionIds = answers.map(a => a.question_id);
    const questions = await Question.findAll({
      where: { id: questionIds },
      attributes: ['id', 'answer']
    });

    // Calculate score
    let correctCount = 0;
    const answerMap = {};
    questions.forEach(q => {
      answerMap[q.id] = q.answer;
    });

    answers.forEach(answer => {
      if (answerMap[answer.question_id] === answer.selected_option) {
        correctCount++;
      }
    });

    const marksPerQuestion = exam.total_marks / (exam.easy_count + exam.medium_count + exam.hard_count);
    const score = Math.round(correctCount * marksPerQuestion);
    const status = score >= exam.passing_marks ? 'Pass' : 'Fail';

    // Create result
    const result = await Result.create({
      user_id: req.user.id,
      exam_id,
      score,
      total_marks: exam.total_marks,
      status,
      answers,
      violation_count: violation_count || 0,
      tab_switches: 0,
      submitted_at: new Date()
    });

    res.json({
      message: 'Exam submitted successfully',
      result: {
        id: result.id,
        score,
        total_marks: exam.total_marks,
        status,
        correct_answers: correctCount,
        total_questions: answers.length
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all results (Admin only)
router.get('/all', auth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const results = await Result.findAll({
      include: [
        {
          model: Exam,
          as: 'exam',
          include: [{
            model: Subject,
            as: 'subject',
            attributes: ['id', 'name', 'code']
          }]
        }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Student: my results
router.get('/my', auth, async (req, res) => {
  try {
    const results = await Result.findAll({
      where: { user_id: req.user.id, is_result_declared: true },
      include: [
        {
          model: Exam,
          as: 'exam',
          include: [{
            model: Subject,
            as: 'subject',
            attributes: ['id', 'name', 'code']
          }]
        }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Increment tab-switch count on a result (owner only)
router.patch('/:id/increment-tab-switch', auth, async (req, res) => {
  try {
    const result = await Result.findByPk(req.params.id);
    if (!result || result.user_id !== req.user.id) {
      return res.status(404).json({ error: 'Result not found' });
    }
    await result.increment('tab_switches');
    await result.reload();
    res.json({ tab_switches: result.tab_switches });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Student/Admin: download marksheet PDF for a given result
router.get('/:resultId/marksheet', auth, async (req, res) => {
  try {
    const resultId = parseInt(req.params.resultId, 10);
    if (!Number.isFinite(resultId) || resultId < 1) {
      return res.status(400).json({ error: 'Invalid result id' });
    }

    const result = await Result.findByPk(resultId, {
      include: [
        { model: Exam, as: 'exam' },
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email']
        }
      ]
    });

    if (!result) return res.status(404).json({ error: 'Result not found' });
    if (req.user.role !== 'Admin' && result.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Not allowed to download marksheet for this result' });
    }

    const attempt = await Attempt.findOne({
      where: { result_id: result.id },
      attributes: ['id']
    });
    if (!attempt) return res.status(404).json({ error: 'Attempt not found for this result' });

    const examResponses = await ExamResponse.findAll({
      where: { attempt_id: attempt.id },
      include: [
        {
          model: Question,
          as: 'question',
          attributes: ['id', 'text', 'marks', 'question_type']
        }
      ],
      order: [['question_id', 'ASC']]
    });

    const profile = await CandidateProfile.findOne({
      where: { user_id: result.user_id },
      attributes: ['roll_10th', 'roll_12th']
    });

    const normalizedRows = examResponses.map((r) => {
      const row = r.toJSON ? r.toJSON() : r;
      const isExact = row.evaluation_method === 'exact_match';
      const maxMarks = Number(row.max_marks ?? row.question?.marks ?? 1);

      let obtained = 0;
      if (isExact) {
        obtained = Number(row.system_score ?? row.final_score ?? 0) > 0 ? maxMarks : 0;
      } else {
        const raw = Number(row.final_score ?? row.admin_overridden_score ?? row.ai_suggested_score ?? 0);
        obtained = Number.isFinite(raw) ? round2(Math.max(0, Math.min(maxMarks, raw))) : 0;
      }

      return {
        ...row,
        normalized_max_marks: maxMarks,
        normalized_obtained_marks: obtained
      };
    });

    const recomputedObtained = normalizedRows.reduce(
      (sum, r) => sum + Number(r.normalized_obtained_marks || 0),
      0
    );
    const recomputedMax = normalizedRows.reduce(
      (sum, r) => sum + Number(r.normalized_max_marks || 0),
      0
    );
    const strictExamMax = Number(result.exam?.total_marks);
    const finalMaxMarks = Number.isFinite(strictExamMax) && strictExamMax > 0 ? strictExamMax : recomputedMax;

    // Keep Result table consistent with the marksheet source-of-truth.
    const finalObtained = round2(recomputedObtained);
    const finalStatus = finalObtained >= Number(result.exam?.passing_marks ?? 0) ? 'Pass' : 'Fail';
    if (Number(result.score) !== finalObtained || result.status !== finalStatus || Number(result.total_marks) !== finalMaxMarks) {
      await result.update({
        score: finalObtained,
        total_marks: finalMaxMarks,
        status: finalStatus
      });
    }

    const html = renderResultMarksheetHtml({
      result: {
        ...(result.toJSON ? result.toJSON() : result),
        score: finalObtained,
        total_marks: finalMaxMarks,
        status: finalStatus
      },
      exam: result.exam ? (result.exam.toJSON ? result.exam.toJSON() : result.exam) : null,
      user: result.user ? (result.user.toJSON ? result.user.toJSON() : result.user) : null,
      candidateProfile: profile ? (profile.toJSON ? profile.toJSON() : profile) : null,
      examResponses: normalizedRows,
      declarationDate: result.declared_at || new Date(),
      summary: {
        obtained: finalObtained,
        max: finalMaxMarks
      }
    });

    const pdfBuffer = await htmlToPdfBuffer(html, { title: `Marksheet-${result.id}` });
    const filename = `Result-${result.id}-Marksheet.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    return res.end(pdfBuffer);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

module.exports = router;
