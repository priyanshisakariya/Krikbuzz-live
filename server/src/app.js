const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const env = require("./config/env");
const healthRoutes = require("./routes/health.routes");
const authRoutes = require("./routes/auth.routes");
const matchRoutes = require("./routes/match.routes");
const { requireDatabase } = require("./middleware/dbReady.middleware");
const { notFoundHandler, errorHandler } = require("./middleware/error.middleware");

const createApp = () => {
  const app = express();

  // Security headers
  app.use(helmet());

  // Cross-origin configuration
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow server-to-server requests (curl, health probes, tests) with no Origin header
        if (!origin) return callback(null, true);
        if (env.clientOrigins.includes(origin)) return callback(null, true);
        const err = new Error(`Origin ${origin} is not allowed by CORS`);
        err.statusCode = 403;
        return callback(err);
      },
      credentials: true,
    })
  );

  // Parse JSON bodies with a safe size limit
  app.use(express.json({ limit: "1mb" }));

  // Root info route (helpful when opening the deployed Render URL directly)
  app.get("/", (_req, res) => {
    res.status(200).json({
      status: "ok",
      service: "krikbuzz-live-api",
      health: "/api/health",
      websocket: "/ws?matchId=demo",
    });
  });

  // API routes
  app.use("/api/health", healthRoutes);
  app.use("/api/auth", requireDatabase, authRoutes);
  app.use("/api/matches", requireDatabase, matchRoutes);

  // Fallback & centralized error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

module.exports = { createApp };
