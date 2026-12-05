/*
 * Ballpark modes: which questions each mode deals, the Daily pick, saved
 * runs, and the move from Ballpark before modes. No page code; runs in
 * the browser and in Node.
 *
 *   build(bank) -> { list: [mode], byId }
 *     mode: { id, cfg (the entry in BALLPARK_CONFIG.MODES), pool: [ids],
 *             rounds, daily(day) -> [ids] }
 *
 * Stats and dealing are shared with Stature in js/modes-core.js.
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var B = isNode ? require("./ballpark-core.js") : root.BallparkCore;
  var MC = isNode ? require("../../js/modes-core.js") : root.CB_MODES;
  var api = factory(B, MC);
  if (isNode) module.exports = api;
  else root.BallparkModes = api;
})(typeof self !== "undefined" ? self : this, function (B, MC) {
  "use strict";

  var C = B.config;
  var num = MC.num;
  var isObject = MC.isObject;

  function inPool(q, pool) {
    if (pool.diff && pool.diff.indexOf(q.diff) === -1) return false;
    if (pool.cat && q.cat !== pool.cat) return false;
    return true;
  }

  // Questions in a run: Sprint sets its own, the rest use ROUNDS.
  function roundsOf(cfg) {
    return cfg.rounds || C.ROUNDS;
  }

  /*
   * A mode's Daily for a day (day 0 is the site's launch): the same for
   * everyone. The pool is an endless seeded stream (js/modes-core.js
   * cycleAt), so a question doesn't come back within DAILY_GAP days when
   * the pool is big enough. The run goes from familiar to hard; ties are
   * in a seeded order.
   */
  function dailyPick(bank, mode, day) {
    var n = mode.rounds;
    var picks = [];
    for (var k = 0; k < n; k++) picks.push(MC.cycleAt(mode.pool, "ballpark:" + mode.id, day * n + k, C.DAILY_GAP * n));
    var rand = MC.rng("ballpark:" + mode.id + ":order:" + day);
    var tie = {};
    picks.forEach(function (id) { tie[id] = rand(); });
    return picks.sort(function (a, b) {
      return (bank.byId[a].diff - bank.byId[b].diff) || (tie[a] - tie[b]);
    });
  }

  // The fewest days before a mode's Daily can repeat a question.
  function dailyGap(mode) {
    return Math.floor(MC.cycleGap(mode.pool.length, C.DAILY_GAP * mode.rounds) / mode.rounds);
  }

  function build(bank) {
    var list = C.MODES.map(function (cfg) {
      var pool = bank.all.filter(function (id) { return inPool(bank.byId[id], cfg.pool || {}); });
      var mode = { id: cfg.id, cfg: cfg, pool: pool, rounds: roundsOf(cfg) };
      mode.daily = function (day) { return dailyPick(bank, mode, day); };
      return mode;
    });
    var byId = {};
    list.forEach(function (m) { byId[m.id] = m; });
    return { list: list, byId: byId };
  }

  // ==========================================================================
  // Saved runs
  // ==========================================================================

  function guessValue(v) {
    return num(v) && v > 0 && v < C.LIMIT;
  }

  /*
   * A saved run, cleaned, or null if it can't be trusted:
   *   mode      the mode's id
   *   ids       the questions, in order (Unlimited deals one at a time)
   *   answers   [{ g, late? }]  g is the number given, or null when a
   *             clock ran out with nothing typed; late marks an answer
   *             the clock locked in
   *   acked     answers whose result was closed
   *   pending   the question being answered: { text (what's typed),
   *             timer (Expert's clock) }
   *   clock     Sprint: the run's clock (running only while a question
   *             is open); timeUp: it ran out, and the run is over
   *   day                   a Daily run's day, or for Unlimited:
   *   length, seed          run length (0 Endless) and a start seed
   *   recorded              Unlimited: already added to the history
   * has(id) says whether a question exists. now (ms) caps saved clocks.
   */
  function cleanRun(raw, mode, has, now) {
    if (!isObject(raw) || raw.mode !== mode.id || !Array.isArray(raw.ids) || !Array.isArray(raw.answers)) return null;
    var cfg = mode.cfg;
    var clocked = !!(cfg.timed || cfg.clock);
    var seen = {};
    for (var i = 0; i < raw.ids.length; i++) {
      var id = raw.ids[i];
      if (typeof id !== "string" || !has(id) || seen[id]) return null;
      seen[id] = true;
    }
    if (raw.answers.length > raw.ids.length) return null;
    var answers = [];
    for (var a = 0; a < raw.answers.length; a++) {
      var r = raw.answers[a];
      if (!isObject(r)) return null;
      if (r.g === null && clocked) answers.push({ g: null, late: true });
      else if (guessValue(r.g)) answers.push(r.late === true && clocked ? { g: r.g, late: true } : { g: r.g });
      else return null;
    }
    var acked = Math.floor(raw.acked);
    if (!num(raw.acked) || acked < 0 || acked > answers.length) acked = answers.length;
    var p = isObject(raw.pending) ? raw.pending : {};
    var stamp = num(now) ? now : Date.now();
    var pending = { text: typeof p.text === "string" && p.text.length <= 40 ? p.text : "" };
    if (cfg.timed) pending.timer = MC.cleanTimer(p.timer, stamp, cfg.timed * 1000);
    var run = { mode: mode.id, ids: raw.ids.slice(), answers: answers, acked: acked, pending: pending };
    if (cfg.clock) {
      run.clock = MC.cleanTimer(raw.clock, stamp, cfg.clock * 1000);
      if (raw.timeUp === true) run.timeUp = true;
    }
    if (num(raw.day)) {
      if (raw.ids.length !== mode.rounds) return null;
      run.day = Math.floor(raw.day);
      return run;
    }
    var length = cfg.rounds ? cfg.rounds : raw.length;
    if (C.RUN_LENGTHS.indexOf(length) === -1 || (cfg.rounds && raw.length !== cfg.rounds)) return null;
    if (length && raw.ids.length > length) return null;
    if (raw.ids.length > answers.length + 1) return null;
    run.length = length;
    run.seed = num(raw.seed) ? raw.seed : 0;
    if (raw.recorded === true) run.recorded = true;
    return run;
  }

  // ==========================================================================
  // Ballpark before modes
  // ==========================================================================

  /*
   * Before modes, Ballpark kept (under the cebear:v1: prefix):
   *   ballpark:stats     the Daily record, totals out of 500, charted in
   *                      hundreds (0-99 ... 400-500), one result a day
   *                      recorded as "<day>:main"
   *   ballpark:daily     { day, ids: [5], guesses: [numbers] }
   *   ballpark:practice  { deck: { order, pos }, round: { ids, guesses } }
   *
   * migrate(old, today, modes, bank, cleanStats) returns
   *   { overall, medium, daily, unlimited, prefs, carried }
   *     overall    the overall record in percent (the old best and total
   *                divided by 5), or null if Ballpark was never finished
   *     medium     the old record as Medium's Daily record (its points
   *                are the same: five questions on the same curve)
   *     daily      today's old run as Medium's Daily run, or null
   *     unlimited  { run, seen } for Medium's Unlimited, or null: an
   *                unfinished practice round carries on, and questions
   *                already practised aren't dealt again soon
   *     prefs      modes-core cleanPrefs, with Medium marked tried if the
   *                player had played, and opened on the run if one is
   *                under way today
   *     carried    days played before modes, for the stats note
   * The old chart bands are exactly the new percent bands, so the chart
   * carries over as it was. Recorded days move from "<day>:main" to
   * "<day>:medium", so a run finished before the move can't count twice.
   * Anything missing or broken is left out, never guessed.
   */
  function migrate(old, today, modes, bank, cleanStats) {
    old = isObject(old) ? old : {};
    var labels = C.PERCENT_LABELS.length;
    var ids = modes.list.map(function (m) { return m.id; });
    var out = { overall: null, medium: null, daily: null, unlimited: null, prefs: MC.cleanPrefs(null, { ids: ids, lengths: C.RUN_LENGTHS }), carried: 0 };
    var medium = modes.byId.medium;
    var tried = false;

    var stats = cleanStats(old.stats, labels);
    if (stats.played > 0) {
      stats.recorded = stats.recorded.map(function (k) { return k.replace(/:main$/, ":medium"); });
      out.medium = stats;
      var overall = cleanStats(JSON.parse(JSON.stringify(stats)), labels);
      if (overall.best !== null) overall.best = MC.percent(overall.best, 500);
      overall.total = Math.round(overall.total / 5);
      out.overall = overall;
      out.carried = stats.played;
      tried = true;
    }

    var d = isObject(old.daily) ? old.daily : null;
    if (d && d.day === today) {
      var round = B.cleanRound(d, bank);
      if (round) {
        out.daily = {
          mode: "medium", day: today, ids: round.ids,
          answers: round.guesses.map(function (g) { return { g: g }; }),
          acked: round.guesses.length, pending: { text: "" }
        };
        if (round.guesses.length) {
          tried = true;
          if (round.guesses.length < round.ids.length) {
            out.prefs.screen = "run";
            out.prefs.lastMode = "medium";
          }
        }
      }
    }

    var p = isObject(old.practice) ? old.practice : null;
    if (p) {
      var seen = [];
      if (isObject(p.deck) && Array.isArray(p.deck.order) && num(p.deck.pos)) {
        seen = B.knownIds(p.deck.order.slice(0, Math.max(0, Math.floor(p.deck.pos))), bank);
      }
      var pr = B.cleanRound(p.round, bank);
      var run = null;
      if (pr && pr.guesses.length && pr.guesses.length < pr.ids.length) {
        // Unlimited deals one question at a time: the answered ones and
        // the next carry on; the rest come back to the deck.
        var keep = pr.ids.slice(0, pr.guesses.length + 1);
        run = {
          mode: "medium", ids: keep,
          answers: pr.guesses.map(function (g) { return { g: g }; }),
          acked: pr.guesses.length, pending: { text: "" }, length: 5, seed: 0
        };
        seen = seen.filter(function (id) { return pr.ids.indexOf(id) === -1 || keep.indexOf(id) !== -1; });
        tried = true;
      }
      seen = seen.filter(function (id) { return medium.pool.indexOf(id) !== -1; });
      if (run || seen.length) out.unlimited = { run: run, seen: seen };
    }

    if (tried) {
      out.prefs.tried = ["medium"];
      if (!out.prefs.lastMode) out.prefs.lastMode = "medium";
    }
    return out;
  }

  return {
    roundsOf: roundsOf,
    dailyGap: dailyGap,
    cleanRun: cleanRun,
    migrate: migrate,
    build: build
  };
});
