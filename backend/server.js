// Main Express server: serves frontend pages and handles game and profile APIs.
const express = require("express");
const path = require("path");
const session = require("express-session");
const { getBananaPuzzle } = require("./bananaApi");
const authRouter = require("./auth");
const db = require("./database");

const app = express();
const PORT = process.env.PORT || 3000;
const frontendPath = path.join(__dirname, "../frontend");

// Parse incoming JSON request bodies.
app.use(express.json());

if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
    console.warn("WARNING: set SESSION_SECRET before deploying.");
}

// Configure cookie-based sessions (httpOnly blocks JS access, maxAge is 1 hour).
app.use(
    session({
        name: "bananaquest.sid",
        secret:
            process.env.SESSION_SECRET ||
            "banana-quest-local-development-secret-change-before-deployment",
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            maxAge: 60 * 60 * 1000
        }
    })
);

// Serve the shared CSS and game script.
app.get("/style.css", (req, res) => {
    res.sendFile(path.join(frontendPath, "style.css"));
});

app.get("/game.js", (req, res) => {
    res.sendFile(path.join(frontendPath, "game.js"));
});

// Home page: send logged-in players to the dashboard.
app.get("/", (req, res) => {
    if (req.session.playerId) {
        return res.redirect("/dashboard.html");
    }

    res.sendFile(path.join(frontendPath, "login.html"));
});

// Login and register pages are hidden from players who are already logged in.
app.get("/login.html", (req, res) => {
    if (req.session.playerId) {
        return res.redirect("/dashboard.html");
    }

    res.sendFile(path.join(frontendPath, "login.html"));
});

app.get("/register.html", (req, res) => {
    if (req.session.playerId) {
        return res.redirect("/dashboard.html");
    }

    res.sendFile(path.join(frontendPath, "register.html"));
});

// All /api/auth routes live in auth.js.
app.use("/api/auth", authRouter);

// Middleware that blocks access unless a valid login session exists.
function requireLogin(req, res, next) {
    if (!req.session || !req.session.playerId) {
        // Return 401 JSON for API requests, or redirect browser pages to login.
        if (req.path.startsWith("/api/")) {
            return res.status(401).json({
                error: "Please log in to continue."
            });
        }

        return res.redirect("/login.html");
    }

    next();
}

// Protected pages: only logged-in players can open them.
app.get("/dashboard.html", requireLogin, (req, res) => {
    res.sendFile(path.join(frontendPath, "dashboard.html"));
});

app.get("/game.html", requireLogin, (req, res) => {
    res.sendFile(path.join(frontendPath, "index.html"));
});

app.get("/profile.html", requireLogin, (req, res) => {
    res.sendFile(path.join(frontendPath, "profile.html"));
});

// Server-side game rules. The frontend never decides the score.
const BASE_POINTS = 100;
const STREAK_BONUS = 10;
const MAX_STREAK_BONUS = 50;
const FAST_SECONDS = 10;
const MAX_SPEED_BONUS = 50;
const MIN_POINTS = 10;
const HINT_PENALTY = 25;

// Create a fresh game state.
function newGame() {
    return {
        solution: null,
        issuedAt: 0,
        hintUsed: false,
        score: 0,
        streak: 0,
        bestStreak: 0,
        correct: 0,
        wrong: 0,
        over: false
    };
}

// Remember the correct answer and start the speed timer.
function startPuzzle(game, solution) {
    game.solution = solution;
    game.issuedAt = Date.now();
    game.hintUsed = false;
}

// Score = base points + streak bonus + speed bonus (-25 if a hint was used).
function pointsFor(game, secondsTaken) {
    // game.streak already includes this answer, so the first correct
    // answer in a row gets no streak bonus.
    const streakBonus = Math.min(
        (game.streak - 1) * STREAK_BONUS,
        MAX_STREAK_BONUS
    );

    const speedBonus = Math.max(
        0,
        Math.round(MAX_SPEED_BONUS * (1 - secondsTaken / FAST_SECONDS))
    );

    const penalty = game.hintUsed ? HINT_PENALTY : 0;

    return Math.max(MIN_POINTS, BASE_POINTS + streakBonus + speedBonus - penalty);
}

