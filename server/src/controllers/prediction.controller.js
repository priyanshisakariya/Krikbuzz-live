const Match = require("../models/match.model");
const Prediction = require("../models/prediction.model");
const { ALLOWED_BUCKETS } = require("../models/prediction.model");
const { isPredictionLocked, getLeaderboard } = require("../services/prediction.service");
const { AppError } = require("../utils/errors");
const { normalizeMatchId, isValidMatchId } = require("../utils/validation");

const createPrediction = async (req, res, next) => {
  try {
    const matchId = normalizeMatchId(req.params.id);
    if (!isValidMatchId(matchId)) {
      throw new AppError("Invalid match ID", 400);
    }

    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      throw new AppError(`Match '${matchId}' not found`, 404);
    }

    const innings = Number.parseInt(req.body.innings, 10);
    const over = Number.parseInt(req.body.over, 10);
    const bucket = typeof req.body.bucket === "string" ? req.body.bucket.trim() : "";

    if (![1, 2].includes(innings)) {
      throw new AppError("Innings must be 1 or 2", 400);
    }
    if (!Number.isInteger(over) || over < 1 || over > match.totalOvers) {
      throw new AppError(`Over must be an integer between 1 and ${match.totalOvers}`, 400);
    }
    if (!ALLOWED_BUCKETS.includes(bucket)) {
      throw new AppError(`Bucket must be one of: ${ALLOWED_BUCKETS.join(", ")}`, 400);
    }

    if (isPredictionLocked(match, innings, over)) {
      throw new AppError(
        `Predictions are locked for innings ${innings}, over ${over} because the over has already started or completed.`,
        409
      );
    }

    const existing = await Prediction.findOne({
      userId: req.user._id,
      matchId,
      matchCycle: match.cycle,
      innings,
      over,
    }).lean();

    if (existing) {
      throw new AppError(
        `You already submitted a prediction for innings ${innings}, over ${over}.`,
        409
      );
    }

    const prediction = await Prediction.create({
      userId: req.user._id,
      userName: req.user.name,
      matchId,
      matchCycle: match.cycle,
      innings,
      over,
      bucket,
      status: "pending",
    });

    return res.status(201).json({
      prediction: prediction.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
};

const listMyPredictions = async (req, res, next) => {
  try {
    const matchId = normalizeMatchId(req.params.id);
    if (!isValidMatchId(matchId)) {
      throw new AppError("Invalid match ID", 400);
    }

    const predictions = await Prediction.find({
      userId: req.user._id,
      matchId,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const formatted = predictions.map((p) => ({
      ...p,
      id: p._id.toString(),
      _id: undefined,
      __v: undefined,
    }));

    return res.status(200).json({ predictions: formatted });
  } catch (err) {
    return next(err);
  }
};

const fetchLeaderboard = async (req, res, next) => {
  try {
    const matchId = normalizeMatchId(req.params.id);
    if (!isValidMatchId(matchId)) {
      throw new AppError("Invalid match ID", 400);
    }

    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      throw new AppError(`Match '${matchId}' not found`, 404);
    }

    const leaderboard = await getLeaderboard(matchId);
    return res.status(200).json({ leaderboard });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  createPrediction,
  listMyPredictions,
  fetchLeaderboard,
};
