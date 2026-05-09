const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const StudentResponse = sequelize.define(
  'StudentResponse',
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
    question_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'questions', key: 'id' }
    },
    response_text: {
      type: DataTypes.TEXT,
      allowNull: true
    }
  },
  {
    tableName: 'student_responses',
    timestamps: true,
    indexes: [{ unique: true, fields: ['attempt_id', 'question_id'] }]
  }
);

module.exports = StudentResponse;
