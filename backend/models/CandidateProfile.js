const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CandidateProfile = sequelize.define(
  'CandidateProfile',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
      references: { model: 'users', key: 'id' }
    },
    full_name: {
      type: DataTypes.STRING(120),
      allowNull: false
    },
    gender: {
      type: DataTypes.STRING(16),
      allowNull: false
    },
    category: {
      type: DataTypes.STRING(32),
      allowNull: false
    },
    dob: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },
    roll_10th: {
      type: DataTypes.STRING(64),
      allowNull: false
    },
    roll_12th: {
      type: DataTypes.STRING(64),
      allowNull: false
    },
    marks_10th: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false
    },
    marks_12th: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false
    },
    marksheet_10_url: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    marksheet_12_url: {
      type: DataTypes.STRING(255),
      allowNull: false
    }
  },
  {
    tableName: 'candidate_profiles',
    timestamps: true
  }
);

module.exports = CandidateProfile;
