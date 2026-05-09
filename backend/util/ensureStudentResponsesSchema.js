const { sequelize } = require('../config/database');

async function ensureStudentResponsesSchema() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [tables] = await sequelize.query(`SHOW TABLES LIKE 'student_responses'`);
  if (tables.length > 0) return;

  await sequelize.query(`
    CREATE TABLE \`student_responses\` (
      \`id\` INT NOT NULL AUTO_INCREMENT,
      \`attempt_id\` INT NOT NULL,
      \`question_id\` INT NOT NULL,
      \`response_text\` TEXT NULL,
      \`createdAt\` DATETIME NOT NULL,
      \`updatedAt\` DATETIME NOT NULL,
      PRIMARY KEY (\`id\`),
      UNIQUE INDEX \`student_responses_attempt_question\` (\`attempt_id\`, \`question_id\`),
      INDEX \`student_responses_attempt_id\` (\`attempt_id\`),
      INDEX \`student_responses_question_id\` (\`question_id\`),
      CONSTRAINT \`student_responses_attempt_id_fk\` FOREIGN KEY (\`attempt_id\`) REFERENCES \`attempts\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT \`student_responses_question_id_fk\` FOREIGN KEY (\`question_id\`) REFERENCES \`questions\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('✅ Created table `student_responses`.');
}

module.exports = ensureStudentResponsesSchema;
