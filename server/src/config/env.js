const path = require("path");
const dotenv = require("dotenv");

// Always resolve server/.env relative to this file, regardless of cwd
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const parsePort = (raw) => {
  if (raw === undefined || raw === "") return 5000;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 0 || parsed > 65535) return 5000;
  return parsed;
};

const parseList = (raw) => {
  if (!raw) return [];
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

const parseOrigins = (raw) => {
  const list = parseList(raw).map((origin) => origin.replace(/\/+$/, ""));
  return list.length > 0 ? list : ["http://localhost:5173"];
};

const parsePositiveInt = (raw, fallback) => {
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const normalizeOptionalSecret = (raw) => {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/your_|<|>|replace_with|change_this/i.test(trimmed)) return "";
  return trimmed;
};

const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProduction: process.env.NODE_ENV === "production",
  port: parsePort(process.env.PORT),
  mongoUri: process.env.MONGO_URI || "",
  mongoDnsServers: parseList(process.env.MONGO_DNS_SERVERS),
  // Support canonical CLIENT_ORIGIN (and CLIENT_URL as optional alias)
  clientOrigins: parseOrigins(process.env.CLIENT_ORIGIN || process.env.CLIENT_URL),
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  adminName: process.env.ADMIN_NAME || "",
  adminEmail: process.env.ADMIN_EMAIL || "",
  adminPassword: process.env.ADMIN_PASSWORD || "",
  geminiApiKey: normalizeOptionalSecret(process.env.GEMINI_API_KEY),
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.0-flash",
  geminiTimeoutMs: parsePositiveInt(process.env.GEMINI_TIMEOUT_MS, 6000),
  simulatorIntervalMs: parsePositiveInt(process.env.SIMULATOR_INTERVAL_MS, 3000),
  disableSimulator: process.env.DISABLE_SIMULATOR === "true",
};

module.exports = env;
