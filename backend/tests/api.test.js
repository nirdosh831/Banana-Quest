// Use a temporary database so tests never touch the real one.
process.env.DB_PATH = "" + require("os").tmpdir() + "/test-bq.db";
require("fs").rmSync("" + require("os").tmpdir() + "/test-bq.db", { force: true });
const realFetch = global.fetch;
let nextSolution = 5;
// Fake the Banana API so tests work offline.
global.fetch = (url, opts) => {
    if (String(url).includes("marcconrad")) {
        return Promise.resolve({ ok: true, json: async () => ({ question: "http://x/img.png", solution: nextSolution }) });
    }
    return realFetch(url, opts);
};
const app = require(require("path").join(__dirname, "..", "server.js"));
const assert = require("assert");

// Start the server on a random port and run all checks.
(async () => {
    const server = app.listen(0);
    const base = "http://localhost:" + server.address().port;
    let cookie = "";
    // Small helper that remembers the session cookie between requests.
    const call = async (method, path, body) => {
        const r = await realFetch(base + path, { method, redirect: "manual",
            headers: { "Content-Type": "application/json", cookie },
            body: body ? JSON.stringify(body) : undefined });
        const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
        let j = null; try { j = await r.json(); } catch {}
        return { status: r.status, j };
    };

    // Puzzle needs a login first.
    assert.equal((await call("GET", "/api/puzzle")).status, 401);
    await call("POST", "/api/auth/register", { username: "tester", password: "password123" });
    assert.equal((await call("POST", "/api/auth/login", { username: "tester", password: "password123" })).status, 200);

    // Correct answer gives points and the solution never reaches the browser.
    await call("POST", "/api/game/start");
    let p = await call("GET", "/api/puzzle");
    assert(!("solution" in p.j), "solution must not leak");
    let a = await call("POST", "/api/answer", { answer: 5 });
    assert.equal(a.j.correct, true);
    assert(a.j.score >= 100 && a.j.score <= 150, "score " + a.j.score);
    // same puzzle cannot be answered twice
    assert.equal((await call("POST", "/api/answer", { answer: 5 })).status, 404);

    // wrong answers reset the streak but do not end the game
    await call("GET", "/api/puzzle");
    let wrong = await call("POST", "/api/answer", { answer: 3 });
    assert.equal(wrong.j.wrong, 1);
    assert.equal(wrong.j.gameOver, false);
    assert.equal(wrong.j.streak, 0);
    assert.equal((await call("GET", "/api/puzzle")).status, 200);

    // hint works once per puzzle and resets on the next puzzle
    let h = await call("POST", "/api/hint");
    assert.equal(h.status, 200);
    assert(typeof h.j.hint === "string" && h.j.hint.includes("odd"), "expected hint for 5");
    assert.equal((await call("POST", "/api/hint")).status, 400);

    // profile returns saved score and allows updating username
    let prof = await call("GET", "/api/profile");
    assert.equal(prof.status, 200);
    assert(prof.j.total_score >= 100 && prof.j.puzzles_solved >= 1, "expected saved score");
    let upd = await call("POST", "/api/profile", { username: "tester_updated" });
    assert.equal(upd.status, 200);
    assert.equal((await call("GET", "/api/profile")).j.username, "tester_updated");

    // unused endpoints still return 404
    assert.equal((await call("GET", "/api/stats")).status, 404);
    assert.equal((await call("GET", "/api/leaderboard")).status, 404);

    // restart works
    await call("POST", "/api/game/start");
    await call("GET", "/api/puzzle");
    assert.equal((await call("POST", "/api/answer", { answer: 5 })).j.correct, true);

    // quitting resets the game and allows a fresh puzzle
    await call("POST", "/api/game/quit");
    assert.equal((await call("GET", "/api/puzzle")).status, 200);

    // bad input (must be a whole number between 0 and 10)
    assert.equal((await call("POST", "/api/answer", { answer: "5" })).status, 400);
    assert.equal((await call("POST", "/api/answer", { answer: 1.5 })).status, 400);
    assert.equal((await call("POST", "/api/answer", { answer: -1 })).status, 400);
    assert.equal((await call("POST", "/api/answer", { answer: 11 })).status, 400);

    console.log("ALL TESTS PASSED");
    require("../database").close();
    server.close();
})().catch(e => { console.error("FAIL", e); process.exit(1); });
