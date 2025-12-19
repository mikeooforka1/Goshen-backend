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
  score: { type: mongoose.Schema.Types.Mixed, required: true },        // <--- changed
  remarks: { type: String },
  date: { type: Date, default: Date.now },

  // Extra fields for robust communication
  projectScore: { type: mongoose.Schema.Types.Mixed },                 // <--- changed
  firstCatScore: { type: mongoose.Schema.Types.Mixed },                // <--- changed
  secondCatScore: { type: mongoose.Schema.Types.Mixed },               // <--- changed
  examScore: { type: mongoose.Schema.Types.Mixed },                    // <--- changed
  totalScore: { type: mongoose.Schema.Types.Mixed },                   // <--- changed
  maxScore: { type: mongoose.Schema.Types.Mixed },                     // <--- changed
  minScore: { type: mongoose.Schema.Types.Mixed },                     // <--- changed
  grade: { type: String },
  remark: { type: String },

  // Meta fields
  academicYear: { type: String },
  schoolOpened: { type: Number },
  present: { type: Number },
  absent: { type: mongoose.Schema.Types.Mixed }, // <-- allow both number and string
  projectDefence: { type: String },
  overallScore: { type: mongoose.Schema.Types.Mixed },                 // <--- changed
  average: { type: mongoose.Schema.Types.Mixed },                      // <--- changed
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
  creativity: { type: Number },

  // Pushed status
  pushed: { type: Boolean, default: false },

  // Soft delete
  deleted: { type: Boolean, default: false },
});
const Result = mongoose.model('Result', resultSchema);

