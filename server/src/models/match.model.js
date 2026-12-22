const mongoose = require("mongoose");

const batterStatSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    runs: { type: Number, default: 0 },
    balls: { type: Number, default: 0 },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    title: { type: String, required: true, trim: true },
    teamA: { type: String, required: true, trim: true },
    teamAShort: { type: String, required: true, uppercase: true, trim: true },
    teamB: { type: String, required: true, trim: true },
    teamBShort: { type: String, required: true, uppercase: true, trim: true },
    venue: { type: String, default: "Krikbuzz Demo Stadium" },
    format: { type: String, default: "T20" },
    totalOvers: { type: Number, default: 6, min: 1, max: 50 },
    innings: { type: Number, default: 1, enum: [1, 2] },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    totalRuns: { type: Number, default: 0, min: 0 },
    wickets: { type: Number, default: 0, min: 0, max: 10 },
    legalBalls: { type: Number, default: 0, min: 0 },
    overs: { type: String, default: "0.0" },
    runRate: { type: Number, default: 0 },
    extras: {
      wides: { type: Number, default: 0 },
      noBalls: { type: Number, default: 0 },
      byes: { type: Number, default: 0 },
      legByes: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
    },
    firstInnings: {
      battingTeam: { type: String, default: null },
      totalRuns: { type: Number, default: null },
      wickets: { type: Number, default: null },
      legalBalls: { type: Number, default: null },
      overs: { type: String, default: null },
    },
    target: { type: Number, default: null },
    currentBatters: { type: [batterStatSchema], default: [] },
    currentBowler: { type: String, default: "" },
    status: {
      type: String,
      enum: ["live", "innings_break", "completed"],
      default: "live",
    },
    result: { type: String, default: "" },
    currentSeq: { type: Number, default: 0, min: 0 },
    cycle: { type: Number, default: 1, min: 1 },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

const Match = mongoose.model("Match", matchSchema);

module.exports = Match;
