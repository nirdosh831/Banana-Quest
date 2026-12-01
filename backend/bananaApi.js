// URL of the Banana API that provides each puzzle.
const BANANA_API_URL = "https://marcconrad.com/uob/banana/api.php";

// Request a puzzle from the Banana API and return the image and answer.
async function getBananaPuzzle() {
    const response = await fetch(BANANA_API_URL);

    // Stop if the API request failed.
    if (!response.ok) {
        throw new Error("Failed to get a puzzle from the Banana API.");
    }

    // Read the JSON data returned by the API.
    const data = await response.json();

    // Make sure the response includes both the puzzle image and the solution.
    if (!data.question || data.solution === undefined) {
        throw new Error("Invalid puzzle data received from the Banana API.");
    }

    // Send back the image URL and make sure the solution is a number.
    return {
        question: data.question,
        solution: Number(data.solution)
    };
}

module.exports = { getBananaPuzzle };
