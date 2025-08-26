const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

// Announcement Schema
const announcementSchema = new mongoose.Schema({
  title: { type: String, required: true },
  type: { type: String, enum: ['important', 'info', 'event', 'meeting'], default: 'info' },
  priority: { type: String, enum: ['normal', 'high'], default: 'normal' },
  content: { type: String, required: true },
  author: { type: String, required: true },
  date: { type: String, required: true }
}, { timestamps: true });

const Announcement = mongoose.model('Announcement', announcementSchema);

// Comment Schema
const commentSchema = new mongoose.Schema({
  announcementId: { type: mongoose.Schema.Types.ObjectId, ref: 'Announcement', required: true },
  author: { type: String, required: true },
  text: { type: String, required: true },
  date: { type: String, required: true }
}, { timestamps: true });

const Comment = mongoose.model('AnnouncementComment', commentSchema);

// Get all announcements (latest first)
router.get('/', async (req, res) => {
  try {
    const announcements = await Announcement.find().sort({ createdAt: -1 });
    res.json(announcements);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Post a new announcement
router.post('/', async (req, res) => {
  try {
    const { title, type, priority, content, author, date } = req.body;
    const announcement = await Announcement.create({ title, type, priority, content, author, date });
    // Return updated list after posting
    const announcements = await Announcement.find().sort({ createdAt: -1 });
    res.json({ success: true, announcement, announcements });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get comments for an announcement
router.get('/:id/comments', async (req, res) => {
  try {
    const comments = await Comment.find({ announcementId: req.params.id }).sort({ createdAt: -1 });
    res.json(comments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Post a comment to an announcement
router.post('/:id/comments', async (req, res) => {
  try {
    const { author, text, date } = req.body;
    const comment = await Comment.create({
      announcementId: req.params.id,
      author,
      text,
      date
    });
    const comments = await Comment.find({ announcementId: req.params.id }).sort({ createdAt: -1 });
    res.json({ success: true, comment, comments });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;