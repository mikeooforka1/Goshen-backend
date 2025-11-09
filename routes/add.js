const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// --- Teacher Model ---
const teacherSchema = new mongoose.Schema({
  name: { type: String, required: true },
  subject: { type: String, required: true },
  photo: { type: Buffer, required: true }, // Store image as binary data
  photoType: { type: String, required: true }, // Store MIME type (e.g., "image/jpeg")
  photoFilename: { type: String }, // Store filename
});
const Teacher = mongoose.models.Teacher || mongoose.model("Teacher", teacherSchema);

// --- Formator Model ---
const formatorSchema = new mongoose.Schema({
  name: { type: String, required: true },
  year: { type: String, required: true },
  age: { type: Number, required: true },
  position: { type: String, required: true },
  photo: { type: Buffer }, // Add photo buffer
  photoType: { type: String }, // Add photo MIME type
  photoFilename: { type: String }, // Add photo filename
});
const Formator = mongoose.models.Formator || mongoose.model("Formator", formatorSchema);

// --- Staff Model ---
const staffSchema = new mongoose.Schema({
  name: { type: String, required: true },
  year: { type: String, required: true }, // e.g., "2020 - 2024"
  age: { type: Number, required: true },
  position: { type: String, required: true },
});
const Staff = mongoose.models.Staff || mongoose.model("Staff", staffSchema);

// --- NonAcademicStaff Model ---
const nonAcademicStaffSchema = new mongoose.Schema({
  name: { type: String, required: true },
  position: { type: String, required: true },
  photo: { type: Buffer, required: true }, // Store image as binary data
  photoType: { type: String, required: true }, // Store MIME type
  photoFilename: { type: String }, // Store filename
});
const NonAcademicStaff = mongoose.models.NonAcademicStaff || mongoose.model("NonAcademicStaff", nonAcademicStaffSchema);

// --- Multer Storage Setup ---
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = path.join(__dirname, "../uploads/teachers");
    fs.mkdirSync(uploadPath, { recursive: true });
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  },
});

// --- File Filter to allow only jpg, jpeg, png ---
function fileFilter(req, file, cb) {
  const allowedTypes = /jpeg|jpg|png/;
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype;
  if (allowedTypes.test(ext) && allowedTypes.test(mime)) {
    cb(null, true);
  } else {
    console.log("Rejected file:", file.originalname, "Type:", mime);
    cb(new Error("Only .jpg, .jpeg, .png files are allowed!"), false);
  }
}

const uploadDisk = multer({ storage, fileFilter });

// --- Add Teacher Route ---
router.post("/teacher", uploadDisk.single("photo"), async (req, res) => {
  try {
    const { name, subject } = req.body;
    if (!name || !subject || !req.file) {
      return res.status(400).json({ error: "All fields are required." });
    }

    // Read the file from disk
    const photoPath = req.file.path;
    const photoBuffer = fs.readFileSync(photoPath);

    const teacher = new Teacher({
      name,
      subject,
      photo: photoBuffer, // Save buffer from disk
      photoType: req.file.mimetype,
      photoFilename: req.file.filename, // Add this field to schema and here
    });
    await teacher.save();

    // Add filename to response
    res.status(201).json({
      message: "Teacher added successfully",
      teacher: {
        ...teacher.toObject(),
        photoFilename: req.file.filename,
      },
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to add teacher." });
  }
});

// --- Get All Teachers Route ---
router.get("/teacher", async (req, res) => {
  try {
    const teachers = await Teacher.find();
    // Add photoFilename if available (you may need to store it in the DB)
    const teachersWithFilename = teachers.map((t) => ({
      ...t.toObject(),
      photoFilename: t.photoFilename, // If you store filename in schema
    }));
    res.json(teachersWithFilename);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch teachers." });
  }
});

// --- Get Teacher Photo Route ---
router.get("/teacher/:id/photo", async (req, res) => {
  try {
    // Add CORS headers for image response
    const allowedOrigins = [
      "http://localhost:3001",
      "https://goshenacademy.site",
    ];
    const origin = req.headers.origin;
    if (allowedOrigins.includes(origin)) {
      res.set("Access-Control-Allow-Origin", origin);
      res.set("Access-Control-Allow-Credentials", "true");
    }

    const teacher = await Teacher.findById(req.params.id);
    if (!teacher || !teacher.photo) return res.status(404).send();
    res.set("Content-Type", teacher.photoType);
    res.send(teacher.photo);
  } catch (err) {
    res.status(500).send();
  }
});

// --- Delete Formator Route ---
router.delete("/formators/:id", async (req, res) => {
  try {
    const formator = await Formator.findByIdAndDelete(req.params.id);
    if (!formator) {
      return res.status(404).json({ error: "Formator not found." });
    }
    res.json({ message: "Formator deleted successfully." });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete formator." });
  }
});

// --- Delete Teacher Route ---
router.delete("/teacher/:id", async (req, res) => {
  try {
    const teacher = await Teacher.findByIdAndDelete(req.params.id);
    if (!teacher) {
      return res.status(404).json({ error: "Teacher not found." });
    }
    res.json({ message: "Teacher deleted successfully." });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete teacher." });
  }
});

// --- Multer Storage for Formators ---
const formatorStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = path.join(__dirname, "../uploads/formators");
    fs.mkdirSync(uploadPath, { recursive: true });
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  },
});
const uploadFormator = multer({ storage: formatorStorage, fileFilter });

