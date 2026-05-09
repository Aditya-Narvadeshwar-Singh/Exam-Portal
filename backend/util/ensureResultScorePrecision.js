const { sequelize } = require('../config/database');

async function ensureResultScorePrecision() {
  if (sequelize.getDialect() !== 'mysql') return;
  const [tables] = await sequelize.query(`SHOW TABLES LIKE 'results'`);
  if (!tables.length) return;

  await sequelize.query('ALTER TABLE `results` MODIFY `score` DECIMAL(10,2) NOT NULL DEFAULT 0.00');
  await sequelize.query('ALTER TABLE `results` MODIFY `total_marks` DECIMAL(10,2) NOT NULL');
}

module.exports = ensureResultScorePrecision;
