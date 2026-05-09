const { sequelize } = require('../config/database');

async function ensureExamTimelineSchema() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [rows] = await sequelize.query("SHOW TABLES LIKE 'exams'");
  if (rows.length === 0) return;

  const [cols] = await sequelize.query('SHOW COLUMNS FROM `exams`');
  const names = cols.map((c) => c.Field);

  async function addCol(name, sqlType) {
    if (names.includes(name)) return;
    await sequelize.query(`ALTER TABLE \`exams\` ADD COLUMN \`${name}\` ${sqlType} NULL`);
    // eslint-disable-next-line no-console
    console.log(`✅ Added \`exams.${name}\`.`);
  }

  // New spec fields
  await addCol('reg_start_date', 'DATETIME');
  await addCol('reg_end_date', 'DATETIME');
  await addCol('correction_start_date', 'DATETIME');
  await addCol('correction_end_date', 'DATETIME');
  await addCol('withdrawal_last_date', 'DATETIME');
  await addCol('admit_card_release_date', 'DATETIME');

  // Backfill from older column names if present.
  if (names.includes('registration_start_date') && !names.includes('reg_start_date')) {
    await sequelize.query('UPDATE `exams` SET `reg_start_date` = `registration_start_date` WHERE `reg_start_date` IS NULL');
  }
  if (names.includes('registration_end_date') && !names.includes('reg_end_date')) {
    await sequelize.query('UPDATE `exams` SET `reg_end_date` = `registration_end_date` WHERE `reg_end_date` IS NULL');
  }
  if (names.includes('correction_last_date') && !names.includes('correction_end_date')) {
    await sequelize.query('UPDATE `exams` SET `correction_end_date` = `correction_last_date` WHERE `correction_end_date` IS NULL');
  }
}

module.exports = ensureExamTimelineSchema;

