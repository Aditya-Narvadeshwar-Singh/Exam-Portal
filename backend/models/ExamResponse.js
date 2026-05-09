const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

// Stores per-question evaluation (exact match vs AI), plus admin verification/override.
// This is the source of truth for hybrid evaluation + result audit + marksheet transparency.
const ExamResponse = sequelize.define(
  'ExamResponse',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    attempt_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'attempts', key: 'id' }
    },
    exam_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'exams', key: 'id' }
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'users', key: 'id' }
    },
    question_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'questions', key: 'id' }
    },
    student_answer: {
      // MCQ: stores selected option like "A"
      // Subjective: stores raw response text
      type: DataTypes.TEXT,
      allowNull: true
    },
    evaluation_method: {
      type: DataTypes.ENUM('exact_match', 'ai_evaluated'),
      allowNull: false,
      defaultValue: 'exact_match'
    },

    // Exact match evaluation result
    system_score: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true
    },

    // AI evaluation result (suggested by AI, then optionally overridden by admin)
    ai_suggested_score: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true
    },
    max_marks: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 1
    },
    ai_suggested_feedback: {
      type: DataTypes.TEXT,
      allowNull: true
    },

    // Admin review state
    admin_verified: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    admin_verified_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: 'users', key: 'id' }
    },
    admin_overridden_score: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true
    },

    // Final score after declare (computed from system_score / verified AI / overrides)
    final_score: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true
    }
  },
  {
    tableName: 'exam_responses',
    timestamps: true,
    indexes: [
      { fields: ['attempt_id'] },
      { fields: ['exam_id'] },
      { fields: ['question_id'] },
      { fields: ['user_id'] },
      { unique: true, fields: ['attempt_id', 'question_id'] }
    ]
  }
);

module.exports = ExamResponse;

