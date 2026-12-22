const Match = require("../models/match.model");
const Ball = require("../models/ball.model");
const {
  DEMO_MATCH_ID,
  ensureDemoMatch,
  recordBall,
  startSimulator,
  stopSimulator,
  resetDemoMatch,
  getSimulatorStatus,
} = require("../services/simulator");
const { getConnectionStats } = require("../websocket/wsHub");
const { AppError } = require("../utils/errors");
const { normalizeMatchId, isValidMatchId } = require("../utils/validation");

const listMatches = async (_req, res, next) => {
  try {
    // Always ensure the live demo match exists
    await ensureDemoMatch(DEMO_MATCH_ID);
    const matches = await Match.find({}).sort({ updatedAt: -1 }).lean();
    return res.status(200).json({ matches });
  } catch (err) {
    return next(err);
  }
};

const getMatchById = async (req, res, next) => {
  try {
    const matchId = normalizeMatchId(req.params.id);
    if (!isValidMatchId(matchId)) {
      throw new AppError("Invalid match ID", 400);
    }
    const match =
      matchId === DEMO_MATCH_ID
        ? await ensureDemoMatch(DEMO_MATCH_ID)
        : await Match.findOne({ matchId }).lean();

    if (!match) {
      throw new AppError(`Match '${matchId}' not found`, 404);
    }
    return res.status(200).json({ match });
  } catch (err) {
    return next(err);
  }
};

const getBalls = async (req, res, next) => {
  try {
    const matchId = normalizeMatchId(req.params.id);
    if (!isValidMatchId(matchId)) {
      throw new AppError("Invalid match ID", 400);
    }

    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      throw new AppError(`Match '${matchId}' not found`, 404);
    }

    const rawSince = req.query.since;
    let since = 0;
    if (rawSince !== undefined && rawSince !== "") {
      const parsed = Number.parseInt(String(rawSince), 10);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new AppError("Query parameter 'since' must be a non-negative integer", 400);
      }
      since = parsed;
    }

    const balls = await Ball.find({
      matchId,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .lean();

    return res.status(200).json({ balls });
  } catch (err) {
    return next(err);
  }
};

const simulateMatch = async (req, res, next) => {
  try {
    const matchId = normalizeMatchId(req.params.id);
    if (!isValidMatchId(matchId)) {
      throw new AppError("Invalid match ID", 400);
    }

    const action = req.body?.action || "ball";

    if (action === "start") {
      const simulator = await startSimulator({ matchId });
      return res.status(200).json({ message: "Simulator started", simulator });
    }

    if (action === "stop") {
      const simulator = stopSimulator();
      return res.status(200).json({ message: "Simulator stopped", simulator });
    }

    if (action === "reset") {
      const match = await resetDemoMatch(matchId);
      return res.status(200).json({
        message: "Match reset to fresh innings (sequence preserved)",
        match,
        simulator: getSimulatorStatus(),
      });
    }

    const rawCount = req.body?.count;
    const count =
      rawCount === undefined ? 1 : Math.min(12, Math.max(1, Number.parseInt(rawCount, 10) || 1));

    const results = [];
    for (let i = 0; i < count; i += 1) {
      const forced = count === 1 && req.body?.outcome ? req.body.outcome : null;
      const outcome = await recordBall(matchId, forced);
      results.push(outcome.ball);
    }

    const latestMatch = await Match.findOne({ matchId }).lean();
    return res.status(201).json({
      message: `Simulated ${results.length} delivery${results.length === 1 ? "" : "ies"}`,
      ball: results[results.length - 1],
      balls: results,
      match: latestMatch,
      simulator: getSimulatorStatus(),
    });
  } catch (err) {
    return next(err);
  }
};

const getAdminSimulatorInfo = async (req, res, next) => {
  try {
    const matchId = normalizeMatchId(req.params.id);
    if (!isValidMatchId(matchId)) {
      throw new AppError("Invalid match ID", 400);
    }
    const match = await ensureDemoMatch(matchId);
    return res.status(200).json({
      simulator: getSimulatorStatus(),
      connectedClients: getConnectionStats(matchId),
      totalConnectedClients: getConnectionStats(),
      match,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  listMatches,
  getMatchById,
  getBalls,
  simulateMatch,
  getAdminSimulatorInfo,
};
