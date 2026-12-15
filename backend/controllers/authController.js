const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { isString, cleanEmail, passwordProblem } = require("../utils/validate");

// Signed JWT holding the user's id, valid for 7 days
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { algorithm: "HS256", expiresIn: "7d" });
};

// Compared against when the email isn't registered, so a missing account takes
// as long to reject as a wrong password does (otherwise response time gives it away).
let dummyHash;
const getDummyHash = () => {
  if (!dummyHash) dummyHash = bcrypt.hashSync("no-such-user-password", User.SALT_ROUNDS);
  return dummyHash;
};

const userResponse = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  token: generateToken(user._id),
});

// POST /api/auth/register
const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (!isString(name) || !name.trim() || !email || !password) {
      return res.status(400).json({ message: "Please fill in all fields" });
    }
    if (name.trim().length > 60) {
      return res.status(400).json({ message: "Name must be 60 characters or fewer" });
    }

    const cleanedEmail = cleanEmail(email);
    if (!cleanedEmail) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }

    const problem = passwordProblem(password);
    if (problem) return res.status(400).json({ message: problem });

    if (await User.findOne({ email: cleanedEmail })) {
      return res.status(400).json({ message: "User with this email already exists" });
    }

    // The password is hashed by the pre-save hook in the User model
    const user = await User.create({ name: name.trim(), email: cleanedEmail, password });

    res.status(201).json(userResponse(user));
  } catch (error) {
    // two sign-ups with the same email at the same moment: the unique index catches the second
    if (error.code === 11000) {
      return res.status(400).json({ message: "User with this email already exists" });
    }
    console.error("Registration failed:", error);
    res.status(500).json({ message: "Server error during registration" });
  }
};

// POST /api/auth/login
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!isString(email) || !isString(password) || !email || !password) {
      return res.status(400).json({ message: "Please provide email and password" });
    }
    if (Buffer.byteLength(password) > 72) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password");

    if (!user) {
      await bcrypt.compare(password, getDummyHash());
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (!(await user.matchPassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    res.json(userResponse(user));
  } catch (error) {
    console.error("Login failed:", error);
    res.status(500).json({ message: "Server error during login" });
  }
};

// GET /api/auth/profile - the logged-in user, attached by the protect middleware
const getProfile = async (req, res) => {
  res.json({ _id: req.user._id, name: req.user.name, email: req.user.email });
};

module.exports = { registerUser, loginUser, getProfile };
