// Point DB_PATH to a fresh temporary SQLite file so tests never touch real player data.
process.env.DB_PATH = "" + require("os").tmpdir() + "/test-bq.db";
require("fs").rmSync("" + require("os").tmpdir() + "/test-bq.db", { force: true });
const realFetch = global.fetch;
let nextSolution = 5;
// Intercept calls to marcconrad.com and return a fake puzzle so tests run offline.
global.fetch = (url, opts) => {
    if (String(url).includes("marcconrad")) {
        return Promise.resolve({ ok: true, json: async () => ({ question: "http://x/img.png", solution: nextSolution }) });
    }
    return realFetch(url, opts);
};
const app = require(require("path").join(__dirname, "..", "server.js"));
const assert = require("assert");

// Start the Express server on a random free port (0) and run all API checks.
(async () => {
    const server = app.listen(0);
    const base = "http://localhost:" + server.address().port;
    let cookie = "";
    // Helper to send JSON requests and automatically save/send the session cookie.
    const call = async (method, path, body) => {
        const r = await realFetch(base + path, { method, redirect: "manual",
            headers: { "Content-Type": "application/json", cookie },
            body: body ? JSON.stringify(body) : undefined });
        const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
        let j = null; try { j = await r.json(); } catch {}
        return { status: r.status, j };
    };

    // Virtual identity check: unauthenticated requests to /api/puzzle must return 401.
    assert.equal((await call("GET", "/api/puzzle")).status, 401);
    // Register a test account and log in to receive a valid session cookie.
    await call("POST", "/api/auth/register", { username: "tester", password: "password123" });
    assert.equal((await call("POST", "/api/auth/login", { username: "tester", password: "password123" })).status, 200);

    // Start a game, load a puzzle, and verify the solution is never leaked to the browser.
    await call("POST", "/api/game/start");
    let p = await call("GET", "/api/puzzle");
    assert(!("solution" in p.j), "solution must not leak");
    // Submit the correct answer (5) and check that points (100-150) are awarded.
    let a = await call("POST", "/api/answer", { answer: 5 });
    assert.equal(a.j.correct, true);
    assert(a.j.score >= 100 && a.j.score <= 150, "score " + a.j.score);
    // Submitting a second answer for the same puzzle must be rejected with 404.
    assert.equal((await call("POST", "/api/answer", { answer: 5 })).status, 404);

    // Submitting a wrong answer (3) resets the streak to 0 without ending the game.
    await call("GET", "/api/puzzle");
    let wrong = await call("POST", "/api/answer", { answer: 3 });
    assert.equal(wrong.j.wrong, 1);
    assert.equal(wrong.j.gameOver, false);
    assert.equal(wrong.j.streak, 0);
    assert.equal((await call("GET", "/api/puzzle")).status, 200);

    // Hint returns a clue for 5 ("odd") on the first call, and 400 if requested twice.
    let h = await call("POST", "/api/hint");
    assert.equal(h.status, 200);
    assert(typeof h.j.hint === "string" && h.j.hint.includes("odd"), "expected hint for 5");
    assert.equal((await call("POST", "/api/hint")).status, 400);

    // Profile returns the saved SQLite scores and lets the logged-in player rename themselves.
    let prof = await call("GET", "/api/profile");
    assert.equal(prof.status, 200);
    assert(prof.j.total_score >= 100 && prof.j.puzzles_solved >= 1, "expected saved score");
    let upd = await call("POST", "/api/profile", { username: "tester_updated" });
    assert.equal(upd.status, 200);
    assert.equal((await call("GET", "/api/profile")).j.username, "tester_updated");

    // Removed endpoints still return 404.
    assert.equal((await call("GET", "/api/stats")).status, 404);
    assert.equal((await call("GET", "/api/leaderboard")).status, 404);

    // Restarting via /api/game/start resets the session game and allows solving again.
    await call("POST", "/api/game/start");
    await call("GET", "/api/puzzle");
    assert.equal((await call("POST", "/api/answer", { answer: 5 })).j.correct, true);

    // Quitting resets the active game and allows loading a fresh puzzle.
    await call("POST", "/api/game/quit");
    assert.equal((await call("GET", "/api/puzzle")).status, 200);

    // Reject invalid answers: strings, decimals, negative numbers, and numbers above 10.
    assert.equal((await call("POST", "/api/answer", { answer: "5" })).status, 400);
    assert.equal((await call("POST", "/api/answer", { answer: 1.5 })).status, 400);
    assert.equal((await call("POST", "/api/answer", { answer: -1 })).status, 400);
    assert.equal((await call("POST", "/api/answer", { answer: 11 })).status, 400);

    // Print success and cleanly close the SQLite database and HTTP server.
    console.log("ALL TESTS PASSED");
    require("../database").close();
    server.close();
})().catch(e => { console.error("FAIL", e); process.exit(1); });
