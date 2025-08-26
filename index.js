require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const mongoose = require('mongoose');
const session = require('express-session');

const app = express();
const PORT = 5000;

app.use(bodyParser.json({ limit: '20mb' }));
app.use(bodyParser.urlencoded({ limit: '20mb', extended: true }));
app.use(cors({
  origin: 'https://goshen-prinath-academy.vercel.app', // your deployed frontend
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB error:', err));

// Session middleware
app.use(session({
  secret: 'your_super_secret_key', // Change this to a strong secret!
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
const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);

const userRoutes = require('./routes/user');
app.use('/api/user', userRoutes);

const announcementsRoutes = require('./routes/announcements');
app.use('/api/announcements', announcementsRoutes);

const questionBankRoutes = require('./routes/question-bank');
app.use('/api/question-bank', questionBankRoutes);

const examsRoutes = require('./routes/exams');
app.use('/api/exams', examsRoutes);

const resultsRoutes = require('./routes/results');
app.use('/api/results', resultsRoutes);

// Remove or update registration routes if not using them with the new user model
// const studentRegistrationRoutes = require('./routes/studentRegistration');
// app.use('/api/student-registration', studentRegistrationRoutes);

// const existingTeacherRegistrationRoutes = require('./routes/ExistingTeacherRegistration');
// app.use('/api/existingteacherregistration', existingTeacherRegistrationRoutes);

// Remove in-memory storage and profile/registration endpoints if using MongoDB for all user data

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});