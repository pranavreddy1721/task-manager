const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/tasks", require("./routes/taskRoutes"));

// Simple health check route
app.get("/", (req, res) => {
  res.send("Task Manager API is running...");
});

module.exports = app;