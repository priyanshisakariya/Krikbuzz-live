const bcrypt = require("bcryptjs");
const User = require("../models/user.model");
const { signToken } = require("../middleware/auth.middleware");
const { AppError } = require("../utils/errors");
const { isValidEmail } = require("../utils/validation");

const formatSafeUser = (user) => ({
  id: user._id ? user._id.toString() : user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  createdAt: user.createdAt,
});

const signup = async (req, res, next) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email =
      typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (name.length < 2 || name.length > 80) {
      throw new AppError("Name must be between 2 and 80 characters", 400);
    }
    if (!isValidEmail(email)) {
      throw new AppError("Please provide a valid email address", 400);
    }
    if (password.length < 6) {
      throw new AppError("Password must be at least 6 characters long", 400);
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      throw new AppError("An account with this email already exists", 409);
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Explicitly force role: "fan" — never trust role from request body
    const user = await User.create({
      name,
      email,
      password: passwordHash,
      role: "fan",
    });

    const token = signToken(user);

    return res.status(201).json({
      token,
      user: formatSafeUser(user),
    });
  } catch (err) {
    return next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const email =
      typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!isValidEmail(email) || !password) {
      throw new AppError("Email and password are required", 400);
    }

    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      throw new AppError("Invalid email or password", 401);
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw new AppError("Invalid email or password", 401);
    }

    const token = signToken(user);

    return res.status(200).json({
      token,
      user: formatSafeUser(user),
    });
  } catch (err) {
    return next(err);
  }
};

const me = async (req, res) => {
  return res.status(200).json({
    user: formatSafeUser(req.user),
  });
};

module.exports = { signup, login, me };
