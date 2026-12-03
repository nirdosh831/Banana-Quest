# 🍌 Banana Quest

Banana Quest is a fun number puzzle game where players look at banana-themed picture puzzles, figure out the missing number, and enter their answer to earn points. Players can build winning streaks, use hints when stuck, and track their best scores on their profile.

## Features
- **Player Accounts:** Register, log in, and log out securely with `bcryptjs` password hashing and `express-session` (`httpOnly` cookies).
- **Player Dashboard:** Protected home screen that greets the logged-in player, explains how to play, and provides quick access to Start Game, Profile, and Logout.
- **Banana Puzzle Gameplay:** Fetches puzzle images from the Banana API and accepts whole-number answers (`0–10`) via an on-screen numpad or keyboard.
- **Points, Streaks & Hints:** Awards base, streak, and speed bonus points on the server, with a one-time-per-puzzle Hint button (`-25` points).
- **Player Profile:** View saved best score, total score, best streak, and puzzles solved, or update your username.

## Technology Stack

| Category | Technology | Purpose |
|---|---|---|
| Frontend | HTML, CSS, JavaScript | Builds the user interface and handles game events. |
| Backend | Node.js, Express 5 | Runs the server and handles game, auth, and profile APIs. |
| Database | SQLite (`better-sqlite3`) | Stores player accounts, scores, and progress. |
| Authentication | `bcryptjs`, `express-session` | Hashes passwords and manages secure login sessions. |
| External API | [Banana API](https://marcconrad.com/uob/banana/doc.php) | Provides banana puzzle images and solutions. |
| Version Control | Git, GitHub | Tracks code changes and manages feature branches. |

## Run & Test

```bash
cd backend
npm install
npm start
```

Open `http://localhost:3000` in your browser.

## References
- **Banana API:** [Marc Conrad — Banana API](https://marcconrad.com/uob/banana/doc.php)
- **Packages:** `express`, `express-session`, `bcryptjs`, `better-sqlite3`
- **AI Assistance:** Generative AI was used to assist with code structure, debugging, tests, and comments. All code was reviewed and tested by me.




