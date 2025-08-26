const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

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
  questions: [Object], // Array of question objects
  status: { type: String, default: 'draft' }, // 'draft', 'published', 'scheduled'
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher' },
  photo: String // for base64 or URL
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
  try {
    const { teacherId } = req.query;
    if (!teacherId) {
      return res.status(400).json({ error: 'teacherId is required.' });
    }
    if (!mongoose.Types.ObjectId.isValid(teacherId)) {
      return res.status(400).json({ error: 'Invalid teacherId.' });
    }
    const exams = await Exam.find({ createdBy: teacherId }).sort({ createdAt: -1 });
    res.json(exams);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Publish exam (teacher)
router.post('/publish', async (req, res) => {
  try {
    const examData = req.body;
    // Ensure class is provided
    if (!examData.class) {
      return res.status(400).json({ error: 'Class is required to publish the exam.' });
    }
    examData.status = 'published';
    // Optionally, validate teacherId and other fields here

    // Save the exam for the specified class
    const exam = new Exam(examData);
    await exam.save();

    res.json({ success: true, exam });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get all published exams for student (by class, term, and schedule)
router.get('/published', async (req, res) => {
  try {
    const { class: className, term } = req.query;
    const now = new Date();
    // Find all published exams for the class and term, scheduled for now or future
    const exams = await Exam.find({
      class: className,
      term,
      status: 'published',
      endDate: { $gte: now } // Show exams that are still available or upcoming
    }).sort({ startDate: 1 });
    if (!exams || exams.length === 0) {
      return res.status(404).json({ error: 'No scheduled exams found for your class and term.' });
    }
    res.json(exams);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Student submits exam answers (with photo support)
router.post('/submit', async (req, res) => {
  try {
    const {
      examId,
      studentId,
      answers,
      questions, // <-- accept questions
      flaggedQuestions,
      timeSpent,
      violations,
      submittedAt,
      photo,
      term // <-- accept term
    } = req.body;

    // Check if this student has already submitted for this exam
    const alreadySubmitted = await StudentExamSubmission.findOne({ examId, studentId });
    if (alreadySubmitted) {
      return res.status(400).json({ error: 'You have already taken this exam. Retaking is not allowed.' });
    }

    const submission = new StudentExamSubmission({
      examId,
      studentId,
      answers,
      questions, // <-- save questions
      flaggedQuestions,
      timeSpent,
      violations,
      submittedAt: submittedAt || new Date(),
      photo,
      term // <-- save term
    });
    await submission.save();
    res.json({ success: true, message: 'Exam submitted successfully.', submission });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Save exam draft (teacher)
router.post('/save-draft', async (req, res) => {
  try {
    const examData = req.body;
    examData.status = 'draft';

    // If examData contains _id, update existing draft; else, create new
    let exam;
    if (examData._id) {
      exam = await Exam.findByIdAndUpdate(
        examData._id,
        { $set: examData },
        { new: true, upsert: true }
      );
    } else {
      exam = new Exam(examData);
      await exam.save();
    }

    res.json({ success: true, exam });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get all student submissions for a specific exam or student (photo included)
router.get('/submissions', async (req, res) => {
  try {
    const { examId, studentId } = req.query;
    if (!examId && !studentId) {
      return res.status(400).json({ error: 'examId or studentId is required.' });
    }
    let query = {};
    if (examId) query.examId = examId;
    if (studentId) query.studentId = studentId;

    const submissions = await StudentExamSubmission.find(query)
      .populate('studentId')
      .populate('examId');
    res.json(submissions); // photo field is included in response
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get all submissions for a specific student
router.get('/student-submissions', async (req, res) => {
  try {
    const { studentId } = req.query;
    if (!studentId) {
      return res.status(400).json({ error: 'studentId is required.' });
    }
    const submissions = await StudentExamSubmission.find({ studentId })
      .populate('examId');
    res.json(submissions);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get all student submissions for all exams created by a specific teacher
router.get('/all-submissions', async (req, res) => {
  try {
    const { teacherId } = req.query;
    if (!teacherId) {
      return res.status(400).json({ error: 'teacherId is required.' });
    }
    // Find all exams created by this teacher
    const exams = await Exam.find({ createdBy: teacherId });
    const examIds = exams.map(exam => exam._id);

    // Find all submissions for these exams
    const submissions = await StudentExamSubmission.find({ examId: { $in: examIds } })
      .populate('studentId')
      .populate('examId');
    res.json(submissions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get categorized exams for a student (pending, taken, missed)
router.get('/categorized-exams', async (req, res) => {
  try {
    const { class: className, term, studentId } = req.query;
    if (!className || !studentId) {
      return res.status(400).json({ error: 'class and studentId are required.' });
    }
    const now = new Date();

    // Get all published exams for the class and term
    const exams = await Exam.find({
      class: className,
      term,
      status: 'published'
    }).sort({ startDate: 1 });

    // Get all submissions for this student
    const submissions = await StudentExamSubmission.find({ studentId });
    const takenExamIds = submissions.map(sub => sub.examId.toString());

    // Categorize exams
    const pending = [];
    const taken = [];
    const missed = [];

    exams.forEach(exam => {
      const examIdStr = exam._id.toString();
      const startDate = new Date(exam.startDate);
      const endDate = new Date(exam.endDate);

      if (takenExamIds.includes(examIdStr)) {
        taken.push(exam);
      } else if (now > endDate) {
        missed.push(exam);
      } else if (now >= startDate && now <= endDate) {
        pending.push(exam);
      }
    });

    res.json({ pending, taken, missed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all submitted exams grouped by student for a teacher
router.get('/submitted-by-student', async (req, res) => {
  try {
    const { teacherId } = req.query;
    if (!teacherId) {
      return res.status(400).json({ error: 'teacherId is required.' });
    }
    if (!mongoose.Types.ObjectId.isValid(teacherId)) {
      return res.status(400).json({ error: 'Invalid teacherId.' });
    }
    // Find all exams created by this teacher
    const exams = await Exam.find({ createdBy: teacherId });
    const examIds = exams.map(exam => exam._id);

    // Find all submissions for these exams, populate student and exam
    const submissions = await StudentExamSubmission.find({ examId: { $in: examIds } })
      .populate('studentId')
      .populate('examId');
    // Each submission includes: answers, questions, term, photo, flaggedQuestions, timeSpent, violations, submittedAt, etc.

    // Group submissions by student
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

module.exports = router;