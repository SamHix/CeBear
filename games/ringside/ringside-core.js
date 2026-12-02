/*
 * Ringside rules, with no page code, so they can be tested in Node and used
 * by the puzzle build script.
 *
 * A puzzle has twelve different letters, three on each side of a square:
 * { sides: ["abc", "def", "ghi", "jkl"], solution: ["word", "word"] }.
 * Words are at least three letters long. Letters next to each other in a
 * word must come from different sides. Each word starts with the last
 * letter of the word before. The puzzle is solved when every letter has
 * been used.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RingsideCore = api;
})(this, function () {
  "use strict";

  var MIN_LEN = 3;
  var PAR = 4;
  var MAX_HINTS = 3;
  var MIN_PLAYABLE = 40; // generated boards need at least this many common words

  // Fisher-Yates shuffle with the given random function.
  function shuffled(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function letters(p) {
    return p.sides.join("");
  }

  function isPuzzle(p) {
    if (!p || !Array.isArray(p.sides) || p.sides.length !== 4) return false;
    if (!p.sides.every(function (s) { return typeof s === "string" && /^[a-z]{3}$/.test(s); })) return false;
    return new Set(letters(p)).size === 12;
  }

  function sideOf(p, ch) {
    for (var i = 0; i < 4; i++) if (p.sides[i].indexOf(ch) !== -1) return i;
    return -1;
  }

  // Can letter b come right after letter a?
  function canFollow(p, a, b) {
    var sa = sideOf(p, a);
    var sb = sideOf(p, b);
    return sa !== -1 && sb !== -1 && sa !== sb;
  }

  // True when the word could be traced on the board (dictionary aside).
  function traceable(p, word) {
    if (word.length < MIN_LEN) return false;
    if (sideOf(p, word[0]) === -1) return false;
    for (var i = 1; i < word.length; i++) if (!canFollow(p, word[i - 1], word[i])) return false;
    return true;
  }

  /*
   * Problems with playing `word` after `words`, or "" when it's fine.
   * dict is a Set of accepted words.
   */
  function wordProblem(p, words, word, dict) {
    if (word.length < MIN_LEN) return "Words need at least three letters";
    if (words.length && word[0] !== words[words.length - 1].slice(-1)) {
      return "Start with " + words[words.length - 1].slice(-1).toUpperCase();
    }
    if (!traceable(p, word)) return "Letters next to each other must be on different sides";
    if (!dict.has(word)) return "Not in our word list";
    return "";
  }

  function usedLetters(words) {
    var used = {};
    words.forEach(function (w) { for (var i = 0; i < w.length; i++) used[w[i]] = true; });
    return used;
  }

  function isSolved(p, words) {
    var used = usedLetters(words);
    var all = letters(p);
    for (var i = 0; i < all.length; i++) if (!used[all[i]]) return false;
    return true;
  }

  // Every word in the list that can be traced on this board.
  function playable(p, list) {
    return list.filter(function (w) { return traceable(p, w); });
  }

  /*
   * A suggested next word: it must start with the right letter, and it
   * covers as many unused letters as possible (shorter wins a tie).
   */
  function bestHint(p, list, words, avoid) {
    var start = words.length ? words[words.length - 1].slice(-1) : "";
    var used = usedLetters(words);
    var best = null;
    var bestGain = -1;
    list.forEach(function (w) {
      if (start && w[0] !== start) return;
      if (words.indexOf(w) !== -1 || (avoid && avoid.indexOf(w) !== -1)) return;
      var seen = {};
      var gain = 0;
      for (var i = 0; i < w.length; i++) {
        if (!used[w[i]] && !seen[w[i]]) gain++;
        seen[w[i]] = true;
      }
      if (gain > bestGain || (gain === bestGain && best && w.length < best.length)) {
        best = w;
        bestGain = gain;
      }
    });
    return bestGain > 0 ? best : null;
  }

  // Rebuilds trustworthy progress: a valid chain of words, hints, ended.
  function cleanProgress(raw, p, dict) {
    var out = { words: [], hints: [], ended: false };
    if (!raw || typeof raw !== "object") return out;
    if (Array.isArray(raw.words)) {
      for (var i = 0; i < raw.words.length; i++) {
        var w = raw.words[i];
        if (typeof w !== "string" || wordProblem(p, out.words, w, dict)) break;
        out.words.push(w);
        if (isSolved(p, out.words)) break;
      }
    }
    if (Array.isArray(raw.hints)) {
      raw.hints.forEach(function (w) {
        if (out.hints.length < MAX_HINTS && typeof w === "string" && dict.has(w) && traceable(p, w) && out.hints.indexOf(w) === -1) out.hints.push(w);
      });
    }
    out.ended = raw.ended === true;
    return out;
  }

  /*
   * Splits twelve letters into four sides of three so that no two letters
   * next to each other in any of the words share a side. Returns the sides
   * or null. Tries letters in a random order so boards vary.
   */
  function arrange(words, rand) {
    var all = Array.from(new Set(words.join("")));
    if (all.length !== 12) return null;
    var touch = {};
    all.forEach(function (c) { touch[c] = {}; });
    words.forEach(function (w) {
      for (var i = 1; i < w.length; i++) {
        touch[w[i - 1]][w[i]] = true;
        touch[w[i]][w[i - 1]] = true;
      }
    });
    // Most-connected letters first makes the search quick.
    var order = shuffled(all, rand);
    order.sort(function (a, b) { return Object.keys(touch[b]).length - Object.keys(touch[a]).length; });
    var side = {};
    var sides = [[], [], [], []];
    function place(k) {
      if (k === order.length) return true;
      var c = order[k];
      for (var s = 0; s < 4; s++) {
        if (sides[s].length >= 3) continue;
        var clash = sides[s].some(function (d) { return touch[c][d]; });
        if (clash) continue;
        sides[s].push(c);
        side[c] = s;
        if (place(k + 1)) return true;
        sides[s].pop();
        delete side[c];
        // An empty side is like any other empty side; don't try them all.
        if (!sides[s].length) break;
      }
      return false;
    }
    if (!place(0)) return null;
    return sides.map(function (s) { return s.join(""); });
  }

  /*
   * Makes a puzzle that can be solved in two words. `words` is the common
   * word list; boards with too few playable words are skipped.
   * Returns { sides, solution } or null.
   */
  function generate(words, rand) {
    var good = words.filter(function (w) {
      if (w.length < 4 || w.length > 10) return false;
      for (var i = 1; i < w.length; i++) if (w[i] === w[i - 1]) return false;
      return true;
    });
    var byFirst = {};
    good.forEach(function (w) { (byFirst[w[0]] = byFirst[w[0]] || []).push(w); });
    var firsts = good.filter(function (w) { var n = new Set(w).size; return n >= 5 && n <= 9; });

    for (var attempt = 0; attempt < 400; attempt++) {
      var a = firsts[Math.floor(rand() * firsts.length)];
      var aSet = new Set(a);
      var next = byFirst[a[a.length - 1]] || [];
      var options = next.filter(function (b) {
        if (b === a) return false;
        var u = new Set(a + b);
        return u.size === 12 && new Set(b).size + aSet.size - 1 >= 12;
      });
      if (!options.length) continue;
      var b = options[Math.floor(rand() * options.length)];
      var sides = arrange([a, b], rand);
      if (!sides) continue;
      // Shuffle the letters within each side and the order of the sides.
      sides = shuffled(sides.map(function (s) { return shuffled(s.split(""), rand).join(""); }), rand);
      var p = { sides: sides, solution: [a, b] };
      if (playable(p, words).length < MIN_PLAYABLE) continue;
      return p;
    }
    return null;
  }

  return {
    MIN_LEN: MIN_LEN,
    PAR: PAR,
    MAX_HINTS: MAX_HINTS,
    MIN_PLAYABLE: MIN_PLAYABLE,
    letters: letters,
    isPuzzle: isPuzzle,
    sideOf: sideOf,
    canFollow: canFollow,
    traceable: traceable,
    wordProblem: wordProblem,
    usedLetters: usedLetters,
    isSolved: isSolved,
    playable: playable,
    bestHint: bestHint,
    cleanProgress: cleanProgress,
    arrange: arrange,
    generate: generate
  };
});
