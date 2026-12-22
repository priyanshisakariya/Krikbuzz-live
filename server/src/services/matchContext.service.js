const Match = require("../models/match.model");
const Ball = require("../models/ball.model");
const { calculateScoreFromBalls } = require("./scoring.service");

const formatBallToken = (ball) => {
  if (ball.wicket) return "W";
  if (ball.deliveryType === "wide") return `${ball.totalRuns}wd`;
  if (ball.deliveryType === "no_ball") return `${ball.totalRuns}nb`;
  if (ball.deliveryType === "bye") return `${ball.totalRuns}b`;
  if (ball.deliveryType === "leg_bye") return `${ball.totalRuns}lb`;
  return String(ball.runs);
};

const getMatchFacts = async (matchId) => {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return null;

  const currentInningsBalls = await Ball.find({
    matchId,
    matchCycle: match.cycle,
    innings: match.innings,
  })
    .sort({ seq: 1 })
    .lean();

  const allCycleBalls = await Ball.find({
    matchId,
    matchCycle: match.cycle,
  })
    .sort({ seq: 1 })
    .lean();

  const score = calculateScoreFromBalls(currentInningsBalls);

  const batterMap = new Map();
  const bowlerMap = new Map();
  let fours = 0;
  let sixes = 0;
  const wicketsFallen = [];

  for (const ball of allCycleBalls) {
    if (ball.deliveryType === "normal" && ball.runs === 4) fours += 1;
    if (ball.deliveryType === "normal" && ball.runs === 6) sixes += 1;

    // Batter stats (runs off bat; wides do not count as balls faced)
    if (!batterMap.has(ball.batsman)) {
      batterMap.set(ball.batsman, { name: ball.batsman, runs: 0, balls: 0 });
    }
    const bStat = batterMap.get(ball.batsman);
    if (ball.deliveryType === "normal" || ball.deliveryType === "no_ball") {
      bStat.runs += ball.runs;
    }
    if (ball.deliveryType !== "wide") {
      bStat.balls += 1;
    }

    // Bowler stats (exclude byes/leg-byes from runs conceded)
    if (!bowlerMap.has(ball.bowler)) {
      bowlerMap.set(ball.bowler, {
        name: ball.bowler,
        wickets: 0,
        runsConceded: 0,
        legalBalls: 0,
      });
    }
    const bwStat = bowlerMap.get(ball.bowler);
    if (ball.wicket && ball.wicketType !== "run out") bwStat.wickets += 1;
    if (ball.deliveryType !== "bye" && ball.deliveryType !== "leg_bye") {
      bwStat.runsConceded += ball.totalRuns;
    }
    if (ball.legalDelivery) bwStat.legalBalls += 1;

    if (ball.wicket) {
      wicketsFallen.push(
        `${ball.batsman} (${ball.wicketType || "out"} b ${ball.bowler} at ${ball.overDisplay})`
      );
    }
  }

  const batters = [...batterMap.values()].sort(
    (a, b) => b.runs - a.runs || a.balls - b.balls
  );
  const bowlers = [...bowlerMap.values()].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
  );

  // Previous completed over in current innings
  const completedOverNum = Math.floor(score.legalBalls / 6);
  let previousOver = null;
  if (completedOverNum >= 1) {
    const prevBalls = currentInningsBalls.filter((b) => b.over === completedOverNum);
    previousOver = {
      innings: match.innings,
      over: completedOverNum,
      runs: prevBalls.reduce((sum, b) => sum + b.totalRuns, 0),
      wickets: prevBalls.filter((b) => b.wicket).length,
      deliveries: prevBalls.map(formatBallToken),
    };
  }

  return {
    matchId: match.matchId,
    title: match.title,
    status: match.status,
    result: match.result || null,
    innings: match.innings,
    totalOvers: match.totalOvers,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    totalRuns: score.totalRuns,
    wickets: score.wickets,
    legalBalls: score.legalBalls,
    overs: score.overs,
    runRate: score.runRate,
    extras: score.extras,
    target: match.target || null,
    firstInnings: match.firstInnings?.battingTeam ? match.firstInnings : null,
    totalBallsRecorded: allCycleBalls.length,
    fours,
    sixes,
    topScorer: batters[0] || null,
    topBowler: bowlers[0] || null,
    batters: batters.slice(0, 6),
    bowlers: bowlers.slice(0, 6),
    wicketsFallen,
    previousOver,
  };
};

module.exports = { getMatchFacts, formatBallToken };
