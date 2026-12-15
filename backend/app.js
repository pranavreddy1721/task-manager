const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { apiLimiter, authLimiter } = require("./middleware/rateLimiters");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

// Behind Render/Heroku-style proxies the real client IP is in X-Forwarded-For,
// which the rate limiter needs in order to count per user.
if (process.env.NODE_ENV === "production" || process.env.TRUST_PROXY) {
  app.set("trust proxy", 1);
}

// Browsers may call the API from localhost (any port), the deployed frontend, and
// anything listed in CLIENT_ORIGIN (comma separated).
const allowedOrigins = [
  "https://task-manager-17.pages.dev",
  ...(process.env.CLIENT_ORIGIN || "").split(",").map((o) => o.trim()).filter(Boolean),
];
const localhostPattern = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      // no Origin header means curl/Postman/server-to-server, not a browser page
      if (!origin || allowedOrigins.includes(origin) || localhostPattern.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })
);
app.use(express.json({ limit: "10kb" }));
app.use("/api", apiLimiter);

// Routes
app.use("/api/auth", authLimiter, require("./routes/authRoutes"));
app.use("/api/tasks", require("./routes/taskRoutes"));

// Simple health check route
app.get("/", (req, res) => {
  res.send("Task Manager API is running...");
});

app.use(notFound);
app.use(errorHandler);

module.exports = app;
