const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

// Question Schema (for reference)
const questionSchema = new mongoose.Schema({
  type: { type: String, required: true },
  question: { type: String, required: true },
  options: [String],
  correctAnswer: String,
  image: String, // <-- for attached images
  photo: String, // <-- for legacy/alternate field
  // ...other fields as needed
}, { _id: false });

// Exam Schema
const examSchema = new mongoose.Schema({
  title: String,
  subject: String,
  class: String,
  term: String,
  duration: Number,
  difficulty: String,
  instructions: String,
  totalMarks: Number,
  passMarks: Number,
  maxAttempts: Number,
  questionOrder: String,
  showResultsImmediately: Boolean,
  allowReview: Boolean,
  startDate: Date,
  endDate: Date,
  preventTabSwitching: Boolean,
  disableCopyPaste: Boolean,
  fullscreenMode: Boolean,
  maxTabSwitchWarnings: Number,
  questions: [questionSchema], // <-- Use questionSchema for robust validation
  status: { type: String, default: 'draft' }, // 'draft', 'published', 'scheduled'
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher' },
  photo: String, // for base64 or URL
  image: String // <-- Add image field
}, { timestamps: true });

const Exam = mongoose.model('Exam', examSchema);

// Student Exam Submission Schema
const studentExamSubmissionSchema = new mongoose.Schema({
  examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam' },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  answers: Object,
  questions: [Object], // <-- add this line
  flaggedQuestions: [Number],
  timeSpent: Number,
  violations: [String],
  submittedAt: { type: Date, default: Date.now },
  photo: String,
  term: String // <-- add this line
}, { timestamps: true });

const StudentExamSubmission = mongoose.model('StudentExamSubmission', studentExamSubmissionSchema);

// Get all exams created by a specific teacher
router.get('/teacher', async (req, res) => {
  console.log('[GET] /api/exams/teacher', req.query);
  try {
    const { teacherId } = req.query;
    if (!teacherId) {
      console.log('Missing teacherId');
      return res.status(400).json({ error: 'teacherId is required.' });
    }
    if (!mongoose.Types.ObjectId.isValid(teacherId)) {
      console.log('Invalid teacherId');
      return res.status(400).json({ error: 'Invalid teacherId.' });
    }
    const exams = await Exam.find({ createdBy: teacherId }).sort({ createdAt: -1 });
    console.log('Exams found:', exams.length);
    res.json(exams);
  } catch (err) {
    console.error('Error in /teacher:', err);
    res.status(500).json({ error: err.message });
  }
});

// Publish exam (teacher)
router.post('/publish', async (req, res) => {
  console.log('[POST] /api/exams/publish', req.body);
  try {
    const examData = req.body;
    if (!examData.class) {
      console.log('Missing class in publish');
      return res.status(400).json({ error: 'Class is required to publish the exam.' });
    }
    examData.status = 'published';

    // Convert startDate and endDate to ISO string with timezone if present
    if (examData.startDate) {
      examData.startDate = new Date(examData.startDate).toISOString();
    }
    if (examData.endDate) {
      examData.endDate = new Date(examData.endDate).toISOString();
    }

    if (typeof examData.questions === 'string') {
      try {
        examData.questions = JSON.parse(examData.questions);
      } catch (e) {
        return res.status(400).json({ error: 'Questions format is invalid JSON.' });
      }
    }

    // Remove _id if present to avoid duplicate key error
    if (examData._id) delete examData._id;

    const exam = new Exam(examData);
    await exam.save();
    console.log('Exam published:', exam._id);
    res.json({ success: true, exam });
  } catch (err) {
    console.error('Error in /publish:', err);
    res.status(400).json({ error: err.message });
  }
});

// Get all published exams for student (by class, term)
router.get('/published', async (req, res) => {
  console.log('[GET] /api/exams/published', req.query);
  try {
    const { class: className, term } = req.query;
    const now = new Date();
    const exams = await Exam.find({
      class: className,
      term,
      status: 'published',
      endDate: { $gte: now }
    }).sort({ startDate: 1 });
    console.log('Published exams found:', exams.length);
    if (!exams || exams.length === 0) {
      return res.status(404).json({ error: 'No scheduled exams found for your class and term.' });
    }
    res.json(exams);
  } catch (err) {
    console.error('Error in /published:', err);
    res.status(500).json({ error: err.message });
  }
});

