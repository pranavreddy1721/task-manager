// Small input checks shared by the controllers. Everything coming from req.body or
// req.query is treated as untrusted: it has to be a plain string (not an object like
// {"$gt": ""}) before it gets anywhere near a database query.

const PRIORITIES = ["Low", "Medium", "High"];
const STATUSES = ["Pending", "Completed"];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const isString = (value) => typeof value === "string";

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const cleanEmail = (value) => {
  if (!isString(value)) return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null;
};

// bcrypt only looks at the first 72 bytes, so longer passwords are rejected instead of silently cut
const passwordProblem = (value) => {
  if (!isString(value)) return "Password is required";
  if (value.length < 8) return "Password must be at least 8 characters";
  if (Buffer.byteLength(value) > 72) return "Password must be 72 bytes or fewer";
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) return "Password must contain a letter and a number";
  return null;
};

// Validates task fields. With partial = true (updates) only the fields that were sent are checked.
const cleanTaskInput = (body = {}, { partial = false } = {}) => {
  const values = {};
  const errors = [];

  if (!partial || body.title !== undefined) {
    if (!isString(body.title) || !body.title.trim()) errors.push("Task title is required");
    else if (body.title.trim().length > 120) errors.push("Title must be 120 characters or fewer");
    else values.title = body.title.trim();
  }

  if (body.description !== undefined) {
    if (!isString(body.description)) errors.push("Description must be text");
    else if (body.description.trim().length > 1000) errors.push("Description must be 1000 characters or fewer");
    else values.description = body.description.trim();
  }

  if (body.priority !== undefined) {
    if (!PRIORITIES.includes(body.priority)) errors.push("Priority must be Low, Medium or High");
    else values.priority = body.priority;
  }

  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) errors.push("Status must be Pending or Completed");
    else values.status = body.status;
  }

  if (body.dueDate !== undefined) {
    if (body.dueDate === null || body.dueDate === "") {
      values.dueDate = null; // clears the due date
    } else if (isString(body.dueDate) && !Number.isNaN(Date.parse(body.dueDate))) {
      values.dueDate = new Date(body.dueDate);
    } else {
      errors.push("Due date is not a valid date");
    }
  }

  return { values, errors };
};

module.exports = { PRIORITIES, STATUSES, isString, escapeRegex, cleanEmail, passwordProblem, cleanTaskInput };
