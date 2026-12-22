const env = require("../config/env");

const notFoundHandler = (req, res, _next) => {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

const errorHandler = (err, req, res, _next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON payload" });
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body exceeds 1mb limit" });
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    return res.status(409).json({
      error: "Duplicate record already exists",
    });
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    const firstMessage = Object.values(err.errors || {})[0]?.message;
    return res.status(400).json({
      error: firstMessage || "Validation failed",
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  const message =
    statusCode >= 500 && env.isProduction
      ? "Internal server error"
      : err.message || "Unexpected error";

  if (!env.isProduction) {
    console.error(`[api-error] ${req.method} ${req.originalUrl} -> ${statusCode}: ${message}`);
    if (statusCode >= 500 && err.stack) {
      console.error(err.stack);
    }
  }

  const payload = { error: message };
  if (err.reason) {
    payload.reason = err.reason;
  }
  if (!env.isProduction && statusCode >= 500 && err.stack) {
    payload.stack = err.stack;
  }

  return res.status(statusCode).json(payload);
};

module.exports = {
  notFoundHandler,
  errorHandler,
};
