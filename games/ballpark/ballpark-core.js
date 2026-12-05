/*
 * Ballpark rules, with no page code, so they can be tested in Node:
 * loading questions, reading typed numbers, scoring, grade tiers, Easy's
 * range hint, and showing numbers.
 *
 * Each answer scores 0 to 100 on a log scale: what matters is how many
 * times too big or too small it is, not the raw difference. Each mode
 * has its own curve (Z in ballpark-config.js).
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var C = isNode ? require("./ballpark-config.js") : root.BALLPARK_CONFIG;
  var api = factory(C);
  if (isNode) module.exports = api;
  else root.BallparkCore = api;
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  var CATS = {};
  C.CATEGORIES.forEach(function (c) { CATS[c.id] = c.name; });

  function text(v) {
    return typeof v === "string" && v.trim().length > 0;
  }

  function positive(n) {
    return typeof n === "number" && isFinite(n) && n > 0;
  }

  function validQuestion(q) {
    return !!q && typeof q === "object" && text(q.id) && text(q.question) && positive(q.answer) && q.answer < C.LIMIT &&
      typeof q.unit === "string" && text(q.explain) && text(q.notes) &&
      CATS.hasOwnProperty(q.cat) && (q.diff === 1 || q.diff === 2 || q.diff === 3);
  }

  // { byId: { id: question }, all: [ids] }. Broken entries and repeated ids
  // are skipped.
  function load(data) {
    var bank = { byId: {}, all: [] };
    if (!Array.isArray(data)) return bank;
    data.forEach(function (q) {
      if (!validQuestion(q) || bank.byId[q.id]) return;
      bank.byId[q.id] = q;
      bank.all.push(q.id);
    });
    return bank;
  }

  // ---------- Reading a typed number ----------

  var WORDS = {
    k: 1e3, thousand: 1e3,
    m: 1e6, mn: 1e6, mil: 1e6, million: 1e6,
    b: 1e9, bn: 1e9, billion: 1e9,
    t: 1e12, tn: 1e12, trillion: 1e12,
    quadrillion: 1e15, quintillion: 1e18
  };

  // Accepts "1200", "1,200", "1 200", "1.5k", "2.3 million", "4e9".
  // Returns { value } or { error: "empty" | "invalid" | "zero" | "huge" }.
  function parseGuess(raw) {
    var s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
    if (!s) return { error: "empty" };
    if (s.length > 40) return { error: "invalid" };
    // Thousands separators: commas, spaces, underscores, apostrophes.
    s = s.replace(/(\d)[,\s_'](?=\d{3}(\D|$))/g, "$1");
    var m = /^(\d+(?:\.\d*)?|\.\d+)(?:e([+-]?\d{1,2}))?\s*([a-z]+)?$/.exec(s);
    if (!m) return { error: "invalid" };
    var value = parseFloat(m[1]);
    if (m[2]) value *= Math.pow(10, parseInt(m[2], 10));
    if (m[3]) {
      if (!WORDS.hasOwnProperty(m[3])) return { error: "invalid" };
      value *= WORDS[m[3]];
    }
    if (!isFinite(value)) return { error: "huge" };
    if (value <= 0) return { error: "zero" };
    if (value >= C.LIMIT) return { error: "huge" };
    return { value: value };
  }

  // ---------- Scoring ----------

  function off(guess, answer) {
    return Math.abs(Math.log(guess / answer) / Math.LN10);
  }

  // Points for one answer on a mode's curve (Z, default the original
  // game's). A blank answer (null) scores 0.
  function points(guess, answer, Z) {
    if (!positive(guess) || !positive(answer)) return 0;
    var z = positive(Z) ? Z : C.SCORE_Z;
    var e = off(guess, answer);
    if (e < C.EXACT) return C.POINTS;
    var p = Math.round(C.POINTS * Math.pow(Math.max(0, 1 - e / z), 2));
    return Math.min(C.POINTS - 1, p);
  }

  // The grade tier: { index, name, emoji }. Blank answers are in the last
  // tier, with their own emoji.
  function tier(guess, answer) {
    var last = C.TIERS.length - 1;
    if (!positive(guess) || !positive(answer)) return { index: last, name: "No answer", emoji: C.BLANK_EMOJI, blank: true };
    var ratio = Math.pow(10, off(guess, answer));
    for (var i = 0; i < C.TIERS.length; i++) {
      if (ratio <= C.TIERS[i].upTo) return { index: i, name: C.TIERS[i].name, emoji: C.TIERS[i].emoji };
    }
    return { index: last, name: C.TIERS[last].name, emoji: C.TIERS[last].emoji };
  }

  // "Spot on", "45% too high", "2.5 times too high", "12 times too low"
  function howFar(guess, answer) {
    if (!positive(guess)) return "No answer";
    if (off(guess, answer) < C.EXACT) return "Spot on";
    var high = guess > answer;
    var r = high ? guess / answer : answer / guess;
    if (r < 2) {
      var pct = Math.max(1, Math.round(high ? (guess / answer - 1) * 100 : (1 - guess / answer) * 100));
      return pct + "% too " + (high ? "high" : "low");
    }
    var shown = r < 10 ? (Math.round(r * 10) / 10).toFixed(1).replace(/\.0$/, "") : formatNumber(Math.round(r));
    return shown + " times too " + (high ? "high" : "low");
  }

  // Where a value sits on the reveal ruler, which runs from 1/100 of the
  // answer (0) to 100 times it (1). { at, clipped }
  function rulerSpot(value, answer) {
    var f = 0.5 + Math.log(value / answer) / Math.LN10 / 4;
    return { at: Math.max(0, Math.min(1, f)), clipped: f < 0 || f > 1 };
  }

  // ---------- Easy's range hint ----------

  // Seeded randomness (the same as js/core.js).
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function rng(seed) {
    var a = hash(String(seed)) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The round number with one significant figure at or below n (down) or
  // at or above it (up): 1,234 -> 1,000 or 2,000; 0.067 -> 0.06 or 0.07.
  function roundOne(n, up) {
    var p = Math.pow(10, Math.floor(Math.log(n) / Math.LN10));
    var d = n / p;
    // Guard against 2.9999999 from floating point.
    var lead = up ? Math.ceil(d - 1e-9) : Math.floor(d + 1e-9);
    return Number((Math.max(1, lead) * p).toPrecision(6));
  }

  /*
   * Easy's hint: { low, high, at }. The answer lies between two round
   * numbers about HINT_SPAN powers of ten apart; at is where it sits
   * (0 at low, 1 at high, on a log scale), seeded so a refresh shows the
   * same range, and never near the middle or the ends: within
   * [HINT_EDGE, HINT_MID] of either end. Rounding moves the spot, so a
   * few draws are tried, keeping the one farthest from the middle.
   * A whole-number answer of 4 or more never gets a range starting below
   * 1, so counts don't start at "0.03"; its top end is set from the spot
   * instead.
   */
  function hintRange(answer, seed) {
    var rand = rng("ballpark-hint:" + seed);
    var span = C.HINT_SPAN;
    var whole = Math.floor(answer) === answer && answer >= 4;
    var best = null;
    for (var tries = 0; tries < 12; tries++) {
      var f = C.HINT_EDGE + rand() * (C.HINT_MID - C.HINT_EDGE);
      if (rand() < 0.5) f = 1 - f;
      var low = roundOne(answer / Math.pow(10, span * f), false);
      var high = roundOne(answer * Math.pow(10, span * (1 - f)), true);
      // Counts start at 1: the top end moves instead, so the answer
      // still sits at the chosen spot.
      if (whole && low < 1) {
        low = 1;
        high = roundOne(Math.pow(answer, 1 / f), true);
      }
      var at = Math.log(answer / low) / Math.log(high / low);
      var r = { low: low, high: high, at: at };
      if (at >= C.HINT_EDGE - 0.02 && at <= 1 - C.HINT_EDGE + 0.02 && Math.abs(at - 0.5) >= 0.5 - C.HINT_MID - 0.02) return r;
      if (!best || Math.abs(at - 0.5) > Math.abs(best.at - 0.5)) best = r;
    }
    return best;
  }

  // Where a typed value sits on the hint bar (0 to 1, on a log scale).
  function hintSpot(value, hint) {
    var f = Math.log(value / hint.low) / Math.log(hint.high / hint.low);
    return { at: Math.max(0, Math.min(1, f)), clipped: f < 0 || f > 1 };
  }

  // ---------- Showing numbers ----------

  var NAMES = [[1e18, "quintillion"], [1e15, "quadrillion"], [1e12, "trillion"], [1e9, "billion"]];

  function plain(n, digits) {
    return n.toLocaleString("en-US", { maximumFractionDigits: digits });
  }

  // 828 -> "828", 0.44 -> "0.44", 8294400 -> "8,294,400",
  // 86000000000 -> "86 billion". Words start at ten billion, where long
  // rows of digits get hard to read.
  function formatNumber(n) {
    if (!positive(n)) return "0";
    for (var i = 0; i < NAMES.length && n >= 1e10; i++) {
      if (n >= NAMES[i][0]) {
        var v = n / NAMES[i][0];
        return plain(Number(v.toPrecision(3)), 2) + " " + NAMES[i][1];
      }
    }
    if (n >= 1) return plain(n, n < 100 ? 3 : 1);
    return plain(Number(n.toPrecision(3)), 6);
  }

  // ---------- Saves from before modes ----------

  // The ids of a list that exist in the bank, without repeats.
  function knownIds(list, bank) {
    if (!Array.isArray(list)) return [];
    var seen = {};
    return list.filter(function (id) {
      if (typeof id !== "string" || !bank.byId[id] || seen[id]) return false;
      seen[id] = true;
      return true;
    });
  }

  // A round of five as Ballpark saved it before modes:
  // { ids: [5 ids], guesses: [numbers] }, cleaned, or null.
  function cleanRound(raw, bank) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.ids) || raw.ids.length !== C.ROUNDS) return null;
    var ids = knownIds(raw.ids, bank);
    if (ids.length !== C.ROUNDS) return null;
    var guesses = [];
    if (Array.isArray(raw.guesses)) {
      for (var i = 0; i < raw.guesses.length && i < C.ROUNDS; i++) {
        if (!positive(raw.guesses[i]) || raw.guesses[i] >= C.LIMIT) break;
        guesses.push(raw.guesses[i]);
      }
    }
    return { ids: ids, guesses: guesses };
  }

  return {
    config: C,
    categoryName: function (id) { return CATS[id] || ""; },
    validQuestion: validQuestion,
    load: load,
    parseGuess: parseGuess,
    off: off,
    points: points,
    tier: tier,
    howFar: howFar,
    rulerSpot: rulerSpot,
    roundOne: roundOne,
    hintRange: hintRange,
    hintSpot: hintSpot,
    formatNumber: formatNumber,
    knownIds: knownIds,
    cleanRound: cleanRound
  };
});
