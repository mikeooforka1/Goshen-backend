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
  date: { type: Date, default: Date.now },

  // Extra fields for robust communication
  projectScore: { type: Number },
  firstCatScore: { type: Number },
  secondCatScore: { type: Number },
  examScore: { type: Number },
  totalScore: { type: Number },
  maxScore: { type: Number },
  minScore: { type: Number },
  grade: { type: String },
  remark: { type: String },

  // Meta fields
  academicYear: { type: String },
  schoolOpened: { type: Number },
  present: { type: Number },
  absent: { type: Number },
  projectDefence: { type: String },
  overallScore: { type: Number },
  average: { type: Number },
  nextTerm: { type: String },
  teacherComment: { type: String },
  signatureDate: { type: String },
  headTeacherRemark: { type: String },

  // Key ratings
  handwriting: { type: Number },
  punctuality: { type: Number },
  initiative: { type: Number },
  obedience: { type: Number },
  honesty: { type: Number },
  neatness: { type: Number },
  attentiveness: { type: Number },
  respect: { type: Number },
  attitude: { type: Number },
  creativity: { type: Number }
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

// New route to set meta information
router.post('/set-meta', async (req, res) => {
  try {
    const {
      studentId, teacherId, className, term, field, value
    } = req.body;
    const update = {};
    update[field] = value;
    const result = await Result.findOneAndUpdate(
      { studentId, className, term, subject: 'Overall' },
      { teacherId, ...update, date: new Date() },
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

// Get all results for a student for a term/section and className (case-insensitive)
router.get('/student/:studentId/:term/:className', async (req, res) => {
  try {
    const results = await Result.find({
      studentId: req.params.studentId,
      term: req.params.term,
      className: { $regex: new RegExp(`^${req.params.className}$`, 'i') }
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

// Save all result fields for a student (full result object, supports autosave)
router.post('/save-all', async (req, res) => {
  try {
    const {
      studentId,
      teacherId,
      className,
      term,
      subjects = [],
      caScores = {},
      // All possible fields from the schema:
      ...rest
    } = req.body;

    // Save main result (Overall, meta, key ratings, etc.)
    const mainUpdate = {
      teacherId,
      ...rest,
      date: new Date()
    };
    Object.keys(mainUpdate).forEach(key => {
      if (mainUpdate[key] === undefined) delete mainUpdate[key];
    });

    // Save "Overall" result document
    await Result.findOneAndUpdate(
      { studentId, className, term, subject: 'Overall' },
      mainUpdate,
      { upsert: true, new: true }
    );

    // Save subject scores (project/cat/exam/min/max/grade/remark)
    for (const subject of subjects) {
      // Gather all possible fields for this subject
      const subjectUpdate = {
        teacherId,
        className,
        term,
        studentId,
        subject,
        score: rest[`${subject}_exam`] || rest[`${subject}_score`] || rest[subject] || 0,
        projectScore: rest[`${subject}_project`] || 0,
        firstCatScore: rest[`${subject}_cat1`] || 0,
        secondCatScore: rest[`${subject}_cat2`] || 0,
        examScore: rest[`${subject}_exam`] || 0,
        totalScore:
          (Number(rest[`${subject}_project`] || 0) +
            Number(rest[`${subject}_cat1`] || 0) +
            Number(rest[`${subject}_cat2`] || 0) +
            Number(rest[`${subject}_exam`] || 0)),
        maxScore: rest[`${subject}_maxScore`],
        minScore: rest[`${subject}_minScore`],
        grade: rest[`${subject}_grade`],
        remark: rest[`${subject}_remark`],
        date: new Date()
      };
      Object.keys(subjectUpdate).forEach(key => {
        if (subjectUpdate[key] === undefined) delete subjectUpdate[key];
      });
      await Result.findOneAndUpdate(
        { studentId, className, term, subject },
        subjectUpdate,
        { upsert: true, new: true }
      );
    }

    // Save CA scores for each subject
    for (const subject of subjects) {
      if (caScores[subject] !== undefined && caScores[subject] !== '') {
        await Result.findOneAndUpdate(
          { studentId, className, term, subject: `${subject} C/A` },
          {
            teacherId,
            score: caScores[subject],
            date: new Date()
          },
          { upsert: true, new: true }
        );
      }
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all subjects for a student (returns unique subjects from their results)
router.get('/student/subjects/:studentId', async (req, res) => {
  try {
    const studentObjectId = mongoose.Types.ObjectId(req.params.studentId);
    const subjects = await Result.distinct('subject', { studentId: studentObjectId });
    res.json(subjects);
  } catch (err) {
    console.error('Error fetching subjects:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;