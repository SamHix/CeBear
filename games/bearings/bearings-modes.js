/*
 * Bearings modes: what each mode asks, how it scores, which places it
 * deals each day, and how saved games and stats are kept. No drawing; runs
 * in the browser and in Node (tests and scripts).
 *
 * A mode's places become items:
 *   { id, kind, mode, name, title, prompt, target, center, country,
 *     difficulty, fact }
 *     name     the answer's name, shown only after Confirm
 *     title    the answer as the result card writes it
 *     prompt   what the round shows before Confirm:
 *              { label, text, sub } (text is the place's name in named
 *              modes; modes such as Flag and Clue carry other fields)
 *     target   where the answer is, for scoring:
 *              { type: "country", features }  inside a country's shapes
 *              { type: "point", at }          a point
 *     center   a point inside or on the answer, for the hint circle
 *
 * The per-mode numbers (points, falloff, hint cost, ...) are in
 * bearings-config.js under MODES.
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var B = isNode ? require("./bearings-core.js") : root.BearingsCore;
  var api = factory(B);
  if (isNode) module.exports = api;
  else root.BearingsModes = api;
})(typeof self !== "undefined" ? self : this, function (B) {
  "use strict";

  var C = B.config;
  var LENGTHS = C.RUN_LENGTHS;

  function num(v) {
    return typeof v === "number" && isFinite(v);
  }

  function isObject(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  // ==========================================================================
  // Items
  // ==========================================================================

  var KIND_LABELS = { country: "Country", city: "City", landmark: "Landmark", capital: "Capital" };

  /*
   * An item for one place of places.js (see BearingsCore.loadPlaces), or
   * one of its capitals. Cities and landmarks name their country under
   * the name, and capitals say whose capital they are; a place can give
   * its own line instead (clue).
   */
  function placeItem(p, places, modeId) {
    var countryName = places.countryName(p.country);
    var sub = p.clue || (p.type === "country" ? "" : (p.type === "capital" ? "capital of " : "in ") + B.inName(countryName));
    return {
      id: p.id,
      kind: p.type,
      mode: modeId,
      name: p.name,
      title: p.type === "country" ? p.name : p.name + ", " + countryName,
      prompt: { label: KIND_LABELS[p.type], text: p.name, sub: sub },
      target: p.type === "country" ? { type: "country", features: p.features.slice() } : { type: "point", at: p.at.slice() },
      center: p.at.slice(),
      country: p.country,
      difficulty: p.difficulty,
      fact: p.fact
    };
  }

  // A pool of items: { all, byId, byType }, the shape BearingsCore's daily
  // pick reads.
  function makePool(items) {
    var pool = { all: [], byId: {}, byType: {} };
    items.forEach(function (it) {
      if (pool.byId[it.id]) return;
      pool.all.push(it);
      pool.byId[it.id] = it;
      (pool.byType[it.kind] = pool.byType[it.kind] || []).push(it);
    });
    return pool;
  }

  // ==========================================================================
  // Modes
  // ==========================================================================

  function configFor(id) {
    for (var i = 0; i < C.MODES.length; i++) if (C.MODES[i].id === id) return C.MODES[i];
    return null;
  }

  /*
   * Builds every mode from the loaded data.
   *   sources  { places } (BearingsCore.loadPlaces), plus any extra data a
   *            mode needs
   *   world    BearingsCore.loadBorders
   * Returns { list, byId }. A mode whose data is missing, or that has too
   * few places for a day, has available: false.
   */
  function buildModes(sources, world) {
    var places = sources.places;
    // Cities that are also in the Capital mode, by city id.
    var capitalCities = {};
    if (places) (places.capitals || []).forEach(function (c) { if (c.city) capitalCities[c.city] = true; });
    var list = C.MODES.map(function (cfg) {
      var items = [];
      var retired = [];
      if (places) {
        cfg.kinds.forEach(function (kind) {
          var from = kind === "capital" ? places.capitals || [] : places.byType[kind] || [];
          from.forEach(function (p) {
            var it = placeItem(p, places, cfg.id);
            if (cfg.notCapitals && kind === "city" && capitalCities[p.id]) retired.push(it);
            else items.push(it);
          });
        });
      }
      return makeMode(cfg, makePool(items), world, makePool(retired));
    });
    var byId = {};
    list.forEach(function (m) { byId[m.id] = m; });
    return { list: list, byId: byId };
  }

  /*
   * A mode. retired holds items the mode no longer deals but that runs
   * saved earlier may still hold (City's capitals, which once were among
   * its cities), so those runs carry on.
   */
  function makeMode(cfg, pool, world, retired) {
    retired = retired || makePool([]);
    var perDay = cfg.mix.reduce(function (most, day) {
      return Math.max(most, day.reduce(function (a, b) { return a + b; }, 0));
    }, 0);
    var enough = cfg.kinds.every(function (kind, t) {
      var need = Math.max.apply(null, cfg.mix.map(function (day) { return day[t]; }));
      return (pool.byType[kind] || []).length >= Math.max(2, need);
    });
    var classic = cfg.id === "variety";
    var plan = {
      key: cfg.id,
      kinds: cfg.kinds,
      mix: cfg.mix,
      // Variety keeps the seeds of the original daily, so its days are
      // the same five places as before modes existed.
      seed: classic ? "bearings:" : "bearings:" + cfg.id + ":"
    };
    var orderSeed = classic ? "bearings:order:" : "bearings:" + cfg.id + ":order:";
    var mode = {
      id: cfg.id,
      cfg: cfg,
      pool: pool,
      world: world,
      rounds: perDay,
      available: pool.all.length > 0 && enough,
      get: function (id) {
        if (typeof id !== "string") return null;
        if (Object.prototype.hasOwnProperty.call(pool.byId, id)) return pool.byId[id];
        return Object.prototype.hasOwnProperty.call(retired.byId, id) ? retired.byId[id] : null;
      },
      daily: function (day) {
        return B.dailyPicks(pool, plan, day, orderSeed);
      },
      deal: function (seen, previous, rand) {
        return dealFrom(pool, seen, previous, rand);
      },
      unseen: function (seen) {
        var s = {};
        (seen || []).forEach(function (id) { s[id] = true; });
        return pool.all.filter(function (it) { return !s[it.id]; }).length;
      }
    };
    return mode;
  }

  /*
   * Deals the next Unlimited item from a pool. seen lists ids already
   * dealt; nothing repeats until the whole pool has been seen, and then it
   * starts over. Avoids the previous item's country when it can.
   *   { id, seen }
   */
  function dealFrom(pool, seen, previous, rand) {
    var seenSet = {};
    (seen || []).forEach(function (id) { seenSet[id] = true; });
    var fresh = pool.all.filter(function (it) { return !seenSet[it.id]; });
    var nextSeen = (seen || []).filter(function (id) { return !!pool.byId[id]; });
    if (!fresh.length) {
      nextSeen = [];
      fresh = pool.all.filter(function (it) { return it.id !== previous; });
      if (!fresh.length) fresh = pool.all;
    }
    var prev = previous && pool.byId[previous];
    var away = prev ? fresh.filter(function (it) { return it.country !== prev.country; }) : fresh;
    var from = away.length ? away : fresh;
    var pick = from[Math.floor(rand() * from.length)];
    nextSeen.push(pick.id);
    return { id: pick.id, seen: nextSeen };
  }

  /*
   * The scoring numbers for an item in a mode. byKind can name another
   * mode for a kind (Variety scores each kind as its own mode does) or give
   * the numbers themselves: { score, strikeKm }.
   */
  function kindOverride(modeCfg, kind) {
    var o = modeCfg.byKind && modeCfg.byKind[kind];
    if (!o) return null;
    return typeof o === "string" ? configFor(o) : o;
  }

  function scoreConfig(modeCfg, kind) {
    var o = kindOverride(modeCfg, kind);
    return o && o.score ? o.score : modeCfg.score;
  }

  function strikeKm(modeCfg, kind) {
    var o = kindOverride(modeCfg, kind);
    return o && o.strikeKm ? o.strikeKm : modeCfg.strikeKm;
  }

  // Most points a round of this item can score.
  function maxFor(modeCfg, item) {
    return scoreConfig(modeCfg, item.kind).max;
  }

  // ==========================================================================
  // Scoring
  // ==========================================================================

  /*
   * Scores a pin for an item.
   *   { km, inside, how, target, points, max, band, hinted }
   * km is to the target: the place's point, or the nearest border of a
   * country (0 inside it). inside is true for a pin inside the country (or
   * its fair zone at sea) or within fullKm of a point. target is where the
   * reveal's arc ends, or null when the pin is inside a country.
   *   how: "inside", "zone", "near" (a country's fair zone at sea),
   *        "close" (within fullKm of a point), "outside", or "point"
   */
  function scoreItem(world, item, pin, hinted, sc) {
    var t = item.target;
    var r;
    if (t.type === "country") {
      var d = B.countryDistance(world, t.features, pin, sc.reachKm);
      r = { km: d.km, inside: d.inside, how: d.how, target: d.inside ? null : d.nearest };
    } else {
      var km = B.distanceKm(pin, t.at);
      var close = km <= (sc.fullKm || 0);
      r = { km: km, inside: close, how: close ? "close" : "point", target: t.at.slice() };
    }
    var cost = hinted ? sc.hint || 0 : 0;
    var effective = r.inside ? 0 : Math.max(0, r.km - (sc.fullKm || 0));
    r.hinted = !!hinted;
    r.max = sc.max;
    r.points = Math.max(0, B.curveWith(effective, sc.max, sc.k) - cost);
    r.band = B.band(r.km, r.inside);
    return r;
  }

  function isStrike(result, km) {
    return !result.inside && result.km > km;
  }

  // ==========================================================================
  // Saved runs
  // ==========================================================================

  function cleanPoint(p) {
    if (!Array.isArray(p) || p.length !== 2 || !num(p[0]) || !num(p[1])) return null;
    if (p[0] < -180 || p[0] > 180 || p[1] < -90 || p[1] > 90) return null;
    return [p[0], p[1]];
  }

  /*
   * Checks a saved run of a mode and returns a clean copy, or null if it
   * can't be used. A run:
   *   { mode, ids, guesses: [{ pin, hint }], acked, pending: { pin, hint },
   *     day (Daily) | length and seed (Unlimited), study (Unlimited, true
   *     when labels were shown: not counted) }
   * acked counts the results the player has moved on from.
   */
  function cleanRun(raw, mode) {
    if (!isObject(raw) || !Array.isArray(raw.ids) || !Array.isArray(raw.guesses)) return null;
    if (!raw.ids.every(function (id) { return !!mode.get(id); })) return null;
    if (raw.guesses.length > raw.ids.length) return null;
    var guesses = [];
    for (var i = 0; i < raw.guesses.length; i++) {
      var g = raw.guesses[i];
      var pin = g && cleanPoint(g.pin);
      if (!pin) return null;
      guesses.push({ pin: pin, hint: g.hint === true });
    }
    var acked = Math.floor(raw.acked);
    if (!num(raw.acked) || acked < 0 || acked > guesses.length) acked = guesses.length;
    var pending = isObject(raw.pending) ? raw.pending : {};
    var run = {
      mode: mode.id,
      ids: raw.ids.slice(),
      guesses: guesses,
      acked: acked,
      pending: { pin: cleanPoint(pending.pin), hint: pending.hint === true }
    };
    if (num(raw.day)) {
      run.day = Math.floor(raw.day);
    } else {
      if (LENGTHS.indexOf(raw.length) === -1) return null;
      run.length = raw.length;
      run.seed = num(raw.seed) ? raw.seed : 0;
      if (raw.study === true) run.study = true;
      if (raw.recorded === true) run.recorded = true;
    }
    return run;
  }

  // ==========================================================================
  // Stats
  // ==========================================================================

  var BUCKETS = C.PERCENT_LABELS.length;

  // A score as a whole percentage of the most it could have been.
  function percent(score, max) {
    if (!num(score) || !num(max) || max <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round(score / max * 100)));
  }

  // Chart bucket (PERCENT_LIMITS) for a percentage.
  function percentBucket(pct) {
    var b = 0;
    C.PERCENT_LIMITS.forEach(function (limit) { if (pct >= limit) b++; });
    return b;
  }

  /*
   * One mode's stats, cleaned:
   *   { daily, best, history, bands }
   *     daily    the Daily record (as js/core.js cleanStats keeps it; scores
   *              are the mode's own points)
   *     best     Unlimited best score by run length (5, 10, 0 = Endless)
   *     history  the last C.HISTORY Unlimited runs, newest first:
   *              { length, score, max, rounds, date }
   *     bands    how many counted rounds fell in each distance band
   */
  function cleanModeStats(raw, cleanStats) {
    raw = isObject(raw) ? raw : {};
    var out = { daily: cleanStats(raw.daily, BUCKETS), best: {}, history: [], bands: [] };
    var best = isObject(raw.best) ? raw.best : {};
    LENGTHS.forEach(function (len) {
      if (num(best[len]) && best[len] >= 0) out.best[len] = Math.round(best[len]);
    });
    (Array.isArray(raw.history) ? raw.history : []).forEach(function (h) {
      if (isObject(h) && LENGTHS.indexOf(h.length) !== -1 && num(h.score) && h.score >= 0 &&
          num(h.rounds) && h.rounds >= 0 && num(h.date) && out.history.length < C.HISTORY) {
        var entry = { length: h.length, score: Math.round(h.score), rounds: Math.round(h.rounds), date: h.date };
        if (num(h.max) && h.max > 0) entry.max = Math.round(h.max);
        out.history.push(entry);
      }
    });
    var bands = Array.isArray(raw.bands) ? raw.bands : [];
    for (var i = 0; i < C.BANDS.length; i++) out.bands.push(num(bands[i]) && bands[i] >= 0 ? Math.floor(bands[i]) : 0);
    return out;
  }

  // Every mode's stats: { <mode id>: cleanModeStats }. Unknown modes are
  // dropped.
  function cleanAllStats(raw, cleanStats) {
    raw = isObject(raw) ? raw : {};
    var out = {};
    C.MODES.forEach(function (m) { out[m.id] = cleanModeStats(raw[m.id], cleanStats); });
    return out;
  }

  /*
   * The player's choices on the mode screen:
   *   { lastMode, length, study, tried }
   */
  function cleanPrefs(raw) {
    raw = isObject(raw) ? raw : {};
    var ids = C.MODES.map(function (m) { return m.id; });
    return {
      lastMode: ids.indexOf(raw.lastMode) !== -1 ? raw.lastMode : null,
      length: LENGTHS.indexOf(raw.length) !== -1 ? raw.length : LENGTHS[0],
      study: raw.study === true,
      tried: (Array.isArray(raw.tried) ? raw.tried : []).filter(function (id, i, a) {
        return ids.indexOf(id) !== -1 && a.indexOf(id) === i;
      }),
      screen: raw.screen === "run" ? "run" : "modes"
    };
  }

  /*
   * The mode to suggest to a player: the first available mode, in the
   * screen's order, that they haven't tried. null once they've tried them
   * all.
   */
  function recommended(modes, prefs) {
    for (var i = 0; i < modes.list.length; i++) {
      var m = modes.list[i];
      if (m.available && prefs.tried.indexOf(m.id) === -1) return m.id;
    }
    return null;
  }

  // ==========================================================================
  // Saves from before modes
  // ==========================================================================

  /*
   * Bearings before modes kept, under the cebear:v1: prefix:
   *   bearings:stats      the daily record, scores out of 1,000
   *   bearings:daily      today's run: { day, ids, guesses, acked, pending }
   *   bearings:unlimited  { run, seen, prefs: { length, kinds }, history,
   *                         best: { <length>: score } }
   * Runs used the "all" kinds (now Variety) or one kind of place (now
   * Country, City, or Landmark).
   *
   * migrate(old, modes, cleanStats) turns those into the new form:
   *   { overall, stats, daily, unlimited, prefs }
   *     overall    the overall record, scores as percentages
   *     stats      cleanAllStats, with the old record as Variety's Daily
   *                and the old Unlimited runs under their modes
   *     daily      { <mode>: run }   the old daily run, as Variety's
   *     unlimited  { <mode>: { run, seen } }
   *     prefs      cleanPrefs, with the modes already played marked tried
   *                and the one played last as lastMode
   * Anything missing or broken is left out, never guessed. The old keys are
   * left as they were.
   */
  var OLD_KINDS = { all: "variety", countries: "country", cities: "city", landmarks: "landmark" };

  function migrate(old, modes, cleanStats) {
    old = isObject(old) ? old : {};
    var out = { overall: null, stats: cleanAllStats(null, cleanStats), daily: {}, unlimited: {}, prefs: cleanPrefs(null) };
    var tried = [];

    // The daily record: Variety's own, and the overall one in percent.
    var oldStats = cleanStats(old.stats, BUCKETS);
    if (oldStats.played > 0) {
      out.stats.variety.daily = oldStats;
      var overall = cleanStats(JSON.parse(JSON.stringify(oldStats)), BUCKETS);
      // Old daily scores were out of 1,000 (five rounds of 200).
      if (overall.best !== null) overall.best = percent(overall.best, 1000);
      overall.total = Math.round(overall.total / 10);
      out.overall = overall;
      tried.push("variety");
    }

    // The daily run carries on as Variety's.
    var variety = modes.byId.variety;
    if (isObject(old.daily) && num(old.daily.day)) {
      var d = cleanRun(old.daily, variety);
      if (d && d.ids.length === C.ROUNDS) {
        out.daily.variety = d;
        if (d.guesses.length && tried.indexOf("variety") === -1) tried.push("variety");
      }
    }

    // Unlimited: the run in progress, the places seen, history, and bests.
    var u = isObject(old.unlimited) ? old.unlimited : null;
    if (u) {
      var seen = Array.isArray(u.seen) ? u.seen.filter(function (id) { return typeof id === "string"; }) : [];
      var runMode = isObject(u.run) ? OLD_KINDS[u.run.kinds] : null;
      Object.keys(OLD_KINDS).forEach(function (k) {
        var m = modes.byId[OLD_KINDS[k]];
        if (!m) return;
        var mine = seen.filter(function (id) { return !!m.get(id); });
        var entry = { run: null, seen: mine };
        if (runMode === m.id && u.run.day === undefined) {
          var r = cleanRun(u.run, m);
          if (r) entry.run = r;
        }
        if (entry.run || (k === "all" && mine.length)) out.unlimited[m.id] = entry;
      });

      var history = Array.isArray(u.history) ? u.history : [];
      history.forEach(function (h) {
        if (!isObject(h) || !OLD_KINDS[h.kinds]) return;
        var m = OLD_KINDS[h.kinds];
        if (LENGTHS.indexOf(h.length) === -1 || !num(h.score) || h.score < 0 || !num(h.rounds) || h.rounds < 0 || !num(h.date)) return;
        var list = out.stats[m].history;
        if (list.length >= C.HISTORY) return;
        var entry = { length: h.length, score: Math.round(h.score), rounds: Math.round(h.rounds), date: h.date };
        if (h.length) entry.max = h.length * C.MAX;
        list.push(entry);
        if (tried.indexOf(m) === -1) tried.push(m);
      });

      // Old bests were kept per length, whatever the kinds. A best that
      // matches a finished run in the history goes to that run's mode;
      // otherwise it goes to Variety.
      var best = isObject(u.best) ? u.best : {};
      LENGTHS.forEach(function (len) {
        if (!num(best[len]) || best[len] < 0) return;
        var score = Math.round(best[len]);
        var owner = "variety";
        for (var i = 0; i < history.length; i++) {
          var h = history[i];
          if (isObject(h) && h.length === len && Math.round(h.score) === score && OLD_KINDS[h.kinds] &&
              (len === 0 || h.rounds >= len)) {
            owner = OLD_KINDS[h.kinds];
            break;
          }
        }
        var have = out.stats[owner].best[len];
        if (have === undefined || score > have) out.stats[owner].best[len] = score;
      });

      var prefs = isObject(u.prefs) ? u.prefs : {};
      if (LENGTHS.indexOf(prefs.length) !== -1) out.prefs.length = prefs.length;
    }

    out.prefs.tried = tried;
    // The old game was the mix that's now Variety, unless the player's
    // Unlimited run was of one kind.
    if (runMode && out.unlimited[runMode] && out.unlimited[runMode].run) out.prefs.lastMode = runMode;
    else if (tried.indexOf("variety") !== -1) out.prefs.lastMode = "variety";
    return out;
  }

  return {
    KIND_LABELS: KIND_LABELS,
    configFor: configFor,
    placeItem: placeItem,
    makePool: makePool,
    buildModes: buildModes,
    dealFrom: dealFrom,
    scoreConfig: scoreConfig,
    strikeKm: strikeKm,
    maxFor: maxFor,
    scoreItem: scoreItem,
    isStrike: isStrike,
    cleanRun: cleanRun,
    percent: percent,
    percentBucket: percentBucket,
    cleanModeStats: cleanModeStats,
    cleanAllStats: cleanAllStats,
    cleanPrefs: cleanPrefs,
    recommended: recommended,
    migrate: migrate
  };
});
