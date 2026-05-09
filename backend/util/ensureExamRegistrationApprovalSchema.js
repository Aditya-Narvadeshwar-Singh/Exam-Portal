const { sequelize } = require('../config/database');

async function ensureExamRegistrationApprovalSchema() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [rows] = await sequelize.query("SHOW TABLES LIKE 'exam_registrations'");
  if (rows.length === 0) return;

  const [cols] = await sequelize.query('SHOW COLUMNS FROM `exam_registrations`');
  const names = cols.map((c) => c.Field);

  if (!names.includes('rejection_reason')) {
    await sequelize.query('ALTER TABLE `exam_registrations` ADD COLUMN `rejection_reason` TEXT NULL');
    console.log('✅ Added `exam_registrations.rejection_reason`.');
  }
}

module.exports = ensureExamRegistrationApprovalSchema;

