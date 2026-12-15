const express = require("express");
const router = express.Router();
const {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  deleteTask,
} = require("../controllers/taskController");
const { protect } = require("../middleware/authMiddleware");

// Every route below needs a valid JWT
router.use(protect);

// Anything that isn't a 24-character hex id can't match a task, so skip the database
router.param("id", (req, res, next, id) => {
  if (!/^[a-f\d]{24}$/i.test(id)) {
    return res.status(404).json({ message: "Task not found" });
  }
  next();
});

router.route("/").post(createTask).get(getTasks);

router.route("/:id").get(getTaskById).put(updateTask).delete(deleteTask);

module.exports = router;
