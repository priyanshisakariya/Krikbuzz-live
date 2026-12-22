const http = require("http");
const env = require("./config/env");
const { connectDatabase, disconnectDatabase, getDbStatus } = require("./config/db");
const { createApp } = require("./app");
const { initWebSocket, closeWebSocket } = require("./websocket/wsHub");
const { startSimulator, stopSimulator } = require("./services/simulator");

const startServer = async ({
  port = env.port,
  registerSignals = true,
  enableSimulator = !env.disableSimulator,
} = {}) => {
  const app = createApp();
  const server = http.createServer(app);

  // Attach native WebSocket server on /ws sharing the same HTTP port
  initWebSocket(server);

  // Open HTTP + WebSocket port immediately so /api/health responds right away
  // and Vite never sees ECONNREFUSED while Atlas connects
  await new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, "0.0.0.0");
  });

  const addr = server.address();
  const activePort = typeof addr === "object" && addr ? addr.port : port;
  console.log(
    `[server] Krikbuzz Live API listening on http://0.0.0.0:${activePort} (${env.nodeEnv})`
  );

  server.on("error", (err) => {
    console.error("[server] Runtime server error:", err.message);
  });

  let dbRetryTimer = null;

  const tryConnectAndStartSimulator = async () => {
    if (!env.mongoUri) {
      console.warn(
        "[startup] MONGO_URI is not configured yet. Database features will stay inactive."
      );
      return;
    }

    try {
      await connectDatabase();
      if (dbRetryTimer) {
        clearInterval(dbRetryTimer);
        dbRetryTimer = null;
      }
      if (enableSimulator && getDbStatus() === "connected") {
        try {
          await startSimulator();
        } catch (simErr) {
          console.error("[startup] Failed to start simulator:", simErr.message);
        }
      }
    } catch (err) {
      console.error("[startup] Database connection failed:", err.message);
      console.warn(
        "[startup] Keeping HTTP server alive for /api/health diagnostics and retrying MongoDB connection in 15s..."
      );
      if (registerSignals && !dbRetryTimer) {
        dbRetryTimer = setInterval(() => {
          if (getDbStatus() !== "connected") {
            tryConnectAndStartSimulator();
          }
        }, 15000);
        dbRetryTimer.unref();
      }
    }
  };

  await tryConnectAndStartSimulator();

  if (registerSignals) {
    let isShuttingDown = false;
    const shutdown = async (signal) => {
      if (isShuttingDown) return;
      isShuttingDown = true;
      console.log(`[server] Received ${signal}. Shutting down gracefully...`);

      const forceExitTimer = setTimeout(() => {
        console.error("[server] Forced shutdown after timeout.");
        process.exit(1);
      }, 10000);
      forceExitTimer.unref();

      if (dbRetryTimer) {
        clearInterval(dbRetryTimer);
        dbRetryTimer = null;
      }
      stopSimulator();
      await closeWebSocket();

      server.close(async (closeErr) => {
        if (closeErr) {
          console.error("[server] Error closing HTTP server:", closeErr.message);
        }
        await disconnectDatabase();
        clearTimeout(forceExitTimer);
        process.exit(closeErr ? 1 : 0);
      });
    };

    process.once("SIGINT", () => shutdown("SIGINT"));
    process.once("SIGTERM", () => shutdown("SIGTERM"));
  }

  return server;
};

if (require.main === module) {
  startServer().catch((err) => {
    console.error("[startup] Fatal server error:", err.message);
    process.exit(1);
  });
}

module.exports = { startServer };
