const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  formatOvers,
  calculateRunRate,
  isLegalDelivery,
  calculateDeliveryOutcome,
  calculateScoreFromBalls,
  bucketForRuns,
  scorePredictionBucket,
  getOverPosition,
} = require("../services/scoring.service");

describe("Scoring Service (Cricket Rules)", () => {
  it("formats overs correctly from legal ball count", () => {
    assert.equal(formatOvers(0), "0.0");
    assert.equal(formatOvers(1), "0.1");
    assert.equal(formatOvers(5), "0.5");
    assert.equal(formatOvers(6), "1.0");
    assert.equal(formatOvers(13), "2.1");
    assert.equal(formatOvers(36), "6.0");
  });

  it("calculates run rate correctly and handles zero balls", () => {
    assert.equal(calculateRunRate(0, 0), 0);
    assert.equal(calculateRunRate(12, 6), 12);
    assert.equal(calculateRunRate(15, 12), 7.5);
    assert.equal(calculateRunRate(10, 7), 8.57);
  });

  it("identifies legal vs illegal deliveries correctly", () => {
    assert.equal(isLegalDelivery("normal"), true);
    assert.equal(isLegalDelivery("bye"), true);
    assert.equal(isLegalDelivery("leg_bye"), true);
    assert.equal(isLegalDelivery("wide"), false);
    assert.equal(isLegalDelivery("no_ball"), false);
  });

  it("normalizes wides, no-balls, byes, and leg-byes", () => {
    const wide = calculateDeliveryOutcome({ deliveryType: "wide", runs: 0, extras: 0 });
    assert.equal(wide.legalDelivery, false);
    assert.equal(wide.extras, 1);
    assert.equal(wide.totalRuns, 1);

    const noBallWithRun = calculateDeliveryOutcome({ deliveryType: "no_ball", runs: 4, extras: 1 });
    assert.equal(noBallWithRun.legalDelivery, false);
    assert.equal(noBallWithRun.runs, 4);
    assert.equal(noBallWithRun.extras, 1);
    assert.equal(noBallWithRun.totalRuns, 5);

    const bye = calculateDeliveryOutcome({ deliveryType: "bye", runs: 2 });
    assert.equal(bye.legalDelivery, true);
    assert.equal(bye.runs, 0);
    assert.equal(bye.extras, 2);
    assert.equal(bye.totalRuns, 2);
  });

  it("calculates scoreboard totals accurately across mixed deliveries and wickets", () => {
    const balls = [
      calculateDeliveryOutcome({ deliveryType: "normal", runs: 4 }),
      calculateDeliveryOutcome({ deliveryType: "wide", extras: 1 }),
      calculateDeliveryOutcome({ deliveryType: "no_ball", runs: 1, extras: 1 }),
      calculateDeliveryOutcome({ deliveryType: "normal", runs: 6 }),
      calculateDeliveryOutcome({ deliveryType: "normal", runs: 0, wicket: true, wicketType: "bowled" }),
      calculateDeliveryOutcome({ deliveryType: "leg_bye", extras: 1 }),
      calculateDeliveryOutcome({ deliveryType: "normal", runs: 2 }),
      calculateDeliveryOutcome({ deliveryType: "normal", runs: 1 }),
    ];

    const score = calculateScoreFromBalls(balls);
    // Total runs: 4 + 1 + 2 + 6 + 0 + 1 + 2 + 1 = 17
    assert.equal(score.totalRuns, 17);
    assert.equal(score.wickets, 1);
    // Legal balls: 6 (wide and no-ball excluded)
    assert.equal(score.legalBalls, 6);
    assert.equal(score.overs, "1.0");
    assert.equal(score.runRate, 17);
    assert.equal(score.extras.wides, 1);
    assert.equal(score.extras.noBalls, 1);
    assert.equal(score.extras.legByes, 1);
    assert.equal(score.extras.total, 3);
  });

  it("computes over position and detects completed over only on 6th legal ball", () => {
    const fifth = getOverPosition(4, true);
    assert.equal(fifth.over, 1);
    assert.equal(fifth.ball, 5);
    assert.equal(fifth.overDisplay, "0.5");
    assert.equal(fifth.completedOver, null);

    const wideOnSixth = getOverPosition(5, false);
    assert.equal(wideOnSixth.over, 1);
    assert.equal(wideOnSixth.nextLegalBalls, 5);
    assert.equal(wideOnSixth.completedOver, null);

    const sixth = getOverPosition(5, true);
    assert.equal(sixth.over, 1);
    assert.equal(sixth.ball, 6);
    assert.equal(sixth.overDisplay, "1.0");
    assert.equal(sixth.completedOver, 1);
  });

  it("scores prediction buckets: 10 exact, 3 adjacent, 0 otherwise", () => {
    assert.equal(bucketForRuns(0), "0-5");
    assert.equal(bucketForRuns(5), "0-5");
    assert.equal(bucketForRuns(6), "6-10");
    assert.equal(bucketForRuns(10), "6-10");
    assert.equal(bucketForRuns(11), "11+");

    assert.deepEqual(scorePredictionBucket("0-5", 4), { actualBucket: "0-5", points: 10, exact: true });
    assert.deepEqual(scorePredictionBucket("6-10", 4), { actualBucket: "0-5", points: 3, exact: false });
    assert.deepEqual(scorePredictionBucket("11+", 4), { actualBucket: "0-5", points: 0, exact: false });
    assert.deepEqual(scorePredictionBucket("6-10", 14), { actualBucket: "11+", points: 3, exact: false });
  });
});
