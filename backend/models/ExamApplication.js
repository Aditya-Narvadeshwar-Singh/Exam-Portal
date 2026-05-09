const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ExamApplication = sequelize.define('ExamApplication', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  application_number: {
    type: DataTypes.STRING(32),
    allowNull: false,
    unique: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' }
  },
  exam_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'exams', key: 'id' }
  },
  current_step: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1
  },
  // Step 1: Basic authentication details
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false
  },
  phone: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  password_hash: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: ''
  },
  // Step 2: Personal & academic details
  dob: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  category: {
    type: DataTypes.STRING(32),
    allowNull: true
  },
  gender: {
    type: DataTypes.STRING(16),
    allowNull: true
  },
  marks_10th: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: true
  },
  marks_12th: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: true
  },
  roll_10th: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  roll_12th: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  // Step 3: Documents
  photo_path: {
    type: DataTypes.STRING,
    allowNull: true
  },
  signature_path: {
    type: DataTypes.STRING,
    allowNull: true
  },
  marksheet_10th_path: {
    type: DataTypes.STRING,
    allowNull: true
  },
  marksheet_12th_path: {
    type: DataTypes.STRING,
    allowNull: true
  },
  rectification_baseline: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  rectified_fields: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  is_submitted: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  }
}, {
  tableName: 'exam_applications',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['application_number'] },
    { fields: ['user_id', 'exam_id'] }
  ]
});

module.exports = ExamApplication;

