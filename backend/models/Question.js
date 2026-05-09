const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Question = sequelize.define('Question', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  subject_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'subjects',
      key: 'id'
    }
  },
  text: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  op_a: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  op_b: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  op_c: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  op_d: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  answer: {
    type: DataTypes.ENUM('A', 'B', 'C', 'D'),
    allowNull: true
  },
  // Optional: populated during PDF/Bulk import.
  // Kept separate from legacy `answer` to support your hybrid evaluation requirements.
  correct_answer: {
    type: DataTypes.ENUM('A', 'B', 'C', 'D'),
    allowNull: true
  },
  difficulty: {
    type: DataTypes.ENUM('Easy', 'Medium', 'Hard'),
    allowNull: false,
    defaultValue: 'Medium'
  },
  tags: {
    type: DataTypes.JSON,
    allowNull: true
  },
  explanation: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  solution: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: 'Answer key / explanation extracted from source (e.g. PDF)'
  },
  source_type: {
    type: DataTypes.ENUM('Manual', 'NDLI', 'Book', 'Other'),
    allowNull: false,
    defaultValue: 'Manual'
  },
  source_url: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  attribution: {
    type: DataTypes.STRING(300),
    allowNull: true
  },
  question_type: {
    type: DataTypes.ENUM('MCQ', 'Subjective'),
    allowNull: false,
    defaultValue: 'MCQ'
  },
  marks: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 1
  }
}, {
  tableName: 'questions',
  timestamps: true
});

module.exports = Question;
