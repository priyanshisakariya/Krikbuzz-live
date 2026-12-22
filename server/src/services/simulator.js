const Match = require("../models/match.model");
const Ball = require("../models/ball.model");
const env = require("../config/env");
const {
  calculateDeliveryOutcome,
  formatOvers,
  calculateRunRate,
  getOverPosition,
} = require("./scoring.service");
const { buildFallbackCommentary, generateBallCommentary } = require("./ai.service");
const { scoreCompletedOver, getLeaderboard } = require("./prediction.service");
const { broadcast } = require("../websocket/wsHub");

const DEMO_MATCH_ID = "demo";
const DEMO_TOTAL_OVERS = 6;

const TEAMS = {
  india: {
    name: "India",
    short: "IND",
    batters: [
      "R. Sharma",
      "V. Kohli",
      "S. Yadav",
      "R. Pant",
      "H. Pandya",
      "R. Jadeja",
      "A. Patel",
      "J. Bumrah",
      "M. Siraj",
      "A. Singh",
      "K. Yadav",
    ],
    bowlers: ["J. Bumrah", "M. Siraj", "H. Pandya", "A. Singh", "R. Jadeja", "K. Yadav"],
  },
  australia: {
    name: "Australia",
    short: "AUS",
    batters: [
      "T. Head",
      "D. Warner",
      "M. Marsh",
      "G. Maxwell",
      "M. Stoinis",
      "T. David",
      "M. Wade",
      "P. Cummins",
      "M. Starc",
      "A. Zampa",
      "J. Hazlewood",
    ],
    bowlers: ["P. Cummins", "M. Starc", "J. Hazlewood", "A. Zampa", "G. Maxwell", "M. Stoinis"],
  },
};

const WICKET_TYPES = ["caught", "bowled", "lbw", "caught behind", "run out"];

// Singleton simulator state
let intervalHandle = null;
let isRunning = false;
let isTickInProgress = false;
let lastGeneratedAt = null;
let lastError = null;
let inFlightRecord = Promise.resolve();

const getTeamInfo = (teamName) =>
  teamName === TEAMS.india.name ? TEAMS.india : TEAMS.australia;

const buildInitialMatchDoc = (matchId = DEMO_MATCH_ID, existingSeq = 0, nextCycle = 1) => ({
  matchId,
  title: `${TEAMS.india.name} vs ${TEAMS.australia.name}`,
  teamA: TEAMS.india.name,
  teamAShort: TEAMS.india.short,
  teamB: TEAMS.australia.name,
  teamBShort: TEAMS.australia.short,
  venue: "Krikbuzz Demo Stadium",
  format: "T20",
  totalOvers: DEMO_TOTAL_OVERS,
  innings: 1,
  battingTeam: TEAMS.india.name,
  bowlingTeam: TEAMS.australia.name,
  totalRuns: 0,
  wickets: 0,
  legalBalls: 0,
  overs: "0.0",
  runRate: 0,
  extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
  firstInnings: {
    battingTeam: null,
    totalRuns: null,
    wickets: null,
    legalBalls: null,
    overs: null,
  },
  target: null,
  currentBatters: [
    { name: TEAMS.india.batters[0], runs: 0, balls: 0 },
    { name: TEAMS.india.batters[1], runs: 0, balls: 0 },
  ],
  currentBowler: TEAMS.australia.bowlers[0],
  status: "live",
  result: "",
  currentSeq: existingSeq,
  cycle: nextCycle,
});

const ensureDemoMatch = async (matchId = DEMO_MATCH_ID) => {
  const existing = await Match.findOne({ matchId });
  if (existing) return existing;
  return Match.create(buildInitialMatchDoc(matchId, 0, 1));
};