// Student submits exam answers (with photo support)
router.post('/submit', async (req, res) => {
  console.log('[POST] /api/exams/submit', req.body);
  try {
    const {
      examId,
      studentId,
      answers,
      questions,
      flaggedQuestions,
      timeSpent,
      violations,
      submittedAt,
      photo,
      term
    } = req.body;

    const alreadySubmitted = await StudentExamSubmission.findOne({ examId, studentId });
    if (alreadySubmitted) {
      console.log('Already submitted:', { examId, studentId });
      return res.status(400).json({ error: 'You have already taken this exam. Retaking is not allowed.' });
    }

    const submission = new StudentExamSubmission({
      examId,
      studentId,
      answers,
      questions,
      flaggedQuestions,
      timeSpent,
      violations,
      submittedAt: submittedAt || new Date(),
      photo,
      term
    });
    await submission.save();
    console.log('Exam submitted:', submission._id);
    res.json({ success: true, message: 'Exam submitted successfully.', submission });
  } catch (err) {
    console.error('Error in /submit:', err);
    res.status(400).json({ error: err.message });
  }
});

// Save exam draft (teacher)
router.post('/save-draft', async (req, res) => {
  console.log('[POST] /api/exams/save-draft', req.body);
  try {
    const examData = req.body;
    examData.status = 'draft';

    // Convert startDate and endDate to ISO string with timezone if present
    if (examData.startDate) {
      examData.startDate = new Date(examData.startDate).toISOString();
    }
    if (examData.endDate) {
      examData.endDate = new Date(examData.endDate).toISOString();
    }

    if (typeof examData.questions === 'string') {
      try {
        examData.questions = JSON.parse(examData.questions);
      } catch (e) {
        return res.status(400).json({ error: 'Questions format is invalid JSON.' });
      }
    }

    let exam;
    if (examData._id) {
      // Update by _id if present
      exam = await Exam.findByIdAndUpdate(
        examData._id,
        { $set: examData },
        { new: true, upsert: true }
      );
      console.log('Draft updated:', exam._id);
    } else {
      // Auto-save: upsert by createdBy + title (or other unique fields)
      exam = await Exam.findOneAndUpdate(
        { createdBy: examData.createdBy, title: examData.title, status: 'draft' },
        { $set: examData },
        { new: true, upsert: true }
      );
      console.log('Auto-saved draft:', exam._id);
    }
    res.json({ success: true, exam });
  } catch (err) {
    console.error('Error in /save-draft:', err);
    res.status(400).json({ error: err.message });
  }
});

// Get all student submissions for a specific exam or student (photo included)
router.get('/submissions', async (req, res) => {
  console.log('[GET] /api/exams/submissions', req.query);
  try {
    const { examId, studentId } = req.query;
    if (!examId && !studentId) {
      console.log('Missing examId or studentId');
      return res.status(400).json({ error: 'examId or studentId is required.' });
    }
    let query = {};
    if (examId) query.examId = examId;
    if (studentId) query.studentId = studentId;

    const submissions = await StudentExamSubmission.find(query)
      .populate('studentId')
      .populate('examId');
    console.log('Submissions found:', submissions.length);
    res.json(submissions);
  } catch (err) {
    console.error('Error in /submissions:', err);
    res.status(400).json({ error: err.message });
  }
});

// Get all submissions for a specific student
router.get('/student-submissions', async (req, res) => {
  console.log('[GET] /api/exams/student-submissions', req.query);
  try {
    const { studentId } = req.query;
    if (!studentId) {
      console.log('Missing studentId');
      return res.status(400).json({ error: 'studentId is required.' });
    }
    const submissions = await StudentExamSubmission.find({ studentId })
      .populate('examId');
    console.log('Student submissions found:', submissions.length);
    res.json(submissions);
  } catch (err) {
    console.error('Error in /student-submissions:', err);
    res.status(400).json({ error: err.message });
  }
});

