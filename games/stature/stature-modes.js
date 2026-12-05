/*
 * Stature modes: which objects each mode deals, the guess range for a
 * round, and the Daily pick. No drawing; runs in the browser and in Node.
 *
 *   build(bank, shapes) -> { list: [mode], byId }
 *     mode: { id, cfg (the entry in STATURE_CONFIG.MODES), pool: [ids],
 *             plan, daily(day) -> [ids] }
 *
 * Saved runs and stats live in the page (stature.js) and the shared
 * js/modes-core.js.
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var S = isNode ? require("./stature-core.js") : root.StatureCore;
  var MC = isNode ? require("../../js/modes-core.js") : root.CB_MODES;
  var api = factory(S, MC);
  if (isNode) module.exports = api;
  else root.StatureModes = api;
})(typeof self !== "undefined" ? self : this, function (S, MC) {
  "use strict";

  var C = S.config;
  var BOX = C.EASY_BOX;

  // The biggest an object can be along its measure (meters) and still fit
  // Easy's fixed frame, from its drawing's proportions alone.
  function easyMax(o, shape) {
    var along = S.axisOf(o.measure) === "h" ? shape.h : shape.w;
    return Math.min(BOX.w * along / shape.w, BOX.h * along / shape.h);
  }

  // Easy deals things that fit the frame with room to spare, and that are
  // big enough to see next to the person.
  function fitsEasy(o, shape) {
    return o.meters >= 0.01 && o.meters <= 0.8 * easyMax(o, shape);
  }

  /*
   * The guess range for a round, in log10 meters along the measure: the
   * global limits, or Easy's frame. The answer isn't used, so the limits
   * never point at it.
   */
  function guessRange(o, shape, cfg) {
    if (cfg && cfg.fixedCamera) return [S.log10(BOX.min), S.log10(easyMax(o, shape))];
    return [C.LOG_MIN, C.LOG_MAX];
  }

  function inPool(o, shape, pool) {
    if (pool.diff && pool.diff.indexOf(o.difficulty) === -1) return false;
    if (typeof pool.minM === "number" && !(o.meters >= pool.minM)) return false;
    if (typeof pool.maxM === "number" && !(o.meters <= pool.maxM)) return false;
    if (pool.easyFit && !fitsEasy(o, shape)) return false;
    return true;
  }

  // ==========================================================================
  // The Daily pick
  // ==========================================================================

  /*
   * How a mode's five Daily slots are shared among the size bands. Every
   * band with at least MIN_BAND objects gets one slot; spare slots go, one
   * at a time, to the band with the most objects per slot. A pool too
   * thin for any band shares one stream. Returns [{ band, ids, slots }],
   * ids in the data's order.
   */
  var MIN_BAND = 4;

  function plan(bank, pool) {
    var bands = C.BANDS.map(function (b) {
      return { band: b.id, ids: pool.filter(function (id) { return S.bandOf(bank.byId[id].meters) === b.id; }), slots: 0 };
    }).filter(function (b) { return b.ids.length >= MIN_BAND; });
    if (!bands.length) return pool.length ? [{ band: "all", ids: pool.slice(), slots: C.ROUNDS }] : [];
    bands = bands.slice(0, C.ROUNDS);
    bands.forEach(function (b) { b.slots = 1; });
    for (var left = C.ROUNDS - bands.length; left > 0; left--) {
      var most = bands[0];
      bands.forEach(function (b) { if (b.ids.length / (b.slots + 1) > most.ids.length / (most.slots + 1)) most = b; });
      most.slots++;
    }
    return bands;
  }

  /*
   * A mode's Daily for a day (day 0 is the site's launch): one object per
   * band where the pool allows, the same for everyone. Each band is an
   * endless seeded stream (js/modes-core.js cycleAt), so an object doesn't
   * come back within DAILY_GAP days when the band is big enough. The run
   * goes from familiar to surprising, since later rounds are worth more;
   * ties are in a seeded order.
   */
  function dailyPick(bank, mode, day) {
    var picks = [];
    mode.plan.forEach(function (b) {
      for (var k = 0; k < b.slots; k++) {
        picks.push(MC.cycleAt(b.ids, "stature:" + mode.id + ":" + b.band, day * b.slots + k, C.DAILY_GAP * b.slots));
      }
    });
    var rand = MC.rng("stature:" + mode.id + ":order:" + day);
    var tie = {};
    picks.forEach(function (id) { tie[id] = rand(); });
    return picks.sort(function (a, b) {
      return (bank.byId[a].difficulty - bank.byId[b].difficulty) || (tie[a] - tie[b]);
    });
  }

  // The fewest days before a mode's Daily can repeat an object.
  function dailyGap(mode) {
    return mode.plan.reduce(function (least, b) {
      return Math.min(least, Math.floor(MC.cycleGap(b.ids.length, C.DAILY_GAP * b.slots) / b.slots));
    }, Infinity);
  }

  function build(bank, shapes) {
    var list = C.MODES.map(function (cfg) {
      var pool = bank.list.filter(function (o) {
        var sh = shapes.get(o.shape);
        return !!sh && inPool(o, sh, cfg.pool || {});
      }).map(function (o) { return o.id; });
      var mode = { id: cfg.id, cfg: cfg, pool: pool, plan: plan(bank, pool) };
      mode.daily = function (day) { return dailyPick(bank, mode, day); };
      return mode;
    });
    var byId = {};
    list.forEach(function (m) { byId[m.id] = m; });
    return { list: list, byId: byId };
  }

  // ==========================================================================
  // Saves
  // ==========================================================================

  function num(v) {
    return typeof v === "number" && isFinite(v);
  }

  function isObject(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  function size(v) {
    return num(v) && v > 0 ? v : null;
  }

  /*
   * A saved run, cleaned, or null if it can't be trusted:
   *   mode      the mode's id
   *   ids       the objects, in order (Unlimited deals one per round)
   *   guesses   [{ guess, first?, late? }] meters; first is Expert's blind
   *             guess, late marks a round the clock ended
   *   acked     rounds whose result card was closed
   *   pending   the round being played: { l (the guess, log10 m),
   *             first (Expert, once the blind guess is in), timer }
   *   day                   a Daily run's day, or for Unlimited:
   *   length, filter, seed  run length (0 Endless), category, start seed
   *   recorded              Unlimited: already added to the history
   * has(id) says whether an object exists. now (ms) caps a saved timer.
   */
  function cleanRun(raw, mode, has, now) {
    if (!isObject(raw) || raw.mode !== mode.id || !Array.isArray(raw.ids) || !Array.isArray(raw.guesses)) return null;
    var seen = {};
    for (var i = 0; i < raw.ids.length; i++) {
      var id = raw.ids[i];
      if (typeof id !== "string" || !has(id) || seen[id]) return null;
      seen[id] = true;
    }
    if (raw.guesses.length > raw.ids.length) return null;
    var guesses = [];
    for (var g = 0; g < raw.guesses.length; g++) {
      var r = raw.guesses[g];
      if (!isObject(r) || !size(r.guess)) return null;
      var clean = { guess: r.guess };
      if (mode.cfg.blindFirst && size(r.first)) clean.first = r.first;
      if (r.late === true) clean.late = true;
      guesses.push(clean);
    }
    var acked = Math.floor(raw.acked);
    if (!num(raw.acked) || acked < 0 || acked > guesses.length) acked = guesses.length;
    var p = isObject(raw.pending) ? raw.pending : {};
    var pending = { l: num(p.l) ? Math.max(C.LOG_MIN, Math.min(C.LOG_MAX, p.l)) : null };
    if (mode.cfg.blindFirst) pending.first = size(p.first);
    if (mode.cfg.timed) pending.timer = MC.cleanTimer(p.timer, num(now) ? now : Date.now(), mode.cfg.timed * 1000);
    var run = { mode: mode.id, ids: raw.ids.slice(), guesses: guesses, acked: acked, pending: pending };
    if (num(raw.day)) {
      if (raw.ids.length !== C.ROUNDS) return null;
      run.day = Math.floor(raw.day);
      return run;
    }
    if (C.RUN_LENGTHS.indexOf(raw.length) === -1) return null;
    if (raw.length && raw.ids.length > raw.length) return null;
    if (raw.ids.length > guesses.length + 1) return null;
    run.length = raw.length;
    run.filter = typeof raw.filter === "string" && C.CATEGORIES.some(function (c) { return c.id === raw.filter; }) ? raw.filter : "all";
    run.seed = num(raw.seed) ? raw.seed : 0;
    if (raw.recorded === true) run.recorded = true;
    return run;
  }

  /*
   * Sizewise, which Stature replaces, kept its Daily record under
   * sizewise:stats, with totals out of 1,000 charted in fifths (0-199 up
   * to 800-1,000). Stature's overall record is in percent, charted in
   * PERCENT_LABELS (under 40, 40-59, 60-79, 80-89, 90 or more). The record
   * carries over: days played, streaks and the recorded days stay as they
   * were, the best and total become percent, and the chart moves to the
   * nearest band below (800-1,000 counts as 80-89, never higher than it
   * could have been). Returns the new record, or null if Sizewise was
   * never finished. The old key isn't touched.
   */
  function migrateSizewise(old, cleanStats) {
    var sw = cleanStats(old, 5);
    if (!sw.played) return null;
    var out = cleanStats(JSON.parse(JSON.stringify(sw)), C.PERCENT_LABELS.length);
    out.best = sw.best === null ? null : MC.percent(sw.best, 1000);
    out.total = Math.round(sw.total / 10);
    out.dist = [sw.dist[0] + sw.dist[1], sw.dist[2], sw.dist[3], sw.dist[4], 0];
    return out;
  }

  return {
    easyMax: easyMax,
    fitsEasy: fitsEasy,
    guessRange: guessRange,
    plan: plan,
    dailyGap: dailyGap,
    cleanRun: cleanRun,
    migrateSizewise: migrateSizewise,
    build: build
  };
});
