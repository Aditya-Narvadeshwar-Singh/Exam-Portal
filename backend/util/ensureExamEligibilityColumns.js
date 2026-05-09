const { sequelize } = require('../config/database');

async function ensureExamEligibilityColumns() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [cols] = await sequelize.query(`SHOW COLUMNS FROM \`exams\``);
  const names = cols.map((c) => c.Field);

  if (!names.includes('minAge')) {
    await sequelize.query(`ALTER TABLE \`exams\` ADD COLUMN \`minAge\` INT NULL`);
    console.log('✅ Added `exams.minAge`.');
  }
  if (!names.includes('maxAge')) {
    await sequelize.query(`ALTER TABLE \`exams\` ADD COLUMN \`maxAge\` INT NULL`);
    console.log('✅ Added `exams.maxAge`.');
  }
  if (!names.includes('require10th')) {
    await sequelize.query(
      `ALTER TABLE \`exams\` ADD COLUMN \`require10th\` TINYINT(1) NOT NULL DEFAULT 0`
    );
    console.log('✅ Added `exams.require10th`.');
  }
  if (!names.includes('require12th')) {
    await sequelize.query(
      `ALTER TABLE \`exams\` ADD COLUMN \`require12th\` TINYINT(1) NOT NULL DEFAULT 0`
    );
    console.log('✅ Added `exams.require12th`.');
  }
  if (!names.includes('num_objective')) {
    await sequelize.query(
      `ALTER TABLE \`exams\` ADD COLUMN \`num_objective\` INT NOT NULL DEFAULT 0`
    );
    console.log('✅ Added `exams.num_objective`.');
  }
  if (!names.includes('num_subjective')) {
    await sequelize.query(
      `ALTER TABLE \`exams\` ADD COLUMN \`num_subjective\` INT NOT NULL DEFAULT 0`
    );
    console.log('✅ Added `exams.num_subjective`.');
  }
  if (!names.includes('start_time')) {
    await sequelize.query(
      `ALTER TABLE \`exams\` ADD COLUMN \`start_time\` DATETIME NULL`
    );
    console.log('✅ Added `exams.start_time`.');
  }
  if (!names.includes('registration_start_date')) {
    await sequelize.query(
      `ALTER TABLE \`exams\` ADD COLUMN \`registration_start_date\` DATETIME NULL`
    );
    console.log('✅ Added `exams.registration_start_date`.');
  }
  if (!names.includes('registration_end_date')) {
    await sequelize.query(
      `ALTER TABLE \`exams\` ADD COLUMN \`registration_end_date\` DATETIME NULL`
    );
    console.log('✅ Added `exams.registration_end_date`.');
  }
  if (!names.includes('withdrawal_last_date')) {
    await sequelize.query(
      `ALTER TABLE \`exams\` ADD COLUMN \`withdrawal_last_date\` DATETIME NULL`
    );
    console.log('✅ Added `exams.withdrawal_last_date`.');
  }
  if (!names.includes('correction_last_date')) {
    await sequelize.query(
      `ALTER TABLE \`exams\` ADD COLUMN \`correction_last_date\` DATETIME NULL`
    );
    console.log('✅ Added `exams.correction_last_date`.');
  }
  if (!names.includes('admit_card_release_date')) {
    await sequelize.query(
      `ALTER TABLE \`exams\` ADD COLUMN \`admit_card_release_date\` DATETIME NULL`
    );
    console.log('✅ Added `exams.admit_card_release_date`.');
  }
}

module.exports = ensureExamEligibilityColumns;
