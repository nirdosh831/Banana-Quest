const Database = require("better-sqlite3");
const path = require("path");

// Allow tests to use a separate database file.
const databasePath =
    process.env.DB_PATH || path.join(__dirname, "bananaquest.db");
const db = new Database(databasePath);

// Create the players table on first run.
db.exec(`
    CREATE TABLE IF NOT EXISTS players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        best_score INTEGER DEFAULT 0,
        total_score INTEGER DEFAULT 0,
        best_streak INTEGER DEFAULT 0,
        puzzles_solved INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
`);

// Add score columns if the database was created earlier.
for (const col of ["best_score", "total_score", "best_streak", "puzzles_solved"]) {
    try {
        db.exec(`ALTER TABLE players ADD COLUMN ${col} INTEGER DEFAULT 0`);
    } catch {}
}

console.log("SQLite database connected successfully.");

module.exports = db;
