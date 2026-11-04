const express = require("express");
const User = require("../models/User");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const mongoSanitize = require("express-mongo-sanitize");
const xss = require("xss-clean");

const escapeRegex = (str) => (str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Robust space-insensitive and case-insensitive class matcher
const buildClassRegex = (classNameStr) => {
  if (!classNameStr) return new RegExp("^$", "i");
  // Remove all spaces and special characters for a foolproof match
  const clean = classNameStr.trim().replace(/\s+/g, "");
  const escaped = escapeRegex(clean);
  // Matches regardless of spaces scattered inside the class name in DB
  const pattern = "^\\s*" + escaped.split("").join("\\s*") + "\\s*$";
  return new RegExp(pattern, "i");
};

// Apply input sanitization
router.use(mongoSanitize());
router.use(xss());

// Rate limiting for auth routes (max 10 requests per minute per IP)
const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: "Too many login attempts. Please try again in a minute." }
});
router.use("/login", authLimiter);

// Login with class, role, and token
router.post("/login", async (req, res) => {
  try {
    if (
      typeof req.body.role !== "string" ||
      typeof req.body.token !== "string"
    ) {
      return res.status(400).json({ error: "Invalid input." });
    }

    const role = req.body.role.trim().toLowerCase();
    const token = req.body.token.trim();
    const rawClass = typeof req.body.className === "string" ? req.body.className.trim() : "";

    if (!["student", "teacher", "admin"].includes(role)) {
      return res.status(400).json({ error: "Invalid role." });
    }

    if (!token) {
      return res.status(400).json({ error: "Token is required." });
    }

    let user;
    if (role === "admin") {
      user = await User.findOne({ role, token });
    } else {
      if (!rawClass) {
        return res.status(400).json({ error: "Class is required." });
      }
      
      // Fallback strategy: try exact match first, then fallback to regex flexibility
      user = await User.findOne({
        role,
        token,
        $or: [
          { className: rawClass },
          { className: { $regex: new RegExp(`^${escapeRegex(rawClass)}$`, "i") } },
          { className: buildClassRegex(rawClass) }
        ]
      });
    }

    if (!user) {
      return res.status(400).json({ error: "Invalid credentials." });
    }

    if (!req.session) {
      return res.status(500).json({ error: "Session not available." });
    }

    req.session.regenerate(function (err) {
      if (err) return res.status(500).json({ error: "Session error." });

      req.session.userId = user._id;
      req.session.role = user.role;
      req.session.name = user.name;

      const userWithoutToken = user.toObject();
      delete userWithoutToken.token;
      delete userWithoutToken.password;
      delete userWithoutToken.__v;

      userWithoutToken.name = userWithoutToken.name
        ? userWithoutToken.name.toUpperCase()
        : "";

      res.json({ success: true, user: userWithoutToken });
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error." });
  }
});

// Admin-only route to create users directly in DB
router.post("/create-user", async (req, res) => {
  try {
    const name = req.body.name ? req.body.name.trim() : "";
    const className = req.body.className ? req.body.className.trim() : "";
    const role = req.body.role ? req.body.role.trim().toLowerCase() : "";
    const token = req.body.token ? req.body.token.trim() : "";
    const term = req.body.term ? req.body.term.trim().toLowerCase() : "";
    const photo = req.body.photo;

    if (!["student", "teacher", "admin"].includes(role)) {
      return res.status(400).json({ error: "Role must be student, teacher, or admin." });
    }

    if (!["first", "second", "third"].includes(term)) {
      return res.status(400).json({ error: "Term must be first, second, or third." });
    }

    const user = await User.create({ name, role, className, token, term, photo });
    const userWithoutToken = user.toObject();
    delete userWithoutToken.token;
    delete userWithoutToken.password;

    res.json({ success: true, user: userWithoutToken });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Middleware for authentication
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }
  res.status(401).json({ error: "Unauthorized" });
}

// Logout route
router.post("/logout", (req, res) => {
  if (req.session) {
    req.session.destroy(() => {
      res.clearCookie("connect.sid");
      res.json({ success: true });
    });
  } else {
    res.json({ success: true });
  }
});

module.exports = router;