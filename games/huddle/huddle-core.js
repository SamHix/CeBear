/*
 * Huddle rules, with no page code, so they can be tested in Node.
 *
 * A puzzle is { groups: [{ name, words: [4 words] } x4] }, easiest group
 * first. A guess is an array of four words. Progress is stored as the list
 * of guesses; everything else (solved groups, mistakes, win or loss) is
 * worked out again from that list, so saved data can't disagree with itself.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HuddleCore = api;
})(this, function () {
  "use strict";

  var GROUPS = 4;
  var SIZE = 4;
  var MAX_MISTAKES = 4;
  var MAX_HINTS = 2;
  var MAX_WORD = 10;
  // Share squares by difficulty, easiest first.
  var SQUARES = ["🟧", "🟩", "🟦", "🟥"];

  function allWords(puzzle) {
    var out = [];
    puzzle.groups.forEach(function (g) { out = out.concat(g.words); });
    return out;
  }

  // Returns a list of problems with a puzzle (empty when it is fine).
  function validatePuzzle(puzzle) {
    var problems = [];
    if (!puzzle || !Array.isArray(puzzle.groups) || puzzle.groups.length !== GROUPS) return ["needs exactly 4 groups"];
    var seen = {};
    var names = {};
    puzzle.groups.forEach(function (g, i) {
      if (!g || typeof g.name !== "string" || !g.name.trim()) problems.push("group " + (i + 1) + " needs a name");
      else if (names[g.name.toLowerCase()]) problems.push("duplicate group name " + g.name);
      else names[g.name.toLowerCase()] = true;
      if (!g || !Array.isArray(g.words) || g.words.length !== SIZE) {
        problems.push("group " + (i + 1) + " needs exactly 4 words");
        return;
      }
      g.words.forEach(function (w) {
        if (typeof w !== "string" || !/^[A-Z]+$/.test(w)) problems.push("word must be capital letters only: " + w);
        else if (w.length > MAX_WORD) problems.push("word too long: " + w);
        if (seen[w]) problems.push("duplicate word " + w);
        seen[w] = true;
      });
    });
    return problems;
  }

  // Which group (0 to 3) a word belongs to, or -1.
  function groupOf(puzzle, word) {
    for (var i = 0; i < puzzle.groups.length; i++) {
      if (puzzle.groups[i].words.indexOf(word) !== -1) return i;
    }
    return -1;
  }

  // A guess's identity, ignoring order, for spotting repeats.
  function guessKey(words) {
    return words.slice().sort().join("|");
  }

  /*
   * Checks four words. Returns { group: index or -1, oneAway: bool }.
   * oneAway means three of the four share a group.
   */
  function checkGuess(puzzle, words) {
    var counts = [0, 0, 0, 0];
    words.forEach(function (w) {
      var gi = groupOf(puzzle, w);
      if (gi >= 0) counts[gi] += 1;
    });
    for (var i = 0; i < counts.length; i++) {
      if (counts[i] === SIZE) return { group: i, oneAway: false };
    }
    return { group: -1, oneAway: counts.indexOf(SIZE - 1) !== -1 };
  }

  /*
   * Plays the guesses in order and reports where that leaves the puzzle:
   * { solved: [group indexes in the order found], mistakes, status }
   * status is "playing", "won", or "lost".
   */
  function replay(puzzle, guesses) {
    var solved = [];
    var mistakes = 0;
    guesses.forEach(function (guess) {
      var res = checkGuess(puzzle, guess);
      if (res.group >= 0) {
        if (solved.indexOf(res.group) === -1) solved.push(res.group);
      } else {
        mistakes += 1;
      }
    });
    var status = solved.length === GROUPS ? "won" : mistakes >= MAX_MISTAKES ? "lost" : "playing";
    return { solved: solved, mistakes: mistakes, status: status };
  }

  /*
   * Rebuilds trustworthy progress from saved data. Bad guesses (wrong size,
   * unknown or repeated words, words already solved, repeats of earlier
   * guesses) are dropped, and nothing after the game ended is kept.
   * Returns { guesses, hints, order }.
   */
  function cleanProgress(raw, puzzle) {
    var words = allWords(puzzle);
    var out = { guesses: [], hints: [], order: null };
    if (!raw || typeof raw !== "object") return out;

    var tried = {};
    var solvedWords = {};
    var rawGuesses = Array.isArray(raw.guesses) ? raw.guesses : [];
    for (var i = 0; i < rawGuesses.length; i++) {
      if (replay(puzzle, out.guesses).status !== "playing") break;
      var g = rawGuesses[i];
      if (!Array.isArray(g) || g.length !== SIZE) continue;
      var ok = g.every(function (w, j) {
        return typeof w === "string" && words.indexOf(w) !== -1 && !solvedWords[w] && g.indexOf(w) === j;
      });
      if (!ok) continue;
      var key = guessKey(g);
      if (tried[key]) continue;
      tried[key] = true;
      out.guesses.push(g.slice());
      var res = checkGuess(puzzle, g);
      if (res.group >= 0) puzzle.groups[res.group].words.forEach(function (w) { solvedWords[w] = true; });
    }

    if (Array.isArray(raw.hints)) {
      raw.hints.forEach(function (h) {
        if (out.hints.length < MAX_HINTS && h === Math.floor(h) && h >= 0 && h < GROUPS && out.hints.indexOf(h) === -1) out.hints.push(h);
      });
    }

    if (Array.isArray(raw.order) && raw.order.length === words.length) {
      var sorted = raw.order.slice().sort().join("|");
      if (sorted === words.slice().sort().join("|")) out.order = raw.order.slice();
    }
    return out;
  }

  // The next group a hint should name: the easiest one not solved or hinted.
  function nextHint(puzzle, solved, hints) {
    for (var i = 0; i < puzzle.groups.length; i++) {
      if (solved.indexOf(i) === -1 && hints.indexOf(i) === -1) return i;
    }
    return -1;
  }

  // One line of colored squares per guess. Shows no words.
  function shareRows(puzzle, guesses) {
    return guesses.map(function (guess) {
      return guess.map(function (w) { return SQUARES[groupOf(puzzle, w)]; }).join("");
    }).join("\n");
  }

  return {
    GROUPS: GROUPS,
    SIZE: SIZE,
    MAX_MISTAKES: MAX_MISTAKES,
    MAX_HINTS: MAX_HINTS,
    MAX_WORD: MAX_WORD,
    SQUARES: SQUARES,
    allWords: allWords,
    validatePuzzle: validatePuzzle,
    groupOf: groupOf,
    guessKey: guessKey,
    checkGuess: checkGuess,
    replay: replay,
    cleanProgress: cleanProgress,
    nextHint: nextHint,
    shareRows: shareRows
  };
});
