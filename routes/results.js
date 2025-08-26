const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

// Result Schema
const resultSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  className: { type: String, required: true },
  term: { type: String, enum: ['first', 'second', 'third'], required: true },
  subject: { type: String, required: true },
  score: { type: Number, required: true },
  remarks: { type: String },
  date: { type: Date, default: Date.now }
});
const Result = mongoose.model('Result', resultSchema);

// Teacher sets/pushes result for a student
router.post('/set', async (req, res) => {
  try {
    const { studentId, teacherId, className, term, subject, score, remarks } = req.body;
    const result = await Result.findOneAndUpdate(
      { studentId, className, term, subject },
      { teacherId, score, remarks, date: new Date() },
      { upsert: true, new: true }
    );
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all results for a student for a term/section
router.get('/student/:studentId/:term', async (req, res) => {
  try {
    const results = await Result.find({ studentId: req.params.studentId, term: req.params.term });
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all results for a student for a term/section and className
router.get('/student/:studentId/:term/:className', async (req, res) => {
  try {
    const results = await Result.find({
      studentId: req.params.studentId,
      term: req.params.term,
      className: req.params.className
    });
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all results for a class and term (for teacher overview)
router.get('/class/:className/:term', async (req, res) => {
  try {
    const results = await Result.find({ className: req.params.className, term: req.params.term });
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;