const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Checks the Bearer token on the request. If it is valid the logged-in user is attached
// to req.user, otherwise the request stops here with a 401.
const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Not authorized, no token provided" });
  }

  try {
    const token = authHeader.split(" ")[1];

    // Only accept the algorithm we sign with, so a token can't pick its own
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });

    req.user = await User.findById(decoded.id);
    if (!req.user) {
      return res.status(401).json({ message: "Not authorized, user no longer exists" });
    }

    next();
  } catch (error) {
    return res.status(401).json({ message: "Not authorized, token failed or expired" });
  }
};

module.exports = { protect };
