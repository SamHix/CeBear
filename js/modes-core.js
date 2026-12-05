/*
 * Shared logic for games with modes (Stature and Ballpark). Each mode has
 * a Daily run, the same for everyone on a local date, and Unlimited runs.
 * No DOM: runs in the browser (window.CB_MODES) and in Node tests.
 *
 *   Stats       cleanModeStats, cleanAllStats, percent, bucket
 *   Prefs       cleanPrefs, recommended
 *   Unlimited   deal: no repeats until the pool is used up
 *   Daily       cycleAt: a seeded, endless stream of a pool's ids where an
 *               id doesn't come back within a window of positions, where
 *               the pool is big enough
 *   Timers      timerStart, timerLeft, timerPause, timerResume, cleanTimer:
 *               deadlines kept as timestamps, so a refresh can't add time
 *
 * Bearings has its own copy of some of this (bearings-modes.js); it was
 * written first and is left as it is.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CB_MODES = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function num(v) {
    return typeof v === "number" && isFinite(v);
  }

  function isObject(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  // ==========================================================================
  // Seeded randomness (the same as js/core.js, so this file stands alone)
  // ==========================================================================

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function rng(seed) {
    var a = (typeof seed === "string" ? hash(seed) : seed) >>> 0;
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

  // ==========================================================================
  // Stats
  // ==========================================================================

  // A score as a whole percentage of the most it could have been (0-100).
  function percent(score, max) {
    if (!num(score) || !num(max) || max <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round(score / max * 100)));
  }

  // The chart bucket for a percentage: how many of the limits it reaches.
  function bucket(pct, limits) {
    var b = 0;
    (limits || []).forEach(function (limit) { if (pct >= limit) b++; });
    return b;
  }

  /*
   * One mode's stats, cleaned:
   *   { daily, best, history, tiers }
   *     daily    the Daily record, as js/core.js cleanStats keeps it, with
   *              scores in the mode's own points
   *     best     Unlimited best score by run length ({ 5: 3200, 0: 9100 })
   *     history  the last `history` Unlimited runs, newest first:
   *              { length, score, rounds, date, max?, filter? }
   *     tiers    how many counted rounds fell in each grade tier
   * o: { cleanStats, buckets, lengths, history, tiers }
   */
  function cleanModeStats(raw, o) {
    raw = isObject(raw) ? raw : {};
    var out = { daily: o.cleanStats(raw.daily, o.buckets), best: {}, history: [], tiers: [] };
    var best = isObject(raw.best) ? raw.best : {};
    o.lengths.forEach(function (len) {
      if (num(best[len]) && best[len] >= 0) out.best[len] = Math.round(best[len]);
    });
    (Array.isArray(raw.history) ? raw.history : []).forEach(function (h) {
      if (out.history.length >= o.history) return;
      if (!isObject(h) || o.lengths.indexOf(h.length) === -1 || !num(h.score) || h.score < 0 ||
          !num(h.rounds) || h.rounds < 0 || !num(h.date)) return;
      var entry = { length: h.length, score: Math.round(h.score), rounds: Math.round(h.rounds), date: h.date };
      if (num(h.max) && h.max > 0) entry.max = Math.round(h.max);
      if (typeof h.filter === "string" && h.filter.length <= 40) entry.filter = h.filter;
      out.history.push(entry);
    });
    var tiers = Array.isArray(raw.tiers) ? raw.tiers : [];
    for (var i = 0; i < o.tiers; i++) out.tiers.push(num(tiers[i]) && tiers[i] >= 0 ? Math.floor(tiers[i]) : 0);
    return out;
  }

  // Every mode's stats: { <mode id>: cleanModeStats }. Unknown modes are
  // dropped; missing ones start empty.
  function cleanAllStats(raw, ids, o) {
    raw = isObject(raw) ? raw : {};
    var out = {};
    ids.forEach(function (id) { out[id] = cleanModeStats(raw[id], o); });
    return out;
  }

  /*
   * Adds a finished Unlimited run to a mode's stats (cleanModeStats form).
   *   entry: { length, score, rounds, date, max?, filter? }
   *   finished: the run reached its end (a best only counts then, and only
   *   for runs over the whole pool, not a filtered one)
   */
  function addRun(st, entry, finished, keep) {
    st.history.unshift(entry);
    st.history = st.history.slice(0, keep);
    var counts = finished && !entry.filter;
    if (counts && (st.best[entry.length] === undefined || entry.score > st.best[entry.length])) st.best[entry.length] = entry.score;
    return st;
  }

  // ==========================================================================
  // The mode screen's choices
  // ==========================================================================

  /*
   * { lastMode, length, filter, tried, screen }
   *   o: { ids, lengths, filters }  filters lists the allowed filter values;
   *   the first is the default ("all").
   */
  function cleanPrefs(raw, o) {
    raw = isObject(raw) ? raw : {};
    var filters = o.filters && o.filters.length ? o.filters : ["all"];
    return {
      lastMode: o.ids.indexOf(raw.lastMode) !== -1 ? raw.lastMode : null,
      length: o.lengths.indexOf(raw.length) !== -1 ? raw.length : o.lengths[0],
      filter: filters.indexOf(raw.filter) !== -1 ? raw.filter : filters[0],
      tried: (Array.isArray(raw.tried) ? raw.tried : []).filter(function (id, i, a) {
        return o.ids.indexOf(id) !== -1 && a.indexOf(id) === i;
      }),
      screen: raw.screen === "run" ? "run" : "modes"
    };
  }

  // The first mode, in screen order, the player hasn't tried; null once
  // they've tried them all. list: [{ id, available }]
  function recommended(list, prefs) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].available !== false && prefs.tried.indexOf(list[i].id) === -1) return list[i].id;
    }
    return null;
  }

  // ==========================================================================
  // Unlimited: dealing without repeats
  // ==========================================================================

  /*
   * The next id from `pool` (an array of ids). seen lists ids already
   * dealt in this mode (it may hold ids outside the pool, from another
   * filter; those are kept). Nothing in the pool repeats until all of it
   * has been seen; then the pool's ids leave `seen` and it starts over,
   * never with `previous`. Returns { id, seen }, or null for an empty pool.
   */
  function deal(pool, seen, previous, rand) {
    if (!pool || !pool.length) return null;
    var inPool = {};
    pool.forEach(function (id) { inPool[id] = true; });
    var seenSet = {};
    var nextSeen = [];
    (Array.isArray(seen) ? seen : []).forEach(function (id) {
      if (typeof id === "string" && !seenSet[id]) {
        seenSet[id] = true;
        nextSeen.push(id);
      }
    });
    var fresh = pool.filter(function (id) { return !seenSet[id]; });
    if (!fresh.length) {
      nextSeen = nextSeen.filter(function (id) { return !inPool[id]; });
      fresh = pool.filter(function (id) { return id !== previous; });
      if (!fresh.length) fresh = pool.slice();
    }
    var pick = fresh[Math.floor((rand || Math.random)() * fresh.length)];
    if (pick === undefined) pick = fresh[0];
    nextSeen.push(pick);
    return { id: pick, seen: nextSeen };
  }

  // ==========================================================================
  // Daily: an endless stream without near repeats
  // ==========================================================================

  /*
   * The stream is made of rounds of the whole pool. The pool has one fixed
   * seeded order, cut into consecutive chunks of c ids; each round
   * reshuffles every chunk on its own (seeded by the round). An id always
   * stays in its chunk, so between two of its turns there are at least
   * n - c + 1 positions. c is the largest chunk that still keeps that gap
   * at least `window`, but never more than a quarter of the pool's size
   * below n, so small pools still get some shuffling:
   *   c = min(n, max(ceil(n / 4), n - window + 1))
   * Any position works out directly, for any day, with no history.
   */
  var cycleCache = {};
  var cacheKeys = [];

  function chunkSize(n, window) {
    var w = Math.max(1, Math.floor(window) || 1);
    return Math.max(1, Math.min(n, Math.max(Math.ceil(n / 4), n - w + 1)));
  }

  function cycleRound(ids, seed, e, c) {
    var key = seed + "|" + e + "|" + c + "|" + ids.length;
    if (cycleCache[key]) return cycleCache[key];
    var base = cycleCache[seed + "|base|" + ids.length];
    if (!base) {
      base = shuffle(ids, rng(seed + ":order"));
      cycleCache[seed + "|base|" + ids.length] = base;
    }
    var round = [];
    for (var k = 0; k * c < base.length; k++) {
      var part = shuffle(base.slice(k * c, (k + 1) * c), rng(seed + ":" + e + ":" + k));
      for (var i = 0; i < part.length; i++) round.push(part[i]);
    }
    cycleCache[key] = round;
    cacheKeys.push(key);
    if (cacheKeys.length > 400) delete cycleCache[cacheKeys.shift()];
    return round;
  }

  // The id at stream position `pos` (any integer, negative too). ids must
  // be in a fixed order (the data's), so every player gets the same stream.
  function cycleAt(ids, seed, pos, window) {
    var n = ids.length;
    if (!n || !num(pos)) return null;
    var e = Math.floor(pos / n);
    var i = pos - e * n;
    return cycleRound(ids, seed, e, chunkSize(n, window))[i];
  }

  // The fewest positions between two turns of the same id.
  function cycleGap(n, window) {
    return n ? n - chunkSize(n, window) + 1 : 0;
  }

  // ==========================================================================
  // Timers
  // ==========================================================================

  /*
   * A running timer is { endsAt } (a Date.now() timestamp); a paused one
   * is { left } (ms). Kept in saves as they are, so a refresh doesn't
   * reset the clock: a running timer keeps running while the page is
   * closed.
   */
  function timerStart(now, ms) {
    return { endsAt: now + ms };
  }

  function timerLeft(t, now) {
    if (!t) return 0;
    if (num(t.left)) return Math.max(0, t.left);
    return Math.max(0, t.endsAt - now);
  }

  function timerPause(t, now) {
    return t && !num(t.left) ? { left: timerLeft(t, now) } : t;
  }

  function timerResume(t, now) {
    return t && num(t.left) ? { endsAt: now + t.left } : t;
  }

  // A saved timer, or null. maxMs caps it (a running timer can't end more
  // than maxMs from now, and a paused one can't have more left), so an
  // edited save or a clock set back can't buy time.
  function cleanTimer(raw, now, maxMs) {
    if (!isObject(raw)) return null;
    if (num(raw.left)) return { left: Math.max(0, Math.min(maxMs, raw.left)) };
    if (num(raw.endsAt)) return { endsAt: Math.min(raw.endsAt, now + maxMs) };
    return null;
  }

  return {
    num: num,
    isObject: isObject,
    hash: hash,
    rng: rng,
    shuffle: shuffle,
    percent: percent,
    bucket: bucket,
    cleanModeStats: cleanModeStats,
    cleanAllStats: cleanAllStats,
    addRun: addRun,
    cleanPrefs: cleanPrefs,
    recommended: recommended,
    deal: deal,
    cycleAt: cycleAt,
    cycleGap: cycleGap,
    timerStart: timerStart,
    timerLeft: timerLeft,
    timerPause: timerPause,
    timerResume: timerResume,
    cleanTimer: cleanTimer
  };
});
