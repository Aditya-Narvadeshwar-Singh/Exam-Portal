const Question = require('../models/Question');
const StudentResponse = require('../models/StudentResponse');
const { Op, fn, col, where } = require('sequelize');

/**
 * Upserts subjective answers into student_responses from attempt.answers map.
 * MCQ keys (A–D) are skipped.
 */
async function syncStudentResponsesFromAnswers(attemptId, answers) {
  if (!answers || typeof answers !== 'object') return;

  const ids = Object.keys(answers)
    .map((k) => parseInt(k, 10))
    .filter((n) => Number.isFinite(n));
  if (!ids.length) return;

  const subjRows = await Question.findAll({
    where: {
      id: ids,
      [Op.and]: [where(fn('LOWER', col('question_type')), 'subjective')]
    },
    attributes: ['id']
  });
  const subjectiveIds = new Set(subjRows.map((r) => r.id));

  for (const qid of ids) {
    if (!subjectiveIds.has(qid)) continue;
    const raw = answers[qid] ?? answers[String(qid)];
    const text = raw == null ? '' : String(raw);
    await StudentResponse.upsert({
      attempt_id: attemptId,
      question_id: qid,
      response_text: text
    });
  }
}

module.exports = { syncStudentResponsesFromAnswers };