const pickRandomOutcome = () => {
  const roll = Math.random();
  if (roll < 0.27) return { deliveryType: "normal", runs: 0, extras: 0, wicket: false };
  if (roll < 0.56) return { deliveryType: "normal", runs: 1, extras: 0, wicket: false };
  if (roll < 0.70) return { deliveryType: "normal", runs: 2, extras: 0, wicket: false };
  if (roll < 0.72) return { deliveryType: "normal", runs: 3, extras: 0, wicket: false };
  if (roll < 0.83) return { deliveryType: "normal", runs: 4, extras: 0, wicket: false };
  if (roll < 0.89) return { deliveryType: "normal", runs: 6, extras: 0, wicket: false };
  if (roll < 0.93) return { deliveryType: "wide", runs: 0, extras: 1, wicket: false };
  if (roll < 0.95) return { deliveryType: "no_ball", runs: Math.random() < 0.4 ? 1 : 0, extras: 1, wicket: false };
  if (roll < 0.965) return { deliveryType: "bye", runs: 0, extras: 1, wicket: false };
  if (roll < 0.975) return { deliveryType: "leg_bye", runs: 0, extras: 1, wicket: false };
  return {
    deliveryType: "normal",
    runs: 0,
    extras: 0,
    wicket: true,
    wicketType: WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)],
  };
};

const scheduleAsyncCommentary = (ballDoc, matchContext) => {
  setImmediate(async () => {
    try {
      const { text, source } = await generateBallCommentary(ballDoc, matchContext);
      const updated = await Ball.findOneAndUpdate(
        { matchId: ballDoc.matchId, seq: ballDoc.seq },
        { $set: { commentary: text, commentarySource: source } },
        { new: true }
      ).lean();

      if (updated) {
        broadcast(ballDoc.matchId, {
          type: "commentary",
          matchId: ballDoc.matchId,
          seq: updated.seq,
          commentary: updated.commentary,
          commentarySource: updated.commentarySource,
        });
      }
    } catch (err) {
      console.warn("[simulator] Async commentary update failed:", err.message);
    }
  });
};

