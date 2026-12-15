const Task = require("../models/Task");
const { PRIORITIES, STATUSES, isString, escapeRegex, cleanTaskInput } = require("../utils/validate");

// POST /api/tasks
const createTask = async (req, res) => {
  try {
    const { values, errors } = cleanTaskInput(req.body);
    if (errors.length) return res.status(400).json({ message: errors[0] });

    const task = await Task.create({ ...values, user: req.user._id });
    res.status(201).json(task);
  } catch (error) {
    console.error("Creating task failed:", error);
    res.status(500).json({ message: "Error creating task" });
  }
};

// GET /api/tasks
// Optional query params: ?status=Pending  ?priority=High  ?search=keyword
const getTasks = async (req, res) => {
  try {
    const { status, priority, search } = req.query;
    const filter = { user: req.user._id };

    if (status !== undefined) {
      if (!STATUSES.includes(status)) return res.status(400).json({ message: "Invalid status filter" });
      filter.status = status;
    }
    if (priority !== undefined) {
      if (!PRIORITIES.includes(priority)) return res.status(400).json({ message: "Invalid priority filter" });
      filter.priority = priority;
    }
    if (search !== undefined) {
      if (!isString(search) || search.length > 100) return res.status(400).json({ message: "Invalid search term" });
      if (search.trim()) filter.title = { $regex: escapeRegex(search.trim()), $options: "i" };
    }

    const tasks = await Task.find(filter).sort({ createdAt: -1 });
    res.json(tasks);
  } catch (error) {
    console.error("Fetching tasks failed:", error);
    res.status(500).json({ message: "Error fetching tasks" });
  }
};

// GET /api/tasks/:id
const getTaskById = async (req, res) => {
  try {
    const task = await Task.findOne({ _id: req.params.id, user: req.user._id });
    if (!task) return res.status(404).json({ message: "Task not found" });

    res.json(task);
  } catch (error) {
    console.error("Fetching task failed:", error);
    res.status(500).json({ message: "Error fetching task" });
  }
};

// PUT /api/tasks/:id - edit fields or mark complete/incomplete
const updateTask = async (req, res) => {
  try {
    const { values, errors } = cleanTaskInput(req.body, { partial: true });
    if (errors.length) return res.status(400).json({ message: errors[0] });

    const task = await Task.findOne({ _id: req.params.id, user: req.user._id });
    if (!task) return res.status(404).json({ message: "Task not found" });

    Object.assign(task, values);
    const updatedTask = await task.save();
    res.json(updatedTask);
  } catch (error) {
    console.error("Updating task failed:", error);
    res.status(500).json({ message: "Error updating task" });
  }
};

// DELETE /api/tasks/:id
const deleteTask = async (req, res) => {
  try {
    const task = await Task.findOne({ _id: req.params.id, user: req.user._id });
    if (!task) return res.status(404).json({ message: "Task not found" });

    await task.deleteOne();
    res.json({ message: "Task deleted successfully", id: req.params.id });
  } catch (error) {
    console.error("Deleting task failed:", error);
    res.status(500).json({ message: "Error deleting task" });
  }
};

module.exports = { createTask, getTasks, getTaskById, updateTask, deleteTask };
