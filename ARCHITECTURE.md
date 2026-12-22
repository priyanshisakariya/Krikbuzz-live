# Krikbuzz Live – Architecture & Walkthrough Guide

## 1. System Architecture

```mermaid
flowchart LR
    Browser["React + Vite Client (client/)"] -->|REST API + Bearer JWT| API["Express.js API (server/src/app.js)"]
    Browser -->|WebSocket /ws?matchId=demo&since=seq| WS["Native ws Hub (wsHub.js)"]
    API --> Auth["Auth & Role Middleware"]
    API --> Rate["Chat Rate Limiter (5 / 10s)"]
    API --> Controllers["Controllers (auth, match, prediction, chat, ai)"]
    Controllers --> Services["Services (scoring, prediction, matchContext, ai, simulator)"]
    Sim["simulator.js (3s loop)"] --> Services
    Sim --> WS
    Services --> DB[("MongoDB Atlas (Mongoose 9)")]
    Services --> Gemini["Google Gemini API (gemini-2.0-flash)"]
```

## 2. Database Models & Indexes

| Model | Key Fields | Critical Indexes |
| --- | --- | --- |
| `User` | `name`, `email`, `password` (`select: false`, bcrypt hash), `role` (`fan`/`admin`) | `email` unique |
| `Match` | `matchId`, teams, `innings`, `totalRuns`, `wickets`, `legalBalls`, `overs`, `runRate`, `extras`, `firstInnings`, `target`, `currentBatters`, `currentBowler`, `status`, `currentSeq`, `cycle` | `matchId` unique |
| `Ball` | `matchId`, `seq`, `matchCycle`, `innings`, `over` (1-based), `ball`, `overDisplay`, `batsman`, `bowler`, `deliveryType`, `runs`, `extras`, `totalRuns`, `wicket`, `legalDelivery`, `commentary`, `commentarySource`, `scoreboardSnapshot` | `{ matchId: 1, seq: 1 }` **unique**; `{ matchId: 1, matchCycle: 1, innings: 1, over: 1 }` |
| `Prediction` | `userId`, `userName`, `matchId`, `matchCycle`, `innings`, `over`, `bucket` (`0-5`/`6-10`/`11+`), `actualRuns`, `actualBucket`, `points`, `status` (`pending`/`scored`) | `{ userId: 1, matchId: 1, matchCycle: 1, innings: 1, over: 1 }` **unique** |
| `Chat` | `userId`, `userName`, `userRole`, `matchId`, `text`, `moderationStatus` (`approved`/`blocked`), `moderationReason`, `createdAt` | `{ matchId: 1, createdAt: -1 }`; `{ userId: 1, createdAt: -1 }` |

## 3. Authentication & Role Flow

1. **Signup (`POST /api/auth/signup`):** Validates `name`, `email`, `password`; checks uniqueness; hashes password with `bcryptjs` (cost `10`); **forces `role: "fan"`** regardless of client payload; signs JWT (`sub`, `role`, `name`, `expiresIn`).
2. **Login (`POST /api/auth/login`):** Loads user with `.select("+password")`, compares hash with `bcrypt.compare`, returns JWT and safe user object (`password` never serialized).
3. **Middleware (`authenticate`):** Verifies `Authorization: Bearer <token>`, validates signature & expiration, loads fresh user record (without password), attaches `req.user`. Rejects missing/invalid/expired tokens with `401`.
4. **Admin Guard (`requireAdmin`):** Verifies `req.user.role === "admin"`, otherwise returns `403`.
5. **Initial Admin (`seedAdmin.js`):** Reads `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` from `server/.env` and upserts the admin account securely. Never logs passwords or hashes.

## 4. Simulator & Score Calculation Flow

- `simulator.js` runs as a **process singleton** for match ID `demo` every `3000ms` (independent of connected client count).
- `recordBall()` calls are serialized via an in-process promise queue (`inFlightRecord`) AND sequence allocation uses an atomic MongoDB `$inc: { currentSeq: 1 }`.
- When a looping `demo` match finishes, `cycle` increments and innings/score reset while **`currentSeq` keeps increasing forever** — guaranteeing unique, strictly monotonic `seq` values per match.
- `scoring.service.js` is pure and deterministic:
  - `wide` and `no_ball` set `legalDelivery: false` (do not increment `legalBalls` or overs).
  - `normal`, `bye`, and `leg_bye` set `legalDelivery: true`.
  - `overs` = `Math.floor(legalBalls / 6) + "." + (legalBalls % 6)`.
  - `runRate` = `(totalRuns / legalBalls) * 6` rounded to 2 decimal places (`0` if `legalBalls === 0`).
