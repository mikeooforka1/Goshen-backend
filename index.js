require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const mongoose = require('mongoose');
const session = require('express-session');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const path = require('path');

const app = express();

// Trust Render's first reverse proxy
app.set("trust proxy", 1);

const PORT = process.env.PORT || 5900;

// Security middlewares
app.use(helmet()); // Sets secure HTTP headers
app.use(mongoSanitize()); // Prevents MongoDB operator injection
app.use(xss()); // Prevents XSS attacks

// Comma-separated browser origins, for example:
// CORS_ALLOWED_ORIGINS=https://goshenprinathacademy.site,http://localhost:3000
const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

// Robust CORS setup for real-time API requests from frontend
app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  preflightContinue: false,
  optionsSuccessStatus: 204
}));

// Parse JSON and URL-encoded bodies
app.use(bodyParser.json({ limit: '20mb' }));
app.use(bodyParser.urlencoded({ limit: '20mb', extended: true }));

// Serve uploads as static files with CORS for both local and deployed frontend
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  setHeaders: (res, filePath) => {
    const origin = res.req.headers.origin;
    if (allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
  }
}));

// Connect to MongoDB (credential logging removed for security)
mongoose.connect(process.env.MONGODB_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB error:', err));

// Session middleware for robust authentication
app.use(session({
  name: '__Secure-goshen-sid',
  secret: process.env.JWT_SECRET || 'strong-session-key',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 30 * 60 * 1000, // 30 minutes
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax'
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

// Global error handler for robustness (safe from stack trace leak)
app.use((err, req, res, next) => {
  console.error('Global error:', err.message);
  res.status(500).json({ error: 'Internal server error.' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});