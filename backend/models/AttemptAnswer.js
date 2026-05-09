const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const AttemptAnswer = sequelize.define('AttemptAnswer', {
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
  question_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'questions', key: 'id' }
  },
  selected_option: {
    type: DataTypes.ENUM('A', 'B', 'C', 'D'),
    allowNull: true
  },
  is_correct: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  }
}, {
  tableName: 'attempt_answers',
  timestamps: true,
  indexes: [
    { fields: ['attempt_id'] },
    { fields: ['question_id'] }
  ]
});

module.exports = AttemptAnswer;