const recordBallInternal = async (matchId = DEMO_MATCH_ID, forcedOutcome = null) => {
  let match = await ensureDemoMatch(matchId);

  // If previous cycle completed, start a fresh looping match WITHOUT resetting seq
  if (match.status === "completed") {
    const fresh = buildInitialMatchDoc(matchId, match.currentSeq, match.cycle + 1);
    match = await Match.findOneAndUpdate(
      { matchId },
      { $set: fresh },
      { new: true }
    );
  }

  // Atomically reserve a strictly increasing sequence number for this match
  const seqDoc = await Match.findOneAndUpdate(
    { matchId },
    { $inc: { currentSeq: 1 } },
    { new: true, projection: { currentSeq: 1 } }
  );
  const seq = seqDoc.currentSeq;

  const battingInfo = getTeamInfo(match.battingTeam);
  const bowlingInfo = getTeamInfo(match.bowlingTeam);
  const activeBatters =
    match.currentBatters.length >= 2
      ? match.currentBatters.map((b) => ({ name: b.name, runs: b.runs, balls: b.balls }))
      : [
          { name: battingInfo.batters[0], runs: 0, balls: 0 },
          { name: battingInfo.batters[1], runs: 0, balls: 0 },
        ];

  const striker = activeBatters[0];
  const bowlerIndex = Math.floor(match.legalBalls / 6) % bowlingInfo.bowlers.length;
  const bowler = forcedOutcome?.bowler || bowlingInfo.bowlers[bowlerIndex];

  const outcome = calculateDeliveryOutcome(forcedOutcome || pickRandomOutcome());
  const { over, ball: ballInOver, nextLegalBalls, overDisplay, completedOver } =
    getOverPosition(match.legalBalls, outcome.legalDelivery);

  const newTotalRuns = match.totalRuns + outcome.totalRuns;
  const newWickets = outcome.wicket ? Math.min(10, match.wickets + 1) : match.wickets;
  const newOvers = formatOvers(nextLegalBalls);
  const newRunRate = calculateRunRate(newTotalRuns, nextLegalBalls);

  const newExtras = {
    wides: (match.extras?.wides || 0) + (outcome.deliveryType === "wide" ? outcome.extras : 0),
    noBalls: (match.extras?.noBalls || 0) + (outcome.deliveryType === "no_ball" ? outcome.extras : 0),
    byes: (match.extras?.byes || 0) + (outcome.deliveryType === "bye" ? outcome.extras : 0),
    legByes: (match.extras?.legByes || 0) + (outcome.deliveryType === "leg_bye" ? outcome.extras : 0),
    total: (match.extras?.total || 0) + outcome.extras,
  };

  // Update striker stats
  if (outcome.deliveryType === "normal" || outcome.deliveryType === "no_ball") {
    striker.runs += outcome.runs;
  }
  if (outcome.deliveryType !== "wide") {
    striker.balls += 1;
  }

  let nextBatters = activeBatters;
  if (outcome.wicket) {
    const nextBatterIdx = newWickets + 1;
    if (nextBatterIdx < battingInfo.batters.length) {
      nextBatters = [
        { name: battingInfo.batters[nextBatterIdx], runs: 0, balls: 0 },
        activeBatters[1],
      ];
    }
  } else if (outcome.runs % 2 === 1) {
    // Rotate strike on odd bat runs
    nextBatters = [activeBatters[1], activeBatters[0]];
  }

  const maxBalls = match.totalOvers * 6;
  const inningsFinished =
    newWickets >= 10 ||
    nextLegalBalls >= maxBalls ||
    (match.innings === 2 && match.target !== null && newTotalRuns >= match.target);

  let nextStatus = "live";
  let result = "";
  let updatedMatchFields;

  const scoreboardSnapshot = {
    totalRuns: newTotalRuns,
    wickets: newWickets,
    legalBalls: nextLegalBalls,
    overs: newOvers,
    runRate: newRunRate,
    innings: match.innings,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    status: "live",
    target: match.target,
    result: "",
  };

  if (inningsFinished && match.innings === 1) {
    const target = newTotalRuns + 1;
    const secondBat = getTeamInfo(match.bowlingTeam);
    const secondBowl = getTeamInfo(match.battingTeam);
    scoreboardSnapshot.status = "innings_break";
    scoreboardSnapshot.target = target;

    updatedMatchFields = {
      innings: 2,
      battingTeam: secondBat.name,
      bowlingTeam: secondBowl.name,
      totalRuns: 0,
      wickets: 0,
      legalBalls: 0,
      overs: "0.0",
      runRate: 0,
      extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
      firstInnings: {
        battingTeam: match.battingTeam,
        totalRuns: newTotalRuns,
        wickets: newWickets,
        legalBalls: nextLegalBalls,
        overs: newOvers,
      },
      target,
      currentBatters: [
        { name: secondBat.batters[0], runs: 0, balls: 0 },
        { name: secondBat.batters[1], runs: 0, balls: 0 },
      ],
      currentBowler: secondBowl.bowlers[0],
      status: "live",
      result: "",
    };
  } else if (inningsFinished && match.innings === 2) {
    nextStatus = "completed";
    if (match.target !== null && newTotalRuns >= match.target) {
      result = `${match.battingTeam} won by ${10 - newWickets} wicket${
        10 - newWickets === 1 ? "" : "s"
      }`;
    } else if (match.target !== null && newTotalRuns === match.target - 1) {
      result = "Match tied";
    } else {
      const margin = (match.firstInnings?.totalRuns ?? 0) - newTotalRuns;
      result = `${match.bowlingTeam} won by ${Math.max(0, margin)} run${
        margin === 1 ? "" : "s"
      }`;
    }
    scoreboardSnapshot.status = nextStatus;
    scoreboardSnapshot.result = result;

    updatedMatchFields = {
      totalRuns: newTotalRuns,
      wickets: newWickets,
      legalBalls: nextLegalBalls,
      overs: newOvers,
      runRate: newRunRate,
      extras: newExtras,
      currentBatters: nextBatters,
      currentBowler: bowler,
      status: nextStatus,
      result,
    };
  } else {
    // Rotate strike at end of over
    if (completedOver) {
      nextBatters = [nextBatters[1], nextBatters[0]];
    }
    const nextBowlerIdx = Math.floor(nextLegalBalls / 6) % bowlingInfo.bowlers.length;
    updatedMatchFields = {
      totalRuns: newTotalRuns,
      wickets: newWickets,
      legalBalls: nextLegalBalls,
      overs: newOvers,
      runRate: newRunRate,
      extras: newExtras,
      currentBatters: nextBatters,
      currentBowler: bowlingInfo.bowlers[nextBowlerIdx],
      status: "live",
      result: "",
    };
  }

  // Immediate deterministic fallback commentary so WS payload is instant & never blocked by AI
  const initialCommentary = buildFallbackCommentary({
    ...outcome,
    batsman: striker.name,
    bowler,
  });

  const createdBall = await Ball.create({
    matchId,
    seq,
    matchCycle: match.cycle,
    innings: match.innings,
    over,
    ball: ballInOver,
    overDisplay,
    batsman: striker.name,
    bowler,
    ...outcome,
    commentary: initialCommentary,
    commentarySource: "pending",
    scoreboardSnapshot,
  });

  const updatedMatch = await Match.findOneAndUpdate(
    { matchId },
    { $set: updatedMatchFields },
    { new: true }
  ).lean();

  const ballObj = createdBall.toJSON();
  lastGeneratedAt = new Date().toISOString();
  lastError = null;

  // Broadcast live ball IMMEDIATELY before AI commentary completes
  broadcast(matchId, {
    type: "ball",
    seq: ballObj.seq,
    matchId,
    ball: ballObj,
  });

  broadcast(matchId, {
    type: "match",
    matchId,
    match: updatedMatch,
  });

  // Score predictions if an over completed (or innings ended mid-over)
  if (completedOver || inningsFinished) {
    const scoredCount = await scoreCompletedOver({
      matchId,
      matchCycle: match.cycle,
      innings: match.innings,
      over,
    });
    if (scoredCount > 0) {
      const leaderboard = await getLeaderboard(matchId);
      broadcast(matchId, {
        type: "leaderboard",
        matchId,
        leaderboard,
      });
    }
  }

  // Async AI commentary (never delays score update or WS delivery)
  if (!forcedOutcome?.skipAsyncAi) {
    scheduleAsyncCommentary(ballObj, {
      battingTeam: match.battingTeam,
      score: `${newTotalRuns}/${newWickets}`,
    });
  }

  return { ball: ballObj, match: updatedMatch };
};

