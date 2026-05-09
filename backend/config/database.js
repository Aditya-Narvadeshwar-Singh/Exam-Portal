const { Sequelize } = require('sequelize');
require('dotenv').config();

// Create Sequelize instance with connection pool
const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST || 'localhost',
    dialect: 'mysql',
    pool: {
      max: 10,        // Maximum number of connections in pool
      min: 0,         // Minimum number of connections in pool
      acquire: 30000, // Maximum time (ms) to wait for a connection
      idle: 10000     // Maximum time (ms) a connection can be idle
    },
    logging: process.env.NODE_ENV === 'development' ? console.log : false
  }
);

module.exports = { sequelize };
