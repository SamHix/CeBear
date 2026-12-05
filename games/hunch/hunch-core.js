/*
 * Hunch rules, with no page access (tested in tests/hunch.test.js).
 * Exposed as window.HunchCore in the browser.
 */
(function (root) {
  "use strict";

  var LENGTH = 5;
  var MAX_GUESSES = 6;
  var MAX_HINTS = 2;
  var RANK = { miss: 1, near: 2, hit: 3 };
  var ORDINALS = ["1st", "2nd", "3rd", "4th", "5th"];

  // Scores a guess. Exact matches are marked first, then the remaining
  // letters are matched left to right, so a letter is only marked "near" as
  // many times as it's still unaccounted for in the answer.
  function evaluate(guess, answer) {
    var result = [];
    var left = {};
    var i;
    for (i = 0; i < answer.length; i++) {
      if (guess[i] === answer[i]) {
        result[i] = "hit";
      } else {
        result[i] = "miss";
        left[answer[i]] = (left[answer[i]] || 0) + 1;
      }
    }
    for (i = 0; i < answer.length; i++) {
      if (result[i] === "hit") continue;
      if (left[guess[i]]) {
        result[i] = "near";
        left[guess[i]] -= 1;
      }
    }
    return result;
  }

  // Keyboard colors only ever improve: miss < near < hit.
  function mergeKeyStates(states, guess, result) {
    var next = {};
    Object.keys(states).forEach(function (k) { next[k] = states[k]; });
    for (var i = 0; i < guess.length; i++) {
      var letter = guess[i];
      if (!next[letter] || RANK[result[i]] > RANK[next[letter]]) next[letter] = result[i];
    }
    return next;
  }

  function statusOf(guesses, answer) {
    if (guesses.length && guesses[guesses.length - 1] === answer) return "won";
    if (guesses.length >= MAX_GUESSES) return "lost";
    return "playing";
  }

  // Hard mode: letters already found must be used. Returns a message for the
  // first rule the guess breaks, or "" if it's fine.
  function hardModeProblem(guess, guesses, answer, hints) {
    var i;
    var mustHit = {};
    var mustHave = {};
    guesses.forEach(function (g) {
      var r = evaluate(g, answer);
      var counts = {};
      for (var j = 0; j < g.length; j++) {
        if (r[j] === "hit") mustHit[j] = g[j];
        if (r[j] !== "miss") counts[g[j]] = (counts[g[j]] || 0) + 1;
      }
      Object.keys(counts).forEach(function (l) {
        if (!mustHave[l] || counts[l] > mustHave[l]) mustHave[l] = counts[l];
      });
    });
    (hints || []).forEach(function (pos) { mustHit[pos] = answer[pos]; });
    for (i = 0; i < LENGTH; i++) {
      if (mustHit[i] && guess[i] !== mustHit[i]) {
        return ORDINALS[i] + " letter must be " + mustHit[i].toUpperCase();
      }
    }
    var letters = Object.keys(mustHave).sort();
    for (i = 0; i < letters.length; i++) {
      var have = guess.split(letters[i]).length - 1;
      if (have < mustHave[letters[i]]) return "Guess must contain " + letters[i].toUpperCase();
    }
    return "";
  }

  // The next position to reveal as a hint: the leftmost letter not yet
  // found in place and not already hinted. -1 if none is left.
  function nextHint(guesses, answer, hints) {
    var known = {};
    (hints || []).forEach(function (p) { known[p] = true; });
    guesses.forEach(function (g) {
      evaluate(g, answer).forEach(function (s, i) { if (s === "hit") known[i] = true; });
    });
    for (var i = 0; i < LENGTH; i++) if (!known[i]) return i;
    return -1;
  }

  // Restores saved progress, dropping anything invalid.
  function cleanProgress(raw, isWord) {
    var out = { guesses: [], hints: [] };
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.guesses)) return out;
    for (var i = 0; i < raw.guesses.length && i < MAX_GUESSES; i++) {
      var g = raw.guesses[i];
      if (typeof g !== "string" || !/^[a-z]{5}$/.test(g) || !isWord(g)) return { guesses: [], hints: [] };
      out.guesses.push(g);
    }
    if (Array.isArray(raw.hints)) {
      raw.hints.forEach(function (p) {
        if (typeof p === "number" && p >= 0 && p < LENGTH && out.hints.indexOf(p) === -1 && out.hints.length < MAX_HINTS) out.hints.push(p);
      });
    }
    return out;
  }

  // Spoiler-free emoji grid for sharing.
  function shareGrid(guesses, answer, opts) {
    var marks = opts && opts.colorblind ? { hit: "🟦", near: "🟧" } : { hit: "🟩", near: "🟧" };
    marks.miss = opts && opts.light ? "⬜" : "⬛";
    return guesses.map(function (g) {
      return evaluate(g, answer).map(function (s) { return marks[s]; }).join("");
    }).join("\n");
  }

  var api = {
    LENGTH: LENGTH,
    MAX_GUESSES: MAX_GUESSES,
    MAX_HINTS: MAX_HINTS,
    evaluate: evaluate,
    mergeKeyStates: mergeKeyStates,
    statusOf: statusOf,
    hardModeProblem: hardModeProblem,
    nextHint: nextHint,
    cleanProgress: cleanProgress,
    shareGrid: shareGrid
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HunchCore = api;
})(typeof self !== "undefined" ? self : this);
