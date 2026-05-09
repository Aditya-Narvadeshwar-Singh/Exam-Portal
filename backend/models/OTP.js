const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/**
 * Email OTP codes. Expiry is enforced in application code (5 minutes).
 * MySQL does not support MongoDB-style TTL indexes; stale rows are removed on send/verify.
 */
const OTP = sequelize.define(
  'OTP',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: { isEmail: true }
    },
    otp: {
      type: DataTypes.STRING(6),
      allowNull: false,
      validate: {
        len: [6, 6],
        is: /^[0-9]{6}$/
      }
    }
  },
  {
    tableName: 'otps',
    timestamps: true,
    updatedAt: false,
    indexes: [{ fields: ['createdAt'] }, { fields: ['email'] }]
  }
);

module.exports = OTP;
