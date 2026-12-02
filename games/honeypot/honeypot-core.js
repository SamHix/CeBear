/*
 * Honeypot rules, with no page code, so they can be tested in Node and
 * used by the puzzle build script.
 *
 * A puzzle is a string of seven different letters; the first is the
 * center letter. A word counts when it is in the common word list, is at
 * least four letters long, uses only the seven letters (repeats are fine),
 * and includes the center letter. A word that uses all seven is a "full
 * pot" and earns a bonus.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HoneypotCore = api;
})(this, function () {
  "use strict";

  var MIN_LEN = 4;
  var FULL_POT_BONUS = 7;
  var MAX_HINTS = 3;
  // Rank names and the share of the puzzle's total points each one needs.
  var RANKS = [
    ["Cub", 0],
    ["Sniffer", 0.02],
    ["Forager", 0.05],
    ["Berry Picker", 0.08],
    ["Honey Hunter", 0.15],
    ["Comb Climber", 0.25],
    ["Hive Raider", 0.4],
    ["Big Bear", 0.5],
    ["Grizzly", 0.7],
    ["Legend", 1]
  ];
  var WIN_RANK = 7; // Big Bear: reaching it counts as a win
  // Generated puzzles aim for a word count in this range.
  var MIN_WORDS = 18;
  var MAX_WORDS = 60;

  function isPuzzle(letters) {
    return typeof letters === "string" && /^[a-z]{7}$/.test(letters) && new Set(letters).size === 7;
  }

  // True when the word can be made from the letters and includes the center.
  function fits(word, letters) {
    if (word.length < MIN_LEN || word.indexOf(letters[0]) === -1) return false;
    for (var i = 0; i < word.length; i++) {
      if (letters.indexOf(word[i]) === -1) return false;
    }
    return true;
  }

  function isFullPot(word, letters) {
    for (var i = 0; i < letters.length; i++) {
      if (word.indexOf(letters[i]) === -1) return false;
    }
    return true;
  }

  // Every word in the list that counts for this puzzle, sorted.
  function answers(letters, words) {
    return words.filter(function (w) { return fits(w, letters); }).sort();
  }

  function score(word, letters) {
    var base = word.length === MIN_LEN ? 1 : word.length;
    return base + (isFullPot(word, letters) ? FULL_POT_BONUS : 0);
  }

  function totalScore(list, letters) {
    return list.reduce(function (sum, w) { return sum + score(w, letters); }, 0);
  }

  // Points needed for each rank. The top rank needs every word.
  function thresholds(max) {
    return RANKS.map(function (r, i) {
      return i === RANKS.length - 1 ? max : Math.round(r[1] * max);
    });
  }

  function rankIndex(points, max) {
    var t = thresholds(max);
    var idx = 0;
    for (var i = 0; i < t.length; i++) if (points >= t[i]) idx = i;
    return idx;
  }

  /*
   * Checks a typed word. Returns { ok: true } or { ok: false, message }.
   * answerSet holds the puzzle's answers; found is the list found so far.
   */
  function check(word, letters, answerSet, found) {
    if (word.length < MIN_LEN) return { ok: false, message: "Too short. Use at least four letters." };
    for (var i = 0; i < word.length; i++) {
      if (letters.indexOf(word[i]) === -1) return { ok: false, message: "Use only the seven letters" };
    }
    if (word.indexOf(letters[0]) === -1) return { ok: false, message: "Every word needs " + letters[0].toUpperCase() };
    if (found.indexOf(word) !== -1) return { ok: false, message: "Already found" };
    if (!answerSet.has(word)) return { ok: false, message: "Not in our word list" };
    return { ok: true };
  }

  // The word a hint should point at: the shortest not yet found or hinted.
  function nextHint(list, found, hinted) {
    var left = list.filter(function (w) { return found.indexOf(w) === -1 && hinted.indexOf(w) === -1; });
    left.sort(function (a, b) { return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0); });
    return left.length ? left[0] : null;
  }

  // Rebuilds trustworthy progress from saved data.
  function cleanProgress(raw, answerSet) {
    var out = { found: [], hints: [], ended: false };
    if (!raw || typeof raw !== "object") return out;
    if (Array.isArray(raw.found)) {
      raw.found.forEach(function (w) {
        if (typeof w === "string" && answerSet.has(w) && out.found.indexOf(w) === -1) out.found.push(w);
      });
    }
    if (Array.isArray(raw.hints)) {
      raw.hints.forEach(function (w) {
        if (out.hints.length < MAX_HINTS && typeof w === "string" && answerSet.has(w) && out.hints.indexOf(w) === -1) out.hints.push(w);
      });
    }
    out.ended = raw.ended === true;
    return out;
  }

  /*
   * Makes a puzzle from a word list. Picks a seven-letter "full pot" word,
   * then a center letter that gives a playable number of words. Returns
   * { letters, count } or null. rand is a function returning [0, 1).
   */
  function generate(words, rand, options) {
    var opts = options || {};
    var min = opts.min || MIN_WORDS;
    var max = opts.max || MAX_WORDS;
    var avoid = opts.avoid || "s"; // letters left out (S makes too many plurals)
    var seeds = words.filter(function (w) {
      if (w.length < 7 || new Set(w).size !== 7) return false;
      for (var i = 0; i < avoid.length; i++) if (w.indexOf(avoid[i]) !== -1) return false;
      return true;
    });
    // Only words that could ever fit: seven letters or fewer distinct.
    var pool = words.filter(function (w) {
      if (w.length < MIN_LEN || new Set(w).size > 7) return false;
      for (var i = 0; i < avoid.length; i++) if (w.indexOf(avoid[i]) !== -1) return false;
      return true;
    });
    for (var attempt = 0; attempt < 200 && seeds.length; attempt++) {
      var seed = seeds[Math.floor(rand() * seeds.length)];
      var set = Array.from(new Set(seed));
      var start = Math.floor(rand() * 7);
      for (var k = 0; k < 7; k++) {
        var center = set[(start + k) % 7];
        var letters = center + set.filter(function (c) { return c !== center; }).sort().join("");
        var count = 0;
        var endings = 0; // -ing and -ed forms; too many make a dull puzzle
        for (var j = 0; j < pool.length && count <= max; j++) {
          if (fits(pool[j], letters)) {
            count++;
            if (/(ing|ed)$/.test(pool[j])) endings++;
          }
        }
        if (count >= min && count <= max && endings <= count / 3) return { letters: letters, count: count };
      }
    }
    return null;
  }

  return {
    MIN_LEN: MIN_LEN,
    FULL_POT_BONUS: FULL_POT_BONUS,
    MAX_HINTS: MAX_HINTS,
    RANKS: RANKS,
    WIN_RANK: WIN_RANK,
    MIN_WORDS: MIN_WORDS,
    MAX_WORDS: MAX_WORDS,
    isPuzzle: isPuzzle,
    fits: fits,
    isFullPot: isFullPot,
    answers: answers,
    score: score,
    totalScore: totalScore,
    thresholds: thresholds,
    rankIndex: rankIndex,
    check: check,
    nextHint: nextHint,
    cleanProgress: cleanProgress,
    generate: generate
  };
});
