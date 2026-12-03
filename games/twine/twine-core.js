/*
 * Twine rules, with no page code, so they can be tested in Node.
 *
 * A 4 by 4 board of letters. A word is a path through touching tiles
 * (across, up and down, or diagonally) that uses each tile at most once.
 * Words need at least 3 letters and must be in the word list. The words
 * come from SCOWL (see data/WORDS-LICENSE.txt): the common list counts
 * toward a board's total and its missed words, and the extra list is also
 * accepted, so a rarer real word still scores.
 *
 * Boards are made from a seed. A board is kept only if it holds at least
 * MIN_WORDS common words and one of 6 letters or more; otherwise the next
 * attempt for that seed is tried.
 *
 * Shuffling turns or flips the board. Every tile keeps the same
 * neighbors, so the same words are still there.
 *
 * Saved round: { seed, found: [words], usedMs, shuffles, done }
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TwineCore = api;
})(this, function () {
  "use strict";

  var SIZE = 4;
  var CELLS = SIZE * SIZE;
  var MIN_LEN = 3;
  var MIN_WORDS = 40;
  var MIN_LONGEST = 6;
  var ROUND_MS = 120000;
  var SHUFFLES = 3;
  var MAX_ATTEMPTS = 400;

  // How often each letter is drawn, roughly in line with how often it
  // turns up in English text. Q is left out: alone, it makes almost no
  // words.
  var WEIGHTS = {
    e: 120, t: 90, a: 85, o: 75, i: 75, n: 70, s: 70, r: 65, h: 45, l: 45,
    d: 40, c: 35, u: 32, m: 30, p: 25, f: 22, g: 22, y: 20, w: 20, b: 18,
    v: 12, k: 10, x: 3, j: 3, z: 3
  };
  var VOWELS = "aeiou";
  var RARE = "jkvwxyz";

  // Same seeded helpers as js/core.js, kept here so this file stands alone.
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- The board ----------

  // Tiles touch across, up and down, and diagonally.
  var NEIGHBORS = [];
  (function () {
    for (var i = 0; i < CELLS; i++) {
      var r = Math.floor(i / SIZE);
      var c = i % SIZE;
      var list = [];
      for (var dr = -1; dr <= 1; dr++) {
        for (var dc = -1; dc <= 1; dc++) {
          var rr = r + dr;
          var cc = c + dc;
          if ((dr || dc) && rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE) list.push(rr * SIZE + cc);
        }
      }
      NEIGHBORS.push(list);
    }
  })();

  function touching(a, b) {
    return NEIGHBORS[a].indexOf(b) !== -1;
  }

  // The eight ways to turn or flip the square. Way 0 leaves it alone.
  // spot(way, i) is where tile i is shown after turning.
  function spot(way, i) {
    var r = Math.floor(i / SIZE);
    var c = i % SIZE;
    var n = SIZE - 1;
    var rc = [
      [r, c], [c, n - r], [n - r, n - c], [n - c, r],
      [r, n - c], [n - r, c], [c, r], [n - c, n - r]
    ][way];
    return rc[0] * SIZE + rc[1];
  }

  // Which way the board faces after a number of shuffles: a different turn
  // or flip each time, in an order picked from the board's seed.
  function wayAfter(seed, shuffles) {
    if (!shuffles) return 0;
    var ways = [1, 2, 3, 4, 5, 6, 7];
    var rand = mulberry32(hash("twine:turn:" + seed));
    for (var i = ways.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = ways[i];
      ways[i] = ways[j];
      ways[j] = t;
    }
    return ways[(shuffles - 1) % ways.length];
  }

  function drawLetter(rand, total) {
    var x = rand() * total;
    for (var k in WEIGHTS) {
      x -= WEIGHTS[k];
      if (x < 0) return k;
    }
    return "e";
  }

  // Sixteen letters with a fair mix: four to seven vowels, no letter more
  // than three times, and at most two hard letters (j, k, v, w, x, y, z).
  function drawLetters(rand) {
    var total = 0;
    for (var k in WEIGHTS) total += WEIGHTS[k];
    for (;;) {
      var letters = [];
      for (var i = 0; i < CELLS; i++) letters.push(drawLetter(rand, total));
      if (fair(letters)) return letters;
    }
  }

  function fair(letters) {
    var counts = {};
    var vowels = 0;
    var rare = 0;
    for (var i = 0; i < letters.length; i++) {
      var ch = letters[i];
      counts[ch] = (counts[ch] || 0) + 1;
      if (counts[ch] > 3) return false;
      if (VOWELS.indexOf(ch) !== -1) vowels++;
      if (RARE.indexOf(ch) !== -1) rare++;
    }
    return vowels >= 4 && vowels <= 7 && rare <= 2;
  }

  // ---------- Words ----------

  function letterMask(word) {
    var m = 0;
    for (var i = 0; i < word.length; i++) m |= 1 << (word.charCodeAt(i) - 97);
    return m;
  }

  // The word lists, ready for quick lookups. Words with anything but the
  // letters a to z, or outside 3 to 16 letters, are skipped.
  function buildDict(common, extra) {
    var dict = { words: [], masks: [], common: Object.create(null), known: Object.create(null) };
    function add(list, isCommon) {
      (Array.isArray(list) ? list : []).forEach(function (w) {
        if (typeof w !== "string" || w.length < MIN_LEN || w.length > CELLS || !/^[a-z]+$/.test(w) || dict.known[w]) return;
        dict.known[w] = true;
        if (isCommon) dict.common[w] = true;
        dict.words.push(w);
        dict.masks.push(letterMask(w));
      });
    }
    add(common, true);
    add(extra, false);
    return dict;
  }

  // A path of tile numbers that spells the word, or null. Each tile is
  // used once at most.
  function findPath(letters, word) {
    if (typeof word !== "string" || !word.length || word.length > CELLS) return null;
    var used = [];
    var path = [];
    function step(i, k) {
      if (used[i] || letters[i] !== word[k]) return false;
      used[i] = true;
      path.push(i);
      if (k === word.length - 1) return true;
      var near = NEIGHBORS[i];
      for (var n = 0; n < near.length; n++) if (step(near[n], k + 1)) return true;
      used[i] = false;
      path.pop();
      return false;
    }
    for (var i = 0; i < CELLS; i++) if (step(i, 0)) return path.slice();
    return null;
  }

  // Every word on the board, longest first, then A to Z:
  // { common: [...], extra: [...] }.
  function solve(letters, dict) {
    var have = 0;
    var counts = {};
    letters.forEach(function (ch) {
      have |= 1 << (ch.charCodeAt(0) - 97);
      counts[ch] = (counts[ch] || 0) + 1;
    });
    var out = { common: [], extra: [] };
    for (var i = 0; i < dict.words.length; i++) {
      if (dict.masks[i] & ~have) continue;
      var w = dict.words[i];
      if (!enoughLetters(w, counts)) continue;
      if (!findPath(letters, w)) continue;
      (dict.common[w] ? out.common : out.extra).push(w);
    }
    out.common.sort(byLength);
    out.extra.sort(byLength);
    return out;
  }

  function enoughLetters(word, counts) {
    var need = {};
    for (var i = 0; i < word.length; i++) {
      var ch = word[i];
      need[ch] = (need[ch] || 0) + 1;
      if (need[ch] > (counts[ch] || 0)) return false;
    }
    return true;
  }

  function byLength(a, b) {
    return b.length - a.length || (a < b ? -1 : a > b ? 1 : 0);
  }

  // The board for a seed: { seed, letters, words: {common, extra},
  // attempt }. The same seed always gives the same board.
  function makeBoard(seed, dict) {
    var key = String(seed);
    var best = null;
    for (var attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      var letters = drawLetters(mulberry32(hash("twine:" + key + ":" + attempt)));
      var words = solve(letters, dict);
      var board = { seed: key, letters: letters, words: words, attempt: attempt };
      if (good(board)) return board;
      if (!best || words.common.length > best.words.common.length) best = board;
    }
    return best;
  }

  function good(board) {
    var c = board.words.common;
    return c.length >= MIN_WORDS && c.length > 0 && c[0].length >= MIN_LONGEST;
  }

  function dailySeed(day) {
    return "day:" + day;
  }

  // ---------- Checking a word ----------

  // { ok: true, word, points } or { ok: false, reason } where reason is
  // "short", "board", "unknown", or "found".
  function check(raw, board, dict, found) {
    var word = String(raw || "").toLowerCase();
    if (word.length < MIN_LEN) return { ok: false, reason: "short", word: word };
    if (!/^[a-z]+$/.test(word) || !findPath(board.letters, word)) return { ok: false, reason: "board", word: word };
    if (!dict.known[word]) return { ok: false, reason: "unknown", word: word };
    if (found.indexOf(word) !== -1) return { ok: false, reason: "found", word: word };
    return { ok: true, word: word, points: points(word) };
  }

  // Longer words are worth much more.
  function points(word) {
    var n = word.length;
    if (n < MIN_LEN) return 0;
    if (n === 3) return 1;
    if (n === 4) return 2;
    if (n === 5) return 4;
    if (n === 6) return 6;
    if (n === 7) return 9;
    return 12 + 3 * (n - 8);
  }

  function score(found) {
    return found.reduce(function (sum, w) { return sum + points(w); }, 0);
  }

  // ---------- Saving ----------

  function cleanRound(raw, board, dict) {
    if (!raw || typeof raw !== "object") return null;
    var found = [];
    (Array.isArray(raw.found) ? raw.found : []).forEach(function (w) {
      if (typeof w === "string" && check(w, board, dict, found).ok) found.push(w.toLowerCase());
    });
    var used = typeof raw.usedMs === "number" && isFinite(raw.usedMs) ? Math.max(0, Math.min(ROUND_MS, raw.usedMs)) : 0;
    var shuffles = typeof raw.shuffles === "number" && raw.shuffles >= 0 && raw.shuffles <= SHUFFLES && Math.floor(raw.shuffles) === raw.shuffles ? raw.shuffles : 0;
    return { seed: board.seed, found: found, usedMs: used, shuffles: shuffles, done: raw.done === true || used >= ROUND_MS };
  }

  function freshRound(board) {
    return { seed: board.seed, found: [], usedMs: 0, shuffles: 0, done: false };
  }

  // ---------- Results ----------

  function bucket(sum) {
    return sum < 15 ? 0 : sum < 30 ? 1 : sum < 50 ? 2 : sum < 80 ? 3 : 4;
  }

  function verdictTitle(sum) {
    return sum >= 80 ? "Word weaver!" : sum >= 50 ? "Nimble fingers" : sum >= 30 ? "Nicely threaded" : sum >= 15 ? "Getting the knack" : "A loose thread";
  }

  // One square per word found, colored by length, so a share shows how a
  // round went without giving any words away.
  function lengthSquare(word) {
    var n = word.length;
    return n <= 3 ? "🟨" : n === 4 ? "🟧" : n === 5 ? "🟩" : n === 6 ? "🟦" : "🟪";
  }

  function shareRow(found) {
    // Longest first, so a long list drops its shortest words.
    var sorted = found.slice().sort(byLength);
    var shown = sorted.slice(0, 20).map(lengthSquare).join("");
    return sorted.length > 20 ? shown + " +" + (sorted.length - 20) : shown;
  }

  function longest(found) {
    return found.reduce(function (best, w) { return w.length > best.length ? w : best; }, "");
  }

  function formatTime(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
  }

  return {
    SIZE: SIZE,
    CELLS: CELLS,
    MIN_LEN: MIN_LEN,
    MIN_WORDS: MIN_WORDS,
    MIN_LONGEST: MIN_LONGEST,
    ROUND_MS: ROUND_MS,
    SHUFFLES: SHUFFLES,
    WEIGHTS: WEIGHTS,
    hash: hash,
    mulberry32: mulberry32,
    touching: touching,
    neighbors: function (i) { return NEIGHBORS[i].slice(); },
    spot: spot,
    wayAfter: wayAfter,
    fair: fair,
    drawLetters: drawLetters,
    buildDict: buildDict,
    findPath: findPath,
    solve: solve,
    makeBoard: makeBoard,
    good: good,
    dailySeed: dailySeed,
    check: check,
    points: points,
    score: score,
    cleanRound: cleanRound,
    freshRound: freshRound,
    bucket: bucket,
    verdictTitle: verdictTitle,
    shareRow: shareRow,
    longest: longest,
    formatTime: formatTime
  };
});
