# Krikbuzz Live

**Real-Time Cricket Match Centre with AI** — built for **AccioJob India AI Open – Round 2** (Full Stack Developer Track, Build Level).

## Overview

Krikbuzz Live is a full-stack live cricket application powered by a continuous automated match simulator (`demo`), MongoDB persistence, native WebSocket (`ws`) broadcasting with race-free missed-ball replay, over predictions with an automatic leaderboard, rate-limited fan chat with AI moderation, async AI ball commentary (with deterministic fallback), and a database-grounded **Ask the Match** assistant.

## Features

- **Authentication & Roles (M1):** Secure signup/login (`bcryptjs` + JWT), `fan` default role (public signup cannot assign `admin`), protected routes, and env-based admin seed script.
- **Live Cricket Feed & Scoreboard (M2):** Persistent `Match` and `Ball` models with unique `(matchId, seq)` index, dedicated pure scoring engine handling legal deliveries, wides, no-balls, byes, leg-byes, wickets, overs, and run rate, plus an automated 3-second looping `demo` simulator.
- **Real-Time WebSocket & Replay (M3):** Native `ws` endpoint `/ws?matchId=<id>&since=<seq>` with subscribe-before-replay queueing so reconnecting clients receive every missed delivery in ascending order with zero gaps or duplicates.
- **Predictions & Leaderboard (M4):** Predict next-over run buckets (`0-5`, `6-10`, `11+`) before the over begins; automatic over-lock, duplicate prevention, idempotent scoring (`10` exact / `3` adjacent / `0` other), and live MongoDB-aggregated leaderboard.
- **Fan Chat & Moderation (M5):** Match-specific live chat stored in MongoDB, backend sliding-window rate limit (5 messages / 10s per user → HTTP `429`), local safety filter + Gemini moderation blocking abusive messages with HTTP `422` (fail-closed `503` if Gemini errors when configured).
- **AI Commentary & Ask the Match (M6):** Non-blocking async commentary via Gemini API (configurable model, default `gemini-2.0-flash`) with deterministic fallback, and strictly DB-grounded Q&A that refuses out-of-scope or empty-data questions instead of hallucinating.
- **Responsive Frontend (M7):** Mobile-first React + Vite interface (dark navy + emerald accent, custom CSS, React Icons) with all 10 pages, live WebSocket auto-reconnect, loading/empty/error states, and keyboard-accessible controls.

## Technology Stack

- **Frontend:** React 18, Vite 6, JavaScript, React Router DOM 7, Axios, React Icons, Custom CSS, Native WebSocket API
- **Backend:** Node.js (`>=20`), Express 4, REST APIs, Native WebSocket (`ws`), JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS
- **Database:** MongoDB Atlas with Mongoose 9
- **AI:** Google Gemini API (configured via `GEMINI_API_KEY` & `GEMINI_MODEL`, default `gemini-2.0-flash`)
- **Deployment Target:** Vercel (`client/vercel.json`), Render (`render.yaml` persistent Node.js server), MongoDB Atlas

## Project Structure

```text
KRIKBUZZ LIVE/
├── client/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vercel.json
│   ├── vite.config.js
│   └── src/
│       ├── components/   (Navbar, ProtectedRoute, Scoreboard, ConnectionBadge, LoadingState, PredictionPanel, LeaderboardPanel, ChatPanel, AskMatchPanel)
│       ├── context/      (AuthContext)
│       ├── hooks/        (useMatchSocket)
│       ├── pages/        (HomePage, MatchCentrePage, LoginPage, SignupPage, PredictionsPage, LeaderboardPage, FanChatPage, AskMatchPage, AdminDashboardPage, ProfilePage)
│       ├── services/     (api.js)
│       ├── styles/       (global.css)
│       ├── utils/        (cricket.js)
│       ├── App.jsx
│       └── main.jsx
├── server/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── config/       (env.js, db.js)
│       ├── controllers/  (health, auth, match, prediction, chat, ai)
│       ├── middleware/   (auth, rateLimit, error)
│       ├── models/       (user, match, ball, prediction, chat)
│       ├── routes/       (health, auth, match)
│       ├── services/     (scoring.service.js, ai.service.js, matchContext.service.js, prediction.service.js, simulator.js)
│       ├── tests/        (health.test.js, scoring.test.js, ai.test.js, integration.test.js)
│       ├── utils/        (errors.js, validation.js, seedAdmin.js)
│       ├── websocket/    (wsHub.js)
│       ├── app.js
│       └── server.js
├── .gitignore
├── ARCHITECTURE.md
├── README.md
└── render.yaml
```

## Prerequisites

- Node.js `v20+` (tested on `v24.16.0`)
- npm (note: on Windows PowerShell if `npm.ps1` is blocked by execution policy, use `npm.cmd`)
- MongoDB Atlas connection string (`MONGO_URI`)
- Optional: Google Gemini API key (`GEMINI_API_KEY`)

## Local Setup

### 1. Install Dependencies

```bash
# Backend
cd server
npm install

# Frontend
cd ../client
npm install
```

