const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ProctorEvent = sequelize.define('ProctorEvent', {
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
  type: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  payload: {
    type: DataTypes.JSON,
    allowNull: true
  }
}, {
  tableName: 'proctor_events',
  timestamps: true,
  indexes: [
    { fields: ['attempt_id'] },
    { fields: ['type'] }
  ]
});

module.exports = ProctorEvent;

