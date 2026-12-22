const WINDOW_MS = 10 * 1000;
const MAX_MESSAGES = 5;

// Map<userId, number[] timestamps in ms>
const userTimestamps = new Map();

const createRateLimiter = ({
  windowMs = WINDOW_MS,
  maxRequests = MAX_MESSAGES,
  message = "Rate limit exceeded. Please wait before sending another message.",
} = {}) => {
  return (req, res, next) => {
    const key = req.user ? req.user._id.toString() : req.ip;
    const now = Date.now();
    const cutoff = now - windowMs;

    const recent = (userTimestamps.get(key) || []).filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      const oldest = recent[0];
      const retryAfterMs = Math.max(1000, oldest + windowMs - now);
      const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
      res.set("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        error: message,
        retryAfterSeconds,
      });
    }

    recent.push(now);
    userTimestamps.set(key, recent);
    return next();
  };
};

const chatRateLimiter = createRateLimiter({
  windowMs: WINDOW_MS,
  maxRequests: MAX_MESSAGES,
  message: "Rate limit exceeded: maximum 5 messages per 10 seconds.",
});

const resetChatRateLimits = () => {
  userTimestamps.clear();
};

module.exports = {
  createRateLimiter,
  chatRateLimiter,
  resetChatRateLimits,
  WINDOW_MS,
  MAX_MESSAGES,
};
