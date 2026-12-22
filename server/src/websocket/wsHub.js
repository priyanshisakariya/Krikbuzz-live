const { WebSocketServer, WebSocket } = require("ws");
const Ball = require("../models/ball.model");
const { normalizeMatchId, isValidMatchId } = require("../utils/validation");

// Map<matchId, Set<ClientState>>
const rooms = new Map();
let wss = null;
let heartbeatTimer = null;

const getOrCreateRoom = (matchId) => {
  if (!rooms.has(matchId)) {
    rooms.set(matchId, new Set());
  }
  return rooms.get(matchId);
};

const removeClient = (client) => {
  const room = rooms.get(client.matchId);
  if (room) {
    room.delete(client);
    if (room.size === 0) {
      rooms.delete(client.matchId);
    }
  }
};

const sendJson = (ws, payload) => {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
};

const deliverBallEvent = (client, payload) => {
  if (typeof payload.seq === "number" && payload.seq <= client.lastSentSeq) {
    return;
  }
  sendJson(client.ws, payload);
  if (typeof payload.seq === "number") {
    client.lastSentSeq = payload.seq;
  }
};

const broadcast = (matchId, payload) => {
  const normalized = normalizeMatchId(matchId);
  const room = rooms.get(normalized);
  if (!room || room.size === 0) return;

  for (const client of room) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;

    if (payload.type === "ball") {
      if (client.replaying) {
        client.queue.push(payload);
      } else {
        deliverBallEvent(client, payload);
      }
    } else if (client.replaying) {
      client.nonBallQueue.push(payload);
    } else {
      sendJson(client.ws, payload);
    }
  }
};

const parseSinceParam = (raw) => {
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 0 || String(parsed) !== raw.trim()) {
    return NaN;
  }
  return parsed;
};

const replayAndDrain = async (client, sinceSeq) => {
  try {
    if (sinceSeq !== null) {
      const missedBalls = await Ball.find({
        matchId: client.matchId,
        seq: { $gt: sinceSeq },
      })
        .sort({ seq: 1 })
        .lean();

      for (const ball of missedBalls) {
        if (client.ws.readyState !== WebSocket.OPEN) return;
        deliverBallEvent(client, {
          type: "ball",
          seq: ball.seq,
          matchId: client.matchId,
          replayed: true,
          ball,
        });
      }
    }

    // Drain queued live ball events in strictly ascending seq order without duplicates
    if (client.ws.readyState !== WebSocket.OPEN) return;
    client.queue.sort((a, b) => a.seq - b.seq);
    for (const event of client.queue) {
      deliverBallEvent(client, event);
    }
    client.queue.length = 0;

    // Drain queued non-ball events (commentary, chat, leaderboard, match)
    for (const event of client.nonBallQueue) {
      sendJson(client.ws, event);
    }
    client.nonBallQueue.length = 0;

    client.replaying = false;
  } catch (err) {
    console.error("[ws] Replay error:", err.message);
    client.queue.length = 0;
    client.nonBallQueue.length = 0;
    client.replaying = false;
    if (client.ws.readyState === WebSocket.OPEN) {
      sendJson(client.ws, {
        type: "error",
        error: "Failed to replay missed balls",
      });
    }
  }
};

const initWebSocket = (httpServer) => {
  if (wss) return wss;

  wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (req, socket, head) => {
    let url;
    try {
      url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    } catch {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return;
    }

    if (url.pathname !== "/ws") {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req, url);
    });
  });

  wss.on("connection", (ws, _req, url) => {
    const matchId = normalizeMatchId(url.searchParams.get("matchId") || "");
    if (!isValidMatchId(matchId)) {
      sendJson(ws, { type: "error", error: "Invalid or missing matchId query parameter" });
      ws.close(1008, "Invalid matchId");
      return;
    }

    const sinceSeq = parseSinceParam(url.searchParams.get("since"));
    if (Number.isNaN(sinceSeq)) {
      sendJson(ws, { type: "error", error: "Invalid since query parameter" });
      ws.close(1008, "Invalid since parameter");
      return;
    }

    const client = {
      ws,
      matchId,
      replaying: true,
      queue: [],
      nonBallQueue: [],
      lastSentSeq: sinceSeq !== null ? sinceSeq : 0,
      isAlive: true,
    };

    // CRITICAL: Subscribe BEFORE querying DB so no live event is lost during replay
    getOrCreateRoom(matchId).add(client);

    ws.on("pong", () => {
      client.isAlive = true;
    });

    ws.on("message", (raw) => {
      // Handle malformed client messages safely without crashing the server
      try {
        const msg = JSON.parse(raw.toString());
        if (msg && msg.type === "ping") {
          sendJson(ws, { type: "pong", timestamp: new Date().toISOString() });
        }
      } catch {
        sendJson(ws, { type: "error", error: "Malformed JSON message" });
      }
    });

    ws.on("close", () => removeClient(client));
    ws.on("error", (err) => {
      console.warn("[ws] Client socket error:", err.message);
      removeClient(client);
    });

    sendJson(ws, {
      type: "connected",
      matchId,
      since: sinceSeq,
      timestamp: new Date().toISOString(),
    });

    // Replay missed balls from MongoDB, then drain live queue atomically
    replayAndDrain(client, sinceSeq);
  });

  heartbeatTimer = setInterval(() => {
    for (const room of rooms.values()) {
      for (const client of room) {
        if (!client.isAlive) {
          removeClient(client);
          client.ws.terminate();
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }
  }, 30000);
  heartbeatTimer.unref();

  console.log("[ws] WebSocket server attached at /ws");
  return wss;
};

const getConnectionStats = (matchId) => {
  if (matchId) {
    return rooms.get(normalizeMatchId(matchId))?.size || 0;
  }
  let total = 0;
  for (const room of rooms.values()) {
    total += room.size;
  }
  return total;
};

const closeWebSocket = async () => {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  for (const room of rooms.values()) {
    for (const client of room) {
      client.ws.close(1001, "Server shutting down");
    }
    room.clear();
  }
  rooms.clear();

  if (wss) {
    await new Promise((resolve) => wss.close(() => resolve()));
    wss = null;
  }
};

module.exports = {
  initWebSocket,
  broadcast,
  getConnectionStats,
  closeWebSocket,
};
