/**
 * Shared eligibility rules for exam registration (used by exam-applications submit and exams routes).
 * "Passed" for 10th/12th: percentage marks >= PASSING_PERCENT (33%).
 */

const PASSING_PERCENT = 33;

function isPassedPercent(marks) {
  if (marks == null || marks === '') return false;
  const n = parseFloat(marks);
  return !Number.isNaN(n) && n >= PASSING_PERCENT;
}

function getAgeFromDob(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  const md = today.getMonth() - d.getMonth();
  if (md < 0 || (md === 0 && today.getDate() < d.getDate())) age -= 1;
  return age;
}

/**
 * @param {object} exam - Sequelize Exam with minAge, maxAge, require10th, require12th
 * @param {object} application - { dob, marks_10th, marks_12th }
 * @returns {{ ok: boolean, reasons: string[] }}
 */
function assertRegistrationEligibility(exam, application) {
  const reasons = [];

  const minAge = exam.minAge;
  const maxAge = exam.maxAge;
  const hasAgeRange =
    minAge != null &&
    maxAge != null &&
    Number.isFinite(Number(minAge)) &&
    Number.isFinite(Number(maxAge));

  if (hasAgeRange) {
    const lo = Number(minAge);
    const hi = Number(maxAge);
    const age = getAgeFromDob(application.dob);
    if (age === null) {
      reasons.push('Error: Date of birth is missing or invalid for age verification.');
    } else if (age < lo || age > hi) {
      reasons.push(`Error: Age must be between ${lo} and ${hi} (your age is ${age}).`);
    }
  }

  const passed10th = isPassedPercent(application.marks_10th);
  const passed12th = isPassedPercent(application.marks_12th);

  if (Boolean(exam.require10th) && !passed10th) {
    reasons.push(
      'Error: This exam requires 10th standard passing certificate (minimum 33% marks in 10th).'
    );
  }
  if (Boolean(exam.require12th) && !passed12th) {
    reasons.push(
      'Error: This exam requires 12th standard passing certificate (minimum 33% marks in 12th).'
    );
  }

  return { ok: reasons.length === 0, reasons };
}

module.exports = {
  assertRegistrationEligibility,
  getAgeFromDob,
  isPassedPercent,
  PASSING_PERCENT
};
