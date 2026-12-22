const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { createApp } = require("../app");
const { connectDatabase, getDbStatus } = require("../config/db");

describe("Phase 1 - Health, Error Middleware & DB Guard", () => {
  const app = createApp();

  it("GET /api/health returns 200 with service status", async () => {
    const res = await request(app).get("/api/health");

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
    assert.equal(res.body.service, "krikbuzz-live-api");
    assert.equal(typeof res.body.timestamp, "string");
    assert.equal(typeof res.body.uptimeSeconds, "number");
    assert.equal(res.body.database, getDbStatus());
  });

  it("returns 404 JSON for unknown routes", async () => {
    const res = await request(app).get("/api/does-not-exist");

    assert.equal(res.status, 404);
    assert.match(res.body.error, /Route not found/);
  });

  it("allows configured CORS origin", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:5173");

    assert.equal(res.status, 200);
    assert.equal(res.headers["access-control-allow-origin"], "http://localhost:5173");
  });

  it("rejects disallowed CORS origins with 403", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");

    assert.equal(res.status, 403);
    assert.match(res.body.error, /not allowed by CORS/);
  });

  it("returns 400 JSON for malformed JSON payloads", async () => {
    const res = await request(app)
      .post("/api/health")
      .set("Content-Type", "application/json")
      .send("{bad json");

    assert.equal(res.status, 400);
    assert.equal(res.body.error, "Invalid JSON payload");
  });

  it("connectDatabase rejects cleanly when MONGO_URI is empty", async () => {
    await assert.rejects(
      () => connectDatabase(""),
      /MONGO_URI is not set/
    );
    assert.equal(getDbStatus(), "disconnected");
  });

  it("returns 503 immediately on /api/auth/signup when database is disconnected", async () => {
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ name: "Test Fan", email: "test@example.com", password: "password123" });

    assert.equal(res.status, 503);
    assert.match(res.body.error, /Database is not connected/);
  });
});
