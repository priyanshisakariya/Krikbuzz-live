const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MATCH_ID_REGEX = /^[a-z0-9][a-z0-9_-]{0,49}$/;

const normalizeMatchId = (raw) => {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
};

const isValidMatchId = (id) => MATCH_ID_REGEX.test(id);

const isValidEmail = (email) =>
  typeof email === "string" && EMAIL_REGEX.test(email.trim());

const escapeHtml = (str) =>
  String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

module.exports = {
  normalizeMatchId,
  isValidMatchId,
  isValidEmail,
  escapeHtml,
};