// Serialize calls inside one process so two concurrent ticks never interleave out-of-order
const recordBall = (matchId = DEMO_MATCH_ID, forcedOutcome = null) => {
  const task = inFlightRecord.then(
    () => recordBallInternal(matchId, forcedOutcome),
    () => recordBallInternal(matchId, forcedOutcome)
  );
  inFlightRecord = task.catch(() => {});
  return task;
};

const startSimulator = async ({
  matchId = DEMO_MATCH_ID,
  intervalMs = env.simulatorIntervalMs,
} = {}) => {
  if (isRunning && intervalHandle) {
    return getSimulatorStatus();
  }

  await ensureDemoMatch(matchId);
  isRunning = true;

  intervalHandle = setInterval(async () => {
    if (isTickInProgress) return;
    isTickInProgress = true;
    try {
      await recordBall(matchId);
    } catch (err) {
      lastError = err.message;
      console.error("[simulator] Tick error:", err.message);
    } finally {
      isTickInProgress = false;
    }
  }, intervalMs);

  intervalHandle.unref();
  console.log(`[simulator] Started for match "${matchId}" (every ${intervalMs}ms)`);
  return getSimulatorStatus();
};

const stopSimulator = () => {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
  isRunning = false;
  return getSimulatorStatus();
};

const resetDemoMatch = async (matchId = DEMO_MATCH_ID) => {
  const existing = await ensureDemoMatch(matchId);
  const fresh = buildInitialMatchDoc(matchId, existing.currentSeq, existing.cycle + 1);
  const updated = await Match.findOneAndUpdate(
    { matchId },
    { $set: fresh },
    { new: true }
  ).lean();
  broadcast(matchId, { type: "match", matchId, match: updated });
  return updated;
};

const getSimulatorStatus = () => ({
  running: isRunning,
  matchId: DEMO_MATCH_ID,
  intervalMs: env.simulatorIntervalMs,
  lastGeneratedAt,
  lastError,
});

module.exports = {
  DEMO_MATCH_ID,
  ensureDemoMatch,
  recordBall,
  startSimulator,
  stopSimulator,
  resetDemoMatch,
  getSimulatorStatus,
};
