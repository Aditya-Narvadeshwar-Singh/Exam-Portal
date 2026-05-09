const { sequelize } = require('../config/database');

async function ensureResultSchema() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [cols] = await sequelize.query('SHOW COLUMNS FROM `results`');
  const names = cols.map((c) => c.Field);

  if (!names.includes('is_result_declared')) {
    await sequelize.query(
      `ALTER TABLE \`results\` ADD COLUMN \`is_result_declared\` TINYINT(1) NOT NULL DEFAULT 0`
    );
    console.log('✅ Added `results.is_result_declared`.');
  }

  if (!names.includes('declared_at')) {
    await sequelize.query(`ALTER TABLE \`results\` ADD COLUMN \`declared_at\` DATETIME NULL`);
    console.log('✅ Added `results.declared_at`.');
  }
}

module.exports = ensureResultSchema;

