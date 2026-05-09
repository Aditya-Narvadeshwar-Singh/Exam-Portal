const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Attempt = sequelize.define('Attempt', {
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
  status: {
    type: DataTypes.ENUM('InProgress', 'Submitted'),
    allowNull: false,
    defaultValue: 'InProgress'
  },
  started_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  submitted_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  time_taken_sec: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  answers: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: {},
    comment: 'Object with question_id as key and selected_option as value'
  },
  question_ids: {
    type: DataTypes.JSON,
    allowNull: true,
    comment: 'Snapshot of question ids served to user'
  },
  violation_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  tab_switches: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  result_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'results', key: 'id' }
  }
}, {
  tableName: 'attempts',
  timestamps: true,
  indexes: [
    { fields: ['user_id', 'exam_id'] }
  ]
});

module.exports = Attempt;

