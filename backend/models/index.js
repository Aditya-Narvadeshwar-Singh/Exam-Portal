const User = require('./User');
const Subject = require('./Subject');
const Question = require('./Question');
const Exam = require('./Exam');
const Result = require('./Result');
const Attempt = require('./Attempt');
const AttemptAnswer = require('./AttemptAnswer');
const StudentResponse = require('./StudentResponse');
const ProctorEvent = require('./ProctorEvent');
const ExamRegistration = require('./ExamRegistration');
const ExamApplication = require('./ExamApplication');
const Notification = require('./Notification');
const OTP = require('./OTP');
const CandidateProfile = require('./CandidateProfile');
const ExamResponse = require('./ExamResponse');

// Define associations
Subject.hasMany(Question, { foreignKey: 'subject_id', as: 'questions' });
Question.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });

Subject.hasMany(Exam, { foreignKey: 'subject_id', as: 'exams' });
Exam.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });

User.hasMany(Result, { foreignKey: 'user_id', as: 'results' });
Result.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Exam.hasMany(Result, { foreignKey: 'exam_id', as: 'results' });
Result.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });

// Attempts (test series)
User.hasMany(Attempt, { foreignKey: 'user_id', as: 'attempts' });
Attempt.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Exam.hasMany(Attempt, { foreignKey: 'exam_id', as: 'attempts' });
Attempt.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });

Attempt.hasMany(AttemptAnswer, { foreignKey: 'attempt_id', as: 'attemptAnswers' });
AttemptAnswer.belongsTo(Attempt, { foreignKey: 'attempt_id', as: 'attempt' });

Attempt.hasMany(StudentResponse, { foreignKey: 'attempt_id', as: 'studentResponses' });
StudentResponse.belongsTo(Attempt, { foreignKey: 'attempt_id', as: 'attempt' });

Attempt.hasMany(ExamResponse, { foreignKey: 'attempt_id', as: 'examResponses' });
ExamResponse.belongsTo(Attempt, { foreignKey: 'attempt_id', as: 'attempt' });

Question.hasMany(ExamResponse, { foreignKey: 'question_id', as: 'examResponses' });
ExamResponse.belongsTo(Question, { foreignKey: 'question_id', as: 'question' });

Attempt.hasMany(ProctorEvent, { foreignKey: 'attempt_id', as: 'proctorEvents' });
ProctorEvent.belongsTo(Attempt, { foreignKey: 'attempt_id', as: 'attempt' });

User.hasMany(ExamRegistration, { foreignKey: 'user_id', as: 'examRegistrations' });
ExamRegistration.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Exam.hasMany(ExamRegistration, { foreignKey: 'exam_id', as: 'registrations' });
ExamRegistration.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });

User.hasMany(ExamApplication, { foreignKey: 'user_id', as: 'examApplications' });
ExamApplication.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Exam.hasMany(ExamApplication, { foreignKey: 'exam_id', as: 'applications' });
ExamApplication.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });

User.hasMany(Notification, { foreignKey: 'user_id', as: 'notifications' });
Notification.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

User.hasOne(CandidateProfile, { foreignKey: 'user_id', as: 'candidateProfile' });
CandidateProfile.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

module.exports = {
  User,
  Subject,
  Question,
  Exam,
  Result,
  Attempt,
  AttemptAnswer,
  StudentResponse,
  ExamResponse,
  ProctorEvent,
  ExamRegistration,
  ExamApplication,
  Notification,
  OTP,
  CandidateProfile
};
