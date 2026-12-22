const dns = require("dns");
const mongoose = require("mongoose");
const env = require("./env");

const READY_STATES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

let listenersRegistered = false;
let lastDbError = "";

const sanitizeErrorMessage = (msg = "") =>
  String(msg).replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, "mongodb$1://<redacted>@");

const registerConnectionListeners = () => {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on("error", (err) => {
    lastDbError = sanitizeErrorMessage(err.message);
    console.error("[db] MongoDB connection error:", lastDbError);
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("[db] MongoDB disconnected");
  });

  mongoose.connection.on("connected", () => {
    lastDbError = "";
    console.log("[db] Connected to MongoDB:", mongoose.connection.name);
  });
};

const getDbStatus = () => {
  return READY_STATES[mongoose.connection.readyState] || "unknown";
};

const getLastDbError = () => lastDbError;

const connectDatabase = async (uri = env.mongoUri) => {
  if (!uri) {
    lastDbError = "MONGO_URI is not set in server/.env";
    throw new Error(
      "MONGO_URI is not set. Add it to server/.env before connecting to MongoDB."
    );
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set("strictQuery", true);
  registerConnectionListeners();

  if (env.mongoDnsServers.length > 0) {
    dns.setServers(env.mongoDnsServers);
  }

  const connectOpts = {
    serverSelectionTimeoutMS: 25000,
    connectTimeoutMS: 20000,
  };

  console.log("[db] Connecting to MongoDB...");

  try {
    await mongoose.connect(uri, connectOpts);
  } catch (err) {
    const isSrvDnsError =
      typeof err.message === "string" &&
      /querySrv\s+(ETIMEOUT|ECONNREFUSED|ENOTFOUND|ESERVFAIL)/i.test(err.message);

    if (isSrvDnsError && !env.isProduction && env.mongoDnsServers.length === 0) {
      console.warn(
        "[db] SRV DNS lookup failed on default DNS; retrying once with 8.8.8.8 / 1.1.1.1..."
      );
      try {
        dns.setServers(["8.8.8.8", "1.1.1.1"]);
        await mongoose.connect(uri, connectOpts);
        lastDbError = "";
        return mongoose.connection;
      } catch (retryErr) {
        lastDbError = sanitizeErrorMessage(retryErr.message);
        throw retryErr;
      }
    }

    lastDbError = sanitizeErrorMessage(err.message);
    throw err;
  }

  lastDbError = "";
  return mongoose.connection;
};

const disconnectDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log("[db] MongoDB connection closed");
  }
};

module.exports = {
  connectDatabase,
  disconnectDatabase,
  getDbStatus,
  getLastDbError,
};
