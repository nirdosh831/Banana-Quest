// Frontend game screen: loads puzzles and sends answers to the server.
const puzzleImage = document.getElementById("puzzle-image");
const puzzleLoading = document.getElementById("puzzle-loading");
const answerForm = document.getElementById("answer-form");
const answerInput = document.getElementById("answer-input");
const nextButton = document.getElementById("new-puzzle-button");
const hintButton = document.getElementById("hint-button");
const dashboardButton = document.getElementById("dashboard-button");
const gameMessage = document.getElementById("game-message");

const hudScore = document.getElementById("hud-score");
const hudStreak = document.getElementById("hud-streak");
const hudTimer = document.getElementById("hud-timer");

const gameOverScreen = document.getElementById("game-over");
const finalScore = document.getElementById("final-score");
const finalDetails = document.getElementById("final-details");
const playAgainButton = document.getElementById("play-again-button");

const numpad = document.getElementById("answer-numpad");
const numpadKeys = [...numpad.querySelectorAll("button")];
const submitButton = answerForm.querySelector("button[type='submit']");

// Simple screen state.
let puzzleLoaded = false;
let isCheckingAnswer = false;
let hintUsed = false;
let timerId = null;
let puzzleStart = 0;

// Show feedback text under the game.
function showMessage(text, type) {
    gameMessage.textContent = text;
    gameMessage.className = type || "";
}

// Update score and streak in the HUD.
function updateHud(state) {
    hudScore.textContent = state.score;
    hudStreak.textContent = state.streak;
}

// Start counting seconds for the current puzzle.
function startTimer() {
    stopTimer();
    puzzleStart = Date.now();
    hudTimer.textContent = "0s";

    timerId = setInterval(() => {
        hudTimer.textContent =
            Math.floor((Date.now() - puzzleStart) / 1000) + "s";
    }, 250);
}

// Stop the puzzle timer.
function stopTimer() {
    clearInterval(timerId);
    timerId = null;
}

// Enable or disable the input, numpad, hint and submit button together.
function setAnswering(enabled) {
    answerInput.disabled = !enabled;
    submitButton.disabled = !enabled;
    hintButton.disabled = !enabled || hintUsed;
    numpadKeys.forEach((key) => {
        key.disabled = !enabled;
    });
}

// Add one digit to the answer field (single-digit answers 0–9 only).
function appendDigit(digit) {
    // Avoid awkward leading zeroes like "007".
    const next =
        answerInput.value === "0"
            ? digit
            : answerInput.value + digit;

    // Only update if the resulting number is a single digit (0–9).
    if (Number(next) >= 0 && Number(next) <= 9) {
        answerInput.value = next;
    }
}

// Handle the Clear and Backspace numpad keys.
function applyNumpadAction(action) {
    if (action === "clear") {
        answerInput.value = "";
    } else if (action === "backspace") {
        answerInput.value = answerInput.value.slice(0, -1);
    }
}

// Fetch helper that throws readable errors from the API response.
async function request(url, options) {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const error = new Error(data.error || "Something went wrong.");
        error.data = data;
        error.status = response.status;
        throw error;
    }

    return data;
}

// Fetch, show and start a new puzzle.
async function loadPuzzle() {
    showMessage("", "");
    nextButton.hidden = true;

    puzzleLoading.textContent = "Loading your banana puzzle...";
    puzzleLoading.hidden = false;

    puzzleImage.hidden = true;
    puzzleImage.style.display = "none";
    puzzleImage.removeAttribute("src");

    answerInput.value = "";
    hintUsed = false;
    setAnswering(false);
    puzzleLoaded = false;
    stopTimer();

    try {
        // Request a new puzzle URL from the backend (solution stays on the server).
        const puzzle = await request("/api/puzzle");
        updateHud(puzzle);

        if (typeof puzzle.question !== "string" || puzzle.question.trim() === "") {
            throw new Error("The API did not return a puzzle image URL.");
        }

        // Wait for the puzzle image to finish loading before starting the timer.
        await new Promise((resolve, reject) => {
            puzzleImage.onload = resolve;
            puzzleImage.onerror = () =>
                reject(new Error("The puzzle image could not be displayed."));
            puzzleImage.src = puzzle.question;
        });

        // Show the image and enable answering.
        puzzleImage.hidden = false;
        puzzleImage.style.display = "block";
        puzzleLoading.hidden = true;

        puzzleLoaded = true;
        setAnswering(true);
        startTimer();
        answerInput.focus();

    } catch (error) {
        // A 409 means the game ended, so show the game over screen instead.
        if (error.status === 409) {
            showGameOver(error.data);
            return;
        }

        puzzleLoading.textContent = "Could not load the puzzle.";
        puzzleLoading.hidden = false;
        showMessage(error.message, "error");
        console.error("Error loading puzzle:", error);

        // Let the player retry without losing anything.
        nextButton.textContent = "Try Again";
        nextButton.hidden = false;
    }
}