// --- Add Formator Route ---
router.post("/formators", uploadFormator.single("photo"), async (req, res) => {
  try {
    const { name, year, age, position } = req.body;
    if (!name || !year || !age || !position || !req.file) {
      return res.status(400).json({ error: "All fields are required." });
    }
    const photoPath = req.file.path;
    const photoBuffer = fs.readFileSync(photoPath);

    const formator = new Formator({
      name,
      year,
      age,
      position,
      photo: photoBuffer,
      photoType: req.file.mimetype,
      photoFilename: req.file.filename,
    });
    await formator.save();
    res.status(201).json({ message: "Formator added successfully", formator });
  } catch (err) {
    res.status(500).json({ error: "Failed to add formator." });
  }
});

// --- Get All Formators Route ---
router.get("/formators", async (req, res) => {
  try {
    const formators = await Formator.find();
    res.json(formators);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch formators." });
  }
});

// --- Add Staff Route ---
router.post("/staff", async (req, res) => {
  try {
    const { name, year, age, position } = req.body;
    if (!name || !year || !age || !position) {
      return res.status(400).json({ error: "All fields are required." });
    }
    const staff = new Staff({ name, year, age, position });
    await staff.save();
    res.status(201).json({ message: "Staff added successfully", staff });
  } catch (err) {
    res.status(500).json({ error: "Failed to add staff." });
  }
});

// --- Get All Staff Route ---
router.get("/staff", async (req, res) => {
  try {
    const staff = await Staff.find();
    res.json(staff);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch staff." });
  }
});

// --- Multer Storage for Non-Academic Staff ---
const nonAcademicStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = path.join(__dirname, "../uploads/non-academic");
    fs.mkdirSync(uploadPath, { recursive: true });
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  },
});
const uploadNonAcademic = multer({ storage: nonAcademicStorage, fileFilter });

// --- Add Non-Academic Staff Route ---
router.post("/non-academic", uploadNonAcademic.single("photo"), async (req, res) => {
  try {
    const { name, position } = req.body;
    if (!name || !position || !req.file) {
      return res.status(400).json({ error: "All fields are required." });
    }
    const photoPath = req.file.path;
    const photoBuffer = fs.readFileSync(photoPath);

    const staff = new NonAcademicStaff({
      name,
      position,
      photo: photoBuffer,
      photoType: req.file.mimetype,
      photoFilename: req.file.filename,
    });
    await staff.save();
    res.status(201).json({
      message: "Non-academic staff added successfully",
      staff: {
        ...staff.toObject(),
        photoFilename: req.file.filename,
      },
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to add non-academic staff." });
  }
});

// --- Get All Non-Academic Staff Route ---
router.get("/non-academic", async (req, res) => {
  try {
    const staff = await NonAcademicStaff.find();
    const staffWithFilename = staff.map((s) => ({
      ...s.toObject(),
      photoFilename: s.photoFilename,
    }));
    res.json(staffWithFilename);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch non-academic staff." });
  }
});

// --- Get Non-Academic Staff Photo Route ---
router.get("/non-academic/:id/photo", async (req, res) => {
  try {
    // CORS headers (same as teacher photo endpoint)
    const allowedOrigins = [
      "http://localhost:3001",
      "http://localhost:3000",
      "https://goshenacademy.site",
    ];
    const origin = req.headers.origin;
    if (allowedOrigins.includes(origin)) {
      res.set("Access-Control-Allow-Origin", origin);
      res.set("Access-Control-Allow-Credentials", "true");
    }

    const staff = await NonAcademicStaff.findById(req.params.id);
    if (!staff || !staff.photo) return res.status(404).send();
    res.set("Content-Type", staff.photoType);
    res.send(staff.photo);
  } catch (err) {
    res.status(500).send();
  }
});

// --- Delete Non-Academic Staff Route ---
router.delete("/non-academic/:id", async (req, res) => {
  try {
    const staff = await NonAcademicStaff.findByIdAndDelete(req.params.id);
    if (!staff) {
      return res.status(404).json({ error: "Non-academic staff not found." });
    }
    res.json({ message: "Non-academic staff deleted successfully." });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete non-academic staff." });
  }
});

module.exports = router;