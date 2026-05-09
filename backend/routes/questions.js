const express = require('express');
const router = express.Router();
const multer = require('multer');
const { PDFParse } = require('pdf-parse');
const { auth, adminAuth } = require('../middleware/auth');
const Question = require('../models/Question');
const Subject = require('../models/Subject');
const { sequelize } = require('../config/database');
const { generateQuestionsFromText } = require('../services/aiService');
const { Op } = require('sequelize');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB
  }
});

const normalizeAnswer = (answer) => {
  const normalized = String(answer || '')
    .trim()
    .toUpperCase()
    .replace(/[^ABCD]/g, '');
  return ['A', 'B', 'C', 'D'].includes(normalized) ? normalized : 'A';
};

const hasValidAnswer = (answer) => {
  const normalized = String(answer || '').trim().toUpperCase();
  return ['A', 'B', 'C', 'D'].includes(normalized);
};

const normalizeDifficulty = (difficulty) => {
  const d = String(difficulty || '').trim().toLowerCase();
  if (d === 'easy') return 'Easy';
  if (d === 'hard') return 'Hard';
  return 'Medium';
};

const normalizeQuestionType = (questionType) => {
  const t = String(questionType || '').trim().toLowerCase();
  return t === 'subjective' ? 'Subjective' : 'MCQ';
};

