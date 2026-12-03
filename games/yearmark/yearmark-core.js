/*
 * Yearmark rules, with no page code, so they can be tested in Node.
 *
 * A round is five events. For each one the player picks a year, by
 * slider or by typing, and scores 0 to 100: 100 for the exact year,
 * sliding gently down to 0 at 60 or more years off.
 *
 * Saved round: { ids: [5 event ids], guesses: [years] }
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.YearmarkCore = api;
})(this, function () {
  "use strict";

  var ROUND = 5;
  var MAX_ROUND = ROUND * 100;
  var FIRST = 1000;
  var LAST = 2030;
  // A guess this many years off, or more, scores 0.
  var ZERO_AT = 60;
  // The curve: 1 year off scores 98, 5 off 88, 10 off 76, 25 off 45.
  var CURVE = 1.5;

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

  function validYear(n) {
    return typeof n === "number" && Math.floor(n) === n && n >= FIRST && n <= LAST;
  }

  function validEvent(e) {
    return !!e && typeof e === "object" && text(e.id) && text(e.text) && validYear(e.year) && text(e.explain) && text(e.notes);
  }

  // { byId: { id: event }, all: [ids] }. Broken entries and repeated ids
  // are skipped.
  function load(data) {
    var bank = { byId: {}, all: [] };
    if (!Array.isArray(data)) return bank;
    data.forEach(function (e) {
      if (!validEvent(e) || bank.byId[e.id]) return;
      bank.byId[e.id] = e;
      bank.all.push(e.id);
    });
    return bank;
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  // Daily rounds deal the whole list in a shuffled order, five a day, so
  // no event comes back until every one has been used.
  function dailyIds(bank, day) {
    var perCycle = Math.floor(bank.all.length / ROUND);
    if (perCycle < 1) return bank.all.slice(0, ROUND);
    var cycle = Math.floor(day / perCycle);
    var order = shuffle(bank.all, mulberry32(hash("yearmark:" + cycle)));
    var start = mod(day, perCycle) * ROUND;
    return order.slice(start, start + ROUND);
  }

  // ---------- Reading a typed year ----------

  // Accepts "1969", " 1969 ", "1,969" is refused. Returns { value } or
  // { error: "empty" | "invalid" | "range" }.
  function parseYear(raw) {
    var s = typeof raw === "string" ? raw.trim() : "";
    if (!s) return { error: "empty" };
    if (!/^\d{1,4}$/.test(s)) return { error: "invalid" };
    var n = parseInt(s, 10);
    if (n < FIRST || n > LAST) return { error: "range" };
    return { value: n };
  }

  function clampYear(n) {
    return Math.max(FIRST, Math.min(LAST, Math.round(n)));
  }

  // ---------- Scoring ----------

  function points(guess, answer) {
    if (!validYear(guess) || !validYear(answer)) return 0;
    var d = Math.abs(guess - answer);
    if (d === 0) return 100;
    return Math.min(99, Math.round(100 * Math.pow(Math.max(0, 1 - d / ZERO_AT), CURVE)));
  }

  // "Exactly right", "1 year early", "12 years late"
  function howFar(guess, answer) {
    var d = guess - answer;
    if (d === 0) return "Exactly right";
    var n = Math.abs(d);
    return n + (n === 1 ? " year " : " years ") + (d < 0 ? "early" : "late");
  }

  function total(round, bank) {
    var sum = 0;
    round.guesses.forEach(function (g, i) {
      var e = bank.byId[round.ids[i]];
      if (e) sum += points(g, e.year);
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
      var e = bank.byId[id];
      return i < round.guesses.length && e ? emoji(points(round.guesses[i], e.year)) : "⬜";
    }).join("");
  }

  function verdictTitle(sum) {
    return sum >= 450 ? "Time traveler!" : sum >= 350 ? "A sharp sense of history" : sum >= 250 ? "In the right era" : sum >= 150 ? "Some close calls" : "Lost in time";
  }

  // ---------- The timeline strip ----------

  var STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250];

  // A zoomed window of years that holds the guess and the answer with room
  // either side, and the years to label along it. { from, to, ticks }
  function timeline(guess, answer) {
    var lo = Math.min(guess, answer);
    var hi = Math.max(guess, answer);
    var span = Math.max(20, Math.ceil((hi - lo) * 1.5));
    var mid = (lo + hi) / 2;
    var from = Math.floor(mid - span / 2);
    var to = from + span;
    var step = STEPS[STEPS.length - 1];
    for (var i = 0; i < STEPS.length; i++) {
      if (span / STEPS[i] <= 5) { step = STEPS[i]; break; }
    }
    var ticks = [];
    for (var t = Math.ceil(from / step) * step; t <= to; t += step) ticks.push(t);
    return { from: from, to: to, ticks: ticks };
  }

  // Where a year sits in a window, from 0 to 1.
  function spot(year, win) {
    return (year - win.from) / (win.to - win.from);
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
        if (!validYear(raw.guesses[i])) break;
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

  // Practice deck: every event once in a shuffled order, then a new
  // shuffle, so nothing repeats until the list runs out.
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
    FIRST: FIRST,
    LAST: LAST,
    ZERO_AT: ZERO_AT,
    hash: hash,
    mulberry32: mulberry32,
    load: load,
    dailyIds: dailyIds,
    parseYear: parseYear,
    clampYear: clampYear,
    points: points,
    howFar: howFar,
    total: total,
    bucket: bucket,
    emoji: emoji,
    shareRow: shareRow,
    verdictTitle: verdictTitle,
    timeline: timeline,
    spot: spot,
    cleanRound: cleanRound,
    sameIds: sameIds,
    done: done,
    cleanDeck: cleanDeck,
    dealPractice: dealPractice
  };
});