// Check the answer and update score, streak and stats.
function applyAnswer(game, answer) {
    const secondsTaken = (Date.now() - game.issuedAt) / 1000;
    const isCorrect = answer === game.solution;

    if (isCorrect) {
        game.correct += 1;
        game.streak += 1;
        game.bestStreak = Math.max(game.bestStreak, game.streak);
        game.score += pointsFor(game, secondsTaken);
    } else {
        game.wrong += 1;
        game.streak = 0;
    }

    // Prevent the same puzzle from being answered more than once.
    game.solution = null;

    return isCorrect;
}

// Build the message shown to the player after an answer.
function feedbackMessage(isCorrect, pointsEarned, game) {
    if (isCorrect) {
        if (game.streak >= 5) {
            return `Perfect! ${game.streak} in a row, +${pointsEarned} points 🍌`;
        }

        if (game.streak >= 3) {
            return `Great! +${pointsEarned} points 🍌`;
        }

        return `Correct! +${pointsEarned} points 🍌`;
    }

    return "Too bad! Wrong answer — streak reset. 💔";
}

// Game state is stored in the login session, so it is per player and expires with the session.
function getGame(req) {
    if (!req.session.game) {
        req.session.game = newGame();
    }

    return req.session.game;
}

// Never send the solution to the browser.
function publicState(game) {
    return {
        score: game.score,
        streak: game.streak,
        bestStreak: game.bestStreak,
        correct: game.correct,
        wrong: game.wrong,
        gameOver: game.over
    };
}

// Express 5 only saves a modified session when the response ends, so save explicitly before replying.
function saveSession(req) {
    return new Promise((resolve, reject) => {
        req.session.save((error) => (error ? reject(error) : resolve()));
    });
}

// Start (or restart) a game for the logged-in player.
app.post("/api/game/start", requireLogin, async (req, res) => {
    req.session.game = newGame();

    try {
        await saveSession(req);
        res.json(publicState(req.session.game));
    } catch (error) {
        console.error("Error starting game:", error.message);
        res.status(500).json({ error: "Could not start a new game." });
    }
});

// Fetch a new puzzle from the Banana API and keep the solution on the server.
app.get("/api/puzzle", requireLogin, async (req, res) => {
    try {
        const game = getGame(req);

        // Stop if the current game has already ended.
        if (game.over) {
            return res.status(409).json({
                error: "Game over. Start a new game to keep playing.",
                ...publicState(game)
            });
        }

        // Request the puzzle from the external Banana API via bananaApi.js.
        const puzzle = await getBananaPuzzle();

        if (!Number.isInteger(puzzle.solution)) {
            throw new Error("The Banana API returned an invalid solution.");
        }

        // Store the solution in the session and send only the image URL to the browser.
        startPuzzle(game, puzzle.solution);
        await saveSession(req);

        res.json({
            question: puzzle.question,
            ...publicState(game)
        });
    } catch (error) {
        console.error("Error loading puzzle:", error.message);

        res.status(502).json({
            error: "Could not load the banana puzzle. Please try again."
        });
    }
});

// Check the player's answer against the stored solution.
app.post("/api/answer", requireLogin, async (req, res) => {
    try {
        const { answer } = req.body;

        // Only accept single-digit whole numbers from 0 to 9.
        if (!Number.isInteger(answer) || answer < 0 || answer > 9) {
            return res.status(400).json({
                error: "Answer must be a single digit between 0 and 9."
            });
        }

        const game = getGame(req);

        // Make sure there is an active unanswered puzzle in this session.
        if (game.over || game.solution === null) {
            return res.status(404).json({
                error: "No active puzzle was found. Please load a new puzzle."
            });
        }

        // Compare the answer, update score/streak, and save the session.
        const scoreBefore = game.score;
        const isCorrect = applyAnswer(game, answer);

        await saveSession(req);

        const pointsEarned = game.score - scoreBefore;

        // Update the player's saved stats in SQLite when the answer is correct.
        if (isCorrect) {
            db.prepare(`
                UPDATE players
                SET total_score = total_score + ?,
                    best_score = MAX(best_score, ?),
                    best_streak = MAX(best_streak, ?),
                    puzzles_solved = puzzles_solved + 1
                WHERE id = ?
            `).run(pointsEarned, game.score, game.bestStreak, req.session.playerId);
        }

        res.json({
            correct: isCorrect,
            pointsEarned,
            message: feedbackMessage(isCorrect, pointsEarned, game),
            ...publicState(game)
        });
    } catch (error) {
        console.error("Error checking answer:", error.message);

        res.status(500).json({
            error: "Could not check your answer. Please try again."
        });
    }
});

