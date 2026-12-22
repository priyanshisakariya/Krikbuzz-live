const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const env = require("../config/env");
const {
  generateBallCommentary,
  moderateChatMessage,
  answerMatchQuestion,
} = require("../services/ai.service");

const sampleBall = {
  overDisplay: "0.4",
  batsman: "V. Kohli",
  bowler: "M. Starc",
  deliveryType: "normal",
  runs: 4,
  extras: 0,
  totalRuns: 4,
  wicket: false,
  scoreboardSnapshot: { battingTeam: "India", totalRuns: 10, wickets: 0 },
};

const sampleFacts = {
  matchId: "demo",
  battingTeam: "India",
  bowlingTeam: "Australia",
  status: "live",
  totalRuns: 24,
  wickets: 1,
  overs: "2.0",
  runRate: 12,
  totalBallsRecorded: 12,
  fours: 3,
  sixes: 1,
  extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0, total: 1 },
  topScorer: { name: "V. Kohli", runs: 16, balls: 7 },
  topBowler: { name: "P. Cummins", wickets: 1, runsConceded: 8, legalBalls: 6 },
  wicketsFallen: ["R. Sharma (bowled b P. Cummins at 1.3)"],
  previousOver: { innings: 1, over: 2, runs: 8, wickets: 1, deliveries: ["1", "4", "W", "1", "1", "1"] },
};

describe("AI Service (Commentary, Moderation & Grounded Ask the Match)", () => {
  it("generates deterministic fallback commentary when Gemini key is absent", async () => {
    const prevKey = env.geminiApiKey;
    env.geminiApiKey = "";
    try {
      const result = await generateBallCommentary(sampleBall);
      assert.equal(result.source, "fallback");
      assert.match(result.text, /FOUR/);
      assert.match(result.text, /V\. Kohli/);
    } finally {
      env.geminiApiKey = prevKey;
    }
  });

  it("uses Gemini commentary when configured and falls back cleanly on API error", async () => {
    const prevKey = env.geminiApiKey;
    env.geminiApiKey = "test-key";
    try {
      const okResult = await generateBallCommentary(sampleBall, {}, {
        forceGemini: true,
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Crisp cover drive from Kohli for four!" }] } }],
          }),
        }),
      });
      assert.equal(okResult.source, "ai");
      assert.equal(okResult.text, "Crisp cover drive from Kohli for four!");

      const failResult = await generateBallCommentary(sampleBall, {}, {
        forceGemini: true,
        fetchImpl: async () => {
          throw new Error("Simulated timeout");
        },
      });
      assert.equal(failResult.source, "fallback");
      assert.match(failResult.text, /FOUR/);
    } finally {
      env.geminiApiKey = prevKey;
    }
  });

  it("blocks abusive messages locally and fails closed when Gemini moderation errors", async () => {
    const blockedLocal = await moderateChatMessage("You are an idiot bastard!");
    assert.equal(blockedLocal.allowed, false);
    assert.equal(blockedLocal.source, "local");

    const prevKey = env.geminiApiKey;
    env.geminiApiKey = "test-key";
    try {
      const aiBlocked = await moderateChatMessage("Hostile veiled threat message", {
        forceGemini: true,
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: '{"allowed":false,"reason":"Harassment"}' }] } }],
          }),
        }),
      });
      assert.equal(aiBlocked.allowed, false);
      assert.equal(aiBlocked.source, "ai");
      assert.equal(aiBlocked.reason, "Harassment");

      const aiApproved = await moderateChatMessage("What a brilliant yorker!", {
        forceGemini: true,
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: '{"allowed":true,"reason":""}' }] } }],
          }),
        }),
      });
      assert.equal(aiApproved.allowed, true);
      assert.equal(aiApproved.source, "ai");

      const failClosed = await moderateChatMessage("Normal message during outage", {
        forceGemini: true,
        fetchImpl: async () => ({ ok: false, status: 500, text: async () => "Server error" }),
      });
      assert.equal(failClosed.allowed, false);
      assert.equal(failClosed.serviceUnavailable, true);
    } finally {
      env.geminiApiKey = prevKey;
    }
  });

  it("grounds Ask the Match in DB facts and refuses out-of-scope or empty data", async () => {
    const prevKey = env.geminiApiKey;
    env.geminiApiKey = "";
    try {
      const topScorer = await answerMatchQuestion("Who is the top scorer?", sampleFacts);
      assert.equal(topScorer.source, "db_facts");
      assert.match(topScorer.answer, /V\. Kohli/);
      assert.match(topScorer.answer, /16 runs/);

      const prevOver = await answerMatchQuestion("What happened in the previous over?", sampleFacts);
      assert.match(prevOver.answer, /over 2/i);
      assert.match(prevOver.answer, /8 runs/);

      const refusal = await answerMatchQuestion("What is the weather forecast tomorrow?", sampleFacts);
      assert.equal(refusal.source, "grounded_refusal");
      assert.match(refusal.answer, /cannot answer/i);

      const empty = await answerMatchQuestion("Who is the top scorer?", { ...sampleFacts, totalBallsRecorded: 0 });
      assert.equal(empty.source, "grounded_refusal");
      assert.match(empty.answer, /no deliveries/i);
    } finally {
      env.geminiApiKey = prevKey;
    }
  });
});