- Every new ball is persisted, scoreboard updated, WebSocket event broadcast **immediately**, and AI commentary scheduled asynchronously via `setImmediate()` so AI latency never delays live updates.

## 5. WebSocket Replay-Before-Live Algorithm (`wsHub.js`)

When a client connects to `/ws?matchId=demo&since=<seq>`:

```mermaid
sequenceDiagram
    participant Client
    participant Server as wsHub.js
    participant DB as MongoDB
    Client->>Server: Connect /ws?matchId=demo&since=10
    Note over Server: 1. Validate matchId & since<br/>2. Set replaying=true, lastSentSeq=10<br/>3. Register in room BEFORE DB query
    Server-->>Client: { type: "connected", since: 10 }
    Server->>DB: find({ matchId: "demo", seq: { $gt: 10 } }).sort({ seq: 1 })
    Note over Server: Any live ball arriving now is pushed to client.queue
    DB-->>Server: Balls [11, 12]
    Server-->>Client: Send ball 11, ball 12 (update lastSentSeq=12)
    Note over Server: 4. Sort & drain client.queue<br/>5. Skip any seq <= lastSentSeq<br/>6. Set replaying=false
    Server-->>Client: Send queued ball 13 (no gap, no duplicate)
    Server-->>Client: Continue streaming live balls 14, 15...
```

## 6. Predictions & Idempotent Scoring

- `over` is **1-based** (`1..totalOvers`). Over 1 covers deliveries `0.1–0.6`, over 2 covers `1.1–1.6`, etc.
- `isPredictionLocked(match, innings, over)` returns `true` when `match.status === "completed"`, `innings < match.innings`, or `match.legalBalls >= (over - 1) * 6`.
- When an over finishes (`completedOver` or innings ends early), `scoreCompletedOver()` sums `totalRuns` from persisted `Ball` records for that `(matchId, matchCycle, innings, over)` and updates each pending prediction via atomic `findOneAndUpdate({ _id, status: "pending" }, { $set: { status: "scored", ... } })` — preventing duplicate scoring.
- Scoring: Exact bucket = **10**, adjacent bucket = **3**, otherwise **0**.

## 7. AI Integration & Safety

- **Commentary (`generateBallCommentary`):** Uses only structured ball JSON facts. Max 1 short sentence. Timeout via `AbortController`. Falls back to deterministic commentary on missing key, timeout, or API error.
- **Ask the Match (`getMatchFacts` + `answerMatchQuestion`):** Numerical facts (total runs, wickets, overs, run rate, top scorer, top bowler, boundaries, extras, previous over) are calculated from MongoDB `Ball` records first. Out-of-scope questions (weather, career stats, betting, etc.) and empty match data return clear refusals. If Gemini fails, deterministic DB-facts answers are returned.
- **Chat Moderation (`moderateChatMessage`):** Local safety filter blocks obvious profanity/slurs/threats immediately. When `GEMINI_API_KEY` is configured, Gemini classifies nuance. If Gemini fails or times out, it **fails closed** (`serviceUnavailable: true` → HTTP `503`) so unsafe content is never silently broadcast.

## 8. Security & Scalability Trade-offs

- **Security:** Helmet headers, CORS origin allowlist (`CLIENT_ORIGIN`), `1mb` JSON limit, bcrypt hashing, JWT expiration, `select: false` on password field, role forced to `fan` on signup, admin-only simulate route, chat rate limiting, safe React JSX escaping (no `dangerouslySetInnerHTML`), `.env` gitignored.
- **Trade-offs / Scalability:** In-memory WebSocket rooms and chat rate limits work cleanly on a single persistent Render instance. Scaling horizontally across multiple instances would require Redis pub/sub for WebSocket fan-out and a shared Redis store for rate limiting.

## 9. Walkthrough Cheat Sheet

- **Single source of truth for Express:** `server/src/app.js` (testable without opening a port).
- **HTTP + WS shared port + lifecycle:** `server/src/server.js`.
- **Pure cricket math:** `server/src/services/scoring.service.js`.
- **Automatic 3s match loop:** `server/src/services/simulator.js`.
- **Race-free reconnection hub:** `server/src/websocket/wsHub.js`.
- **AI grounding & fail-closed moderation:** `server/src/services/ai.service.js` + `server/src/services/matchContext.service.js`.
- **Frontend live state & reconnect:** `client/src/hooks/useMatchSocket.js` + `client/src/pages/MatchCentrePage.jsx`.
- **Auth session management:** `client/src/context/AuthContext.jsx` + `client/src/services/api.js`.
