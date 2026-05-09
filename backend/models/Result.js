const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Result = sequelize.define('Result', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  exam_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'exams',
      key: 'id'
    }
  },
  score: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0
  },
  total_marks: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('Pass', 'Fail'),
    allowNull: false
  },
  answers: {
    type: DataTypes.JSON,
    allowNull: true,
    comment: 'Stores array of {question_id, selected_option}'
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
  submitted_at: {
    type: DataTypes.DATE,
    allowNull: true
  },

  // Admin declares final scores; student should only see results after this flag is true.
  is_result_declared: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  declared_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'results',
  timestamps: true
});

module.exports = Result;
