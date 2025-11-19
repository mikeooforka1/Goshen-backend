require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const mongoose = require('mongoose');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const path = require('path'); // <-- Added path import

const app = express();
const PORT = 5000;

// Security middlewares
app.use(helmet()); // Sets secure HTTP headers
app.use(mongoSanitize()); // Prevents MongoDB operator injection
app.use(xss()); // Prevents XSS attacks

// Robust CORS setup for real-time API requests from frontend
app.use(cors({
  origin: [
    'https://goshenacademy.site', // deployed frontend
    'https://www.goshenacademy.site',
    'http://localhost:3000' // local frontend for development
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  preflightContinue: false,
  optionsSuccessStatus: 204
}));

// Rate limiting: max 100 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests from this IP, please try again later.'
});
app.use(limiter);

// Parse JSON and URL-encoded bodies
app.use(bodyParser.json({ limit: '20mb' }));
app.use(bodyParser.urlencoded({ limit: '20mb', extended: true }));

// Serve uploads as static files with CORS for both local and deployed frontend
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  setHeaders: (res, filePath) => {
    const allowedOrigins = [
      'http://localhost:3000',
      'https://goshenacademy.site'
    ];
    const origin = res.req.headers.origin;
    if (allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    console.log('[Static setHeaders] Set headers for file:', filePath);
  }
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

// Import and use routes
const authRoute = require('./routes/auth');
const userRoute = require('./routes/user');
const announcementsRoute = require('./routes/announcements');
const questionBankRoute = require('./routes/question-bank');
const examsRoute = require('./routes/exams');
const resultsRoute = require('./routes/results');
const addRoutes = require('./routes/add');
const studentRoutes = require('./routes/student');

app.use('/api/auth', authRoute);
app.use('/api/user', userRoute);
app.use('/api/announcements', announcementsRoute);
app.use('/api/question-bank', questionBankRoute);
app.use('/api/exams', examsRoute);
app.use('/api/results', resultsRoute);
app.use('/api/add', addRoutes);
app.use('/api/student', studentRoutes);

// Log incoming requests
app.use((req, res, next) => {
  console.log('Incoming request:', req.method, req.url);
  next();
});

// Global error handler for robustness
app.use((err, req, res, next) => {
  console.error('Global error:', err);
  res.status(500).json({ error: err.message, stack: err.stack });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});