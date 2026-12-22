const Prediction = require("../models/prediction.model");
const Ball = require("../models/ball.model");
const { scorePredictionBucket } = require("./scoring.service");

const isPredictionLocked = (match, innings, over) => {
  if (!match) return true;
  if (match.status === "completed") return true;
  if (innings < match.innings) return true;
  if (innings === match.innings) {
    // 1-based over starts when legalBalls reaches (over - 1) * 6
    const overStartBall = (over - 1) * 6;
    if (match.legalBalls >= overStartBall) return true;
  }
  return false;
};

const scoreCompletedOver = async ({ matchId, matchCycle, innings, over }) => {
  const pending = await Prediction.find({
    matchId,
    matchCycle,
    innings,
    over,
    status: "pending",
  });

  if (pending.length === 0) return 0;

  const balls = await Ball.find({
    matchId,
    matchCycle,
    innings,
    over,
  }).lean();

  const actualRuns = balls.reduce((sum, b) => sum + (Number(b.totalRuns) || 0), 0);
  const now = new Date();
  let scoredCount = 0;

  for (const pred of pending) {
    const { actualBucket, points } = scorePredictionBucket(pred.bucket, actualRuns);
    // Conditional atomic update guarantees a prediction is never scored twice
    const updated = await Prediction.findOneAndUpdate(
      { _id: pred._id, status: "pending" },
      {
        $set: {
          actualRuns,
          actualBucket,
          points,
          status: "scored",
          scoredAt: now,
        },
      },
      { new: true }
    );
    if (updated) scoredCount += 1;
  }

  return scoredCount;
};

const getLeaderboard = async (matchId) => {
  const rows = await Prediction.aggregate([
    { $match: { matchId, status: "scored" } },
    {
      $group: {
        _id: "$userId",
        userName: { $last: "$userName" },
        totalPoints: { $sum: { $ifNull: ["$points", 0] } },
        correctPredictions: {
          $sum: { $cond: [{ $eq: ["$points", 10] }, 1, 0] },
        },
        totalPredictions: { $sum: 1 },
      },
    },
    { $sort: { totalPoints: -1, correctPredictions: -1, userName: 1 } },
    { $limit: 50 },
  ]);

  return rows.map((row, index) => ({
    rank: index + 1,
    userId: row._id.toString(),
    name: row.userName,
    totalPoints: row.totalPoints,
    correctPredictions: row.correctPredictions,
    totalPredictions: row.totalPredictions,
  }));
};

module.exports = {
  isPredictionLocked,
  scoreCompletedOver,
  getLeaderboard,
};
