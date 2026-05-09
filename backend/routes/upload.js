const express = require('express');
const router = express.Router();
const multer = require('multer');
const csv = require('csv-parser');
const fs = require('fs');
const path = require('path');
const { adminAuth } = require('../middleware/auth');
const Question = require('../models/Question');
const Subject = require('../models/Subject');

// Configure multer for file uploads
const upload = multer({
  dest: 'uploads/',
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  },
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// Bulk upload questions from CSV
router.post('/bulk-questions', adminAuth, upload.single('file'), async (req, res) => {
  let filePath = null;
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const results = [];
    const errors = [];
    const rows = [];
    filePath = req.file.path;

    // First, collect all rows from CSV
    await new Promise((resolve, reject) => {
      fs.createReadStream(filePath)
        .pipe(csv())
        .on('data', (row) => {
          rows.push(row);
        })
        .on('end', resolve)
        .on('error', reject);
    });

    // Process rows sequentially to avoid race conditions
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNumber = i + 1;
      
      try {
        // Map CSV columns to database fields
        const subjectId = parseInt(row.SubjectID || row.subject_id);
        const questionData = {
          subject_id: subjectId,
          text: row.QuestionText || row.question_text || row.text,
          op_a: row.OptA || row.op_a || row.option_a,
          op_b: row.OptB || row.op_b || row.option_b,
          op_c: row.OptC || row.op_c || row.option_c,
          op_d: row.OptD || row.op_d || row.option_d,
          answer: (row.Correct || row.correct || row.answer || '').toUpperCase(),
          correct_answer: (row.Correct || row.correct || row.answer || '').toUpperCase(),
          difficulty: row.Difficulty || row.difficulty || 'Medium'
        };

        // Validate required fields
        if (!questionData.subject_id || !questionData.text || !questionData.op_a || 
            !questionData.op_b || !questionData.op_c || !questionData.op_d || 
            !questionData.answer) {
          errors.push(`Row ${rowNumber}: Missing required fields`);
          continue;
        }

        // Validate answer is A, B, C, or D
        if (!['A', 'B', 'C', 'D'].includes(questionData.answer)) {
          errors.push(`Row ${rowNumber}: Invalid answer (must be A, B, C, or D)`);
          continue;
        }

        // Validate difficulty
        if (!['Easy', 'Medium', 'Hard'].includes(questionData.difficulty)) {
          questionData.difficulty = 'Medium';
        }

        // Validate that subject exists
        const subject = await Subject.findByPk(questionData.subject_id);
        if (!subject) {
          errors.push(`Row ${rowNumber}: Subject with ID ${questionData.subject_id} not found`);
          continue;
        }

        // Create the question
        const question = await Question.create({
          subject_id: questionData.subject_id,
          text: questionData.text,
          op_a: questionData.op_a,
          op_b: questionData.op_b,
          op_c: questionData.op_c,
          op_d: questionData.op_d,
          answer: questionData.answer,
          correct_answer: questionData.correct_answer,
          difficulty: questionData.difficulty
        });

        results.push({ row: rowNumber, id: question.id });
      } catch (error) {
        errors.push(`Row ${rowNumber}: ${error.message}`);
      }
    }

    // Clean up uploaded file
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    res.json({
      message: 'Bulk upload completed',
      success: results.length,
      errors: errors.length,
      details: {
        successful: results,
        errors: errors
      }
    });
  } catch (error) {
    // Clean up file if error occurs
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    res.status(500).json({ error: error.message });
  }
});

// Download sample CSV
router.get('/sample-csv', adminAuth, (req, res) => {
  const sampleData = [
    {
      SubjectID: '1',
      QuestionText: 'What is 2 + 2?',
      OptA: '3',
      OptB: '4',
      OptC: '5',
      OptD: '6',
      Correct: 'B',
      Difficulty: 'Easy'
    },
    {
      SubjectID: '1',
      QuestionText: 'What is the capital of France?',
      OptA: 'London',
      OptB: 'Berlin',
      OptC: 'Paris',
      OptD: 'Madrid',
      Correct: 'C',
      Difficulty: 'Easy'
    },
    {
      SubjectID: '1',
      QuestionText: 'Solve: x^2 - 5x + 6 = 0',
      OptA: 'x = 2, 3',
      OptB: 'x = 1, 6',
      OptC: 'x = -2, -3',
      OptD: 'x = 0, 5',
      Correct: 'A',
      Difficulty: 'Medium'
    }
  ];

  // Convert to CSV format
  const headers = ['SubjectID', 'QuestionText', 'OptA', 'OptB', 'OptC', 'OptD', 'Correct', 'Difficulty'];
  const csvContent = [
    headers.join(','),
    ...sampleData.map(row => headers.map(h => `"${row[h]}"`).join(','))
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=sample-questions.csv');
  res.send(csvContent);
});

module.exports = router;