// Show the final results popup.
function showGameOver(state) {
    stopTimer();
    setAnswering(false);
    nextButton.hidden = true;

    finalScore.textContent = state.score;
    finalDetails.textContent =
        `${state.correct} correct · ${state.wrong} wrong · best streak ${state.bestStreak}`;

    gameOverScreen.hidden = false;
    playAgainButton.focus();
}

// Ask the server for a fresh game, then load the first puzzle.
async function startNewGame() {
    try {
        const state = await request("/api/game/start", { method: "POST" });
        updateHud(state);
        gameOverScreen.hidden = true;
        nextButton.textContent = "Next Puzzle";
        loadPuzzle();
    } catch (error) {
        showMessage(error.message, "error");
    }
}

// Handle clicks on the on-screen number pad (digits, Clear, and Backspace).
numpad.addEventListener("click", (event) => {
    const key = event.target.closest("button");

    if (!key || key.disabled || !puzzleLoaded || isCheckingAnswer) {
        return;
    }

    if (key.dataset.num !== undefined) {
        appendDigit(key.dataset.num);
    } else if (key.dataset.action) {
        applyNumpadAction(key.dataset.action);
    }

    // Keep focus on the input so pressing Enter still submits.
    answerInput.focus();
});

// Handle keyboard input for digits 0-9, Backspace, and Enter.
document.addEventListener("keydown", (event) => {
    if (!puzzleLoaded || isCheckingAnswer) {
        return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
    }

    // Ignore keystrokes if the player is focused on another button.
    if (event.target !== answerInput && event.target !== document.body) {
        return;
    }

    if (/^\d$/.test(event.key)) {
        event.preventDefault();
        appendDigit(event.key);
    } else if (event.key === "Backspace") {
        event.preventDefault();
        applyNumpadAction("backspace");
    } else if (event.key === "Enter") {
        event.preventDefault();
        answerForm.requestSubmit();
    }
});

// Handle form submission and send the player's answer to POST /api/answer.
answerForm.addEventListener("submit", async (event) => {
    // Stop the browser from reloading the page on submit.
    event.preventDefault();

    if (!puzzleLoaded || isCheckingAnswer) {
        return;
    }

    const enteredAnswer = answerInput.value.trim();

    if (enteredAnswer === "") {
        showMessage("Please enter your answer.", "error");
        return;
    }

    const playerAnswer = Number(enteredAnswer);

    // Check that the answer is a single digit from 0 to 9 before sending.
    if (!Number.isInteger(playerAnswer) || playerAnswer < 0 || playerAnswer > 9) {
        showMessage("Answer must be a single digit between 0 and 9.", "error");
        return;
    }

    // Lock controls while waiting for the server response.
    isCheckingAnswer = true;
    setAnswering(false);
    showMessage("Checking your answer...", "");

    try {
        const result = await request("/api/answer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ answer: playerAnswer })
        });

        // Stop the timer and update the score and streak in the HUD.
        stopTimer();
        puzzleLoaded = false;
        updateHud(result);

        showMessage(result.message, result.correct ? "success" : "error");

        if (result.gameOver) {
            // Short pause so the player sees the last result first.
            setTimeout(() => showGameOver(result), 900);
        } else {
            nextButton.hidden = false;
            nextButton.focus();
        }

    } catch (error) {
        showMessage(error.message, "error");
        console.error("Error checking answer:", error);

        // Keep the puzzle playable if the request itself failed.
        if (error.status !== 404) {
            setAnswering(true);
        } else {
            nextButton.hidden = false;
        }
    } finally {
        isCheckingAnswer = false;
    }
});

// Ask the server for a hint when the Hint button is clicked.
hintButton.addEventListener("click", async () => {
    if (!puzzleLoaded || isCheckingAnswer || hintUsed) {
        return;
    }

    // Disable the button right away to prevent double clicks.
    hintButton.disabled = true;

    try {
        const result = await request("/api/hint", { method: "POST" });
        hintUsed = true;
        showMessage(result.hint, "");
    } catch (error) {
        hintButton.disabled = false;
        showMessage(error.message, "error");
    }
});

// Load the next puzzle.
nextButton.addEventListener("click", () => {
    if (!isCheckingAnswer) {
        loadPuzzle();
    }
});

// Restart after game over.
playAgainButton.addEventListener("click", startNewGame);

// End the current game before leaving mid-game.
dashboardButton.addEventListener("click", async () => {
    dashboardButton.disabled = true;

    try {
        await fetch("/api/game/quit", { method: "POST" });
    } catch (error) {
        console.error("Could not save the game:", error);
    }

    window.location.href = "/dashboard.html";
});

// Boot the game screen.
startNewGame();