const normalizeMarks = (marks) => {
  const parsed = parseInt(marks, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
};

// Get all questions with filters
router.get('/', auth, async (req, res) => {
  try {
    const { subject_id, difficulty, search, id: questionId, page = 1, limit = 20 } = req.query;
    const where = {};

    if (questionId !== undefined && questionId !== '' && questionId !== null) {
      const pid = parseInt(questionId, 10);
      if (Number.isFinite(pid)) where.id = pid;
    }
    if (subject_id) where.subject_id = parseInt(subject_id, 10);
    if (difficulty) where.difficulty = difficulty;
    if (search) {
      where.text = { [Op.like]: `%${search}%` };
    }

    const offset = (parseInt(page) - 1) * parseInt(limit);

    const { count, rows } = await Question.findAndCountAll({
      where,
      include: [{
        model: Subject,
        as: 'subject',
        attributes: ['id', 'name', 'code']
      }],
      limit: parseInt(limit),
      offset,
      order: [['createdAt', 'DESC']]
    });

    res.json({
      questions: rows,
      total: count,
      page: parseInt(page),
      totalPages: Math.ceil(count / parseInt(limit))
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single question (Admin only - includes answer)
router.get('/:id', adminAuth, async (req, res) => {
  try {
    const question = await Question.findByPk(req.params.id, {
      include: [{
        model: Subject,
        as: 'subject',
        attributes: ['id', 'name', 'code']
      }]
    });

    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    res.json(question);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create question (Admin only)
router.post('/', adminAuth, async (req, res) => {
  try {
    const {
      subject_id,
      text,
      op_a,
      op_b,
      op_c,
      op_d,
      answer,
      correct_answer,
      difficulty,
      tags,
      explanation,
      solution,
      source_type,
      source_url,
      attribution,
      question_type,
      marks
    } = req.body;
    const normalizedType = normalizeQuestionType(question_type);
    
    // Validate required fields
    if (!subject_id || !text) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    if (
      normalizedType === 'MCQ' &&
      (!op_a || !op_b || !op_c || !op_d || !(hasValidAnswer(correct_answer) || hasValidAnswer(answer)))
    ) {
      return res.status(400).json({ error: 'MCQ requires options A-D and a correct answer.' });
    }
    
    // Validate that subject exists
    const subject = await Subject.findByPk(parseInt(subject_id));
    if (!subject) {
      return res.status(400).json({ error: 'Subject not found' });
    }

    const textTrimmed = String(text).trim();
    const dup = await Question.findOne({
      where: {
        subject_id: parseInt(subject_id),
        text: textTrimmed
      }
    });
    if (dup) {
      return res.status(409).json({
        error: 'Duplicate question: the same question text already exists for this subject.'
      });
    }

    const solutionVal =
      solution != null && String(solution).trim() !== '' ? String(solution).trim() : null;

    const normalizedCorrect = hasValidAnswer(correct_answer)
      ? normalizeAnswer(correct_answer)
      : normalizeAnswer(answer);

    const question = await Question.create({
      subject_id: parseInt(subject_id),
      text: textTrimmed,
      op_a: normalizedType === 'Subjective' ? null : op_a,
      op_b: normalizedType === 'Subjective' ? null : op_b,
      op_c: normalizedType === 'Subjective' ? null : op_c,
      op_d: normalizedType === 'Subjective' ? null : op_d,
      // Keep legacy `answer` updated for existing exact-match logic,
      // but store the canonical key in `correct_answer` for the hybrid engine.
      answer: normalizedType === 'Subjective' ? null : normalizedCorrect,
      correct_answer: normalizedType === 'Subjective' ? null : normalizedCorrect,
      difficulty: difficulty || 'Medium',
      tags: Array.isArray(tags) ? tags : null,
      explanation: explanation || null,
      solution: solutionVal,
      source_type: source_type || 'Manual',
      source_url: source_url || null,
      attribution: attribution || null,
      question_type: normalizedType,
      marks: normalizeMarks(marks)
    });
    
    // Fetch the question with subject relationship
    const questionWithSubject = await Question.findByPk(question.id, {
      include: [{
        model: Subject,
        as: 'subject',
        attributes: ['id', 'name', 'code']
      }]
    });
    
    res.status(201).json(questionWithSubject);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update question (Admin only)
router.put('/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const question = await Question.findByPk(id);
    
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    await question.update(req.body);
    res.json(question);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete question (Admin only)
router.delete('/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const question = await Question.findByPk(id);
    
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    await question.destroy();
    res.json({ message: 'Question deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Import questions from PDF using AI (Admin only)
router.post('/import-pdf', adminAuth, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a PDF file.' });
    }

    if (req.file.mimetype !== 'application/pdf') {
      return res.status(400).json({ error: 'Only PDF files are allowed.' });
    }

    const parser = new PDFParse({ data: req.file.buffer });
    let parsed;
    try {
      parsed = await parser.getText();
    } finally {
      await parser.destroy();
    }
    const extractedText = parsed?.text || '';

    if (!extractedText.trim()) {
      return res.status(400).json({ error: 'Could not extract text from PDF.' });
    }

    const aiQuestions = await generateQuestionsFromText(extractedText);
    res.json(aiQuestions);
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to import PDF questions.' });
  }
});

// Bulk save staged AI questions (Admin only)
router.post('/bulk-save', adminAuth, async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { subject_id, questions } = req.body;

    if (!subject_id) {
      await transaction.rollback();
      return res.status(400).json({ error: 'subject_id is required.' });
    }

    if (!Array.isArray(questions) || questions.length === 0) {
      await transaction.rollback();
      return res.status(400).json({ error: 'questions array is required.' });
    }

    const subject = await Subject.findByPk(parseInt(subject_id, 10), { transaction });
    if (!subject) {
      await transaction.rollback();
      return res.status(400).json({ error: 'Subject not found.' });
    }

    const cleanRows = questions
      .filter((q) => q && (q.question_text || q.text))
      .map((q) => {
        const questionType = normalizeQuestionType(q.question_type);
        const isSubjective = questionType === 'Subjective';
        const solRaw = q.solution;
        const solution =
          solRaw != null && String(solRaw).trim() !== '' ? String(solRaw).trim() : null;
        return {
          subject_id: parseInt(subject_id, 10),
          text: String(q.question_text || q.text || '').trim(),
          op_a: isSubjective ? null : String(q.option_a || q.op_a || '').trim(),
          op_b: isSubjective ? null : String(q.option_b || q.op_b || '').trim(),
          op_c: isSubjective ? null : String(q.option_c || q.op_c || '').trim(),
          op_d: isSubjective ? null : String(q.option_d || q.op_d || '').trim(),
          correct_answer: isSubjective ? null : normalizeAnswer(q.correct_answer || q.answer),
          // Legacy field for older code paths.
          answer: isSubjective ? null : normalizeAnswer(q.correct_answer || q.answer),
          difficulty: normalizeDifficulty(q.difficulty),
          source_type: 'Manual',
          question_type: questionType,
          marks: normalizeMarks(q.marks),
          solution
        };
      })
      .filter((q) => {
        if (!q.text) return false;
        if (q.question_type === 'Subjective') return true;
        return q.op_a && q.op_b && q.op_c && q.op_d && (q.correct_answer || q.answer);
      });

    if (cleanRows.length === 0) {
      await transaction.rollback();
      return res.status(400).json({ error: 'No valid questions to save.' });
    }

    const sid = parseInt(subject_id, 10);
    const existingRows = await Question.findAll({
      where: { subject_id: sid },
      attributes: ['text'],
      transaction
    });
    const seenTexts = new Set(existingRows.map((r) => r.text));

    let duplicatesSkipped = 0;
    const toInsert = [];
    for (const row of cleanRows) {
      if (seenTexts.has(row.text)) {
        duplicatesSkipped += 1;
        continue;
      }
      seenTexts.add(row.text);
      toInsert.push(row);
    }

    if (toInsert.length > 0) {
      await Question.bulkCreate(toInsert, { transaction });
    }

    await transaction.commit();
    const saved = toInsert.length;
    res.status(201).json({
      message: `${saved} questions saved, ${duplicatesSkipped} duplicates skipped.`,
      saved,
      duplicatesSkipped,
      insertedCount: saved
    });
  } catch (error) {
    await transaction.rollback();
    res.status(500).json({ error: error.message || 'Failed to bulk save questions.' });
  }
});

module.exports = router;
