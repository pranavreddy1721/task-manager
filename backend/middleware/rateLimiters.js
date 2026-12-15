const rateLimit = require("express-rate-limit");

const tooMany = (message) => (req, res) => res.status(429).json({ message });

// Whole API: generous, just stops runaway scripts
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: tooMany("Too many requests. Please slow down and try again shortly."),
});

// Login and register: strict, and only failed attempts count against the limit
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler: tooMany("Too many attempts. Please wait 15 minutes and try again."),
});

module.exports = { apiLimiter, authLimiter };
