/*
 * Kindred rules, with no page code, so they can be tested in Node.
 *
 * Every known word has a vector: 100 numbers that place it in a "meaning
 * space" learned from which words appear near each other in a large body
 * of text. Two words are close when their vectors point the same way
 * (cosine similarity). For the secret word, every known word gets a rank:
 * 1 is the secret word itself, 2 its nearest neighbour, and so on.
 *
 * vectors.js holds the words and their vectors; see the header there and
 * scripts/build-kindred.js to swap in other embeddings.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KindredCore = api;
})(this, function () {
  "use strict";

  var GREEN = 300;   // ranks up to here are "close"
  var YELLOW = 1000; // ranks up to here are "warm"; the rest are "far"
  var TOP = 50;      // words shown after the game

  function decodeBase64(text) {
    if (typeof atob === "function") {
      var bin = atob(text);
      var out = new Int8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = (bin.charCodeAt(i) << 24) >> 24;
      return out;
    }
    var buf = Buffer.from(text, "base64");
    return new Int8Array(buf.buffer, buf.byteOffset, buf.length);
  }

  // The bundled vectors -> a model, or null if the data doesn't add up.
  function load(raw) {
    if (!raw || typeof raw.words !== "string" || typeof raw.data !== "string" || !(raw.dims > 0)) return null;
    var words = raw.words.split(" ").filter(Boolean);
    var data;
    try {
      data = decodeBase64(raw.data);
    } catch (e) {
      return null;
    }
    if (!words.length || data.length !== words.length * raw.dims) return null;
    var index = {};
    words.forEach(function (w, i) { index[w] = i; });
    return { words: words, index: index, data: data, dims: raw.dims };
  }

  function has(model, word) {
    return Object.prototype.hasOwnProperty.call(model.index, word);
  }

  function similarity(model, i, j) {
    var d = model.dims, a = i * d, b = j * d, s = 0;
    for (var k = 0; k < d; k++) s += model.data[a + k] * model.data[b + k];
    return s;
  }

  // Rank of every word for one secret word: ranks[i] is 1 for the secret
  // word, 2 for its nearest neighbour, ...; order[r - 1] is the word index
  // with rank r.
  function rankAll(model, target) {
    var t = model.index[target];
    var n = model.words.length;
    var scores = new Float64Array(n);
    var order = [];
    for (var i = 0; i < n; i++) {
      scores[i] = i === t ? Infinity : similarity(model, t, i);
      order.push(i);
    }
    order.sort(function (a, b) { return scores[b] - scores[a] || a - b; });
    var ranks = new Int32Array(n);
    order.forEach(function (w, r) { ranks[w] = r + 1; });
    return { ranks: ranks, order: order };
  }

  // Tidies what the player typed. Returns { word } for a known word,
  // { word, from } when a plural was swapped for a known singular, or
  // { error } with a reason: "empty", "letters", or "unknown".
  function readGuess(model, text) {
    var w = String(text || "").trim().toLowerCase();
    if (!w) return { error: "empty" };
    if (!/^[a-z]+$/.test(w)) return { error: "letters", word: w };
    if (has(model, w)) return { word: w };
    var tries = [];
    if (/ies$/.test(w)) tries.push(w.slice(0, -3) + "y");
    if (/es$/.test(w)) tries.push(w.slice(0, -2));
    if (/s$/.test(w)) tries.push(w.slice(0, -1));
    for (var i = 0; i < tries.length; i++) {
      if (tries[i].length >= 2 && has(model, tries[i])) return { word: tries[i], from: w };
    }
    return { error: "unknown", word: w };
  }

  function band(rank) {
    return rank <= GREEN ? "close" : rank <= YELLOW ? "warm" : "far";
  }

  // Bar length from 0 to 1, on a log scale so the close end has room.
  function barSize(rank, total) {
    if (rank <= 1) return 1;
    var v = 1 - Math.log(rank) / Math.log(Math.max(total, 2));
    return Math.max(0.03, Math.min(1, v));
  }

  // A hint: an unguessed word closer than the best guess, about halfway
  // there. Returns a word index, or -1 if there's nothing closer to give.
  function hintWord(rankInfo, guessed) {
    var best = rankInfo.ranks.length + 1;
    guessed.forEach(function (w) { best = Math.min(best, rankInfo.ranks[w]); });
    var aim = best > 2 * GREEN ? Math.min(GREEN, Math.floor(best / 2)) : Math.floor(best / 2);
    for (var r = Math.max(aim, 2); r >= 2; r--) {
      var w = rankInfo.order[r - 1];
      if (r < best && guessed.indexOf(w) === -1) return w;
    }
    return -1;
  }

  // Saved progress, cleaned: guesses are known, unique word indexes.
  function cleanProgress(raw, model) {
    var out = { guesses: [], hints: [], gaveUp: false };
    if (!raw || typeof raw !== "object") return out;
    var take = function (list, into) {
      if (!Array.isArray(list)) return;
      list.forEach(function (w) {
        if (typeof w === "string" && has(model, w)) {
          var i = model.index[w];
          if (out.guesses.indexOf(i) === -1 && out.hints.indexOf(i) === -1) into.push(i);
        }
      });
    };
    take(raw.guesses, out.guesses);
    take(raw.hints, out.hints);
    out.gaveUp = raw.gaveUp === true;
    return out;
  }

  return {
    GREEN: GREEN,
    YELLOW: YELLOW,
    TOP: TOP,
    load: load,
    has: has,
    rankAll: rankAll,
    readGuess: readGuess,
    band: band,
    barSize: barSize,
    hintWord: hintWord,
    cleanProgress: cleanProgress
  };
});
