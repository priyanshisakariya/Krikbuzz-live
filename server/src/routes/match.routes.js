const express = require("express");
const {
  listMatches,
  getMatchById,
  getBalls,
  simulateMatch,
  getAdminSimulatorInfo,
} = require("../controllers/match.controller");
const {
  createPrediction,
  listMyPredictions,
  fetchLeaderboard,
} = require("../controllers/prediction.controller");
const { listChatMessages, postChatMessage } = require("../controllers/chat.controller");
const { askMatch } = require("../controllers/ai.controller");
const { authenticate, requireAdmin } = require("../middleware/auth.middleware");
const { chatRateLimiter } = require("../middleware/rateLimit.middleware");

const router = express.Router();

// Public live match read routes
router.get("/", listMatches);
router.get("/:id", getMatchById);
router.get("/:id/balls", getBalls);
router.get("/:id/leaderboard", fetchLeaderboard);
router.get("/:id/chat", listChatMessages);

// Authenticated fan routes
router.post("/:id/predictions", authenticate, createPrediction);
router.get("/:id/predictions/me", authenticate, listMyPredictions);
router.post("/:id/chat", authenticate, chatRateLimiter, postChatMessage);

// Grounded AI Ask the Match (public read-only against match data)
router.post("/:id/ask", askMatch);

// Admin-only routes
router.post("/:id/simulate", authenticate, requireAdmin, simulateMatch);
router.get("/:id/simulator", authenticate, requireAdmin, getAdminSimulatorInfo);

module.exports = router;
