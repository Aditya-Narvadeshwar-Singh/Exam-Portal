const { sequelize } = require('../config/database');
const Question = require('../models/Question');
const Subject = require('../models/Subject');
const { generateQuestionsByTopic } = require('../services/aiService');

const OBJECTIVE_TYPE_FILTER = "LOWER(question_type) IN ('mcq', 'objective')";
const SUBJECTIVE_TYPE_FILTER = "LOWER(question_type) = 'subjective'";

function normalizeQuestionType(rawType) {
  const normalized = String(rawType || '').trim().toLowerCase();
  if (normalized === 'subjective') return 'Subjective';
  return 'MCQ';
}

function normalizeDifficulty(rawDifficulty) {
  const d = String(rawDifficulty || '').trim().toLowerCase();
  if (d === 'easy') return 'Easy';
  if (d === 'hard') return 'Hard';
  return 'Medium';
}

function normalizeMarks(rawMarks) {
  const n = Number.parseFloat(rawMarks);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

async function resolveTopicForExam(exam) {
  if (exam?.subject?.name) return exam.subject.name;
  const subject = await Subject.findByPk(exam.subject_id, { attributes: ['name', 'code'] });
  if (!subject) return `Subject ${exam.subject_id}`;
  return `${subject.name}${subject.code ? ` (${subject.code})` : ''}`;
}

async function persistGeneratedQuestions({ exam, generated }) {
  if (!Array.isArray(generated) || generated.length === 0) return [];

  const existingRows = await Question.findAll({
    where: { subject_id: exam.subject_id },
    attributes: ['text']
  });
  const seenTexts = new Set(existingRows.map((r) => String(r.text || '').trim()));

  const rowsToInsert = [];
  for (const item of generated) {
    const text = String(item.question_text || item.text || '').trim();
    if (!text || seenTexts.has(text)) continue;
    const type = normalizeQuestionType(item.question_type);
    rowsToInsert.push({
      subject_id: exam.subject_id,
      text,
      op_a: type === 'Subjective' ? null : String(item.option_a || item.op_a || '').trim(),
      op_b: type === 'Subjective' ? null : String(item.option_b || item.op_b || '').trim(),
      op_c: type === 'Subjective' ? null : String(item.option_c || item.op_c || '').trim(),
      op_d: type === 'Subjective' ? null : String(item.option_d || item.op_d || '').trim(),
      answer: type === 'Subjective' ? null : String(item.correct_answer || '').trim().toUpperCase(),
      correct_answer: type === 'Subjective' ? null : String(item.correct_answer || '').trim().toUpperCase(),
      difficulty: normalizeDifficulty(item.difficulty),
      question_type: type,
      marks: normalizeMarks(item.marks),
      source_type: 'Other',
      attribution: 'AI Auto-Generated'
    });
    seenTexts.add(text);
  }

  if (rowsToInsert.length === 0) return [];
  const inserted = await Question.bulkCreate(rowsToInsert);
  return inserted.map((row) => row.get({ plain: true }));
}

async function fillQuestionShortage({ exam, selectedQuestions, requiredCount, questionType, typeFilterSql }) {
  const shortage = Math.max(0, requiredCount - selectedQuestions.length);
  if (shortage === 0) return selectedQuestions;

  const topic = await resolveTopicForExam(exam);
  let generated = [];
  try {
    generated = await generateQuestionsByTopic({
      topic,
      count: shortage,
      questionType
    });
  } catch (_err) {
    return selectedQuestions;
  }

  const persisted = await persistGeneratedQuestions({ exam, generated });
  if (persisted.length === 0) return selectedQuestions;

  const existingIds = new Set(selectedQuestions.map((q) => q.id));
  const stillNeeded = Math.max(0, requiredCount - selectedQuestions.length);
  if (stillNeeded === 0) return selectedQuestions;

  const freshRows = await sequelize.query(
    `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
     FROM questions
     WHERE subject_id = :subjectId
       AND ${typeFilterSql}
       AND id NOT IN (:excludeIds)
     ORDER BY id DESC
     LIMIT :limit`,
    {
      replacements: {
        subjectId: exam.subject_id,
        excludeIds: [...existingIds, 0],
        limit: stillNeeded
      },
      type: sequelize.QueryTypes.SELECT
    }
  );

  return [...selectedQuestions, ...freshRows];
}

function mapQuestionRow(q) {
  return {
    id: q.id,
    subject_id: q.subject_id,
    text: q.text,
    op_a: q.op_a,
    op_b: q.op_b,
    op_c: q.op_c,
    op_d: q.op_d,
    difficulty: q.difficulty,
    question_type: normalizeQuestionType(q.question_type),
    marks: q.marks
  };
}

/**
 * Loads questions for an exam. If num_objective or num_subjective is set (> 0 sum),
 * uses MCQ / Subjective pools; otherwise falls back to difficulty counts (legacy).
 */
async function fetchQuestionsForExam(exam) {
  const nObj = parseInt(exam.num_objective, 10);
  const nSub = parseInt(exam.num_subjective, 10);
  const objCount = Number.isFinite(nObj) ? Math.max(0, nObj) : 0;
  const subCount = Number.isFinite(nSub) ? Math.max(0, nSub) : 0;
  const useTypeSplit = objCount > 0 || subCount > 0;

  let allQuestions;

  if (useTypeSplit) {
    const mcqEasy = Number(exam.easy_count) || 0;
    const mcqMedium = Number(exam.medium_count) || 0;
    const mcqHard = Number(exam.hard_count) || 0;
    const mcqTotalFromDifficulty = mcqEasy + mcqMedium + mcqHard;

    const subjEasy = Number(exam.subjective_easy_count) || 0;
    const subjMedium = Number(exam.subjective_medium_count) || 0;
    const subjHard = Number(exam.subjective_hard_count) || 0;
    const subjTotalFromDifficulty = subjEasy + subjMedium + subjHard;

    // Select MCQs by difficulty when the configured counts match.
    let mcqQuestions = [];
    if (objCount > 0 && mcqTotalFromDifficulty === objCount) {
      const mcqEasyRows =
        mcqEasy > 0
          ? await sequelize.query(
              `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
               FROM questions
               WHERE subject_id = :subjectId AND ${OBJECTIVE_TYPE_FILTER} AND difficulty = 'Easy'
               ORDER BY RAND()
               LIMIT :limit`,
              { replacements: { subjectId: exam.subject_id, limit: mcqEasy }, type: sequelize.QueryTypes.SELECT }
            )
          : [];
      const mcqMediumRows =
        mcqMedium > 0
          ? await sequelize.query(
              `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
               FROM questions
               WHERE subject_id = :subjectId AND ${OBJECTIVE_TYPE_FILTER} AND difficulty = 'Medium'
               ORDER BY RAND()
               LIMIT :limit`,
              {
                replacements: { subjectId: exam.subject_id, limit: mcqMedium },
                type: sequelize.QueryTypes.SELECT
              }
            )
          : [];
      const mcqHardRows =
        mcqHard > 0
          ? await sequelize.query(
              `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
               FROM questions
               WHERE subject_id = :subjectId AND ${OBJECTIVE_TYPE_FILTER} AND difficulty = 'Hard'
               ORDER BY RAND()
               LIMIT :limit`,
              { replacements: { subjectId: exam.subject_id, limit: mcqHard }, type: sequelize.QueryTypes.SELECT }
            )
          : [];
      mcqQuestions = [...mcqEasyRows, ...mcqMediumRows, ...mcqHardRows];
    } else {
      // Fallback: select by type only.
      mcqQuestions =
        objCount > 0
          ? await sequelize.query(
              `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
               FROM questions
               WHERE subject_id = :subjectId AND ${OBJECTIVE_TYPE_FILTER}
               ORDER BY RAND()
               LIMIT :limit`,
              { replacements: { subjectId: exam.subject_id, limit: objCount }, type: sequelize.QueryTypes.SELECT }
            )
          : [];
    }
    mcqQuestions = await fillQuestionShortage({
      exam,
      selectedQuestions: mcqQuestions,
      requiredCount: objCount,
      questionType: 'objective',
      typeFilterSql: OBJECTIVE_TYPE_FILTER
    });

    // Select Subjective questions by difficulty when the configured counts match.
    let subjQuestions = [];
    if (subCount > 0 && subjTotalFromDifficulty === subCount) {
      const subjEasyRows =
        subjEasy > 0
          ? await sequelize.query(
              `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
               FROM questions
               WHERE subject_id = :subjectId AND ${SUBJECTIVE_TYPE_FILTER} AND difficulty = 'Easy'
               ORDER BY RAND()
               LIMIT :limit`,
              { replacements: { subjectId: exam.subject_id, limit: subjEasy }, type: sequelize.QueryTypes.SELECT }
            )
          : [];
      const subjMediumRows =
        subjMedium > 0
          ? await sequelize.query(
              `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
               FROM questions
               WHERE subject_id = :subjectId AND ${SUBJECTIVE_TYPE_FILTER} AND difficulty = 'Medium'
               ORDER BY RAND()
               LIMIT :limit`,
              {
                replacements: { subjectId: exam.subject_id, limit: subjMedium },
                type: sequelize.QueryTypes.SELECT
              }
            )
          : [];
      const subjHardRows =
        subjHard > 0
          ? await sequelize.query(
              `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
               FROM questions
               WHERE subject_id = :subjectId AND ${SUBJECTIVE_TYPE_FILTER} AND difficulty = 'Hard'
               ORDER BY RAND()
               LIMIT :limit`,
              { replacements: { subjectId: exam.subject_id, limit: subjHard }, type: sequelize.QueryTypes.SELECT }
            )
          : [];
      subjQuestions = [...subjEasyRows, ...subjMediumRows, ...subjHardRows];
    } else {
      // Fallback: select by type only.
      subjQuestions =
        subCount > 0
          ? await sequelize.query(
              `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
               FROM questions
               WHERE subject_id = :subjectId AND ${SUBJECTIVE_TYPE_FILTER}
               ORDER BY RAND()
               LIMIT :limit`,
              { replacements: { subjectId: exam.subject_id, limit: subCount }, type: sequelize.QueryTypes.SELECT }
            )
          : [];
    }
    subjQuestions = await fillQuestionShortage({
      exam,
      selectedQuestions: subjQuestions,
      requiredCount: subCount,
      questionType: 'subjective',
      typeFilterSql: SUBJECTIVE_TYPE_FILTER
    });

    allQuestions = [...mcqQuestions, ...subjQuestions];
  } else {
    const easyQuestions = await sequelize.query(
      `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
       FROM questions
       WHERE subject_id = :subjectId AND difficulty = 'Easy'
       ORDER BY RAND()
       LIMIT :limit`,
      {
        replacements: { subjectId: exam.subject_id, limit: exam.easy_count },
        type: sequelize.QueryTypes.SELECT
      }
    );

    const mediumQuestions = await sequelize.query(
      `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
       FROM questions
       WHERE subject_id = :subjectId AND difficulty = 'Medium'
       ORDER BY RAND()
       LIMIT :limit`,
      {
        replacements: { subjectId: exam.subject_id, limit: exam.medium_count },
        type: sequelize.QueryTypes.SELECT
      }
    );

    const hardQuestions = await sequelize.query(
      `SELECT id, subject_id, text, op_a, op_b, op_c, op_d, difficulty, question_type, marks
       FROM questions
       WHERE subject_id = :subjectId AND difficulty = 'Hard'
       ORDER BY RAND()
       LIMIT :limit`,
      {
        replacements: { subjectId: exam.subject_id, limit: exam.hard_count },
        type: sequelize.QueryTypes.SELECT
      }
    );

    allQuestions = [...easyQuestions, ...mediumQuestions, ...hardQuestions];
  }

  const shuffled = [...allQuestions].sort(() => Math.random() - 0.5);
  return shuffled.map(mapQuestionRow);
}

module.exports = { fetchQuestionsForExam };
