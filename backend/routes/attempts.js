const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const Attempt = require('../models/Attempt');
const AttemptAnswer = require('../models/AttemptAnswer');
const ExamResponse = require('../models/ExamResponse');
const Exam = require('../models/Exam');
const Question = require('../models/Question');
const Result = require('../models/Result');
const Subject = require('../models/Subject');
const { fetchQuestionsForExam } = require('../controllers/examController');
const { syncStudentResponsesFromAnswers } = require('../utils/syncStudentResponses');
const { evaluateQuestion } = require('../services/ResultEvaluator');
const { calculateQuestionWeights, round2 } = require('../services/questionWeightageService');

function normalizeAnswerKey(v) {
  const normalized = String(v ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^ABCD]/g, '');
  return ['A', 'B', 'C', 'D'].includes(normalized) ? normalized : null;
}

function isSubjectiveType(questionType) {
  return String(questionType || '').trim().toLowerCase() === 'subjective';
}

// Start attempt: create Attempt + return exam questions (same selection logic as exams/:id/questions)
router.post('/start', auth, async (req, res) => {
  try {
    const { exam_id } = req.body;
    const exam = await Exam.findByPk(exam_id, { include: [{ model: Subject, as: 'subject' }] });
    if (!exam) return res.status(404).json({ error: 'Exam not found' });
    const existingAttempt = await Attempt.findOne({
      where: {
        user_id: req.user.id,
        exam_id: exam.id
      }
    });
    if (existingAttempt) {
      return res.status(400).json({ error: 'You have already attempted this exam.' });
    }
    if (exam.start_time && new Date() < new Date(exam.start_time)) {
      return res.status(403).json({ error: 'Exam has not started yet. Please wait until the scheduled start time.' });
    }

    const questionsWithoutAnswers = await fetchQuestionsForExam(exam);
    const questionIds = questionsWithoutAnswers.map((q) => q.id);
    let weighted;
    try {
      weighted = await calculateQuestionWeights(exam.id, {
        questionIds,
        persist: true,
        mcq_weight: exam.mcq_weight,
        subjective_weight: exam.subjective_weight
      });
    } catch (err) {
      if (err?.code === 'MCQ_WEIGHT_EXCEEDS_TOTAL') {
        return res.status(400).json({ error: err.message });
      }
      throw err;
    }
    const markByQuestionId = new Map(weighted.rows.map((row) => [row.question_id, row.max_marks]));
    const questionsWithWeights = questionsWithoutAnswers.map((q) => ({
      ...q,
      marks: Number(markByQuestionId.get(q.id) ?? q.marks ?? 0)
    }));

    const attempt = await Attempt.create({
      user_id: req.user.id,
      exam_id: exam.id,
      started_at: new Date(),
      question_ids: questionsWithWeights.map(q => q.id),
      answers: {}
    });

    res.status(201).json({
      attempt,
      exam: {
        id: exam.id,
        title: exam.title,
        total_marks: exam.total_marks,
        duration: exam.duration,
        passing_marks: exam.passing_marks,
        subject: exam.subject
      },
      questions: questionsWithWeights
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Save answers (autosave)
router.post('/:attemptId/answer', auth, async (req, res) => {
  try {
    const attempt = await Attempt.findByPk(req.params.attemptId);
    if (!attempt || attempt.user_id !== req.user.id) return res.status(404).json({ error: 'Attempt not found' });
    if (attempt.status !== 'InProgress') return res.status(400).json({ error: 'Attempt already submitted' });

    const { answers } = req.body; // object map
    const merged = answers || attempt.answers || {};
    await attempt.update({ answers: merged });
    await syncStudentResponsesFromAnswers(attempt.id, merged);
    res.json({ message: 'Saved', attempt });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Submit attempt: compute score + create Result + AttemptAnswer rows
router.post('/:attemptId/submit', auth, async (req, res) => {
  try {
    const attempt = await Attempt.findByPk(req.params.attemptId);
    if (!attempt || attempt.user_id !== req.user.id) return res.status(404).json({ error: 'Attempt not found' });
    if (attempt.status !== 'InProgress') return res.status(400).json({ error: 'Attempt already submitted' });

    const { violation_count = 0 } = req.body;
    const exam = await Exam.findByPk(attempt.exam_id);
    if (!exam) return res.status(404).json({ error: 'Exam not found' });

    const answersObj = attempt.answers || {};
    const questionIds = (attempt.question_ids || Object.keys(answersObj)).map((id) => parseInt(id, 10));
    await syncStudentResponsesFromAnswers(attempt.id, answersObj);

    const questions = await Question.findAll({
      where: { id: questionIds },
      attributes: ['id', 'answer', 'correct_answer', 'question_type', 'marks', 'text']
    });

    const qById = {};
    for (const q of questions) qById[q.id] = q;
    let weighted;
    try {
      weighted = await calculateQuestionWeights(exam.id, {
        questionIds,
        persist: true,
        mcq_weight: exam.mcq_weight,
        subjective_weight: exam.subjective_weight
      });
    } catch (err) {
      if (err?.code === 'MCQ_WEIGHT_EXCEEDS_TOTAL') {
        return res.status(400).json({ error: err.message });
      }
      throw err;
    }
    const maxMarksByQuestionId = new Map(weighted.rows.map((row) => [row.question_id, Number(row.max_marks || 0)]));

    const attemptAnswers = [];
    const resultAnswerRows = []; // legacy summary for MCQs only
    const examResponseRows = [];
    let exactScoreSum = 0;
    let exactCorrectCount = 0;
    let mcqCount = 0;

    for (const qid of questionIds) {
      const q = qById[qid];
      if (!q) continue;
      const qType = q.question_type || 'MCQ';
      const selected = answersObj[qid] ?? answersObj[String(qid)] ?? null;

      if (isSubjectiveType(qType)) {
        // AI-evaluated response with contextual scoring.
        const maxMarks = Number(maxMarksByQuestionId.get(qid) ?? q.marks ?? 1);
        const evalRes = await evaluateQuestion({
          question: q,
          studentAnswer: selected,
          maxMarksOverride: maxMarks
        });
        const text = selected == null ? '' : String(selected);

        examResponseRows.push({
          attempt_id: attempt.id,
          exam_id: exam.id,
          user_id: req.user.id,
          question_id: qid,
          student_answer: text,
          evaluation_method: evalRes.evaluation_method,
          max_marks: maxMarks,
          system_score: evalRes.system_score,
          ai_suggested_score: evalRes.ai_suggested_score,
          ai_suggested_feedback: evalRes.ai_suggested_feedback,
          admin_verified: false,
          admin_verified_by: null,
          admin_overridden_score: null,
          final_score: null
        });

        continue;
      }

      mcqCount += 1;

      const studentKey = normalizeAnswerKey(selected);
      const maxMarks = Number(maxMarksByQuestionId.get(qid) ?? q.marks ?? 1);
      const evalRes = await evaluateQuestion({
        question: q,
        studentAnswer: selected,
        maxMarksOverride: maxMarks
      });

      if (evalRes.evaluation_method === 'exact_match') {
        const systemScore = evalRes.system_score || 0;
        exactScoreSum += systemScore;
        if (systemScore > 0) exactCorrectCount += 1;

        examResponseRows.push({
          attempt_id: attempt.id,
          exam_id: exam.id,
          user_id: req.user.id,
          question_id: qid,
          student_answer: studentKey,
          evaluation_method: 'exact_match',
          max_marks: maxMarks,
          system_score: systemScore,
          ai_suggested_score: null,
          ai_suggested_feedback: null,
          admin_verified: true,
          admin_verified_by: req.user.id,
          admin_overridden_score: null,
          final_score: systemScore
        });

        attemptAnswers.push({
          attempt_id: attempt.id,
          question_id: qid,
          selected_option: studentKey,
          is_correct: Math.abs(systemScore - maxMarks) < 0.0001
        });

        resultAnswerRows.push({ question_id: qid, selected_option: studentKey });
      } else {
        // AI evaluated objective question (e.g., missing correct_answer)
        examResponseRows.push({
          attempt_id: attempt.id,
          exam_id: exam.id,
          user_id: req.user.id,
          question_id: qid,
          student_answer: studentKey ?? (selected == null ? '' : String(selected)),
          evaluation_method: 'ai_evaluated',
          max_marks: maxMarks,
          system_score: null,
          ai_suggested_score: evalRes.ai_suggested_score,
          ai_suggested_feedback: evalRes.ai_suggested_feedback,
          admin_verified: false,
          admin_verified_by: null,
          admin_overridden_score: null,
          final_score: null
        });

        attemptAnswers.push({
          attempt_id: attempt.id,
          question_id: qid,
          selected_option: studentKey,
          is_correct: false
        });

        resultAnswerRows.push({ question_id: qid, selected_option: studentKey });
      }
    }

    // Provisional score: exact matches only. Students will see final score after admin declares.
    const score = round2(exactScoreSum);
    const status = score >= exam.passing_marks ? 'Pass' : 'Fail';

    const result = await Result.create({
      user_id: req.user.id,
      exam_id: exam.id,
      score,
      total_marks: exam.total_marks,
      status,
      answers: resultAnswerRows,
      violation_count: violation_count || 0,
      tab_switches: attempt.tab_switches || 0,
      submitted_at: new Date(),
      is_result_declared: false
    });

    if (attemptAnswers.length > 0) {
      await AttemptAnswer.bulkCreate(attemptAnswers);
    }
    if (examResponseRows.length > 0) {
      await ExamResponse.bulkCreate(examResponseRows);
    }

    const now = new Date();
    const startedAt = attempt.started_at ? new Date(attempt.started_at) : now;
    const timeTakenSec = Math.max(0, Math.floor((now - startedAt) / 1000));

    await attempt.update({
      status: 'Submitted',
      submitted_at: now,
      time_taken_sec: timeTakenSec,
      violation_count: violation_count || 0,
      result_id: result.id
    });

    res.json({
      message: 'Attempt submitted successfully',
      result: {
        id: result.id,
        score,
        total_marks: exam.total_marks,
        status,
        correct_answers: exactCorrectCount,
        total_questions: questionIds.length,
        mcq_questions: mcqCount
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Increment tab-switch count (during exam; persists until submit)
router.patch('/:attemptId/increment-tab-switch', auth, async (req, res) => {
  try {
    const attempt = await Attempt.findByPk(req.params.attemptId);
    if (!attempt || attempt.user_id !== req.user.id) {
      return res.status(404).json({ error: 'Attempt not found' });
    }
    if (attempt.status !== 'InProgress') {
      return res.status(400).json({ error: 'Attempt is not active' });
    }
    await attempt.increment('tab_switches');
    await attempt.reload();
    res.json({ tab_switches: attempt.tab_switches });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

