const express = require('express');
const User = require('../models/User');
const router = express.Router();

// Get user profile by ID (student or teacher only)
router.get('/:id', async (req, res) => {
  console.log('[GET] /api/user/:id', req.params);
  try {
    const user = await User.findById(req.params.id).select('-token');
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!['student', 'teacher'].includes(user.role)) return res.status(403).json({ error: 'Access denied' });
    res.json(user);
  } catch (err) {
    console.error('Error in GET /:id:', err);
    res.status(500).json({ error: err.message });
  }
});

// Update user profile by ID (student or teacher only)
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
    if (req.body.role && !['student', 'teacher'].includes(req.body.role)) {
      return res.status(400).json({ error: 'Role must be student or teacher.' });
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

// Delete user by ID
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

// Get all students in a class (for teacher access)
router.get('/class/:className/:term/students', async (req, res) => {
  console.log('[GET] /api/user/class/:className/:term/students', req.params);
  try {
    const students = await User.find({ className: req.params.className, role: 'student', term: req.params.term });
    res.json(students);
  } catch (err) {
    console.error('Error in GET /class/:className/:term/students:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get teacher for a class and term (for student access)
router.get('/class/:className/:term/teacher', async (req, res) => {
  console.log('[GET] /api/user/class/:className/:term/teacher', req.params);
  try {
    const teacher = await User.findOne({ className: req.params.className, role: 'teacher', term: req.params.term });
    if (!teacher) return res.status(404).json({ error: 'Teacher not found for this class and term' });
    res.json(teacher);
  } catch (err) {
    console.error('Error in GET /class/:className/:term/teacher:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;