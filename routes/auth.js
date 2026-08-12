const express = require("express");
const User = require("../models/User");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const mongoSanitize = require("express-mongo-sanitize");
const xss = require("xss-clean");

const VALID_CLASSES = new Set(
  ["jss", "ss"].flatMap((level) =>
    [1, 2, 3].flatMap((year) =>
      ["", "a", "b", "c"].map((arm) => `${level}${year}${arm}`),
    ),
  ),
);
 
// Apply input sanitization
router.use(mongoSanitize());
router.use(xss());

// Rate limiting for auth routes (max 10 requests per minute per IP)
const authLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  message: "Too many login attempts. Please try again in a minute.",
});
router.use("/login", authLimiter);

// Login with the user's account role and unique token.
router.post("/login", async (req, res) => {
  console.log("[POST] /api/auth/login", { role: req.body.role });

  try {
    if (
      typeof req.body.role !== "string" ||
      typeof req.body.token !== "string"
    ) {
      return res.status(400).json({ error: "Invalid input." });
    }

    const role = req.body.role.trim().toLowerCase();
    const token = req.body.token.trim();
    const className =
      typeof req.body.className === "string"
        ? req.body.className.trim().toLowerCase().replace(/\s+/g, "")
        : "";

    if (!["student", "teacher", "admin"].includes(role)) {
      return res.status(400).json({ error: "Invalid role." });
    }

    if (!token) {
      return res.status(400).json({ error: "Token is required." });
    }

    if (role !== "admin" && !VALID_CLASSES.has(className)) {
      return res.status(400).json({ error: "A valid class is required." });
    }

    const loginQuery = { role, token };

    if (role !== "admin") {
      loginQuery.className = {
        $regex: `^${className}$`,
        $options: "i",
      };
    }

    const matchingUsers = await User.find(loginQuery);

    if (matchingUsers.length === 0) {
      return res.status(401).json({
        error:
          role === "admin"
            ? "No account matches the selected role and token."
            : "No account matches the selected role, class and token.",
      });
    }

    let user = matchingUsers[0];

    if (matchingUsers.length > 1) {
      if (role !== "teacher") {
        return res.status(409).json({
          code: "DUPLICATE_LOGIN_CREDENTIALS",
          role,
          error:
            role === "student"
              ? "More than one student account uses this token. Please contact the school for assistance."
              : "More than one account uses this token. Please contact the school for assistance.",
        });
      }

      const selectedUserId =
        typeof req.body.selectedUserId === "string"
          ? req.body.selectedUserId.trim()
          : "";

      if (!selectedUserId) {
        return res.status(409).json({
          code: "DUPLICATE_LOGIN_CREDENTIALS",
          role,
          error:
            "More than one teacher account uses this token. Select your registered name to continue.",
          candidates: matchingUsers.map((matchingUser) => ({
            id: matchingUser._id.toString(),
            name: matchingUser.name || "Teacher",
          })),
        });
      }

      const selectedUser = matchingUsers.find(
        (matchingUser) => matchingUser._id.toString() === selectedUserId,
      );

      if (!selectedUser) {
        return res.status(400).json({
          error: "The selected teacher account is invalid.",
        });
      }

      user = selectedUser;
    }

    if (!req.session) {
      return res.status(500).json({ error: "Session not available." });
    }

    req.session.userId = user._id;
    req.session.role = user.role;
    req.session.name = user.name;

    const userWithoutToken = user.toObject();
    delete userWithoutToken.token;

    userWithoutToken.name = userWithoutToken.name
      ? userWithoutToken.name.toUpperCase()
      : "";

    res.json({ success: true, user: userWithoutToken });
  } catch (err) {
    res.status(500).json({ error: "Internal server error." });
  }
});

// (Optional) Admin-only route to create users directly in DB
router.post("/create-user", async (req, res) => {
  console.log("[POST] /api/auth/create-user", req.body);
  try {
    // Trim all string inputs to avoid extra space issues
    const name = req.body.name ? req.body.name.trim() : "";
    const className = req.body.className ? req.body.className.trim() : "";
    const role = req.body.role ? req.body.role.trim().toLowerCase() : "";
    const token = req.body.token ? req.body.token.trim() : "";
    const term = req.body.term ? req.body.term.trim().toLowerCase() : "";
    const photo = req.body.photo;

    if (!["student", "teacher"].includes(role)) {
      console.log("Invalid role for create-user:", role);
      return res
        .status(400)
        .json({ error: "Role must be student or teacher." });
    }

    if (!["first", "second", "third"].includes(term)) {
      console.log("Invalid term for create-user:", term);
      return res
        .status(400)
        .json({ error: "Term must be first, second, or third." });
    }

    const user = await User.create({
      name,
      role,
      className,
      token,
      term,
      photo,
    });
    console.log("User created:", user._id);
    res.json({ success: true, user });
  } catch (err) {
    console.error("Error in /create-user:", err);
    res.status(400).json({ error: err.message });
  }
});

// Middleware for authentication
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }
  console.log("Unauthorized access attempt");
  res.status(401).json({ error: "Unauthorized" });
}

// Example usage:
router.get("/protected-data", requireAuth, async (req, res) => {
  console.log("[GET] /api/auth/protected-data", { userId: req.session.userId });
  // Only accessible if logged in
  res.json({ data: "Secret data" });
});

// Logout route
router.post("/logout", (req, res) => {
  console.log("[POST] /api/auth/logout", { userId: req.session?.userId });
  if (req.session) {
    req.session.destroy(() => {
      res.json({ success: true });
    });
  } else {
    res.json({ success: true });
  }
});

module.exports = router;
