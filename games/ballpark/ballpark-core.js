/*
 * Ballpark rules, with no page code, so they can be tested in Node.
 *
 * A round is five questions with a number for an answer. Each guess
 * scores 0 to 100 on a log scale: what matters is how many times too big
 * or too small it is, not the raw difference.
 *
 * Saved round: { ids: [5 question ids], guesses: [numbers] }
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BallparkCore = api;
})(this, function () {
  "use strict";

  var ROUND = 5;
  var MAX_ROUND = ROUND * 100;
  // A guess this many times too big or small (in log10) scores 0. 1.3 is
  // about 20 times off.
  var ZERO_AT = 1.3;
  // Within about 1 percent counts as spot on.
  var EXACT = 0.004;
  // Guesses must be under a sextillion, so they can always be written in
  // words; the biggest answer is in the quintillions.
  var LIMIT = 1e21;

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

  function shuffle(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function text(v) {
    return typeof v === "string" && v.trim().length > 0;
  }

  function positive(n) {
    return typeof n === "number" && isFinite(n) && n > 0;
  }

  function validQuestion(q) {
    return !!q && typeof q === "object" && text(q.id) && text(q.question) && positive(q.answer) && typeof q.unit === "string" && text(q.explain) && text(q.notes);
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

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  // Daily rounds deal the whole bank in a shuffled order, five a day, so no
  // question comes back until every one has been used. Then a new shuffle
  // begins.
  function dailyIds(bank, day) {
    var perCycle = Math.floor(bank.all.length / ROUND);
    if (perCycle < 1) return bank.all.slice(0, ROUND);
    var cycle = Math.floor(day / perCycle);
    var order = shuffle(bank.all, mulberry32(hash("ballpark:" + cycle)));
    var start = mod(day, perCycle) * ROUND;
    return order.slice(start, start + ROUND);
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
    if (value >= LIMIT) return { error: "huge" };
    return { value: value };
  }

  // ---------- Scoring ----------

  function off(guess, answer) {
    return Math.abs(Math.log(guess / answer) / Math.LN10);
  }

  function points(guess, answer) {
    if (!positive(guess) || !positive(answer)) return 0;
    var e = off(guess, answer);
    if (e < EXACT) return 100;
    var p = Math.round(100 * Math.pow(Math.max(0, 1 - e / ZERO_AT), 2));
    return Math.min(99, p);
  }

  // "Spot on", "45% too high", "2.5 times too high", "12 times too low"
  function howFar(guess, answer) {
    if (off(guess, answer) < EXACT) return "Spot on";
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

  function total(round, bank) {
    var sum = 0;
    round.guesses.forEach(function (g, i) {
      var q = bank.byId[round.ids[i]];
      if (q) sum += points(g, q.answer);
    });
    return sum;
  }

  // Stats chart bands for a round's total out of 500.
  function bucket(sum) {
    return Math.max(0, Math.min(4, Math.floor(sum / 100)));
  }

  function emoji(p) {
    return p >= 80 ? "🟩" : p >= 50 ? "🟨" : p >= 20 ? "🟧" : "🟥";
  }

  function shareRow(round, bank) {
    return round.ids.map(function (id, i) {
      var q = bank.byId[id];
      return i < round.guesses.length && q ? emoji(points(round.guesses[i], q.answer)) : "⬜";
    }).join("");
  }

  function verdictTitle(sum) {
    return sum >= 450 ? "Uncanny!" : sum >= 350 ? "Sharp estimating" : sum >= 250 ? "In the ballpark" : sum >= 150 ? "Some close calls" : "Wild guesses";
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

  // ---------- Saving ----------

  function knownIds(list, bank) {
    if (!Array.isArray(list)) return [];
    var seen = {};
    return list.filter(function (id) {
      if (typeof id !== "string" || !bank.byId[id] || seen[id]) return false;
      seen[id] = true;
      return true;
    });
  }

  function cleanRound(raw, bank) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.ids) || raw.ids.length !== ROUND) return null;
    var ids = knownIds(raw.ids, bank);
    if (ids.length !== ROUND) return null;
    var guesses = [];
    if (Array.isArray(raw.guesses)) {
      for (var i = 0; i < raw.guesses.length && i < ROUND; i++) {
        if (!positive(raw.guesses[i]) || raw.guesses[i] >= LIMIT) break;
        guesses.push(raw.guesses[i]);
      }
    }
    return { ids: ids, guesses: guesses };
  }

  function sameIds(a, b) {
    return a.length === b.length && a.every(function (id, i) { return id === b[i]; });
  }

  function done(round) {
    return round.guesses.length >= round.ids.length;
  }

  // Practice deck, the same way Hearsay deals: every question once, then
  // a new shuffle.
  function cleanDeck(raw, bank, rand) {
    if (raw && typeof raw === "object" && Array.isArray(raw.order) && typeof raw.pos === "number") {
      var order = knownIds(raw.order, bank);
      if (order.length === bank.all.length && raw.order.length === order.length && raw.pos >= 0 && raw.pos <= order.length && Math.floor(raw.pos) === raw.pos) {
        return { order: order, pos: raw.pos };
      }
    }
    return { order: shuffle(bank.all, rand), pos: 0 };
  }

  function dealPractice(deck, bank, rand) {
    var ids = deck.order.slice(deck.pos, deck.pos + ROUND);
    var pos = deck.pos + ids.length;
    var order = deck.order;
    if (ids.length < ROUND) {
      var rest = shuffle(bank.all.filter(function (id) { return ids.indexOf(id) === -1; }), rand);
      order = ids.concat(rest);
      pos = ids.length;
      var more = order.slice(pos, pos + ROUND - ids.length);
      ids = ids.concat(more);
      pos += more.length;
    }
    return { ids: ids, deck: { order: order, pos: pos } };
  }

  return {
    ROUND: ROUND,
    MAX_ROUND: MAX_ROUND,
    hash: hash,
    mulberry32: mulberry32,
    load: load,
    dailyIds: dailyIds,
    parseGuess: parseGuess,
    points: points,
    howFar: howFar,
    rulerSpot: rulerSpot,
    total: total,
    bucket: bucket,
    emoji: emoji,
    shareRow: shareRow,
    verdictTitle: verdictTitle,
    formatNumber: formatNumber,
    cleanRound: cleanRound,
    sameIds: sameIds,
    done: done,
    cleanDeck: cleanDeck,
    dealPractice: dealPractice
  };
});
