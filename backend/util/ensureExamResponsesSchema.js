const { sequelize } = require('../config/database');

async function ensureExamResponsesSchema() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [tables] = await sequelize.query(`SHOW TABLES LIKE 'exam_responses'`);
  if (tables.length === 0) {
    // Create as close as possible to the Sequelize model.
    await sequelize.query(`
      CREATE TABLE \`exam_responses\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`attempt_id\` INT NOT NULL,
        \`exam_id\` INT NOT NULL,
        \`user_id\` INT NOT NULL,
        \`question_id\` INT NOT NULL,
        \`student_answer\` TEXT NULL,
        \`evaluation_method\` ENUM('exact_match','ai_evaluated') NOT NULL DEFAULT 'exact_match',
        \`system_score\` DECIMAL(10,2) NULL,
        \`ai_suggested_score\` DECIMAL(10,2) NULL,
        \`max_marks\` DECIMAL(10,2) NOT NULL DEFAULT 1.00,
        \`ai_suggested_feedback\` TEXT NULL,
        \`admin_verified\` TINYINT(1) NOT NULL DEFAULT 0,
        \`admin_verified_by\` INT NULL,
        \`admin_overridden_score\` DECIMAL(10,2) NULL,
        \`final_score\` DECIMAL(10,2) NULL,
        \`createdAt\` DATETIME NOT NULL,
        \`updatedAt\` DATETIME NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uniq_exam_responses_attempt_question\` (\`attempt_id\`, \`question_id\`),
        INDEX \`exam_responses_attempt_id\` (\`attempt_id\`),
        INDEX \`exam_responses_exam_id\` (\`exam_id\`),
        INDEX \`exam_responses_question_id\` (\`question_id\`),
        INDEX \`exam_responses_user_id\` (\`user_id\`),
        CONSTRAINT \`fk_exam_responses_attempt_id\` FOREIGN KEY (\`attempt_id\`) REFERENCES \`attempts\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`fk_exam_responses_exam_id\` FOREIGN KEY (\`exam_id\`) REFERENCES \`exams\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`fk_exam_responses_user_id\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`fk_exam_responses_question_id\` FOREIGN KEY (\`question_id\`) REFERENCES \`questions\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    console.log('✅ Created table `exam_responses`.');
    return;
  }

  const [cols] = await sequelize.query('SHOW COLUMNS FROM `exam_responses`');
  const names = cols.map((c) => c.Field);

  const addColIfMissing = async (sql, name) => {
    if (names.includes(name)) return;
    await sequelize.query(sql);
    console.log(`✅ Added \`exam_responses.${name}\`.`);
  };

  await addColIfMissing(
    `ALTER TABLE \`exam_responses\` ADD COLUMN \`evaluation_method\` ENUM('exact_match','ai_evaluated') NOT NULL DEFAULT 'exact_match'`,
    'evaluation_method'
  );
  await addColIfMissing(`ALTER TABLE \`exam_responses\` ADD COLUMN \`student_answer\` TEXT NULL`, 'student_answer');
  await addColIfMissing(`ALTER TABLE \`exam_responses\` ADD COLUMN \`system_score\` INT NULL`, 'system_score');
  await sequelize.query('ALTER TABLE `exam_responses` MODIFY `system_score` DECIMAL(10,2) NULL');
  await addColIfMissing(
    `ALTER TABLE \`exam_responses\` ADD COLUMN \`ai_suggested_score\` DECIMAL(10,2) NULL`,
    'ai_suggested_score'
  );
  await sequelize.query('ALTER TABLE `exam_responses` MODIFY `ai_suggested_score` DECIMAL(10,2) NULL');
  await addColIfMissing(
    'ALTER TABLE `exam_responses` ADD COLUMN `max_marks` DECIMAL(10,2) NOT NULL DEFAULT 1.00',
    'max_marks'
  );
  await sequelize.query('ALTER TABLE `exam_responses` MODIFY `max_marks` DECIMAL(10,2) NOT NULL DEFAULT 1.00');
  await addColIfMissing(
    `ALTER TABLE \`exam_responses\` ADD COLUMN \`ai_suggested_feedback\` TEXT NULL`,
    'ai_suggested_feedback'
  );
  await addColIfMissing(
    `ALTER TABLE \`exam_responses\` ADD COLUMN \`admin_verified\` TINYINT(1) NOT NULL DEFAULT 0`,
    'admin_verified'
  );
  await addColIfMissing(`ALTER TABLE \`exam_responses\` ADD COLUMN \`admin_verified_by\` INT NULL`, 'admin_verified_by');
  await addColIfMissing(
    `ALTER TABLE \`exam_responses\` ADD COLUMN \`admin_overridden_score\` DECIMAL(10,2) NULL`,
    'admin_overridden_score'
  );
  await sequelize.query('ALTER TABLE `exam_responses` MODIFY `admin_overridden_score` DECIMAL(10,2) NULL');
  await addColIfMissing(`ALTER TABLE \`exam_responses\` ADD COLUMN \`final_score\` DECIMAL(10,2) NULL`, 'final_score');
  await sequelize.query('ALTER TABLE `exam_responses` MODIFY `final_score` DECIMAL(10,2) NULL');
}

module.exports = ensureExamResponsesSchema;

