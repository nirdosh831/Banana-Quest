# 🍌 Banana Quest — System Architecture

## 1. Overview

| Component | Technology | Role |
|---|---|---|
| **Browser** | HTML, CSS, JavaScript (`game.js`) | Renders the UI, handles DOM events, and sends `fetch()` requests. |
| **Backend** | Node.js + Express 5 (`server.js`, `auth.js`) | Runs in one process; manages sessions, auth, game logic, and APIs. |
| **Database** | SQLite (`database.js` → `bananaquest.db`) | Stores player accounts, hashed passwords, scores, and streaks. |
| **External API** | Banana API (`marcconrad.com`) | Provides puzzle image URLs and solutions over HTTPS/JSON. |

```text
Browser (HTML / CSS / game.js)        Backend (Node.js + Express, one process)        Storage / External
──────────────────────────────        ────────────────────────────────────────        ──────────────────

fetch ── HTTP + JSON (/api/*) ──────► express-session (cookie: bananaquest.sid)
         (sends session cookie)             │
                                            ├──► /api/auth/* (auth.js + bcryptjs) ──► SQLite (database.js)
                                            │
                                            └──► requireLogin
                                                    ├──► /api/puzzle ──► bananaApi.js ── HTTPS ──► Banana API
                                                    │     (keeps solution in session)               (marcconrad.com)
                                                    │
                                                    ├──► /api/answer & /api/hint ────► SQLite (save score & streak)
                                                    │
                                                    └──► /api/profile ───────────────► SQLite (view / edit profile)

<img src> ── HTTPS ──────────────────────────────────────────────────────────────────────────────► Puzzle Image Host
```
