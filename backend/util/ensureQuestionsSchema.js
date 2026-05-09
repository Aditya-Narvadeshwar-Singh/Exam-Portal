const { sequelize } = require('../config/database');

async function ensureQuestionsSchema() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [tables] = await sequelize.query(
    `SELECT TABLE_NAME FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'questions'`
  );
  if (!tables.length) return;

  const [cols] = await sequelize.query(`SHOW COLUMNS FROM \`questions\``);
  const names = cols.map((c) => c.Field);
  const questionTypeCol = cols.find((c) => c.Field === 'question_type');

  if (!names.includes('question_type')) {
    await sequelize.query(
      `ALTER TABLE \`questions\` ADD COLUMN \`question_type\` ENUM('MCQ','Subjective') NOT NULL DEFAULT 'MCQ'`
    );
    console.log('✅ Added `questions.question_type`.');
  } else if (questionTypeCol && questionTypeCol.Type !== "enum('MCQ','Subjective')") {
    // Expand enum temporarily to include legacy and target values.
    await sequelize.query(
      `ALTER TABLE \`questions\`
       MODIFY \`question_type\` ENUM('Objective','Short Answer','Long Essay','MCQ','Subjective')
       NOT NULL DEFAULT 'MCQ'`
    );
    // Convert legacy values to target values.
    await sequelize.query(
      `UPDATE \`questions\`
       SET \`question_type\` = CASE
         WHEN \`question_type\` IN ('Objective', 'MCQ') THEN 'MCQ'
         ELSE 'Subjective'
       END`
    );
    // Shrink enum to final target values.
    await sequelize.query(
      `ALTER TABLE \`questions\` MODIFY \`question_type\` ENUM('MCQ','Subjective') NOT NULL DEFAULT 'MCQ'`
    );
    console.log('✅ Migrated `questions.question_type` to ENUM(\'MCQ\', \'Subjective\').');
  }

  if (!names.includes('marks')) {
    await sequelize.query(`ALTER TABLE \`questions\` ADD COLUMN \`marks\` INT NOT NULL DEFAULT 1`);
    console.log('✅ Added `questions.marks`.');
  }
  await sequelize.query(`ALTER TABLE \`questions\` MODIFY \`marks\` DECIMAL(10,2) NOT NULL DEFAULT 1.00`);

  if (!names.includes('solution')) {
    await sequelize.query(`ALTER TABLE \`questions\` ADD COLUMN \`solution\` TEXT NULL`);
    console.log('✅ Added `questions.solution`.');
  }

  await sequelize.query(`ALTER TABLE \`questions\` MODIFY \`op_a\` TEXT NULL`);
  await sequelize.query(`ALTER TABLE \`questions\` MODIFY \`op_b\` TEXT NULL`);
  await sequelize.query(`ALTER TABLE \`questions\` MODIFY \`op_c\` TEXT NULL`);
  await sequelize.query(`ALTER TABLE \`questions\` MODIFY \`op_d\` TEXT NULL`);
  await sequelize.query(`ALTER TABLE \`questions\` MODIFY \`answer\` ENUM('A','B','C','D') NULL`);

  // Hybrid evaluation support: optional correct_answer (A-D).
  // We also backfill correct_answer from the legacy `answer` to preserve behavior for existing rows.
  if (!names.includes('correct_answer')) {
    await sequelize.query(
      `ALTER TABLE \`questions\` ADD COLUMN \`correct_answer\` ENUM('A','B','C','D') NULL`
    );
    console.log('✅ Added `questions.correct_answer`.');
  }

  // Backfill (safe no-op for rows that already have correct_answer).
  await sequelize.query(
    `UPDATE \`questions\`
     SET \`correct_answer\` = \`answer\`
     WHERE \`correct_answer\` IS NULL AND \`answer\` IS NOT NULL`
  );
}

module.exports = ensureQuestionsSchema;
