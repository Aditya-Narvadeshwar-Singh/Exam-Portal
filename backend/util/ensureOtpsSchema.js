const { sequelize } = require('../config/database');

/**
 * sequelize.sync({ alter: false }) does not add new columns to existing tables.
 * Ensures `otps` matches the Sequelize model: `email`, `otp`, `createdAt` only.
 * - Merges legacy `code` → `otp`
 * - Drops legacy `expires_at` (TTL handled via `createdAt` + app logic; Sequelize does not set `expires_at`)
 */
async function ensureOtpsSchema() {
  if (sequelize.getDialect() !== 'mysql') return;

  const [tables] = await sequelize.query(
    `SELECT TABLE_NAME FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'otps'`
  );

  if (!tables.length) {
    await sequelize.query(`
      CREATE TABLE \`otps\` (
        \`id\` INTEGER NOT NULL AUTO_INCREMENT,
        \`email\` VARCHAR(255) NOT NULL,
        \`otp\` VARCHAR(6) NOT NULL,
        \`createdAt\` DATETIME NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`otps_email_unique\` (\`email\`),
        KEY \`otps_created_at\` (\`createdAt\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created table `otps`.');
    return;
  }

  let [colRows] = await sequelize.query(`SHOW COLUMNS FROM \`otps\``);
  let names = colRows.map((c) => c.Field);

  const hasOtp = names.includes('otp');
  const hasCode = names.includes('code');

  if (hasCode && !hasOtp) {
    await sequelize.query(
      `ALTER TABLE \`otps\` CHANGE COLUMN \`code\` \`otp\` VARCHAR(6) NOT NULL`
    );
    console.log('✅ Renamed `otps.code` → `otps.otp` (aligned with Sequelize model).');
  } else if (hasCode && hasOtp) {
    await sequelize.query(`
      UPDATE \`otps\` SET \`otp\` = \`code\`
      WHERE (\`otp\` IS NULL OR \`otp\` = '') AND \`code\` IS NOT NULL AND \`code\` != ''
    `);
    await sequelize.query(`ALTER TABLE \`otps\` DROP COLUMN \`code\``);
    console.log('✅ Dropped legacy `otps.code` (using `otp` only).');
  } else if (!hasOtp) {
    await sequelize.query(`ALTER TABLE \`otps\` ADD COLUMN \`otp\` VARCHAR(6) NULL`);
    await sequelize.query(`UPDATE \`otps\` SET \`otp\` = '000000' WHERE \`otp\` IS NULL`);
    await sequelize.query(`ALTER TABLE \`otps\` MODIFY \`otp\` VARCHAR(6) NOT NULL`);
    console.log('✅ Added missing column `otp` to `otps`.');
  }

  ;[colRows] = await sequelize.query(`SHOW COLUMNS FROM \`otps\``);
  names = colRows.map((c) => c.Field);
  if (names.includes('expires_at')) {
    await sequelize.query(`ALTER TABLE \`otps\` DROP COLUMN \`expires_at\``);
    console.log('✅ Dropped legacy `otps.expires_at` (expiry uses `createdAt` + server logic).');
  }
}

module.exports = ensureOtpsSchema;
