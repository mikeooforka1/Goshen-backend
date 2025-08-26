require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const mongoose = require('mongoose');
const session = require('express-session');

const app = express();
const PORT = 5000;

// Parse JSON and URL-encoded bodies
app.use(bodyParser.json({ limit: '20mb' }));
app.use(bodyParser.urlencoded({ limit: '20mb', extended: true }));

// Robust CORS setup for real-time API requests from frontend
app.use(cors({
  origin: 'https://goshen-prinath-academy.vercel.app', // your deployed frontend
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  preflightContinue: false,
  optionsSuccessStatus: 204
}));

// Connect to MongoDB
console.log('MongoDB URI:', process.env.MONGODB_URI);
mongoose.connect(process.env.MONGODB_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB error:', err));

// Session middleware for robust authentication
app.use(session({
  secret: process.env.JWT_SECRET, // Use secret from .env for better security
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 30 * 60 * 1000, // 30 minutes
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production', // Use HTTPS in production
    sameSite: 'lax'
  }
}));

// Import and use routes with console logs for verification
const authRoute = require('./routes/auth');
const userRoute = require('./routes/user');
const announcementsRoute = require('./routes/announcements');
const questionBankRoute = require('./routes/question-bank');
const examsRoute = require('./routes/exams');
const resultsRoute = require('./routes/results');

console.log('Registering routes:');
console.log('/api/auth');
console.log('/api/user');
console.log('/api/announcements');
console.log('/api/question-bank');
console.log('/api/exams');
console.log('/api/results');

app.use('/api/auth', authRoute);
app.use('/api/user', userRoute);
app.use('/api/announcements', announcementsRoute);
app.use('/api/question-bank', questionBankRoute);
app.use('/api/exams', examsRoute);
app.use('/api/results', resultsRoute);

// Example: log model imports (if you want to verify models are loaded)


// Global error handler for robustness
app.use((err, req, res, next) => {
  console.error('Global error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});