### 2. Configure Environment Variables

Copy `server/.env.example` → `server/.env` and fill in your values (never commit `server/.env`):

| Variable | Description |
| --- | --- |
| `PORT` | Backend port (default `5000`) |
| `NODE_ENV` | `development` or `production` |
| `MONGO_URI` | MongoDB Atlas SRV URI (exact name read by `server/src/config/env.js`) |
| `CLIENT_ORIGIN` | Allowed frontend origin(s), comma-separated (optional alias `CLIENT_URL` also accepted) |
| `JWT_SECRET` | Long random secret (32+ chars) |
| `JWT_EXPIRES_IN` | Token expiration (default `7d`) |
| `ADMIN_NAME` | Initial admin display name (for `seed:admin`) |
| `ADMIN_EMAIL` | Initial admin email (for `seed:admin`) |
| `ADMIN_PASSWORD` | Strong initial admin password (min 8 chars, for `seed:admin`) |
| `GEMINI_API_KEY` | Google Gemini API key (optional; safe fallbacks work if omitted) |
| `GEMINI_MODEL` | Model name (default `gemini-2.0-flash`) |
| `GEMINI_TIMEOUT_MS` | AI request timeout in ms (default `6000`) |
| `SIMULATOR_INTERVAL_MS` | Demo match tick interval in ms (default `3000`) |

Optionally copy `client/.env.example` → `client/.env` for custom backend/WS URLs (Vite proxies `/api` and `/ws` to `http://localhost:5000` automatically in dev).

### 3. Seed the First Admin Account Safely

After setting `MONGO_URI`, `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `server/.env`:

```bash
cd server
npm run seed:admin
```

The script hashes `ADMIN_PASSWORD` with `bcryptjs`, creates or updates the admin user with `role: "admin"`, and never prints the password or hash.

### 4. Run Backend & Frontend

```bash
# Terminal 1 — Backend (http://localhost:5000 + ws://localhost:5000/ws)
cd server
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd client
npm run dev
```

## API Contract

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check (`{ status: "ok", database, ... }`) |
| `POST` | `/api/auth/signup` | Public | Register fan (`{ name, email, password }`) → `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Login → `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Verify token & return current user |
| `GET` | `/api/matches` | Public | List matches (auto-ensures `demo` match) |
| `GET` | `/api/matches/:id` | Public | Single match scoreboard state |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Persisted deliveries with `seq > since` in ascending order (`{ balls }`) |
| `POST` | `/api/matches/:id/predictions` | Bearer | Submit prediction `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/:id/predictions/me` | Bearer | Current user's prediction history |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked leaderboard |
| `GET` | `/api/matches/:id/chat` | Public | Recent approved fan chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer | Post message `{ text }` (5/10s limit → `429`; blocked → `422`) |
| `POST` | `/api/matches/:id/ask` | Public | Grounded Q&A `{ question }` → `{ answer, source }` |
| `POST` | `/api/matches/:id/simulate` | Admin | Simulate ball(s), start/stop loop, or reset match cycle |
| `GET` | `/api/matches/:id/simulator` | Admin | Simulator status & connected WebSocket client count |

### WebSocket Protocol

- Endpoint: `/ws?matchId=demo&since=<seq>`
- Ball message format: `{ "type": "ball", "seq": 1, "matchId": "demo", "ball": { ... } }`
- Additional live event types: `commentary`, `match`, `chat`, `leaderboard`, `connected`, `pong`, `error`.

## Tests & Build

```bash
# Backend automated test suite (Node built-in test runner)
cd server
npm test

