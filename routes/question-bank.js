const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

// Question Schema
const questionSchema = new mongoose.Schema({
  question: { type: String, required: true },
  subject: { type: String, required: true },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], required: true },
  type: { type: String, enum: ['multiple-choice', 'true-false', 'short-answer', 'essay'], required: true },
  options: [String],
  correctAnswer: { type: String, required: true },
  points: { type: Number, default: 1 }
}, { timestamps: true });

const Question = mongoose.model('QuestionBank', questionSchema);

// GET /api/question-bank?page=1&limit=20 (no limit if not specified)
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = req.query.limit ? parseInt(req.query.limit) : 0; // 0 means no limit in MongoDB
    const skip = (page - 1) * (limit || 0);
    const query = Question.find().sort({ createdAt: -1 });
    if (limit > 0) query.skip(skip).limit(limit);
    const questions = await query.exec();
    res.json(questions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/question-bank (no limit on number of questions stored)
router.post('/', async (req, res) => {
  try {
    const { question, subject, difficulty, type, options, correctAnswer, points } = req.body;
    const newQuestion = await Question.create({
      question,
      subject,
      difficulty,
      type,
      options,
      correctAnswer,
      points
    });
    res.json(newQuestion);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;