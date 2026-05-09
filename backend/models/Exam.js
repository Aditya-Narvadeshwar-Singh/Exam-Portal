const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Exam = sequelize.define('Exam', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  title: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  subject_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'subjects',
      key: 'id'
    }
  },
  total_marks: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 100
  },
  duration: {
    type: DataTypes.INTEGER,
    allowNull: false,
    comment: 'Duration in minutes'
  },
  passing_marks: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 50
  },
  // Optional manual weight overrides (used by dynamic weightage engine).
  // If mcq_weight is provided (> 0), MCQs get that fixed per-question max,
  // and remaining marks are distributed among Subjectives based on difficulty.
  mcq_weight: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  subjective_weight: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  // Difficulty breakdown for Subjective questions (used for deterministic selection/preview).
  subjective_easy_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  subjective_medium_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  subjective_hard_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  easy_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 5
  },
  medium_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 10
  },
  hard_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 5
  },
  num_objective: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    comment: 'Count of MCQ questions to serve'
  },
  num_subjective: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    comment: 'Count of subjective questions to serve'
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  minAge: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'Minimum age (inclusive); null = no minimum'
  },
  maxAge: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'Maximum age (inclusive); null = no maximum'
  },
  require10th: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  require12th: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  start_time: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: 'Scheduled exam start time (simultaneous start gate)'
  },
  // Legacy (kept for backward compatibility)
  registration_start_date: {
    type: DataTypes.DATE,
    allowNull: true
  },
  registration_end_date: {
    type: DataTypes.DATE,
    allowNull: true
  },
  withdrawal_last_date: {
    type: DataTypes.DATE,
    allowNull: true
  },
  correction_last_date: {
    type: DataTypes.DATE,
    allowNull: true
  },
  admit_card_release_date: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // New spec fields
  reg_start_date: {
    type: DataTypes.DATE,
    allowNull: true
  },
  reg_end_date: {
    type: DataTypes.DATE,
    allowNull: true
  },
  correction_start_date: {
    type: DataTypes.DATE,
    allowNull: true
  },
  correction_end_date: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'exams',
  timestamps: true
});

module.exports = Exam;
