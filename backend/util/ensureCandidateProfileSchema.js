const { sequelize } = require('../config/database');

async function ensureCandidateProfileSchema() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [rows] = await sequelize.query("SHOW TABLES LIKE 'candidate_profiles'");
  if (rows.length === 0) {
    await sequelize.query(`
      CREATE TABLE \`candidate_profiles\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`user_id\` INT NOT NULL,
        \`full_name\` VARCHAR(120) NOT NULL,
        \`gender\` VARCHAR(16) NOT NULL,
        \`category\` VARCHAR(32) NOT NULL,
        \`dob\` DATE NOT NULL,
        \`roll_10th\` VARCHAR(64) NOT NULL,
        \`roll_12th\` VARCHAR(64) NOT NULL,
        \`marks_10th\` DECIMAL(5,2) NOT NULL,
        \`marks_12th\` DECIMAL(5,2) NOT NULL,
        \`marksheet_10_url\` VARCHAR(255) NULL,
        \`marksheet_12_url\` VARCHAR(255) NULL,
        \`createdAt\` DATETIME NOT NULL,
        \`updatedAt\` DATETIME NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uniq_candidate_profile_user\` (\`user_id\`),
        CONSTRAINT \`fk_candidate_profiles_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
    console.log('✅ Created `candidate_profiles` table.');
    return;
  }

  const [cols] = await sequelize.query('SHOW COLUMNS FROM `candidate_profiles`');
  const names = cols.map((c) => c.Field);
  if (!names.includes('marksheet_10_url')) {
    await sequelize.query(
      'ALTER TABLE `candidate_profiles` ADD COLUMN `marksheet_10_url` VARCHAR(255) NULL'
    );
    console.log('✅ Added `candidate_profiles.marksheet_10_url`.');
  }
  if (!names.includes('marksheet_12_url')) {
    await sequelize.query(
      'ALTER TABLE `candidate_profiles` ADD COLUMN `marksheet_12_url` VARCHAR(255) NULL'
    );
    console.log('✅ Added `candidate_profiles.marksheet_12_url`.');
  }
}

module.exports = ensureCandidateProfileSchema;
