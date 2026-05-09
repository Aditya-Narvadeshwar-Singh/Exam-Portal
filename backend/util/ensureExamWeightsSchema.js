const { sequelize } = require('../config/database');

async function ensureExamWeightsSchema() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [tables] = await sequelize.query(`SHOW TABLES LIKE 'exams'`);
  if (!tables.length) return;

  const [cols] = await sequelize.query('SHOW COLUMNS FROM `exams`');
  const names = cols.map((c) => c.Field);

  if (!names.includes('mcq_weight')) {
    await sequelize.query(`ALTER TABLE \`exams\` ADD COLUMN \`mcq_weight\` DECIMAL(10,2) NULL`);
  }
  if (!names.includes('subjective_weight')) {
    await sequelize.query(`ALTER TABLE \`exams\` ADD COLUMN \`subjective_weight\` DECIMAL(10,2) NULL`);
  }

  if (!names.includes('subjective_easy_count')) {
    await sequelize.query(`ALTER TABLE \`exams\` ADD COLUMN \`subjective_easy_count\` INT NOT NULL DEFAULT 0`);
  }
  if (!names.includes('subjective_medium_count')) {
    await sequelize.query(`ALTER TABLE \`exams\` ADD COLUMN \`subjective_medium_count\` INT NOT NULL DEFAULT 0`);
  }
  if (!names.includes('subjective_hard_count')) {
    await sequelize.query(`ALTER TABLE \`exams\` ADD COLUMN \`subjective_hard_count\` INT NOT NULL DEFAULT 0`);
  }
}

module.exports = ensureExamWeightsSchema;

