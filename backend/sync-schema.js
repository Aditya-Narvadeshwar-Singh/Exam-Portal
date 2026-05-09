const { sequelize } = require('./config/database');

// initialize all models and associations
require('./models');

(async () => {
  try {
    console.log('Connecting to database...');
    await sequelize.authenticate();
    console.log('Connected. Syncing schema with alter:true (this may take a moment)...');
    await sequelize.sync({ alter: true });
    console.log('✅ Schema sync complete.');
  } catch (error) {
    console.error('❌ Schema sync failed:', error);
  } finally {
    await sequelize.close().catch(() => {});
    process.exit(0);
  }
})();