// Get all student submissions for all exams created by a specific teacher
router.get('/all-submissions', async (req, res) => {
  console.log('[GET] /api/exams/all-submissions', req.query);
  try {
    const { teacherId } = req.query;
    if (!teacherId) {
      console.log('Missing teacherId');
      return res.status(400).json({ error: 'teacherId is required.' });
    }
    const exams = await Exam.find({ createdBy: teacherId });
    const examIds = exams.map(exam => exam._id);
    const submissions = await StudentExamSubmission.find({ examId: { $in: examIds } })
      .populate('studentId')
      .populate('examId');
    console.log('All submissions found:', submissions.length);
    res.json(submissions);
  } catch (err) {
    console.error('Error in /all-submissions:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get categorized exams for a student (pending, taken, missed)
router.get('/categorized-exams', async (req, res) => {
  console.log('[GET] /api/exams/categorized-exams', req.query);
  try {
    const { class: className, term, studentId } = req.query;
    if (!className || !studentId) {
      console.log('Missing class or studentId');
      return res.status(400).json({ error: 'class and studentId are required.' });
    }
    const now = new Date();
    // Find all published and cancelled exams for the student's class and term
    const exams = await Exam.find({
      class: className,
      term,
      status: { $in: ['published', 'cancelled'] }
    }).sort({ startDate: 1 });
    console.log('Exams for categorization:', exams.length);

    const submissions = await StudentExamSubmission.find({ studentId });
    const takenExamIds = submissions.map(sub => sub.examId.toString());

    const pending = [];
    const taken = [];
    const missed = [];
    const cancelled = []; // <-- Add cancelled array

    exams.forEach(exam => {
      const examIdStr = exam._id.toString();
      const startDate = new Date(exam.startDate);
      const endDate = new Date(exam.endDate);

      if (exam.status === 'cancelled') {
        cancelled.push(exam); // <-- Add cancelled exams
      } else if (takenExamIds.includes(examIdStr)) {
        taken.push(exam);
      } else if (now > endDate) {
        missed.push(exam);
      } else {
        // Show all published exams that are not taken or missed as pending
        pending.push(exam);
      }
    });

    console.log('Categorized exams:', {
      pending: pending.length,
      taken: taken.length,
      missed: missed.length,
      cancelled: cancelled.length // <-- Log cancelled count
    });

    res.json({ pending, taken, missed, cancelled }); // <-- Return cancelled array
  } catch (err) {
    console.error('Error in /categorized-exams:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get all submitted exams grouped by student for a teacher
router.get('/submitted-by-student', async (req, res) => {
  console.log('[GET] /api/exams/submitted-by-student', req.query);
  try {
    const { teacherId } = req.query;
    if (!teacherId) {
      console.log('Missing teacherId');
      return res.status(400).json({ error: 'teacherId is required.' });
    }
    if (!mongoose.Types.ObjectId.isValid(teacherId)) {
      console.log('Invalid teacherId');
      return res.status(400).json({ error: 'Invalid teacherId.' });
    }
    const exams = await Exam.find({ createdBy: teacherId });
    const examIds = exams.map(exam => exam._id);

    const submissions = await StudentExamSubmission.find({ examId: { $in: examIds } })
      .populate('studentId')
      .populate('examId');
    console.log('Grouped submissions found:', submissions.length);

    const grouped = {};
    submissions.forEach(sub => {
      const studentId = sub.studentId?._id?.toString() || sub.studentId?.toString();
      if (!grouped[studentId]) {
        grouped[studentId] = {
          student: sub.studentId,
          exams: []
        };
      }
      grouped[studentId].exams.push(sub);
    });

    res.json(Object.values(grouped));
  } catch (err) {
    console.error('Error in /submitted-by-student:', err);
    res.status(500).json({ error: err.message });
  }
});

// Save exam progress draft (student exits exam)
router.post('/save-progress', async (req, res) => {
  try {
    const {
      examId,
      studentId,
      answers,
      questions,
      flaggedQuestions,
      timeSpent,
      photo,
      term
    } = req.body;

    // Upsert draft (not final submission)
    const draft = await StudentExamSubmission.findOneAndUpdate(
      { examId, studentId },
      {
        examId,
        studentId,
        answers,
        questions,
        flaggedQuestions,
        timeSpent,
        photo,
        term,
        submittedAt: null // Not submitted yet
      },
      { upsert: true, new: true }
    );
    res.json({ success: true, draft });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Finalize draft as submission
router.post('/finalize-progress', async (req, res) => {
  try {
    const { examId, studentId } = req.body;
    const draft = await StudentExamSubmission.findOne({ examId, studentId, submittedAt: null });
    if (!draft) return res.status(404).json({ error: 'No draft found.' });

    draft.submittedAt = new Date();
    await draft.save();
    res.json({ success: true, message: 'Draft finalized as submission.', submission: draft });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Cancel a published exam (teacher)
router.post('/cancel', async (req, res) => {
  console.log('[POST] /api/exams/cancel', req.body);
  try {
    const { examId } = req.body;
    if (!examId || !mongoose.Types.ObjectId.isValid(examId)) {
      return res.status(400).json({ error: 'Valid examId is required.' });
    }
    const exam = await Exam.findById(examId);
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found.' });
    }
    if (exam.status !== 'published') {
      return res.status(400).json({ error: 'Only published exams can be cancelled.' });
    }
    exam.status = 'cancelled';
    await exam.save();
    console.log('Exam cancelled:', exam._id);
    res.json({ success: true, exam });
  } catch (err) {
    console.error('Error in /cancel:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET draft exam for a teacher, class, and term
router.get('/draft', async (req, res) => {
  const { teacherId, class: className, term } = req.query;
  if (!teacherId || !className || !term) {
    return res.status(400).json({ error: 'Missing teacherId, class, or term' });
  }
  try {
    const draft = await Exam.findOne({
      createdBy: teacherId,
      class: className,
      term,
      status: 'draft'
    }).sort({ updatedAt: -1 }); // Get the latest draft
    if (!draft) return res.json({});
    res.json(draft);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;