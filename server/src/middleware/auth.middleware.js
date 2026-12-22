const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/user.model");
const { AppError } = require("../utils/errors");

const getJwtSecret = () => {
  if (!env.jwtSecret) {
    throw new AppError("JWT_SECRET is not configured on the server", 500);
  }
  return env.jwtSecret;
};

const signToken = (user) => {
  return jwt.sign(
    {
      sub: user.id || user._id.toString(),
      role: user.role,
      name: user.name,
    },
    getJwtSecret(),
    { expiresIn: env.jwtExpiresIn }
  );
};

const authenticate = async (req, _res, next) => {
  try {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) {
      throw new AppError("Authentication token required", 401);
    }

    const token = header.slice(7).trim();
    if (!token) {
      throw new AppError("Authentication token required", 401);
    }

    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret());
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        throw new AppError("Authentication token has expired", 401);
      }
      throw new AppError("Invalid authentication token", 401);
    }

    const user = await User.findById(payload.sub).select("-password");
    if (!user) {
      throw new AppError("User associated with token no longer exists", 401);
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

const requireAdmin = (req, _res, next) => {
  if (!req.user) {
    return next(new AppError("Authentication required", 401));
  }
  if (req.user.role !== "admin") {
    return next(new AppError("Admin access required", 403));
  }
  return next();
};

module.exports = {
  getJwtSecret,
  signToken,
  authenticate,
  requireAdmin,
};
