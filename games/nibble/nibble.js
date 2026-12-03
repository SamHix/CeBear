/*
 * Nibble: a 5 x 5 crossword against the clock. The page itself is the
 * shared crossword page (js/crossword.js); this file sets it up.
 */
(function () {
  "use strict";

  window.CB.crossword.start({
    id: "nibble",
    puzzles: window.CB_NIBBLE_PUZZLES || [],
    distLabels: ["<1m", "1–2m", "2–4m", "4–8m", "8m+"],
    bucket: function (s) {
      var m = s / 60;
      return m < 1 ? 0 : m < 2 ? 1 : m < 4 ? 2 : m < 8 ? 3 : 4;
    },
    shareGrid: true,
    help: [
      "Fill the small grid by answering the clues, as fast as you can.",
      "Click a square or a clue to choose where to type. Click the square again, or press Space, to switch between Across and Down.",
      "Arrow keys move, Backspace erases, and Enter jumps to the next clue.",
      "Check marks wrong letters. Hint fills in one square.",
      "The clock stops when you solve it. There's a new puzzle every day."
    ]
  });
})();
