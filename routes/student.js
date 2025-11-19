const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

// Define ExamType schema and model inside this file
const ExamTypeSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true }
});
const ExamType = mongoose.model('ExamType', ExamTypeSchema);

// GET /api/student/exam-types (fetch from DB)
router.get('/exam-types', async (req, res) => {
  try {
    const examTypes = await ExamType.find().select('name -_id');
    res.json(examTypes.map(e => e.name));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch exam types' });
  }
});

module.exports = router;