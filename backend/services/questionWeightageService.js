const Exam = require('../models/Exam');
const Question = require('../models/Question');
const { fetchQuestionsForExam } = require('../controllers/examController');

const DIFFICULTY_UNITS = {
  Easy: 1,
  Medium: 2,
  Hard: 3
};

const TYPE_LABELS = {
  MCQ: 'MCQ',
  Subjective: 'Subjective'
};

function round2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

async function calculateQuestionWeights(examId, options = {}) {
  const { questionIds = null, persist = true, mcq_weight = null, subjective_weight = null } = options;
  const exam = await Exam.findByPk(examId);
  if (!exam) throw new Error('Exam not found.');

  let questions = [];
  if (Array.isArray(questionIds) && questionIds.length > 0) {
    questions = await Question.findAll({
      where: { id: questionIds },
      attributes: ['id', 'difficulty', 'question_type', 'marks', 'text']
    });
  } else {
    const selected = await fetchQuestionsForExam(exam);
    questions = selected.map((q) => ({
      id: q.id,
      difficulty: q.difficulty,
      question_type: q.question_type,
      marks: q.marks,
      text: q.text
    }));
  }

  if (!questions.length) return { exam, rows: [], total_marks: Number(exam.total_marks || 0) };

  const totalMarks = Number(exam.total_marks || 0);
  const effectiveMcqWeight =
    mcq_weight == null ? Number(exam.mcq_weight || 0) : Number(mcq_weight);
  const effectiveSubjectiveWeight =
    subjective_weight == null ? Number(exam.subjective_weight || 0) : Number(subjective_weight);

  const rows = calculateWeightsForQuestionSet({
    totalMarks,
    questions,
    mcq_weight: effectiveMcqWeight,
    subjective_weight: effectiveSubjectiveWeight
  });

  if (persist) {
    for (const row of rows) {
      await Question.update(
        { marks: row.max_marks },
        { where: { id: row.question_id } }
      );
    }
  }

  const totalUnits = rows.reduce((sum, row) => sum + Number(row.weight_units || 0), 0);
  return {
    exam,
    total_weight_units: round2(totalUnits),
    total_marks: round2(totalMarks),
    rows
  };
}

function calculateWeightsForQuestionSet({ totalMarks, questions, mcq_weight, subjective_weight }) {
  const mcqWeightProvided = Number.isFinite(Number(mcq_weight)) && Number(mcq_weight) > 0;
  const subjectiveWeightProvided = Number.isFinite(Number(subjective_weight)) && Number(subjective_weight) > 0;

  const typed = questions.map((q) => {
    const difficultyFactor = DIFFICULTY_UNITS[q.difficulty] || 1;
    const question_type = q.question_type === TYPE_LABELS.Subjective ? TYPE_LABELS.Subjective : TYPE_LABELS.MCQ;
    return {
      question_id: q.id,
      question_type,
      difficulty: q.difficulty || 'Medium',
      factor: difficultyFactor
    };
  });

  const mcqQuestions = typed.filter((q) => q.question_type === TYPE_LABELS.MCQ);
  const subjectiveQuestions = typed.filter((q) => q.question_type === TYPE_LABELS.Subjective);

  const totalMcqCount = mcqQuestions.length;
  const totalSubjCount = subjectiveQuestions.length;

  // Build initial per-question marks (unrounded), then round2 and remainder-adjust.
  const marks = typed.map(() => 0);

  if (mcqWeightProvided) {
    // Priority logic:
    // - MCQ marks: fixed = mcq_weight per MCQ question
    // - Subjective marks: remaining distributed by difficulty factors
    const subtotalMcq = totalMcqCount * Number(mcq_weight);
    const remaining = Number(totalMarks) - subtotalMcq;
    if (remaining < 0) {
      const err = new Error('MCQ marks exceed Total Exam Marks.');
      err.code = 'MCQ_WEIGHT_EXCEEDS_TOTAL';
      throw err;
    }
    const subFactorSum = subjectiveQuestions.reduce((s, q) => s + q.factor, 0);

    for (let i = 0; i < typed.length; i++) {
      const q = typed[i];
      if (q.question_type === TYPE_LABELS.MCQ) {
        marks[i] = Number(mcq_weight);
      } else {
        marks[i] = subFactorSum > 0 ? (remaining * q.factor) / subFactorSum : 0;
      }
    }
  } else {
    // Normalization formula:
    // Individual Mark = (Difficulty_Factor / Sum_of_All_Factors) * Total_Marks
    // If subjective_weight is provided, apply it as a multiplier on subjective difficulty factors.
    let sumFactors = 0;
    const factorByIdx = typed.map((q) => {
      const f = q.factor * (q.question_type === TYPE_LABELS.Subjective && subjectiveWeightProvided ? Number(subjective_weight) : 1);
      sumFactors += f;
      return f;
    });

    for (let i = 0; i < typed.length; i++) {
      marks[i] = sumFactors > 0 ? (Number(totalMarks) * factorByIdx[i]) / sumFactors : 0;
    }
  }

  // Round and clamp, then adjust last row so sum is exactly totalMarks (2 decimals).
  let running = 0;
  const roundedMarks = marks.map((m, idx) => {
    const clamped = Math.max(0, Number(m || 0));
    const r = round2(clamped);
    running += idx === marks.length - 1 ? 0 : r;
    return r;
  });

  const currentSum = round2(roundedMarks.slice(0, -1).reduce((s, v) => s + Number(v || 0), 0));
  const remainder = round2(Number(totalMarks) - currentSum);
  if (roundedMarks.length > 0) {
    roundedMarks[roundedMarks.length - 1] = remainder;
  }

  return typed.map((q, idx) => ({
    ...q,
    max_marks: roundedMarks[idx]
  }));
}

module.exports = {
  calculateQuestionWeights,
  calculateWeightsForQuestionSet,
  round2
};
