const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const { sequelize } = require('./config/database');
const ensureOtpsSchema = require('./util/ensureOtpsSchema');
const ensureExamEligibilityColumns = require('./util/ensureExamEligibilityColumns');
const ensureQuestionsSchema = require('./util/ensureQuestionsSchema');
const ensureStudentResponsesSchema = require('./util/ensureStudentResponsesSchema');
const ensureExamApplicationSchema = require('./util/ensureExamApplicationSchema');
const ensureCandidateProfileSchema = require('./util/ensureCandidateProfileSchema');
const ensureExamRegistrationApprovalSchema = require('./util/ensureExamRegistrationApprovalSchema');
const ensureExamTimelineSchema = require('./util/ensureExamTimelineSchema');
const ensureExamResponsesSchema = require('./util/ensureExamResponsesSchema');
const ensureResultSchema = require('./util/ensureResultSchema');
const ensureExamWeightsSchema = require('./util/ensureExamWeightsSchema');
const ensureResultScorePrecision = require('./util/ensureResultScorePrecision');

// Import models to initialize associations
require('./models');

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/subjects', require('./routes/subjects'));
app.use('/api/questions', require('./routes/questions'));
app.use('/api/exams', require('./routes/exams'));
app.use('/api/results', require('./routes/results'));
app.use('/api/upload', require('./routes/upload'));
app.use('/api/attempts', require('./routes/attempts'));
app.use('/api/proctoring', require('./routes/proctoring'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/registrations', require('./routes/registrations'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/exam-applications', require('./routes/examApplications'));
app.use('/api/applications', require('./routes/applications'));
app.use('/api/candidate-profile', require('./routes/candidateProfile'));
app.use('/api/admin', require('./routes/admin'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Exam Portal API is running' });
});

const PORT = process.env.PORT || 5000;

// Sync database and start server
sequelize.authenticate()
  .then(() => {
    console.log('✅ Database connection established successfully.');
    // Avoid destructive ALTERs on existing databases; creates missing tables only.
    return sequelize.sync({ alter: false });
  })
  .then(() => ensureOtpsSchema())
  .then(() => ensureExamEligibilityColumns())
  .then(() => ensureExamApplicationSchema())
  .then(() => ensureExamRegistrationApprovalSchema())
  .then(() => ensureExamTimelineSchema())
  .then(() => ensureCandidateProfileSchema())
  .then(() => ensureQuestionsSchema())
  .then(() => ensureStudentResponsesSchema())
  .then(() => ensureExamResponsesSchema())
  .then(() => ensureResultSchema())
  .then(() => ensureExamWeightsSchema())
  .then(() => ensureResultScorePrecision())
  .then(() => {
    const start = (port) => {
      const server = app.listen(port, () => {
        console.log(`🚀 Server running on port ${port}`);
      });
      server.on('error', (err) => {
        if (err && err.code === 'EADDRINUSE') {
          console.warn(`⚠️ Port ${port} in use, trying ${port + 1}...`);
          start(port + 1);
          return;
        }
        throw err;
      });
    };

    start(parseInt(PORT, 10));
  })
  .catch((error) => {
    console.error('❌ Unable to connect to the database:', error);
    process.exit(1);
  });

module.exports = app;
