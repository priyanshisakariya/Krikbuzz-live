const db = require("../config/db");
const env = require("../config/env");

const requireDatabase = (_req, res, next) => {
  if (db.getDbStatus() !== "connected") {
    const payload = {
      error: "Database is not connected.",
    };

    if (!env.mongoUri) {
      payload.error =
        "Database is not connected. Set MONGO_URI in server/.env and restart the backend.";
    } else if (env.mongoUri.includes("xxxxx")) {
      payload.error =
        "Database is not connected. MONGO_URI in server/.env still contains placeholder host 'cluster0.xxxxx.mongodb.net'. Replace it with your real MongoDB Atlas connection string and restart the backend.";
    } else if (!env.isProduction) {
      const lastError = typeof db.getLastDbError === "function" ? db.getLastDbError() : "";
      if (lastError) {
        payload.reason = lastError;
      }
      payload.error =
        "Database is not connected. Verify MONGO_URI and Atlas Network Access, then restart the backend.";
    }

    return res.status(503).json(payload);
  }
  return next();
};

module.exports = { requireDatabase };