// Teacher sets/pushes result for a student
router.post('/set', async (req, res) => {
  try {
    const { studentId, teacherId, className, term, subject, score, remarks } = req.body;
    const result = await Result.findOneAndUpdate(
      { studentId, className, term, subject },
      { teacherId, score, remarks, date: new Date(), pushed: true },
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
      { teacherId, ...update, date: new Date(), pushed: true },
      { upsert: true, new: true }
    );
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark all results for a student as pushed (for "Push All" action)
router.post('/mark-pushed', async (req, res) => {
  try {
    const { studentId, className, term } = req.body;
    await Result.updateMany(
      { studentId, className, term },
      { $set: { pushed: true } }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all results for a student for a term/section
router.get('/student/:studentId/:term', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.studentId)) {
      return res.status(400).json({ error: 'Invalid studentId' });
    }
    const filter = { 
      studentId: req.params.studentId, 
      term: req.params.term,
      deleted: { $ne: true } // <-- Ensures only non-deleted results
    };
    if (req.query.pushed === 'true') filter.pushed = true;

    const results = await Result.find(filter);
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all results for a student for a term/section and className (case-insensitive)
router.get('/student/:studentId/:term/:className', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.studentId)) {
      return res.status(400).json({ error: 'Invalid studentId' });
    }
    const filter = {
      studentId: req.params.studentId,
      term: req.params.term,
      className: { $regex: new RegExp(`^${req.params.className}$`, 'i') },
      deleted: { $ne: true }
    };
    if (req.query.pushed === 'true') filter.pushed = true;

    const results = await Result.find(filter);
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all results for a class and term (for teacher overview)
router.get('/class/:className/:term', async (req, res) => {
  try {
    const filter = {
      className: req.params.className,
      term: req.params.term,
      deleted: { $ne: true } // <-- Ensures only non-deleted results
    };
    const results = await Result.find(filter);
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Save all result fields for a student (full result object, supports autosave)
router.post('/save-all', async (req, res) => {
  console.log('Received payload:', req.body);
  try {
    const {
      studentId,
      teacherId,
      className,
      term,
      subjects = [],
      caScores = {},
      pushed, // allow explicit push from frontend
      // All possible fields from the schema:
      ...rest
    } = req.body;

    // Only set pushed if explicitly provided
    const updatePushed = typeof pushed === 'boolean';

    // --- PATCH: Ensure absent is saved as '(nil)' if value is 0 or '0' ---
    if (rest.absent === 0 || rest.absent === '0') {
      rest.absent = '(nil)';
    }
    // ---------------------------------------------------------------

    // Save "Overall" result document (includes meta, key ratings, comments, etc.)
    const overallUpdate = {
      teacherId,
      ...rest,
      date: new Date(),
    };
    if (updatePushed) overallUpdate.pushed = pushed;
    Object.keys(overallUpdate).forEach(key => {
      if (overallUpdate[key] === undefined || overallUpdate[key] === null) delete overallUpdate[key];
      // Do NOT delete if value is 0 or '(nil)'
    });

    await Result.findOneAndUpdate(
      { studentId, className, term, subject: 'Overall' },
      overallUpdate,
      { upsert: true, new: true }
    );

    // Save subject scores (project/cat/exam/min/max/grade/remark)
    for (const subject of subjects) {
      // Check if this subject is soft-deleted for this student/class/term
      const existing = await Result.findOne({
        studentId,
        className,
        term,
        subject
      });
      if (existing && existing.deleted) {
        // Skip saving if soft-deleted
        continue;
      }
      const subjectUpdate = {
        teacherId,
        className,
        term,
        studentId,
        subject,
        score: rest[`${subject}_exam`] ?? rest[`${subject}_score`] ?? rest[subject] ?? 0,
        projectScore: rest[`${subject}_project`] ?? 0,
        firstCatScore: rest[`${subject}_cat1`] ?? 0,
        secondCatScore: rest[`${subject}_cat2`] ?? 0,
        examScore: rest[`${subject}_exam`] ?? 0,
        totalScore:
          (Number(rest[`${subject}_project`] ?? 0) +
            Number(rest[`${subject}_cat1`] ?? 0) +
            Number(rest[`${subject}_cat2`] ?? 0) +
            Number(rest[`${subject}_exam`] ?? 0)),
        maxScore: rest[`${subject}_maxScore`] !== undefined ? rest[`${subject}_maxScore`] : '', // <-- updated
        minScore: rest[`${subject}_minScore`] !== undefined ? rest[`${subject}_minScore`] : '', // <-- updated
        grade: rest[`${subject}_grade`] ?? '',
        remark: rest[`${subject}_remark`] ?? '',
        date: new Date(),
      };
      if (updatePushed) subjectUpdate.pushed = pushed;
      Object.keys(subjectUpdate).forEach(key => {
        if (subjectUpdate[key] === undefined) delete subjectUpdate[key];
      });
      console.log('Saving subjectUpdate:', subjectUpdate);
      await Result.findOneAndUpdate(
        { studentId, className, term, subject },
        subjectUpdate,
        { upsert: true, new: true }
      );
    }

    // Save CA scores for each subject
    for (const subject of subjects) {
      if (caScores[subject] !== undefined && caScores[subject] !== '') {
        const caUpdate = {
          teacherId,
          score: caScores[subject],
          date: new Date(),
        };
        if (updatePushed) caUpdate.pushed = pushed;
        await Result.findOneAndUpdate(
          { studentId, className, term, subject: `${subject} C/A` },
          caUpdate,
          { upsert: true, new: true }
        );
      }
    }

    // After saving all tray subjects, soft-delete any subject results not in the tray (except 'Overall' and CA)
    await Result.updateMany(
      {
        studentId,
        className,
        term,
        subject: { $nin: subjects.concat(subjects.map(s => `${s} C/A`)).concat(['Overall']) }
      },
      { $set: { deleted: true } }
    );

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all subjects for a student (returns unique subjects from their results)
router.get('/student/subjects/:studentId', async (req, res) => {
  try {
    // Remove ObjectId validation and conversion
    const subjects = await Result.distinct('subject', { studentId: req.params.studentId });
    res.json(subjects);
  } catch (err) {
    console.error('Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// New route to save each subject's scores individually
router.post('/save-subject-scores', async (req, res) => {
  try {
    const { studentId, teacherId, className, term, subjects } = req.body;

    // Save each subject's scores
    for (const subject of subjects) {
      await Result.create({
        studentId,
        teacherId,
        className,
        term,
        subject,
        project: req.body[`${subject}_project`],
        cat1: req.body[`${subject}_cat1`],
        cat2: req.body[`${subject}_cat2`],
        exam: req.body[`${subject}_exam`],
        maxScore: req.body[`${subject}_maxScore`],
        minScore: req.body[`${subject}_minScore`],
        grade: req.body[`${subject}_grade`],
        remark: req.body[`${subject}_remark`],
      });
    }

    // Save key ratings and comments
    // Save overall result and meta fields as you already do

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// In your backend (results.js)
router.post('/delete-subject', async (req, res) => {
  const { className, term, subject, studentId } = req.body;
  const filter = {
    className,
    term,
    subject
  };
  if (studentId) {
    filter.studentId = studentId;
  }
  await Result.updateMany(
    filter,
    { $set: { deleted: true } }
  );
  res.json({ success: true });
});

// Add a subject for a student immediately (if not already present)
router.post('/add-subject', async (req, res) => {
  try {
    const { studentId, teacherId, className, term, subject } = req.body;
    if (!studentId || !teacherId || !className || !term || !subject) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    // Only create if not found at all (never restore soft-deleted)
    let result = await Result.findOne({
      studentId,
      className,
      term,
      subject
    });
    if (!result) {
      // Create new if not found
      result = await Result.create({
        studentId,
        teacherId,
        className,
        term,
        subject,
        score: 0,
        deleted: false
      });
      return res.json({ success: true, result });
    } else if (result.deleted) {
      // If soft-deleted, do NOT restore
      return res.status(403).json({ error: 'Subject was deleted and cannot be restored.' });
    }
    // If already exists and not deleted, do nothing
    return res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;