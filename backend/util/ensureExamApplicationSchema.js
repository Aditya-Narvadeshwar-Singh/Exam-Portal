const { sequelize } = require('../config/database');

async function ensureExamApplicationSchema() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [appCols] = await sequelize.query('SHOW COLUMNS FROM `exam_applications`');
  const appNames = appCols.map((c) => c.Field);

  if (!appNames.includes('roll_10th')) {
    await sequelize.query('ALTER TABLE `exam_applications` ADD COLUMN `roll_10th` VARCHAR(64) NULL');
    console.log('✅ Added `exam_applications.roll_10th`.');
  }
  if (!appNames.includes('roll_12th')) {
    await sequelize.query('ALTER TABLE `exam_applications` ADD COLUMN `roll_12th` VARCHAR(64) NULL');
    console.log('✅ Added `exam_applications.roll_12th`.');
  }
  if (!appNames.includes('marksheet_10th_path')) {
    await sequelize.query(
      'ALTER TABLE `exam_applications` ADD COLUMN `marksheet_10th_path` VARCHAR(255) NULL'
    );
    console.log('✅ Added `exam_applications.marksheet_10th_path`.');
  }
  if (!appNames.includes('marksheet_12th_path')) {
    await sequelize.query(
      'ALTER TABLE `exam_applications` ADD COLUMN `marksheet_12th_path` VARCHAR(255) NULL'
    );
    console.log('✅ Added `exam_applications.marksheet_12th_path`.');
  }
  if (!appNames.includes('rectification_baseline')) {
    await sequelize.query(
      'ALTER TABLE `exam_applications` ADD COLUMN `rectification_baseline` TEXT NULL'
    );
    console.log('✅ Added `exam_applications.rectification_baseline`.');
  }
  if (!appNames.includes('rectified_fields')) {
    await sequelize.query(
      'ALTER TABLE `exam_applications` ADD COLUMN `rectified_fields` TEXT NULL'
    );
    console.log('✅ Added `exam_applications.rectified_fields`.');
  }

  const [regCols] = await sequelize.query('SHOW COLUMNS FROM `exam_registrations`');
  const regNames = regCols.map((c) => c.Field);
  if (!regNames.includes('application_id')) {
    await sequelize.query('ALTER TABLE `exam_registrations` ADD COLUMN `application_id` VARCHAR(32) NULL');
    await sequelize.query(
      'ALTER TABLE `exam_registrations` ADD UNIQUE INDEX `uniq_exam_reg_application_id` (`application_id`)'
    );
    console.log('✅ Added `exam_registrations.application_id`.');
  }
  if (!regNames.includes('marksheet_10_url')) {
    await sequelize.query(
      'ALTER TABLE `exam_registrations` ADD COLUMN `marksheet_10_url` VARCHAR(255) NULL'
    );
    console.log('✅ Added `exam_registrations.marksheet_10_url`.');
  }
  if (!regNames.includes('marksheet_12_url')) {
    await sequelize.query(
      'ALTER TABLE `exam_registrations` ADD COLUMN `marksheet_12_url` VARCHAR(255) NULL'
    );
    console.log('✅ Added `exam_registrations.marksheet_12_url`.');
  }
  if (!regNames.includes('rectified_fields')) {
    await sequelize.query(
      'ALTER TABLE `exam_registrations` ADD COLUMN `rectified_fields` TEXT NULL'
    );
    console.log('✅ Added `exam_registrations.rectified_fields`.');
  }
  const statusCol = regCols.find((c) => c.Field === 'status');
  if (statusCol && !String(statusCol.Type || '').includes("'Verified'")) {
    await sequelize.query(
      "ALTER TABLE `exam_registrations` MODIFY COLUMN `status` ENUM('Pending','Verified','Approved','Rejected') NOT NULL DEFAULT 'Pending'"
    );
    console.log("✅ Updated `exam_registrations.status` enum to include 'Verified'.");
  }
}

module.exports = ensureExamApplicationSchema;
