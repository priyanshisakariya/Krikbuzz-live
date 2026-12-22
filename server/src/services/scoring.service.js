const BUCKET_ORDER = ["0-5", "6-10", "11+"];
const NON_LEGAL_TYPES = new Set(["wide", "no_ball"]);

const formatOvers = (legalBalls) => {
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInOver = safeBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
};

const calculateRunRate = (totalRuns, legalBalls) => {
  const safeRuns = Math.max(0, Number(totalRuns) || 0);
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  if (safeBalls === 0) return 0;
  return Number(((safeRuns / safeBalls) * 6).toFixed(2));
};

const isLegalDelivery = (deliveryType = "normal") => {
  return !NON_LEGAL_TYPES.has(deliveryType);
};

const calculateDeliveryOutcome = (raw = {}) => {
  const deliveryType = raw.deliveryType || "normal";
  const legalDelivery = isLegalDelivery(deliveryType);
  const runs = Math.max(0, Number(raw.runs) || 0);
  let extras = Math.max(0, Number(raw.extras) || 0);

  if (deliveryType === "wide" || deliveryType === "no_ball") {
    // At least 1 penalty run for wide/no-ball
    if (extras < 1) extras = 1;
  } else if (deliveryType === "bye" || deliveryType === "leg_bye") {
    // Byes/leg-byes count as extras, not bat runs
    const byeRuns = extras > 0 ? extras : runs;
    return {
      deliveryType,
      runs: 0,
      extras: byeRuns,
      totalRuns: byeRuns,
      wicket: Boolean(raw.wicket),
      wicketType: raw.wicket ? raw.wicketType || "run out" : "",
      legalDelivery: true,
    };
  }

  return {
    deliveryType,
    runs,
    extras,
    totalRuns: runs + extras,
    wicket: Boolean(raw.wicket),
    wicketType: raw.wicket ? raw.wicketType || "caught" : "",
    legalDelivery,
  };
};

const calculateScoreFromBalls = (balls = []) => {
  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 };

  for (const ball of balls) {
    const ballRuns = Number(ball.runs) || 0;
    const ballExtras = Number(ball.extras) || 0;
    const ballTotal =
      typeof ball.totalRuns === "number" ? ball.totalRuns : ballRuns + ballExtras;

    totalRuns += ballTotal;
    if (ball.wicket) wickets += 1;

    const legal =
      typeof ball.legalDelivery === "boolean"
        ? ball.legalDelivery
        : isLegalDelivery(ball.deliveryType);
    if (legal) legalBalls += 1;

    extras.total += ballExtras;
    if (ball.deliveryType === "wide") extras.wides += ballExtras;
    else if (ball.deliveryType === "no_ball") extras.noBalls += ballExtras;
    else if (ball.deliveryType === "bye") extras.byes += ballExtras;
    else if (ball.deliveryType === "leg_bye") extras.legByes += ballExtras;
  }

  return {
    totalRuns,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(totalRuns, legalBalls),
    extras,
  };
};

const bucketForRuns = (runs) => {
  const safeRuns = Math.max(0, Number(runs) || 0);
  if (safeRuns <= 5) return "0-5";
  if (safeRuns <= 10) return "6-10";
  return "11+";
};

const scorePredictionBucket = (predictedBucket, actualRuns) => {
  const actualBucket = bucketForRuns(actualRuns);
  const predictedIdx = BUCKET_ORDER.indexOf(predictedBucket);
  const actualIdx = BUCKET_ORDER.indexOf(actualBucket);

  if (predictedIdx === -1 || actualIdx === -1) {
    return { actualBucket, points: 0, exact: false };
  }

  const diff = Math.abs(predictedIdx - actualIdx);
  if (diff === 0) return { actualBucket, points: 10, exact: true };
  if (diff === 1) return { actualBucket, points: 3, exact: false };
  return { actualBucket, points: 0, exact: false };
};

const getOverPosition = (currentLegalBalls, legalDelivery) => {
  const over = Math.floor(currentLegalBalls / 6) + 1;
  const ballNumber = (currentLegalBalls % 6) + 1;
  const nextLegalBalls = legalDelivery ? currentLegalBalls + 1 : currentLegalBalls;
  const overDisplay = legalDelivery
    ? formatOvers(nextLegalBalls)
    : `${Math.floor(currentLegalBalls / 6)}.${ballNumber} (ex)`;
  const completedOver =
    legalDelivery && nextLegalBalls > 0 && nextLegalBalls % 6 === 0
      ? over
      : null;

  return {
    over,
    ball: ballNumber,
    nextLegalBalls,
    overDisplay,
    completedOver,
  };
};

module.exports = {
  BUCKET_ORDER,
  formatOvers,
  calculateRunRate,
  isLegalDelivery,
  calculateDeliveryOutcome,
  calculateScoreFromBalls,
  bucketForRuns,
  scorePredictionBucket,
  getOverPosition,
};
