const express = require('express');
const User = require('../models/User');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');

// Apply input sanitization
router.use(mongoSanitize());
router.use(xss());

// Rate limiting for auth routes (max 10 requests per minute per IP)
const authLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  message: 'Too many login attempts. Please try again in a minute.'
});
router.use('/login', authLimiter);

// Login: name, className, role, token, term
router.post('/login', async (req, res) => {
  console.log('[POST] /api/auth/login', req.body);
  try {
    // Validate input types
    if (
      typeof req.body.name !== 'string' ||
      typeof req.body.role !== 'string' ||
      typeof req.body.token !== 'string' ||
      typeof req.body.term !== 'string' ||
      (req.body.role !== 'admin' && typeof req.body.className !== 'string') // className only required for non-admin
    ) {
      return res.status(400).json({ error: 'Invalid input.' });
    }

    // Normalize name: remove spaces and lowercase
    const normalize = str => str.replace(/\s+/g, '').toLowerCase();

    const nameInput = req.body.name.trim();
    const normalizedInputName = normalize(nameInput);
    const role = req.body.role.trim().toLowerCase();
    const token = req.body.token.trim();
    const term = req.body.term.trim().toLowerCase();
    const classNameInput = req.body.className ? req.body.className.trim() : '';

    // Allow student, teacher, and admin roles
    if (!['student', 'teacher', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }

    // Only allow valid terms
    if (!['first', 'second', 'third'].includes(term)) {
      return res.status(400).json({ error: 'Invalid term.' });
    }

    let user;
    if (role === 'admin') {
      // Admin login: ignore className in query
      user = await User.findOne({
        role,
        token,
        term,
        // Use regex for name: remove spaces and ignore case
        name: { $regex: `^\\s*${normalizedInputName.split('').join('\\s*')}\\s*$`, $options: 'i' }
      });
    } else {
      // Student/teacher login: match className case-insensitively
      user = await User.findOne({
        role,
        token,
        term,
        className: { $regex: `^${classNameInput}$`, $options: 'i' },
        name: { $regex: `^\\s*${normalizedInputName.split('').join('\\s*')}\\s*$`, $options: 'i' }
      });
    }

    if (!user) {
      return res.status(400).json({ error: 'Invalid credentials.' });
    }

    // After finding user and before sending response
    if (!req.session) {
      return res.status(500).json({ error: 'Session not available.' });
    }
    req.session.userId = user._id;
    req.session.role = user.role;
    req.session.name = user.name;

    // Authenticated: return user info (no password/token)
    const { token: userToken, ...userWithoutToken } = user.toObject();
    // Ensure name is always uppercase in the response
    userWithoutToken.name = userWithoutToken.name ? userWithoutToken.name.toUpperCase() : '';
    res.json({ success: true, user: userWithoutToken });
  } catch (err) {
    // Hide error details from client
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// (Optional) Admin-only route to create users directly in DB
router.post('/create-user', async (req, res) => {
  console.log('[POST] /api/auth/create-user', req.body);
  try {
    // Trim all string inputs to avoid extra space issues
    const name = req.body.name ? req.body.name.trim() : '';
    const className = req.body.className ? req.body.className.trim() : '';
    const role = req.body.role ? req.body.role.trim().toLowerCase() : '';
    const token = req.body.token ? req.body.token.trim() : '';
    const term = req.body.term ? req.body.term.trim().toLowerCase() : '';
    const photo = req.body.photo;

    if (!['student', 'teacher'].includes(role)) {
      console.log('Invalid role for create-user:', role);
      return res.status(400).json({ error: 'Role must be student or teacher.' });
    }

    if (!['first', 'second', 'third'].includes(term)) {
      console.log('Invalid term for create-user:', term);
      return res.status(400).json({ error: 'Term must be first, second, or third.' });
    }

    const user = await User.create({ name, role, className, token, term, photo });
    console.log('User created:', user._id);
    res.json({ success: true, user });
  } catch (err) {
    console.error('Error in /create-user:', err);
    res.status(400).json({ error: err.message });
  }
});

// Middleware for authentication
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }
  console.log('Unauthorized access attempt');
  res.status(401).json({ error: 'Unauthorized' });
}

// Example usage:
router.get('/protected-data', requireAuth, async (req, res) => {
  console.log('[GET] /api/auth/protected-data', { userId: req.session.userId });
  // Only accessible if logged in
  res.json({ data: 'Secret data' });
});

// Logout route
router.post('/logout', (req, res) => {
  console.log('[POST] /api/auth/logout', { userId: req.session?.userId });
  if (req.session) {
    req.session.destroy(() => {
      res.json({ success: true });
    });
  } else {
    res.json({ success: true });
  }
});

module.exports = router;