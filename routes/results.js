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
  // Structured early-years report payloads (Pre-Foundation, Kindergarten, Grade).
  // Kept separate so the existing secondary-school subject schema remains unchanged.
  reportType: { type: String, enum: ['secondary', 'pre-foundation', 'foundation', 'kindergarten', 'grade'] },
  reportData: { type: mongoose.Schema.Types.Mixed },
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


// Publication helpers. A result is considered published only when its active
// Overall record exists and the backend has explicitly marked it as pushed.
const isValidTerm = term => ['first', 'second', 'third'].includes(term);
const escapeRegex = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const classNameFilter = className => ({ $regex: `^${escapeRegex(className)}$`, $options: 'i' });

router.post('/mark-pushed', async (req, res) => {
  try {
    const { studentId, className, term } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({ success: false, error: 'A valid studentId is required.' });
    }
    if (typeof className !== 'string' || !className.trim() || !isValidTerm(term)) {
      return res.status(400).json({ success: false, error: 'A valid className and term are required.' });
    }

    const studentObjectId = new mongoose.Types.ObjectId(studentId);
    const baseFilter = {
      studentId: studentObjectId,
      className: classNameFilter(className.trim()),
      term,
      deleted: { $ne: true }
    };
    const overallRecord = await Result.findOne({ ...baseFilter, subject: 'Overall' }).select('_id');
    if (!overallRecord) {
      return res.status(409).json({ success: false, error: 'The student has no saved Overall result for this class and term. Save the result before publishing.' });
    }

    const update = await Result.updateMany(baseFilter, { $set: { pushed: true, date: new Date() } });
    const matchedCount = update.matchedCount ?? update.n ?? 0;
    if (!matchedCount) {
      return res.status(409).json({ success: false, error: 'No active result records were available to publish.' });
    }
    return res.json({
      success: true,
      studentId: String(studentObjectId),
      matchedCount,
      modifiedCount: update.modifiedCount ?? update.nModified ?? 0,
      publishedStudentIds: [String(studentObjectId)]
    });
  } catch (error) {
    console.error('Error publishing individual student result:', error);
    return res.status(500).json({ success: false, error: 'Unable to publish this student result.' });
  }
});

router.post('/mark-class-pushed', async (req, res) => {
  try {
    const { className, term, studentIds } = req.body || {};
    if (typeof className !== 'string' || !className.trim() || !isValidTerm(term)) {
      return res.status(400).json({ success: false, error: 'A valid className and term are required.' });
    }
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      return res.status(400).json({ success: false, error: 'At least one studentId is required.' });
    }

    const uniqueIds = [...new Set(studentIds.map(id => String(id)))];
    if (uniqueIds.some(id => !mongoose.Types.ObjectId.isValid(id))) {
      return res.status(400).json({ success: false, error: 'One or more studentIds are invalid.' });
    }
    const objectIds = uniqueIds.map(id => new mongoose.Types.ObjectId(id));
    const baseFilter = {
      studentId: { $in: objectIds },
      className: classNameFilter(className.trim()),
      term,
      deleted: { $ne: true }
    };

    // Require a saved Overall record for every requested student. This prevents
    // the UI from showing a successful class-wide push when some records are absent.
    const overallRecords = await Result.find({ ...baseFilter, subject: 'Overall' }).select('studentId');
    const foundIds = new Set(overallRecords.map(record => String(record.studentId)));
    const missingIds = uniqueIds.filter(id => !foundIds.has(id));
    if (missingIds.length) {
      return res.status(409).json({
        success: false,
        error: 'Some students do not have a saved Overall result for this class and term.',
        missingStudentIds: missingIds
      });
    }

    const update = await Result.updateMany(baseFilter, { $set: { pushed: true, date: new Date() } });
    const matchedCount = update.matchedCount ?? update.n ?? 0;
    if (!matchedCount) {
      return res.status(409).json({ success: false, error: 'No active result records were available to publish.' });
    }
    return res.json({
      success: true,
      className: className.trim(),
      term,
      requestedStudents: uniqueIds.length,
      matchedCount,
      modifiedCount: update.modifiedCount ?? update.nModified ?? 0,
      publishedStudentIds: uniqueIds
    });
  } catch (error) {
    console.error('Error publishing class results:', error);
    return res.status(500).json({ success: false, error: 'Unable to publish class results.' });
  }
});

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
      reportType,
      reportData,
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
    if (reportType) overallUpdate.reportType = reportType;
    if (reportData !== undefined) overallUpdate.reportData = reportData;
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

    // Early-years reports are stored in the Overall document's reportData field.
    // Do not run the secondary subject soft-delete logic for these report types.
    if (reportType !== 'pre-foundation' && reportType !== 'foundation' && reportType !== 'kindergarten' && reportType !== 'grade') {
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

    }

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