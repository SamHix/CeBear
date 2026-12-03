/*
 * Sizewise rules, with no page code, so they can be tested in Node.
 *
 * A round is five things to size up. The guess is made on a log-scale
 * slider from 0.1 micrometers to 10 million kilometers, and each one
 * scores 0 to 200 by how many times too big or small it is.
 *
 * Saved round: { ids: [5 item ids], guesses: [meters] }
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SizewiseCore = api;
})(this, function () {
  "use strict";

  var ROUND = 5;
  var PER = 200;
  var MAX_ROUND = ROUND * PER;
  // The slider runs from 10^-7 m to 10^10 m in steps of a hundredth of a
  // power of ten, about 2.3 percent each.
  var LOG_MIN = -7;
  var LOG_MAX = 10;
  var STEPS_PER_TEN = 100;
  var STEPS = (LOG_MAX - LOG_MIN) * STEPS_PER_TEN;
  var MIN = Math.pow(10, LOG_MIN);
  var MAX = Math.pow(10, LOG_MAX);
  // A guess this far off (in powers of ten) scores 0: about 30 times.
  var ZERO_AT = 1.5;
  // Within about 5 percent scores full marks.
  var EXACT = 0.02;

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

  function inRange(n) {
    return typeof n === "number" && isFinite(n) && n >= MIN && n <= MAX;
  }

  function log10(n) {
    return Math.log(n) / Math.LN10;
  }

  function validItem(q) {
    return !!q && typeof q === "object" && text(q.id) && text(q.question) && text(q.label) && inRange(q.meters) && text(q.explain) && text(q.notes);
  }

  // { byId: { id: item }, all: [ids], references: [{ name, meters }] }.
  // Broken entries and repeated ids are skipped; references are sorted
  // from small to large.
  function load(data) {
    var bank = { byId: {}, all: [], references: [] };
    if (!data || typeof data !== "object") return bank;
    if (Array.isArray(data.items)) {
      data.items.forEach(function (q) {
        if (!validItem(q) || bank.byId[q.id]) return;
        bank.byId[q.id] = q;
        bank.all.push(q.id);
      });
    }
    if (Array.isArray(data.references)) {
      bank.references = data.references.filter(function (r) {
        return r && typeof r === "object" && text(r.name) && inRange(r.meters);
      }).sort(function (a, b) { return a.meters - b.meters; });
    }
    return bank;
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  // Daily rounds deal the whole list in a shuffled order, five a day, so
  // nothing comes back until every item has been used.
  function dailyIds(bank, day) {
    var perCycle = Math.floor(bank.all.length / ROUND);
    if (perCycle < 1) return bank.all.slice(0, ROUND);
    var cycle = Math.floor(day / perCycle);
    var order = shuffle(bank.all, mulberry32(hash("sizewise:" + cycle)));
    var start = mod(day, perCycle) * ROUND;
    return order.slice(start, start + ROUND);
  }

  // ---------- The slider ----------

  // Slider step (0 to STEPS) to meters, rounded to 4 significant figures.
  function stepToMeters(step) {
    var s = Math.max(0, Math.min(STEPS, Math.round(step)));
    return Number(Math.pow(10, LOG_MIN + s / STEPS_PER_TEN).toPrecision(4));
  }

  function metersToStep(m) {
    if (!(m > 0)) return 0;
    return Math.max(0, Math.min(STEPS, Math.round((log10(m) - LOG_MIN) * STEPS_PER_TEN)));
  }

  // Where 1 micrometer, 1 millimeter, and so on sit along the slider, as
  // fractions from 0 to 1.
  function tickSpot(m) {
    return (log10(m) - LOG_MIN) / (LOG_MAX - LOG_MIN);
  }

  // ---------- Scoring ----------

  function off(guess, answer) {
    return Math.abs(log10(guess / answer));
  }

  function points(guess, answer) {
    if (!inRange(guess) || !(answer > 0)) return 0;
    var e = off(guess, answer);
    if (e < EXACT) return PER;
    var p = Math.round(PER * Math.pow(Math.max(0, 1 - e / ZERO_AT), 2));
    return Math.min(PER - 1, p);
  }

  // "Spot on", "45% too small", "2.5 times too big", "40 times too big"
  function howFar(guess, answer) {
    if (off(guess, answer) < EXACT) return "Spot on";
    var big = guess > answer;
    var r = big ? guess / answer : answer / guess;
    if (r < 2) {
      var pct = Math.max(1, Math.round(big ? (r - 1) * 100 : (1 - guess / answer) * 100));
      return pct + "% too " + (big ? "big" : "small");
    }
    return times(r) + " times too " + (big ? "big" : "small");
  }

  function times(r) {
    if (r < 10) return String(Math.round(r * 10) / 10);
    return group(Number(r.toPrecision(2)));
  }

  function total(round, bank) {
    var sum = 0;
    round.guesses.forEach(function (g, i) {
      var q = bank.byId[round.ids[i]];
      if (q) sum += points(g, q.meters);
    });
    return sum;
  }

  // Stats chart bands for a round's total out of 1,000.
  function bucket(sum) {
    return Math.max(0, Math.min(4, Math.floor(sum / 200)));
  }

  function emoji(p) {
    return p >= 160 ? "🟩" : p >= 100 ? "🟨" : p >= 40 ? "🟧" : "🟥";
  }

  function shareRow(round, bank) {
    return round.ids.map(function (id, i) {
      var q = bank.byId[id];
      return i < round.guesses.length && q ? emoji(points(round.guesses[i], q.meters)) : "⬜";
    }).join("");
  }

  function verdictTitle(sum) {
    return sum >= 900 ? "Uncanny!" : sum >= 700 ? "A sharp eye for size" : sum >= 500 ? "A good sense of scale" : sum >= 300 ? "Some close calls" : "Lost in scale";
  }

  // ---------- Showing lengths ----------

  function group(n) {
    return n.toLocaleString("en-US", { maximumFractionDigits: 3 });
  }

  function sig(n, digits) {
    return Number(n.toPrecision(digits));
  }

  // 0.0505 -> "5.05 cm", 381 -> "381 m", 384400000 -> "384,400 km",
  // 1392700000 -> "1.39 million km". Guesses show 3 significant figures;
  // answers can show 4.
  function formatLength(m, digits) {
    var d = digits || 3;
    if (!(m > 0)) return "0 m";
    if (m >= 1e9) return group(sig(m / 1e9, d)) + " million km";
    if (m >= 1000) return group(m >= 1e6 ? Math.round(m / 1000) : sig(m / 1000, d)) + " km";
    if (m >= 1) return group(sig(m, d)) + " m";
    if (m >= 0.01) return group(sig(m * 100, d)) + " cm";
    if (m >= 0.001) return group(sig(m * 1000, d)) + " mm";
    if (m >= 1e-6) return group(sig(m * 1e6, d)) + " µm";
    return group(sig(m * 1e9, d)) + " nm";
  }

  // The same length in US units, or "" when it's too small for them.
  function formatImperial(m) {
    if (!(m >= 0.001)) return "";
    function show(v, unit) {
      return group(v < 10 ? Math.round(v * 10) / 10 : sig(v, 3)) + " " + unit;
    }
    if (m < 0.3048) return show(m / 0.0254, "in");
    if (m < 1609.344) return show(m / 0.3048, "ft");
    var mi = m / 1609.344;
    if (mi >= 1e6) return group(sig(mi / 1e6, 3)) + " million mi";
    return show(mi, "mi");
  }

  // Spoken form for screen readers: "12 meters", "5.05 centimeters".
  var SPOKEN = { nm: "nanometers", "µm": "micrometers", mm: "millimeters", cm: "centimeters", m: "meters", km: "kilometers" };

  function spokenLength(m, digits) {
    return formatLength(m, digits).replace(/ (nm|µm|mm|cm|m|km)$/, function (all, unit) {
      return " " + SPOKEN[unit];
    });
  }

  // The everyday thing to compare a length with: the largest reference no
  // bigger than it (allowing 10 percent), or the smallest one for tiny
  // lengths. A reference the same size as the answer is left out, so it
  // can't give the answer away.
  function compareTo(m, bank, answer) {
    var refs = bank.references.filter(function (r) {
      return !(answer > 0) || off(r.meters, answer) >= 0.01;
    });
    if (!refs.length || !(m > 0)) return "";
    var pick = refs[0];
    for (var i = 0; i < refs.length; i++) {
      if (refs[i].meters <= m * 1.1) pick = refs[i];
    }
    var r = m / pick.meters;
    if (r >= 0.9 && r < 1.15) return "About the same as " + pick.name;
    if (r < 1) return "About " + sig(r, 1) + " times " + pick.name;
    return "About " + times(r) + " times " + pick.name;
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
        if (!inRange(raw.guesses[i])) break;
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

  // Practice deck: every item once in a shuffled order, then a new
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
    PER: PER,
    MAX_ROUND: MAX_ROUND,
    MIN: MIN,
    MAX: MAX,
    STEPS: STEPS,
    STEPS_PER_TEN: STEPS_PER_TEN,
    hash: hash,
    mulberry32: mulberry32,
    load: load,
    dailyIds: dailyIds,
    stepToMeters: stepToMeters,
    metersToStep: metersToStep,
    tickSpot: tickSpot,
    points: points,
    howFar: howFar,
    total: total,
    bucket: bucket,
    emoji: emoji,
    shareRow: shareRow,
    verdictTitle: verdictTitle,
    formatLength: formatLength,
    formatImperial: formatImperial,
    spokenLength: spokenLength,
    compareTo: compareTo,
    cleanRound: cleanRound,
    sameIds: sameIds,
    done: done,
    cleanDeck: cleanDeck,
    dealPractice: dealPractice
  };
});
