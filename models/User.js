const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  role: { 
    type: String, 
    enum: ['student', 'teacher'], // Only allow student and teacher
    required: true 
  },
  className: { type: String, required: true }, // Class the user belongs to
  token: { type: String, required: true },     // Token/password for login
  term: { 
    type: String, 
    enum: ['first', 'second', 'third'],        // User selects term to login to
    required: true 
  },
  // Optional fields
  photo: String,
  // You can add more fields if needed for teachers/students
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);