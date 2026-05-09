const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ExamRegistration = sequelize.define('ExamRegistration', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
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
  application_id: {
    type: DataTypes.STRING(32),
    allowNull: true,
    unique: true
  },
  marksheet_10_url: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  marksheet_12_url: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('Pending', 'Verified', 'Approved', 'Rejected'),
    allowNull: false,
    defaultValue: 'Pending'
  },
  rejection_reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  rectified_fields: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  registered_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'exam_registrations',
  timestamps: true,
  indexes: [{ unique: true, fields: ['user_id', 'exam_id'] }]
});

module.exports = ExamRegistration;

