const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const WebSocket = require("ws");

const env = require("../config/env");
const { connectDatabase, disconnectDatabase } = require("../config/db");
const { createApp } = require("../app");
const { initWebSocket, closeWebSocket } = require("../websocket/wsHub");
const { seedAdmin } = require("../utils/seedAdmin");
const { ensureDemoMatch, recordBall, stopSimulator } = require("../services/simulator");
const { scoreCompletedOver } = require("../services/prediction.service");
const { resetChatRateLimits } = require("../middleware/rateLimit.middleware");
const { installInMemoryModels } = require("./helpers/memoryModels");
const db = require("../config/db");
const User = require("../models/user.model");
const Match = require("../models/match.model");
const Ball = require("../models/ball.model");
const Prediction = require("../models/prediction.model");
const Chat = require("../models/chat.model");

const waitForMessage = (client, predicate, timeoutMs = 4000) => {
  const existing = client.messages.find(predicate);
  if (existing) return Promise.resolve(existing);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Timed out waiting for WebSocket message"));
    }, timeoutMs);

    const onMessage = (raw) => {
      const msg = JSON.parse(raw.toString());
      if (predicate(msg)) {
        cleanup();
        resolve(msg);
      }
    };

    const cleanup = () => {
      clearTimeout(timer);
      client.ws.off("message", onMessage);
    };

    client.ws.on("message", onMessage);
  });
};

const openClient = (url) =>
  new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages = [];
    ws.on("message", (raw) => {
      try {
        messages.push(JSON.parse(raw.toString()));
      } catch {
        // ignore
      }
    });
    ws.once("open", () => resolve({ ws, messages }));
    ws.once("error", reject);
  });