# Frontend production build
cd client
npm run build
```

## Development Checklist & Verification Log

- [x] Backend MVC architecture implemented (`config`, `models`, `controllers`, `routes`, `middleware`, `services`, `websocket`, `utils`, `tests`)
- [x] Frontend React + Vite application implemented (10 pages, reusable components, AuthContext, useMatchSocket)
- [x] MongoDB models & compound unique indexes implemented (`User`, `Match`, `Ball`, `Prediction`, `Chat`)
- [x] Authentication, roles, JWT middleware, admin-only guard, and `seedAdmin.js` implemented
- [x] Automated 3-second looping `simulator.js` and pure `scoring.service.js` implemented
- [x] Native `ws` server with race-free replay-before-live reconnection implemented
- [x] Predictions, over locking, idempotent scoring, and MongoDB leaderboard implemented
- [x] Fan chat, 5/10s rate limit, local + Gemini moderation (HTTP `422` block / `503` fail-closed) implemented
- [x] Async Gemini ball commentary + fallback and grounded Ask the Match implemented
- [x] Frontend production build verified (`dist/` built cleanly)
- [x] Deployment configs prepared (`render.yaml`, `client/vercel.json`, `.env.example` files)
- [x] Documentation completed (`README.md`, `ARCHITECTURE.md`)
- [ ] Live MongoDB Atlas connection & live Gemini API call (requires user-configured `server/.env`)
- [ ] GitHub publish & live Vercel/Render deployment (manual user step)

## Test Log

### Backend Automated Suite (`npm.cmd --prefix server test`)
- Date: 2026-12-22
- Environment: Node.js `v24.16.0`, npm `11.16.0`, Mongoose `9.13.6`, `ws` `8.23.4`, `bcryptjs` `3.0.3`, `jsonwebtoken` `9.0.3`
- Security audit (`server/`): **0 vulnerabilities** (after upgrading `mongoose` to `9.13.6` and installing `bcryptjs`, `jsonwebtoken`, `ws`)
- Result: **22 passed, 0 failed** (`2827.88ms`)
  - **Phase 1 - Health, Error Middleware & DB Guard** (6/6 PASS)
  - **Scoring Service (Cricket Rules)** (7/7 PASS) — overs, run rate, legal vs illegal deliveries, wides/no-balls/byes/leg-byes, mixed scoreboard totals, completed over detection, prediction scoring `10`/`3`/`0`
  - **AI Service** (4/4 PASS) — fallback commentary, mocked Gemini success & timeout fallback, local abuse block, mocked Gemini moderation block/approve & fail-closed `503` on error, grounded Ask the Match & out-of-scope/empty refusals
  - **Full Backend Integration Suite (REST + WebSocket + Services)** (5/5 PASS — ran with in-memory model harness because `TEST_MONGO_URI`/`MONGO_URI` is not configured yet and `mongodb-memory-server` binary download stalled at 0 bytes)
    - M1: signup (forces `fan`), duplicate `409`, wrong password `401`, login `200`, missing/invalid/expired JWT `401`, fan simulate `403`, admin login & simulate `201`, `/api/auth/me` safe response
    - M2: `GET /api/matches`, `GET /api/matches/demo/balls?since=<seq>`, strictly increasing `seq`, wides/no-balls excluded from legal balls, innings progression `1 → 2` & target calculation
    - M3: multi-client WS broadcast, disconnect + missed-ball replay in ascending order with zero duplicates, concurrent replay + live ball, malformed JSON safety, invalid `matchId` rejected with close code `1008`
    - M4: over-lock `409`, duplicate prediction `409`, exact (`10`) & adjacent (`3`) scoring, idempotent re-scoring (`0`), live leaderboard ranking
    - M5 & M6: unauthenticated chat `401`, abusive message blocked `422` & not broadcast, rate limit `429` on 6th request in 10s, grounded Ask the Match & out-of-scope refusal

### Live Server Startup & WS Handshake Probe
- `startServer({ port: 0, registerSignals: false, enableSimulator: false })`:
  - `GET /api/health` → **`200`** `{ status: "ok", database: "disconnected" }`
  - `ws://127.0.0.1:<port>/ws?matchId=demo` → **`connected`** `{ type: "connected", matchId: "demo" }`

### Frontend Production Build (`npm.cmd --prefix client run build`)
- Date: 2026-12-22
- Security audit (`client/`): **0 vulnerabilities** (96 packages audited)
- Result: **PASS** — `vite build` transformed 127 modules in `1.85s`
  - `dist/index.html` (`0.93 kB`)
  - `dist/assets/index-CcyEka-k.css` (`13.37 kB`)
  - `dist/assets/index-Drw-9TXc.js` (`301.44 kB`)

## Deployment Guide

1. **MongoDB Atlas:** Create a cluster, add a dedicated DB user, restrict Network Access to your Render outbound IPs (avoid leaving `0.0.0.0/0` permanently in production), and copy the SRV URI.
2. **Backend (Render):** Deploy using `render.yaml` (`rootDir: server`, `startCommand: npm start`, `healthCheckPath: /api/health`). Set all secret env vars (`MONGO_URI`, `CLIENT_ORIGIN`, `JWT_SECRET`, `ADMIN_*`, `GEMINI_API_KEY`). Run `npm run seed:admin` once in the Render shell.
3. **Frontend (Vercel):** Set root directory to `client`, build command `npm run build`, output directory `dist`. Set `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api` and `VITE_WS_URL=wss://<your-render-service>.onrender.com/ws`.
4. **CORS:** Set `CLIENT_ORIGIN` on Render to your exact Vercel URL (no trailing slash).

## Known Limitations

- Rate limiting state for fan chat is stored in-memory (resets on restart and is per-process); for multi-instance production scaling, move rate limits and WebSocket fan-out to Redis pub/sub.
- When `GEMINI_API_KEY` is absent in local dev, chat moderation falls back to the local safety pattern filter (configured Gemini outages fail closed with HTTP `503`).
- Demo match uses 6-over innings so full innings progression, prediction scoring, and match looping are easy to observe live.
- Live MongoDB Atlas credentials and a real Gemini API key are not present in this local workspace, so end-to-end Atlas/Gemini calls require configuring `server/.env`.

## AI Usage Log

- Antigravity assisted with building the modular backend MVC architecture, Mongoose schemas, scoring engine, simulator, native WebSocket replay hub, Gemini AI service with grounded fallbacks, full React + Vite frontend, automated test suites, deployment configs, and documentation.
