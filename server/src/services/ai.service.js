const env = require("../config/env");

// Strict local safety list for instant blocking even when Gemini is unconfigured
const BLOCKED_PATTERNS = [
  /\b(fuck|shit|bastard|bitch|asshole|dickhead|motherfucker|cunt|whore|slut)\b/i,
  /\b(kill yourself|kys|i will kill|die in a fire|bomb threat|shoot you)\b/i,
  /\b(nigger|faggot|retard|chutiya|madarchod|behenchod|bhosdike|harami)\b/i,
];

const hasLocalViolation = (text) => {
  return BLOCKED_PATTERNS.some((pattern) => pattern.test(text));
};

const callGemini = async ({
  prompt,
  systemInstruction,
  maxOutputTokens = 160,
  temperature = 0.3,
  fetchImpl = fetch,
}) => {
  if (!env.geminiApiKey) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.geminiTimeoutMs);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.geminiModel
    )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;

    const body = {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature,
        maxOutputTokens,
      },
    };

    if (systemInstruction) {
      body.systemInstruction = { parts: [{ text: systemInstruction }] };
    }

    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 120)}`);
    }

    const data = await res.json();
    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || "")
        .join("")
        .trim() || "";

    if (!text) {
      throw new Error("Gemini API returned empty text");
    }

    return text;
  } finally {
    clearTimeout(timeout);
  }
};

const buildFallbackCommentary = (ball) => {
  if (ball.wicket) {
    return `WICKET! ${ball.batsman} is out (${ball.wicketType || "dismissed"}) off ${ball.bowler}.`;
  }
  if (ball.deliveryType === "wide") {
    return `Wide ball from ${ball.bowler}; ${ball.totalRuns} extra run${
      ball.totalRuns === 1 ? "" : "s"
    } added.`;
  }
  if (ball.deliveryType === "no_ball") {
    return `No-ball by ${ball.bowler}! ${ball.totalRuns} run${
      ball.totalRuns === 1 ? "" : "s"
    } on the delivery.`;
  }
  if (ball.deliveryType === "bye") {
    return `${ball.totalRuns} bye${ball.totalRuns === 1 ? "" : "s"} taken past the keeper.`;
  }
  if (ball.deliveryType === "leg_bye") {
    return `${ball.totalRuns} leg-bye${ball.totalRuns === 1 ? "" : "s"} off the pads.`;
  }
  if (ball.runs === 6) {
    return `SIX! ${ball.batsman} launches ${ball.bowler} cleanly over the ropes!`;
  }
  if (ball.runs === 4) {
    return `FOUR! ${ball.batsman} finds the gap nicely off ${ball.bowler}.`;
  }
  if (ball.runs === 0) {
    return `Dot ball — tight line from ${ball.bowler} to ${ball.batsman}.`;
  }
  return `${ball.batsman} picks up ${ball.runs} run${
    ball.runs === 1 ? "" : "s"
  } off ${ball.bowler}.`;
};

const generateBallCommentary = async (ball, matchContext = {}, deps = {}) => {
  const fetchImpl = deps.fetchImpl || fetch;
  const fallback = buildFallbackCommentary(ball);

  if (!env.geminiApiKey && !deps.forceGemini) {
    return { text: fallback, source: "fallback" };
  }

  const factSummary = {
    over: ball.overDisplay,
    batsman: ball.batsman,
    bowler: ball.bowler,
    deliveryType: ball.deliveryType,
    runsOffBat: ball.runs,
    extras: ball.extras,
    totalRuns: ball.totalRuns,
    wicket: ball.wicket,
    wicketType: ball.wicketType || null,
    battingTeam: matchContext.battingTeam || ball.scoreboardSnapshot?.battingTeam,
    score: matchContext.score || `${ball.scoreboardSnapshot?.totalRuns}/${ball.scoreboardSnapshot?.wickets}`,
  };

  try {
    const aiText = await callGemini({
      systemInstruction:
        "You are a concise live cricket commentator. Write exactly ONE short energetic sentence (max 22 words). Use ONLY the JSON facts provided. Never invent player stats, records, venues, or unstated events.",
      prompt: `Describe this delivery:\n${JSON.stringify(factSummary)}`,
      maxOutputTokens: 60,
      temperature: 0.4,
      fetchImpl,
    });

    if (!aiText) {
      return { text: fallback, source: "fallback" };
    }

    const clean = aiText.replace(/\s+/g, " ").replace(/^["']|["']$/g, "").trim();
    return { text: clean.slice(0, 220), source: "ai" };
  } catch (err) {
    console.warn("[ai] Commentary fallback used:", err.message);
    return { text: fallback, source: "fallback" };
  }
};

const moderateChatMessage = async (text, deps = {}) => {
  const fetchImpl = deps.fetchImpl || fetch;
  const cleaned = String(text || "").trim();

  if (!cleaned) {
    return { allowed: false, reason: "Message cannot be empty.", source: "local" };
  }

  if (hasLocalViolation(cleaned)) {
    return {
      allowed: false,
      reason: "Message violates community guidelines (abusive or threatening language).",
      source: "local",
    };
  }

  if (!env.geminiApiKey && !deps.forceGemini) {
    return { allowed: true, reason: "", source: "local_fallback" };
  }

  try {
    const raw = await callGemini({
      systemInstruction:
        'You are a strict chat moderator for a live cricket fan chat. Reply ONLY with valid JSON: {"allowed":true,"reason":""} or {"allowed":false,"reason":"short reason"}. Block hate speech, slurs, harassment, profanity, threats, spam, and abusive language. Normal cricket banter is allowed.',
      prompt: `Moderate this fan chat message:\n${JSON.stringify({ text: cleaned })}`,
      maxOutputTokens: 80,
      temperature: 0,
      fetchImpl,
    });

    if (!raw) {
      return {
        allowed: false,
        reason: "Moderation service unavailable. Please try again.",
        source: "error",
        serviceUnavailable: true,
      };
    }

    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("Moderation response was not valid JSON");
    }

    const parsed = JSON.parse(jsonMatch[0]);
    if (typeof parsed.allowed !== "boolean") {
      throw new Error("Moderation response missing boolean allowed field");
    }

    return {
      allowed: parsed.allowed,
      reason: parsed.allowed
        ? ""
        : String(parsed.reason || "Message flagged by moderation.").slice(0, 160),
      source: "ai",
    };
  } catch (err) {
    console.error("[ai] Moderation service error (failing closed):", err.message);
    return {
      allowed: false,
      reason: "Moderation service is temporarily unavailable. Message was not sent.",
      source: "error",
      serviceUnavailable: true,
    };
  }
};

const OUT_OF_SCOPE_REGEX =
  /\b(weather|rain|forecast|ticket|price|stadium capacity|career|biography|age|wife|salary|net worth|ipl|world cup history|next match|tomorrow|who will win|predict the winner|betting|odds)\b/i;

const buildGroundedFallbackAnswer = (question, facts) => {
  const q = question.toLowerCase();

  if (OUT_OF_SCOPE_REGEX.test(q)) {
    return "I cannot answer that from the available match data. I can only answer questions about the recorded balls, score, batters, bowlers, boundaries, extras, wickets, and overs of this match.";
  }

  if (!facts || facts.totalBallsRecorded === 0) {
    return "No deliveries have been recorded yet for this match, so there is no match data available to answer your question.";
  }

  if (q.includes("top scorer") || q.includes("highest scorer") || q.includes("most runs")) {
    if (!facts.topScorer) {
      return "No batter has scored runs off the bat yet in the recorded match data.";
    }
    return `The current top scorer in this match is ${facts.topScorer.name} with ${facts.topScorer.runs} run${
      facts.topScorer.runs === 1 ? "" : "s"
    } off ${facts.topScorer.balls} ball${facts.topScorer.balls === 1 ? "" : "s"}.`;
  }

  if (q.includes("wicket") && (q.includes("most") || q.includes("top bowler") || q.includes("best bowler"))) {
    if (!facts.topBowler || facts.topBowler.wickets === 0) {
      return "No wickets have been taken yet in the recorded deliveries of this match.";
    }
    return `The leading wicket-taker in this match is ${facts.topBowler.name} with ${facts.topBowler.wickets} wicket${
      facts.topBowler.wickets === 1 ? "" : "s"
    } for ${facts.topBowler.runsConceded} run${
      facts.topBowler.runsConceded === 1 ? "" : "s"
    }.`;
  }

  if (q.includes("previous over") || q.includes("last over")) {
    if (!facts.previousOver) {
      return "No completed previous over is available yet in the current innings.";
    }
    const prev = facts.previousOver;
    return `In innings ${prev.innings}, over ${prev.over}: ${prev.runs} run${
      prev.runs === 1 ? "" : "s"
    } scored and ${prev.wickets} wicket${prev.wickets === 1 ? "" : "s"} fell across ${
      prev.deliveries.length
    } deliveries (${prev.deliveries.join(", ")}).`;
  }

  if (q.includes("boundar") || q.includes("four") || q.includes("six")) {
    return `${facts.fours} four${facts.fours === 1 ? "" : "s"} and ${facts.sixes} six${
      facts.sixes === 1 ? "" : "es"
    } have been hit in this match (${facts.fours + facts.sixes} total boundaries).`;
  }

  if (q.includes("extra") || q.includes("wide") || q.includes("no ball") || q.includes("no-ball")) {
    const ex = facts.extras;
    return `Extras in the current innings: ${ex.total} total (${ex.wides} wides, ${ex.noBalls} no-balls, ${ex.byes} byes, ${ex.legByes} leg-byes).`;
  }

  if (q.includes("run rate") || q.includes("crr")) {
    return `The current run rate for ${facts.battingTeam} is ${facts.runRate} (${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs).`;
  }

  if (q.includes("wicket")) {
    const details =
      facts.wicketsFallen.length > 0
        ? ` Dismissals: ${facts.wicketsFallen.slice(-5).join("; ")}.`
        : "";
    return `${facts.wickets} wicket${facts.wickets === 1 ? "" : "s"} have fallen for ${facts.battingTeam} in ${facts.overs} overs.${details}`;
  }

  if (q.includes("score") || q.includes("runs") || q.includes("over") || q.includes("status") || q.includes("who is batting")) {
    return `${facts.battingTeam} are ${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs against ${facts.bowlingTeam} (run rate ${facts.runRate}, status: ${facts.status}).`;
  }

  return "I cannot determine that specifically from the available match data. Current match snapshot: " +
    `${facts.battingTeam} ${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs (RR ${facts.runRate}).`;
};

const answerMatchQuestion = async (question, facts, deps = {}) => {
  const fetchImpl = deps.fetchImpl || fetch;
  const cleanedQ = String(question || "").trim();

  if (OUT_OF_SCOPE_REGEX.test(cleanedQ)) {
    return {
      answer:
        "I cannot answer that from the available match data. I can only answer questions about the recorded balls, score, batters, bowlers, boundaries, extras, wickets, and overs of this match.",
      source: "grounded_refusal",
    };
  }

  if (!facts || facts.totalBallsRecorded === 0) {
    return {
      answer:
        "No deliveries have been recorded yet for this match, so there is no data available to answer your question.",
      source: "grounded_refusal",
    };
  }

  const fallbackAnswer = buildGroundedFallbackAnswer(cleanedQ, facts);

  if (!env.geminiApiKey && !deps.forceGemini) {
    return { answer: fallbackAnswer, source: "db_facts" };
  }

  try {
    const aiAnswer = await callGemini({
      systemInstruction:
        "You are a strictly grounded cricket match assistant. Answer using ONLY the JSON database facts provided. Do NOT invent runs, wickets, overs, player stats, history, or external facts. If the facts do not contain the answer, reply clearly that the available match data cannot answer the question. Keep answers concise (1-3 sentences).",
      prompt: `Question: ${cleanedQ}\n\nVerified database facts:\n${JSON.stringify(facts)}`,
      maxOutputTokens: 180,
      temperature: 0.1,
      fetchImpl,
    });

    if (!aiAnswer) {
      return { answer: fallbackAnswer, source: "db_facts" };
    }

    return { answer: aiAnswer.trim(), source: "ai_grounded" };
  } catch (err) {
    console.warn("[ai] Ask the Match fallback used:", err.message);
    return { answer: fallbackAnswer, source: "db_facts" };
  }
};

module.exports = {
  buildFallbackCommentary,
  generateBallCommentary,
  moderateChatMessage,
  buildGroundedFallbackAnswer,
  answerMatchQuestion,
  hasLocalViolation,
};
