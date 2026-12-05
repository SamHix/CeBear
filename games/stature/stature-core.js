/*
 * Stature rules, with no page code, so they run in Node too (tests and
 * scripts): checking the objects, scoring, grade tiers, showing sizes in
 * metric and imperial, and where a round starts.
 *
 * Saved runs and the Daily pick are further down (see "Runs").
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var C = isNode ? require("./stature-config.js") : root.STATURE_CONFIG;
  var api = factory(C);
  if (isNode) module.exports = api;
  else root.StatureCore = api;
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  var LN10 = Math.LN10;

  function num(v) {
    return typeof v === "number" && isFinite(v);
  }

  function text(v) {
    return typeof v === "string" && v.trim().length > 0;
  }

  function log10(x) {
    return Math.log(x) / LN10;
  }

  // ==========================================================================
  // Objects
  // ==========================================================================

  var CAT_IDS = C.CATEGORIES.map(function (c) { return c.id; });

  /*
   * Problems with one object, as a list of short sentences (empty when it's
   * fine). shapes: a StatureDraw library, or null to skip the shape check.
   */
  function checkObject(o, shapes) {
    var p = [];
    if (!o || typeof o !== "object") return ["not an object"];
    if (!text(o.id) || !/^st-\d{3}$/.test(o.id)) p.push("id must look like st-001");
    if (!text(o.name) || o.name.length > 40) p.push("name missing or over 40 characters");
    if (CAT_IDS.indexOf(o.category) === -1) p.push("unknown category " + o.category);
    if (C.MEASURES.indexOf(o.measure) === -1) p.push("unknown measure " + o.measure);
    if (!num(o.meters) || o.meters <= 0) p.push("meters must be a positive number");
    else if (log10(o.meters) < C.LOG_MIN + 1 || log10(o.meters) > C.LOG_MAX - 1) p.push("meters outside the playable range");
    if ([1, 2, 3].indexOf(o.difficulty) === -1) p.push("difficulty must be 1, 2, or 3");
    if (!text(o.shape)) p.push("no shape");
    else if (shapes && !shapes.get(o.shape)) p.push("unknown shape " + o.shape);
    if (!text(o.measureNote) || o.measureNote.length > 90) p.push("measureNote missing or over 90 characters");
    if (!text(o.fact) || o.fact.length > 170) p.push("fact missing or over 170 characters");
    else if (!/[.!?]$/.test(o.fact.trim())) p.push("fact should be a full sentence");
    if (!text(o.source)) p.push("no source");
    return p;
  }

  /*
   * { byId, all: [ids], list: [objects] }. Broken entries and repeated ids
   * or names are skipped (the validator reports them).
   */
  function load(objects, shapes) {
    var bank = { byId: {}, all: [], list: [] };
    if (!Array.isArray(objects)) return bank;
    var names = {};
    objects.forEach(function (o) {
      if (checkObject(o, shapes).length || bank.byId[o.id] || names[o.name.toLowerCase()]) return;
      bank.byId[o.id] = o;
      names[o.name.toLowerCase()] = true;
      bank.all.push(o.id);
      bank.list.push(o);
    });
    return bank;
  }

  function bandOf(m) {
    for (var i = 0; i < C.BANDS.length; i++) if (m < C.BANDS[i].below) return C.BANDS[i].id;
    return C.BANDS[C.BANDS.length - 1].id;
  }

  // Height is measured up the drawing; length, width and diameter across.
  function axisOf(measure) {
    return measure === "height" ? "h" : "w";
  }

  // ==========================================================================
  // Scoring
  // ==========================================================================

  // How many powers of ten apart two sizes are (0 when equal). Anything
  // that isn't a positive finite size is as far off as can be.
  function errorOf(guess, truth) {
    if (typeof guess !== "number" || typeof truth !== "number") return Infinity;
    if (!(guess > 0) || !(truth > 0) || !isFinite(guess) || !isFinite(truth)) return Infinity;
    return Math.abs(log10(guess / truth));
  }

  function scoreCfg(mode) {
    var s = (mode && mode.score) || {};
    return {
      Z: num(s.Z) && s.Z > 0 ? s.Z : C.SCORE.Z,
      p: num(s.p) && s.p > 0 ? s.p : C.SCORE.p,
      q: num(s.q) && s.q > 0 ? s.q : C.SCORE.q
    };
  }

  // Points out of C.MAX for one guess (see the formula in stature-config.js).
  function points(guess, truth, cfg) {
    var c = cfg || C.SCORE;
    var e = errorOf(guess, truth);
    if (!isFinite(e)) return 0;
    var x = Math.min(1, e / c.Z);
    return Math.round(C.MAX * Math.pow(1 - Math.pow(x, c.p), c.q));
  }

  // How many times off, never below 1.
  function ratio(guess, truth) {
    if (!isFinite(errorOf(guess, truth))) return Infinity;
    var r = guess > truth ? guess / truth : truth / guess;
    return isFinite(r) ? r : Infinity;
  }

  function tier(guess, truth) {
    var r = ratio(guess, truth);
    for (var i = 0; i < C.TIERS.length; i++) {
      if (r <= C.TIERS[i].upTo * (1 + 1e-12)) return { index: i, name: C.TIERS[i].name, emoji: C.TIERS[i].emoji };
    }
    var last = C.TIERS.length - 1;
    return { index: last, name: C.TIERS[last].name, emoji: C.TIERS[last].emoji };
  }

  // "Spot on", "12% too big", "3.2 times too small", "1,400 times too big"
  function howFar(guess, truth) {
    var r = ratio(guess, truth);
    if (!isFinite(r)) return "No guess";
    if (r < 1.005) return "Spot on";
    var big = guess > truth;
    var word = big ? "big" : "small";
    if (r < 2) {
      var pct = big ? (r - 1) * 100 : (1 - 1 / r) * 100;
      return Math.max(1, Math.round(pct)) + "% too " + word;
    }
    return timesText(r) + " times too " + word;
  }

  /*
   * The guess compared with the person, in words and with no digits, for
   * the size slider's aria-valuetext during play: "A little taller than the
   * person", "Hundreds of times taller than the person". It's about as
   * precise as a glance at the picture (an order of magnitude once the
   * person is small), so a screen reader gets no exact figure to convert
   * into meters. ratio is guess / person height; axis "h" or "w".
   */
  var ORDER_WORDS = ["dozens", "hundreds", "thousands", "tens of thousands", "hundreds of thousands"];
  var BIG_WORDS = ["millions", "billions", "trillions", "quadrillions", "quintillions", "sextillions", "septillions", "octillions", "nonillions"];

  function orderWords(d) {
    if (d <= ORDER_WORDS.length) return ORDER_WORDS[Math.max(1, d) - 1];
    var k = Math.floor((d - 6) / 3), m = (d - 6) % 3;
    var w = BIG_WORDS[Math.min(k, BIG_WORDS.length - 1)];
    return m === 0 ? w : (m === 1 ? "tens of " : "hundreds of ") + w;
  }

  function relationText(ratio, axis) {
    var tall = axis === "h";
    if (!(ratio > 0) || !isFinite(ratio)) return tall ? "Height not set" : "Length not set";
    if (ratio >= 1 / 1.07 && ratio <= 1.07) return tall ? "About as tall as the person" : "About as long as the person is tall";
    var ref = tall ? " than the person" : " than the person is tall";
    var cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
    if (ratio > 1) {
      var more = tall ? "taller" : "longer";
      if (ratio <= 1.5) return "A little " + more + ref;
      if (ratio <= 3) return "A few times " + more + ref;
      if (ratio < 10) return "Several times " + more + ref;
      return cap(orderWords(Math.floor(log10(ratio) + 1e-9))) + " of times " + more + ref;
    }
    var q = 1 / ratio;
    if (q <= 1.5) return "A little under the person's height";
    if (q <= 3) return "Well under the person's height";
    if (q < 10) return "A small fraction of the person's height";
    return cap(orderWords(Math.floor(log10(q) + 1e-9))) + " of times smaller than the person";
  }

  // 3.2, 45, 1,400, 2.4 million; past a quadrillion, a power of ten.
  var SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  function timesText(r) {
    if (r < 10) return String(Math.round(r * 10) / 10);
    if (r < 1e6) return withCommas(Number(r.toPrecision(2)));
    if (r < 1e16) return bigWords(Number(r.toPrecision(2)));
    var p = Math.round(log10(r));
    return "10" + String(p).split("").map(function (ch) { return SUPER[+ch]; }).join("");
  }

  // Points for a round: the weight for its place in a Daily run, and for
  // Expert, the blind first guess's share.
  function roundPoints(round, truth, mode, weight) {
    var cfg = scoreCfg(mode);
    var final = points(round.guess, truth, cfg);
    var base = final;
    if (mode && mode.blindFirst && num(round.first)) {
      var share = C.EXPERT_FIRST_SHARE;
      base = Math.round(share * points(round.first, truth, cfg) + (1 - share) * final);
    }
    return Math.round(base * (num(weight) && weight > 0 ? weight : 1));
  }

  // ==========================================================================
  // Showing sizes
  // ==========================================================================

  var LY = 9.4607304725808e15; // meters in a light-year (Julian year)
  var INCH = 0.0254;
  var FOOT = 0.3048;
  var MILE = 1609.344;

  function withCommas(n) {
    return n.toLocaleString("en-US", { maximumFractionDigits: 3 });
  }

  function sig(n, digits) {
    return Number(n.toPrecision(digits));
  }

  var WORDS = [[1e15, "quadrillion"], [1e12, "trillion"], [1e9, "billion"], [1e6, "million"]];

  // 2,400,000 -> "2.4 million"; under a million, plain with commas.
  function bigWords(n) {
    for (var i = 0; i < WORDS.length; i++) {
      if (n >= WORDS[i][0]) return withCommas(sig(n / WORDS[i][0], 3)) + " " + WORDS[i][1];
    }
    return withCommas(n);
  }

  // How a number is written in a size: up to `digits` significant figures,
  // whole numbers kept whole (8,849 m stays 8,849 m).
  function amount(v, digits) {
    if (v >= Math.pow(10, digits) && v < 1e6) return withCommas(Math.round(v));
    if (v >= 1e6) return bigWords(sig(v, digits));
    return withCommas(sig(v, digits));
  }

  /*
   * Metric, with the unit picked for the size:
   *   nm under a micrometer, µm under a millimeter, mm under a centimeter,
   *   cm under a meter, m under a kilometer, km (with "million" and
   *   "billion") under a tenth of a light-year, then light-years.
   * digits: significant figures (3 for guesses, 4 for answers).
   * Returns { value, unit, text }.
   */
  function metric(m, digits) {
    var d = digits || 3;
    if (!(m > 0) || !isFinite(m)) return { value: "0", unit: "m", text: "0 m" };
    var v, unit;
    if (m < 1e-6) { v = m * 1e9; unit = "nm"; }
    else if (m < 1e-3) { v = m * 1e6; unit = "µm"; }
    else if (m < 0.01) { v = m * 1e3; unit = "mm"; }
    else if (m < 1) { v = m * 100; unit = "cm"; }
    else if (m < 1000) { v = m; unit = "m"; }
    else if (m < LY / 10) { v = m / 1000; unit = "km"; }
    else { v = m / LY; unit = v < 1.5 && v >= 0.995 ? "light-year" : "light-years"; }
    // 999.96 mm would round up to "1,000 mm": move it to the next unit.
    var shown = amount(v, d);
    if (unit !== "km" && unit !== "light-years" && unit !== "light-year" && sig(v, d) >= 1000) return metric(m * 1.0001, d);
    return { value: shown, unit: unit, text: shown + " " + unit };
  }

  /*
   * US customary: inches under a foot, feet under a mile, then miles
   * (with "million" and "billion"), and light-years like metric. Below a
   * hundredth of an inch it's a fraction: "1/250,000 of an inch".
   */
  function imperial(m, digits) {
    var d = digits || 3;
    if (!(m > 0) || !isFinite(m)) return { value: "0", unit: "in", text: "0 in" };
    if (m >= LY / 10) return metric(m, d);
    if (m < INCH / 100) {
      var parts = sig(INCH / m, 2);
      return { value: "1/" + bigWords(parts), unit: "of an inch", text: "1/" + bigWords(parts) + " of an inch" };
    }
    var v, unit;
    if (m < FOOT) { v = m / INCH; unit = "in"; }
    else if (m < MILE) { v = m / FOOT; unit = "ft"; }
    else { v = m / MILE; unit = "mi"; }
    var shown = amount(v, d);
    return { value: shown, unit: unit, text: shown + " " + unit };
  }

  var SPOKEN = {
    nm: "nanometers", "µm": "micrometers", mm: "millimeters", cm: "centimeters", m: "meters",
    km: "kilometers", "in": "inches", ft: "feet", mi: "miles", "light-years": "light-years",
    "light-year": "light-year", "of an inch": "of an inch"
  };

  var SPOKEN_ONE = {
    nm: "nanometer", "µm": "micrometer", mm: "millimeter", cm: "centimeter", m: "meter",
    km: "kilometer", "in": "inch", ft: "foot", mi: "mile"
  };

  function say(part) {
    var name = part.value === "1" && SPOKEN_ONE[part.unit] ? SPOKEN_ONE[part.unit] : SPOKEN[part.unit];
    return part.value + " " + name;
  }

  // For screen readers: "5.05 centimeters (2 inches)". The imperial side
  // has at most three significant figures, as in bothUnits.
  function spoken(m, digits) {
    var a = metric(m, digits), b = imperial(m, Math.min(digits || 3, 3));
    var s = say(a);
    if (b.text !== a.text) s += " (" + say(b) + ")";
    return s;
  }

  // "8,849 m (29,000 ft)"; just one when both are light-years. The
  // imperial side is a conversion, so it never shows more than three
  // significant figures ("4.3 m (14.1 ft)", not "14.11 ft").
  function bothUnits(m, digits) {
    var a = metric(m, digits), b = imperial(m, Math.min(digits || 3, 3));
    return b.text === a.text ? a.text : a.text + " (" + b.text + ")";
  }

  // ==========================================================================
  // Giveaways
  // ==========================================================================

  // Lengths written in words, in meters per unit.
  var UNIT_M = {
    nm: 1e-9, nanometer: 1e-9, "µm": 1e-6, micrometer: 1e-6, micron: 1e-6, mm: 1e-3, millimeter: 1e-3,
    cm: 0.01, centimeter: 0.01, m: 1, meter: 1, metre: 1, km: 1000, kilometer: 1000,
    "in": INCH, inch: INCH, inches: INCH, ft: FOOT, foot: FOOT, feet: FOOT, yard: 0.9144, yd: 0.9144,
    mi: MILE, mile: MILE
  };
  var LEAK_RE = /(\d+(?:[.,]\d+)?(?:\s*(?:-by-|by|x|×)\s*\d+(?:[.,]\d+)?)*)[\s-]*(nanometers?|nm|micrometers?|microns?|µm|millimeters?|mm|centimeters?|cm|kilometers?|km|meters?|metres?|m|inch(?:es)?|in|feet|foot|ft|yards?|yd|miles?|mi)\b/gi;

  /*
   * Text shown during a round (the name and the measure) mustn't hand over
   * the answer: a length in it within 1.5 times of the true size counts as
   * a giveaway ("a 14-inch pizza", "the 105-by-68-meter pitch"). Returns
   * the giveaway text, or "" if there's none.
   */
  function giveaway(textIn, meters) {
    var t = String(textIn || "");
    var m;
    LEAK_RE.lastIndex = 0;
    while ((m = LEAK_RE.exec(t))) {
      var unit = m[2].toLowerCase().replace(/s$/, "");
      if (unit === "inche") unit = "inch";
      var per = UNIT_M[unit] || UNIT_M[m[2].toLowerCase()];
      if (!per) continue;
      var nums = m[1].split(/\s*(?:-by-|by|x|×)\s*/i);
      for (var i = 0; i < nums.length; i++) {
        var v = parseFloat(nums[i].replace(",", "")) * per;
        if (v > 0 && Math.abs(log10(v / meters)) <= log10(1.5)) return m[0];
      }
    }
    return "";
  }

  // ==========================================================================
  // Where a round starts
  // ==========================================================================

  // Same seeded helpers as js/core.js, so this file stands alone.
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

  function clampLog(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  /*
   * The starting guess (log10 meters) for a round, from a seed string, so
   * a refresh starts it in the same place. It's START_OFF powers of ten
   * from the answer, too big or too small at random. range: [lo, hi] in
   * log10 meters (Easy's frame, or the global limits); if the start would
   * fall outside, it goes the other way, and failing that it's clamped.
   */
  function startLog(truth, seed, range) {
    var lo = range ? range[0] : C.LOG_MIN, hi = range ? range[1] : C.LOG_MAX;
    var r = mulberry32(hash("stature:start:" + seed));
    var u = C.START_OFF[0] + r() * (C.START_OFF[1] - C.START_OFF[0]);
    var sign = r() < 0.5 ? -1 : 1;
    var t = log10(truth);
    var v = t + sign * u;
    if (v < lo || v > hi) v = t - sign * u;
    if (v < lo || v > hi) {
      // Neither side fits (Easy's narrow frame): start as far off as fits.
      v = t - lo > hi - t ? lo : hi;
    }
    return clampLog(v, lo, hi);
  }

  return {
    config: C,
    LY: LY,
    checkObject: checkObject,
    load: load,
    bandOf: bandOf,
    axisOf: axisOf,
    errorOf: errorOf,
    scoreCfg: scoreCfg,
    points: points,
    ratio: ratio,
    tier: tier,
    howFar: howFar,
    timesText: timesText,
    relationText: relationText,
    roundPoints: roundPoints,
    withCommas: withCommas,
    metric: metric,
    imperial: imperial,
    spoken: spoken,
    bothUnits: bothUnits,
    hash: hash,
    mulberry32: mulberry32,
    startLog: startLog,
    giveaway: giveaway,
    log10: log10
  };
});
