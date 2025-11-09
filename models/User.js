const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  role: { 
    type: String, 
    enum: ['student', 'teacher', 'admin'], // <-- Added 'admin' role
    required: true 
  },
  className: { type: String, required: function() { return this.role !== 'admin'; } }, // Required unless admin
  token: { type: String, required: true },     // Token/password for login
  term: { 
    type: String, 
    enum: ['first', 'second', 'third'],        // User selects term to login to
    required: true 
  },
  // Optional fields
  photo: String,
  // You can add more fields if needed for teachers/students/admin
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);