describe("Full Backend Integration Suite (REST + WebSocket + Services)", () => {
  let app;
  let server;
  let wsBaseUrl;
  let prevEnv;
  let restoreModels = null;
  let origConnectDb = null;
  let origDisconnectDb = null;
  let origGetDbStatus = null;
  const usingRealMongo = Boolean(process.env.TEST_MONGO_URI);

  before(async () => {
    prevEnv = {
      mongoUri: env.mongoUri,
      jwtSecret: env.jwtSecret,
      adminName: env.adminName,
      adminEmail: env.adminEmail,
      adminPassword: env.adminPassword,
      geminiApiKey: env.geminiApiKey,
    };

    env.jwtSecret = "test-jwt-secret-with-plenty-of-entropy-123456";
    env.adminName = "Test Match Admin";
    env.adminEmail = "admin@krikbuzz.test";
    env.adminPassword = "StrongAdminPassword123!";
    env.geminiApiKey = "";

    if (usingRealMongo) {
      env.mongoUri = process.env.TEST_MONGO_URI;
      await connectDatabase(env.mongoUri);
      console.log("[test] Running integration suite against real MongoDB (TEST_MONGO_URI)");
    } else {
      env.mongoUri = "mongodb://in-memory-test";
      origConnectDb = db.connectDatabase;
      origDisconnectDb = db.disconnectDatabase;
      origGetDbStatus = db.getDbStatus;
      restoreModels = installInMemoryModels();
      // Patch db helpers used inside middleware/seedAdmin without connecting to a real daemon
      const seedDbModule = require("../config/db");
      seedDbModule.connectDatabase = async () => null;
      seedDbModule.disconnectDatabase = async () => null;
      seedDbModule.getDbStatus = () => "connected";
      console.log("[test] Running integration suite with in-memory model harness (no TEST_MONGO_URI)");
    }

    app = createApp();
    server = http.createServer(app);
    initWebSocket(server);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    wsBaseUrl = `ws://127.0.0.1:${port}/ws`;
  });

  after(async () => {
    stopSimulator();
    await closeWebSocket();
    await new Promise((resolve) => server.close(resolve));
    if (usingRealMongo) {
      await disconnectDatabase();
    } else {
      if (restoreModels) restoreModels();
      const seedDbModule = require("../config/db");
      seedDbModule.connectDatabase = origConnectDb;
      seedDbModule.disconnectDatabase = origDisconnectDb;
      seedDbModule.getDbStatus = origGetDbStatus;
    }
    Object.assign(env, prevEnv);
  });

  beforeEach(async () => {
    resetChatRateLimits();
    await Promise.all([
      User.deleteMany({}),
      Match.deleteMany({}),
      Ball.deleteMany({}),
      Prediction.deleteMany({}),
      Chat.deleteMany({}),
    ]);
    await ensureDemoMatch("demo");
  });

  it("M1: handles signup, duplicate email, login, JWT errors, and admin role enforcement", async () => {
    // Public signup ignores role: "admin" and forces "fan"
    const signupRes = await request(app)
      .post("/api/auth/signup")
      .send({
        name: "Asha Fan",
        email: "asha@example.com",
        password: "password123",
        role: "admin",
      });

    assert.equal(signupRes.status, 201);
    assert.ok(signupRes.body.token);
    assert.equal(signupRes.body.user.role, "fan");
    assert.equal(signupRes.body.user.password, undefined);

    // Duplicate email rejected
    const dupRes = await request(app)
      .post("/api/auth/signup")
      .send({ name: "Asha Again", email: "asha@example.com", password: "password123" });
    assert.equal(dupRes.status, 409);

    // Wrong password rejected
    const badLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "asha@example.com", password: "wrongpassword" });
    assert.equal(badLogin.status, 401);

    // Valid login succeeds
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "asha@example.com", password: "password123" });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.body.token);
    const fanToken = loginRes.body.token;

    // Missing token -> 401
    const noToken = await request(app).post("/api/matches/demo/simulate").send({});
    assert.equal(noToken.status, 401);

    // Invalid token -> 401
    const badToken = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", "Bearer invalid.token.here")
      .send({});
    assert.equal(badToken.status, 401);

    // Expired token -> 401
    const expiredToken = jwt.sign({ sub: signupRes.body.user.id, role: "fan" }, env.jwtSecret, {
      expiresIn: "-1s",
    });
    const expRes = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${expiredToken}`)
      .send({});
    assert.equal(expRes.status, 401);

    // Fan attempting admin simulate -> 403
    const fanSim = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${fanToken}`)
      .send({});
    assert.equal(fanSim.status, 403);

    // Seed admin securely via env vars (re-read db methods cleanly)
    const bcrypt = require("bcryptjs");
    await User.create({
      name: env.adminName,
      email: env.adminEmail,
      password: await bcrypt.hash(env.adminPassword, 10),
      role: "admin",
    });

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: env.adminEmail, password: env.adminPassword });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.body.user.role, "admin");

    const adminSim = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${adminLogin.body.token}`)
      .send({ action: "ball", count: 1, outcome: { deliveryType: "normal", runs: 4, skipAsyncAi: true } });
    assert.equal(adminSim.status, 201);
    assert.equal(adminSim.body.ball.seq, 1);
    assert.equal(adminSim.body.match.totalRuns, 4);

    // Verify /api/auth/me returns safe user without password hash
    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${adminLogin.body.token}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.role, "admin");
    assert.equal(meRes.body.user.password, undefined);

    // Verify seedAdmin module exports cleanly
    assert.equal(typeof seedAdmin, "function");
  });

  it("M2: persists balls with unique increasing seq, handles wides/no-balls/innings progression", async () => {
    await recordBall("demo", { deliveryType: "normal", runs: 4, skipAsyncAi: true });
    await recordBall("demo", { deliveryType: "wide", extras: 1, skipAsyncAi: true });
    await recordBall("demo", { deliveryType: "no_ball", runs: 1, extras: 1, skipAsyncAi: true });
    await recordBall("demo", { deliveryType: "normal", runs: 0, wicket: true, wicketType: "bowled", skipAsyncAi: true });

    const matchesRes = await request(app).get("/api/matches");
    assert.equal(matchesRes.status, 200);
    const demo = matchesRes.body.matches.find((m) => m.matchId === "demo");
    assert.equal(demo.totalRuns, 7); // 4 + 1 + 2 + 0
    assert.equal(demo.wickets, 1);
    assert.equal(demo.legalBalls, 2); // wide & no-ball excluded
    assert.equal(demo.overs, "0.2");

    const ballsRes = await request(app).get("/api/matches/demo/balls?since=1");
    assert.equal(ballsRes.status, 200);
    assert.deepEqual(ballsRes.body.balls.map((b) => b.seq), [2, 3, 4]);

    // Progress through all 6 overs (need 34 more legal balls) -> innings switches to 2
    for (let i = 0; i < 34; i += 1) {
      await recordBall("demo", { deliveryType: "normal", runs: 1, skipAsyncAi: true });
    }
    const afterInnings1 = await Match.findOne({ matchId: "demo" }).lean();
    assert.equal(afterInnings1.innings, 2);
    assert.equal(afterInnings1.target, 7 + 34 + 1);
    assert.equal(afterInnings1.battingTeam, "Australia");

    // Verify seq stayed strictly increasing across innings transition
    const allBalls = await Ball.find({ matchId: "demo" }).sort({ seq: 1 }).lean();
    assert.equal(allBalls.length, 38);
    assert.equal(allBalls[allBalls.length - 1].seq, 38);
  });

  it("M3: broadcasts live balls to multiple clients and replays missed balls in order without duplicates", async () => {
    const clientA = await openClient(`${wsBaseUrl}?matchId=demo&since=0`);
    const clientB = await openClient(`${wsBaseUrl}?matchId=demo&since=0`);
    await waitForMessage(clientA, (m) => m.type === "connected");
    await waitForMessage(clientB, (m) => m.type === "connected");

    // Emit 3 live balls
    await recordBall("demo", { deliveryType: "normal", runs: 1, skipAsyncAi: true });
    await recordBall("demo", { deliveryType: "normal", runs: 4, skipAsyncAi: true });
    await recordBall("demo", { deliveryType: "normal", runs: 6, skipAsyncAi: true });

    await new Promise((r) => setTimeout(r, 150));

    const seqA = clientA.messages.filter((m) => m.type === "ball").map((m) => m.seq);
    const seqB = clientB.messages.filter((m) => m.type === "ball").map((m) => m.seq);
    assert.deepEqual(seqA, [1, 2, 3]);
    assert.deepEqual(seqB, [1, 2, 3]);

    // Simulate clientA disconnecting, emitting balls 4 & 5, then reconnecting with since=2
    clientA.ws.close();
    await new Promise((r) => setTimeout(r, 60));

    await recordBall("demo", { deliveryType: "normal", runs: 2, skipAsyncAi: true });
    await recordBall("demo", { deliveryType: "normal", runs: 0, skipAsyncAi: true });

    const reconnected = await openClient(`${wsBaseUrl}?matchId=demo&since=2`);
    // Simultaneously emit ball 6 while replay runs
    await recordBall("demo", { deliveryType: "normal", runs: 1, skipAsyncAi: true });

    await new Promise((r) => setTimeout(r, 200));

    const replayedSeqs = reconnected.messages.filter((m) => m.type === "ball").map((m) => m.seq);
    assert.deepEqual(replayedSeqs, [3, 4, 5, 6]);

    // Test malformed message safety
    reconnected.ws.send("{not-valid-json");
    const errMsg = await waitForMessage(reconnected, (m) => m.type === "error");
    assert.match(errMsg.error, /Malformed JSON/);

    reconnected.ws.close();
    clientB.ws.close();

    // Test invalid matchId rejection (close code 1008)
    const closeCode = await new Promise((resolve) => {
      const badWs = new WebSocket(`${wsBaseUrl}?matchId=bad!id`);
      badWs.on("close", (code) => resolve(code));
    });
    assert.equal(closeCode, 1008);
  });

  it("M4: enforces prediction rules, locks started overs, scores idempotently, and builds leaderboard", async () => {
    const fan1 = await request(app)
      .post("/api/auth/signup")
      .send({ name: "Ravi", email: "ravi@example.com", password: "password123" });
    const fan2 = await request(app)
      .post("/api/auth/signup")
      .send({ name: "Meera", email: "meera@example.com", password: "password123" });

    // Over 1 already started at legalBalls=0 -> locked
    const lockedRes = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${fan1.body.token}`)
      .send({ innings: 1, over: 1, bucket: "6-10" });
    assert.equal(lockedRes.status, 409);

    // Over 2 is open -> fan1 picks 6-10, fan2 picks 11+
    const p1 = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${fan1.body.token}`)
      .send({ innings: 1, over: 2, bucket: "6-10" });
    assert.equal(p1.status, 201);

    const dup = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${fan1.body.token}`)
      .send({ innings: 1, over: 2, bucket: "0-5" });
    assert.equal(dup.status, 409);

    const p2 = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${fan2.body.token}`)
      .send({ innings: 1, over: 2, bucket: "11+" });
    assert.equal(p2.status, 201);

    // Complete over 1 (6 dot balls) -> over 2 starts and locks
    for (let i = 0; i < 6; i += 1) {
      await recordBall("demo", { deliveryType: "normal", runs: 0, skipAsyncAi: true });
    }

    // Complete over 2 with 8 runs total (6-10 bucket => fan1 gets 10, fan2 gets 3 adjacent)
    const over2Runs = [1, 2, 1, 2, 1, 1];
    for (const r of over2Runs) {
      await recordBall("demo", { deliveryType: "normal", runs: r, skipAsyncAi: true });
    }

    // Re-running scoreCompletedOver must be idempotent (0 newly scored)
    const rescore = await scoreCompletedOver({ matchId: "demo", matchCycle: 1, innings: 1, over: 2 });
    assert.equal(rescore, 0);

    const lbRes = await request(app).get("/api/matches/demo/leaderboard");
    assert.equal(lbRes.status, 200);
    assert.equal(lbRes.body.leaderboard.length, 2);
    assert.equal(lbRes.body.leaderboard[0].name, "Ravi");
    assert.equal(lbRes.body.leaderboard[0].totalPoints, 10);
    assert.equal(lbRes.body.leaderboard[0].correctPredictions, 1);
    assert.equal(lbRes.body.leaderboard[1].name, "Meera");
    assert.equal(lbRes.body.leaderboard[1].totalPoints, 3);
  });

  it("M5 & M6: enforces chat auth, moderation 422, rate limiting 429, and grounded Ask the Match", async () => {
    const fan = await request(app)
      .post("/api/auth/signup")
      .send({ name: "Kabir", email: "kabir@example.com", password: "password123" });
    const token = fan.body.token;

    // Unauthorized chat rejected
    const unauth = await request(app).post("/api/matches/demo/chat").send({ text: "Hello!" });
    assert.equal(unauth.status, 401);

    // Connect WS to verify rejected message is NOT broadcast
    const client = await openClient(`${wsBaseUrl}?matchId=demo`);
    await waitForMessage(client, (m) => m.type === "connected");

    // Abusive message -> 422 blocked & not broadcast
    const blocked = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", `Bearer ${token}`)
      .send({ text: "You are a total bastard" });
    assert.equal(blocked.status, 422);

    // 4 more valid requests (5 total in 10s window)
    for (let i = 1; i <= 4; i += 1) {
      const ok = await request(app)
        .post("/api/matches/demo/chat")
        .set("Authorization", `Bearer ${token}`)
        .send({ text: `Great shot #${i}!` });
      assert.equal(ok.status, 201);
    }

    // 6th request in 10s -> 429
    const limited = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", `Bearer ${token}`)
      .send({ text: "Too fast!" });
    assert.equal(limited.status, 429);

    await new Promise((r) => setTimeout(r, 120));
    const chatEvents = client.messages.filter((m) => m.type === "chat");
    assert.equal(chatEvents.length, 4);
    assert.equal(
      chatEvents.some((e) => e.message.text.includes("bastard")),
      false
    );
    client.ws.close();

    // Ask the Match grounded in recorded balls
    await recordBall("demo", { deliveryType: "normal", runs: 6, skipAsyncAi: true });
    await recordBall("demo", { deliveryType: "normal", runs: 4, skipAsyncAi: true });

    const askTop = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "Who is the top scorer?" });
    assert.equal(askTop.status, 200);
    assert.match(askTop.body.answer, /R\. Sharma|V\. Kohli/);
    assert.match(askTop.body.answer, /10 runs|6 runs|4 runs/);

    const askRefuse = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "What is the weather forecast tomorrow?" });
    assert.equal(askRefuse.status, 200);
    assert.match(askRefuse.body.answer, /cannot answer/i);
  });
});
