// Downloads a random banana puzzle from the public Banana API.
const BANANA_API_URL = "https://marcconrad.com/uob/banana/api.php";

// Get one puzzle and return its image URL and numeric answer.
async function getBananaPuzzle() {
    const response = await fetch(BANANA_API_URL);

    if (!response.ok) {
        throw new Error("Failed to get a puzzle from the Banana API.");
    }

    const data = await response.json();

    // Make sure the API returned what the game expects.
    if (!data.question || data.solution === undefined) {
        throw new Error("Invalid puzzle data received from the Banana API.");
    }

    return {
        question: data.question,
        solution: Number(data.solution)
    };
}

module.exports = { getBananaPuzzle };
