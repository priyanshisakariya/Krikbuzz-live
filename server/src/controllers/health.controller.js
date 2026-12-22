const { getDbStatus } = require("../config/db");

const getHealth = (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "krikbuzz-live-api",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: getDbStatus(),
  });
};

module.exports = { getHealth };