// Build a clue (even/odd and 0-4 or 5-9) without giving the answer.
function buildHint(solution) {
    const parity = solution % 2 === 0 ? "even" : "odd";
    const range = solution <= 4 ? "between 0 and 4" : "between 5 and 9";
    return `Hint: The answer is an ${parity} number ${range} (-${HINT_PENALTY} pts).`;
}

// Send one hint per puzzle and mark it used in the session.
app.post("/api/hint", requireLogin, async (req, res) => {
    try {
        const game = getGame(req);

        // Stop if there is no active puzzle.
        if (game.over || game.solution === null) {
            return res.status(404).json({
                error: "No active puzzle was found. Please load a new puzzle."
            });
        }

        // Only allow one hint per puzzle.
        if (game.hintUsed) {
            return res.status(400).json({
                error: "You already used the hint for this puzzle."
            });
        }

        // Save hintUsed so pointsFor() subtracts 25 points.
        game.hintUsed = true;
        await saveSession(req);

        res.json({ hint: buildHint(game.solution) });
    } catch (error) {
        console.error("Error generating hint:", error.message);
        res.status(500).json({ error: "Could not generate a hint." });
    }
});

// Get the logged-in player's profile and saved scores using their session ID.
app.get("/api/profile", requireLogin, (req, res) => {
    try {
        const player = db.prepare(`
            SELECT username, best_score, total_score, best_streak, puzzles_solved, created_at
            FROM players
            WHERE id = ?
        `).get(req.session.playerId);

        if (!player) {
            return res.status(404).json({ error: "Player not found." });
        }

        res.json(player);
    } catch (error) {
        console.error("Error loading profile:", error.message);
        res.status(500).json({ error: "Could not load your profile." });
    }
});

// Let the logged-in player update their own username.
app.post("/api/profile", requireLogin, async (req, res) => {
    const { username } = req.body;

    if (typeof username !== "string") {
        return res.status(400).json({ error: "Username is required." });
    }

    // Trim spaces and check the username length before updating.
    const cleanUsername = username.trim();

    if (cleanUsername.length < 3 || cleanUsername.length > 30) {
        return res.status(400).json({
            error: "Username must contain 3 to 30 characters."
        });
    }

    try {
        // Update only the row matching the logged-in player's session ID.
        db.prepare(`UPDATE players SET username = ? WHERE id = ?`)
            .run(cleanUsername, req.session.playerId);

        // Keep the session username in sync with the database.
        req.session.username = cleanUsername;
        await saveSession(req);

        res.json({
            message: "Profile updated successfully.",
            username: cleanUsername
        });
    } catch (error) {
        // Return 409 if another player already has that username.
        if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
            return res.status(409).json({
                error: "That username is already taken."
            });
        }

        console.error("Error updating profile:", error.message);
        res.status(500).json({ error: "Could not update your profile." });
    }
});

// Reset the game when the player leaves the game page.
app.post("/api/game/quit", requireLogin, async (req, res) => {
    try {
        req.session.game = newGame();
        await saveSession(req);

        res.json({ message: "Game ended." });
    } catch (error) {
        console.error("Error quitting game:", error.message);
        res.status(500).json({ error: "Could not end your game." });
    }
});

// Only listen when this file is run directly (tests import the app instead).
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Banana Quest is running at http://localhost:${PORT}`);
    });
}

module.exports = app;
