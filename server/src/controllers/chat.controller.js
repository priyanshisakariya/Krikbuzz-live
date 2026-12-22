const Match = require("../models/match.model");
const Chat = require("../models/chat.model");
const { moderateChatMessage } = require("../services/ai.service");
const { broadcast } = require("../websocket/wsHub");
const { AppError } = require("../utils/errors");
const { normalizeMatchId, isValidMatchId } = require("../utils/validation");

const listChatMessages = async (req, res, next) => {
  try {
    const matchId = normalizeMatchId(req.params.id);
    if (!isValidMatchId(matchId)) {
      throw new AppError("Invalid match ID", 400);
    }

    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const messages = await Chat.find({
      matchId,
      moderationStatus: "approved",
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const ordered = messages.reverse().map((m) => ({
      id: m._id.toString(),
      matchId: m.matchId,
      userId: m.userId.toString(),
      userName: m.userName,
      userRole: m.userRole,
      text: m.text,
      moderationStatus: m.moderationStatus,
      createdAt: m.createdAt,
    }));

    return res.status(200).json({ messages: ordered });
  } catch (err) {
    return next(err);
  }
};

const postChatMessage = async (req, res, next) => {
  try {
    const matchId = normalizeMatchId(req.params.id);
    if (!isValidMatchId(matchId)) {
      throw new AppError("Invalid match ID", 400);
    }

    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      throw new AppError(`Match '${matchId}' not found`, 404);
    }

    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    if (!text) {
      throw new AppError("Message text is required", 400);
    }
    if (text.length > 500) {
      throw new AppError("Message cannot exceed 500 characters", 400);
    }

    // AI moderation BEFORE storing as approved or broadcasting
    const moderation = await moderateChatMessage(text);

    if (moderation.serviceUnavailable) {
      throw new AppError(
        moderation.reason || "Moderation service unavailable. Message not sent.",
        503
      );
    }

    if (!moderation.allowed) {
      // Persist blocked audit record internally without broadcasting it
      await Chat.create({
        userId: req.user._id,
        userName: req.user.name,
        userRole: req.user.role,
        matchId,
        text,
        moderationStatus: "blocked",
        moderationReason: moderation.reason || "Blocked by moderation",
      });

      throw new AppError("Message blocked by moderation", 422, {
        reason: moderation.reason || "Inappropriate or abusive content is not allowed.",
      });
    }

    const saved = await Chat.create({
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      matchId,
      text,
      moderationStatus: "approved",
      moderationReason: "",
    });

    const payload = {
      id: saved._id.toString(),
      matchId: saved.matchId,
      userId: saved.userId.toString(),
      userName: saved.userName,
      userRole: saved.userRole,
      text: saved.text,
      moderationStatus: saved.moderationStatus,
      createdAt: saved.createdAt,
    };

    broadcast(matchId, {
      type: "chat",
      matchId,
      message: payload,
    });

    return res.status(201).json({
      message: payload,
      moderationSource: moderation.source,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  listChatMessages,
  postChatMessage,
};
