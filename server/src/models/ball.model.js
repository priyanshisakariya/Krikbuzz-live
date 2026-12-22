const mongoose = require("mongoose");

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    seq: {
      type: Number,
      required: true,
      min: 1,
    },
    matchCycle: {
      type: Number,
      default: 1,
      min: 1,
    },
    innings: {
      type: Number,
      required: true,
      enum: [1, 2],
    },
    // 1-based over number (e.g., balls 0.1..0.6 belong to over 1)
    over: {
      type: Number,
      required: true,
      min: 1,
    },
    // Ball count inside the over (1..6 for legal balls)
    ball: {
      type: Number,
      required: true,
      min: 1,
    },
    overDisplay: {
      type: String,
      required: true,
    },
    batsman: { type: String, required: true, trim: true },
    bowler: { type: String, required: true, trim: true },
    deliveryType: {
      type: String,
      enum: ["normal", "wide", "no_ball", "bye", "leg_bye"],
      default: "normal",
    },
    runs: { type: Number, default: 0, min: 0 },
    extras: { type: Number, default: 0, min: 0 },
    totalRuns: { type: Number, required: true, min: 0 },
    wicket: { type: Boolean, default: false },
    wicketType: { type: String, default: "" },
    legalDelivery: { type: Boolean, required: true },
    commentary: { type: String, default: "" },
    commentarySource: {
      type: String,
      enum: ["pending", "ai", "fallback"],
      default: "pending",
    },
    scoreboardSnapshot: {
      totalRuns: { type: Number, required: true },
      wickets: { type: Number, required: true },
      legalBalls: { type: Number, required: true },
      overs: { type: String, required: true },
      runRate: { type: Number, required: true },
      innings: { type: Number, required: true },
      battingTeam: { type: String, required: true },
      bowlingTeam: { type: String, required: true },
      status: { type: String, required: true },
      target: { type: Number, default: null },
      result: { type: String, default: "" },
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, matchCycle: 1, innings: 1, over: 1 });

const Ball = mongoose.model("Ball", ballSchema);

module.exports = Ball;
