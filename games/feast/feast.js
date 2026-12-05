/*
 * Feast: a full 11 x 11 crossword for a longer sit. The page itself is the
 * shared crossword page (js/crossword.js); this file sets it up.
 */
(function () {
  "use strict";

  window.CB.crossword.start({
    id: "feast",
    puzzles: window.CB_FEAST_PUZZLES || [],
    distLabels: ["<10m", "10–20m", "20–30m", "30–45m", "45m+"],
    bucket: function (s) {
      var m = s / 60;
      return m < 10 ? 0 : m < 20 ? 1 : m < 30 ? 2 : m < 45 ? 3 : 4;
    },
    shareGrid: false,
    help: [
      "Fill the whole grid by answering the Across and Down clues.",
      "Click a square or a clue to type there. Click the square again, or press Space, to switch direction.",
      "Finish an answer and the cursor moves on to the next open one.",
      "Arrows move. Tab or Enter goes to the next clue; add Shift to go back. Escape leaves the grid.",
      "Progress saves as you go. There's a new puzzle every day."
    ]
  });
})();
