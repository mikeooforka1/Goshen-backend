const express = require('express');
const User = require('../models/User');
const router = express.Router();

const escapeRegex = (str) => (str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildClassRegex = (classNameStr) => {
  if (!classNameStr) return new RegExp("^$", "i");
  const noSpaces = classNameStr.trim().replace(/\s+/g, "");
  const escaped = escapeRegex(noSpaces);
  const pattern = "^\\s*" + escaped.split("").join("\\s*") + "\\s*$";
  return new RegExp(pattern, "i");
};

// Get all unique class names with student count and teacher info
router.get('/class-list', async (req, res) => {
  try {
    // Get all unique class names, filter out empty/null
    let classNames = await User.distinct('className');
    classNames = classNames.filter(Boolean); // Remove falsy values
    console.log('Class names found:', classNames);

    const classList = await Promise.all(
      classNames.map(async (className) => {
        const studentCount = await User.countDocuments({ className, role: 'student' });
        const teacher = await User.findOne({ className, role: 'teacher' });
        return {
          className,
          studentCount,
          teacherName: teacher ? teacher.name : null,
          teacherId: teacher ? teacher._id : null,
        };
      })
    );
    res.json(classList);
  } catch (err) {
    console.error('Error in GET /api/user/class-list:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- ALL STUDENTS IN A CLASS (ALL TERMS) ---
// Returns all students in a class, regardless of term
router.get('/class/:className/all/students', async (req, res) => {
  try {
    const classRegex = buildClassRegex(req.params.className);
    const students = await User.find({ className: classRegex, role: 'student' }).select('-token');
    res.json(students);
  } catch (err) {
    console.error('Error in GET /api/user/class/:className/all/students:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get user profile by ID (student, teacher, or admin)
router.get('/:id', async (req, res) => {
  console.log('[GET] /api/user/:id', req.params);
  try {
    const user = await User.findById(req.params.id).select('-token');
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!['student', 'teacher', 'admin'].includes(user.role)) return res.status(403).json({ error: 'Access denied' });
    res.json(user);
  } catch (err) {
    console.error('Error in GET /:id:', err);
    res.status(500).json({ error: err.message });
  }
});

// Update user profile by ID (student, teacher, or admin)
router.put('/:id', async (req, res) => {
  console.log('[PUT] /api/user/:id', req.params, req.body);
  try {
    const updateData = {};
    if (req.body.name) updateData.name = req.body.name.trim();
    if (req.body.className) updateData.className = req.body.className.trim();
    if (req.body.token) updateData.token = req.body.token.trim();
    if (req.body.photo) updateData.photo = req.body.photo;
    if (req.body.term) {
      if (!['first', 'second', 'third'].includes(req.body.term)) {
        return res.status(400).json({ error: 'Term must be first, second, or third.' });
      }
      updateData.term = req.body.term.trim().toLowerCase();
    }
    if (req.body.role && !['student', 'teacher', 'admin'].includes(req.body.role)) {
      return res.status(400).json({ error: 'Role must be student, teacher, or admin.' });
    }
    if (req.body.role) updateData.role = req.body.role.trim().toLowerCase();

    const updated = await User.findByIdAndUpdate(req.params.id, updateData, { new: true }).select('-token');
    if (!updated) return res.status(404).json({ error: 'User not found' });
    res.json(updated);
  } catch (err) {
    console.error('Error in PUT /:id:', err);
    res.status(500).json({ error: err.message });
  }
});

// Delete user by ID (admin, teacher, or student)
router.delete('/:id', async (req, res) => {
  console.log('[DELETE] /api/user/:id', req.params);
  try {
    await User.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Error in DELETE /:id:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get all students in a class (for teacher or admin access)
router.get('/class/:className/:term/students', async (req, res) => {
  console.log('[GET] /api/user/class/:className/:term/students', req.params);
  try {
    const classRegex = buildClassRegex(req.params.className);
    const students = await User.find({ className: classRegex, role: 'student', term: req.params.term });
    res.json(students);
  } catch (err) {
    console.error('Error in GET /class/:className/:term/students:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get teacher for a class and term (for student or admin access)
router.get('/class/:className/:term/teacher', async (req, res) => {
  console.log('[GET] /api/user/class/:className/:term/teacher', req.params);
  try {
    const classRegex = buildClassRegex(req.params.className);
    const teacher = await User.findOne({ className: classRegex, role: 'teacher', term: req.params.term });
    if (!teacher) return res.status(404).json({ error: 'Teacher not found for this class and term' });
    res.json(teacher);
  } catch (err) {
    console.error('Error in GET /class/:className/:term/teacher:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;