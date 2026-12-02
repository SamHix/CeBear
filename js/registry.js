/*
 * The site name and the list of games. To add a word game, add an entry
 * here and a word list in data/ (see README). Order here is the order on
 * the home page.
 */
(function (root) {
  var registry = {
    site: {
      name: "Brain Break",
      // Puzzle #1 for every game is on this date.
      launch: "2026-12-02"
    },
    games: [
      {
        id: "hunch",
        name: "Hunch",
        tagline: "Guess the five-letter word in six tries.",
        type: "word",
        length: 5,
        maxGuesses: 6,
        words: "data/words-5.js"
      },
      {
        id: "longshot",
        name: "Longshot",
        tagline: "A longer word to crack: six letters, six tries.",
        type: "word",
        length: 6,
        maxGuesses: 6,
        words: "data/words-6.js"
      }
    ]
  };

  if (typeof module === "object" && module.exports) module.exports = registry;
  else root.BB_REGISTRY = registry;
})(typeof self !== "undefined" ? self : this);
