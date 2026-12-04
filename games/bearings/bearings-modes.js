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

  var KIND_LABELS = {
    country: "Country", city: "City", landmark: "Landmark", capital: "Capital",
    halfway: "Halfway between", antipode: "Opposite of", land: "Coordinates", sea: "Coordinates",
    flag: "Flag", clue: "Clue", water: "Water", island: "Island", peak: "Peak", range: "Range", river: "River"
  };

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

  // ==========================================================================
  // Generated items: Halfway, Antipode, Coordinates
  // ==========================================================================

  var RAD = Math.PI / 180;

  // The point halfway along the shortest route between a and b.
  function midpoint(a, b) {
    var la1 = a[1] * RAD, lo1 = a[0] * RAD, la2 = b[1] * RAD, lo2 = b[0] * RAD;
    var x = Math.cos(la1) * Math.cos(lo1) + Math.cos(la2) * Math.cos(lo2);
    var y = Math.cos(la1) * Math.sin(lo1) + Math.cos(la2) * Math.sin(lo2);
    var z = Math.sin(la1) + Math.sin(la2);
    return [round4(Math.atan2(y, x) / RAD), round4(Math.atan2(z, Math.sqrt(x * x + y * y)) / RAD)];
  }

  // The point on the opposite side of the Earth.
  function antipode(p) {
    var lon = p[0] > 0 ? p[0] - 180 : p[0] + 180;
    return [round4(lon), round4(-p[1])];
  }

  function round4(v) {
    return Math.round(v * 10000) / 10000;
  }

  /*
   * What's at a point, for a generated round's fact: the name of the
   * country it's in, or null at sea. Places that aren't Country rounds
   * themselves (disputed or excluded areas), and contested zones, are
   * just "land", never named.
   */
  // (A point at sea gets a country of its own, "sea:<id>", so two sea
  // rounds can share a day.)
  function whatsAt(world, places, at) {
    var f = B.featureAt(world, at);
    if (!f) return { land: false, country: null, name: null };
    var named = !B.zonesAt(world, at).length && places.names[f.id];
    return { land: true, country: f.id, name: named ? places.names[f.id] : null };
  }

  function placeLine(lead, w) {
    if (w.name) return lead + " in " + B.inName(w.name) + ".";
    return lead + (w.land ? " on land." : " out at sea.");
  }

  // Latitude and longitude as whole degrees: "35°N, 139°E".
  function formatCoords(lat, lon) {
    var la = lat === 0 ? "0°" : Math.abs(lat) + "°" + (lat > 0 ? "N" : "S");
    var lo = lon === 0 || Math.abs(lon) === 180 ? Math.abs(lon) + "°" : Math.abs(lon) + "°" + (lon > 0 ? "E" : "W");
    return la + ", " + lo;
  }

  // Cities well known enough to steer by: difficulty 1 and 2.
  function guideCities(places) {
    return (places.byType.city || []).filter(function (c) { return c.difficulty <= 2; });
  }

  /*
   * Halfway: pairs of well-known cities in different countries, 2,000 to
   * 12,000 km apart; the answer is the point halfway along the shortest
   * route. The pairs are drawn once with a fixed seed, so every player
   * has the same pool. ids are hw~<city>~<city>.
   */
  var HALFWAY = { pairs: 360, minKm: 2000, maxKm: 12000, perCity: 3, seed: "bearings:halfway:pairs" };

  function halfwayItems(places, world, modeId) {
    var cities = guideCities(places);
    var rand = B.mulberry32(B.hash(HALFWAY.seed));
    var uses = {};
    var done = {};
    var out = [];
    for (var tries = 0; out.length < HALFWAY.pairs && tries < HALFWAY.pairs * 200; tries++) {
      var a = cities[Math.floor(rand() * cities.length)];
      var b = cities[Math.floor(rand() * cities.length)];
      if (a === b || a.country === b.country) continue;
      if ((uses[a.id] || 0) >= HALFWAY.perCity || (uses[b.id] || 0) >= HALFWAY.perCity) continue;
      var key = a.id < b.id ? a.id + "~" + b.id : b.id + "~" + a.id;
      if (done[key]) continue;
      var km = B.distanceKm(a.at, b.at);
      if (km < HALFWAY.minKm || km > HALFWAY.maxKm) continue;
      done[key] = true;
      uses[a.id] = (uses[a.id] || 0) + 1;
      uses[b.id] = (uses[b.id] || 0) + 1;
      out.push(halfwayItem(a, b, places, world, modeId));
    }
    return out;
  }

  function halfwayItem(a, b, places, world, modeId) {
    var mid = midpoint(a.at, b.at);
    var w = whatsAt(world, places, mid);
    var ca = places.countryName(a.country), cb = places.countryName(b.country);
    var difficulty = Math.min(3, Math.max(a.difficulty, b.difficulty) + (B.distanceKm(a.at, b.at) > 8000 ? 1 : 0));
    return {
      id: "hw~" + a.id + "~" + b.id,
      kind: "halfway",
      mode: modeId,
      generated: true,
      name: "Halfway point",
      title: "Halfway from " + a.name + " to " + b.name,
      prompt: { label: "Halfway between", text: a.name + " and " + b.name, sub: "in " + B.inName(ca) + " and " + B.inName(cb) },
      target: { type: "point", at: mid },
      center: mid.slice(),
      country: w.country || "sea:" + a.id + "~" + b.id,
      difficulty: difficulty,
      fact: placeLine("The halfway point is", w) + " The line shows the shortest route between the two cities.",
      guides: { points: [a.at.slice(), b.at.slice()], line: true, frame: true }
    };
  }

  /*
   * Antipode: the point on the opposite side of the Earth from a
   * well-known city. ids are ap~<city>.
   */
  function antipodeItems(places, world, modeId) {
    return guideCities(places).map(function (c) {
      var at = antipode(c.at);
      var w = whatsAt(world, places, at);
      return {
        id: "ap~" + c.id,
        kind: "antipode",
        mode: modeId,
        generated: true,
        name: "Opposite point",
        title: "Opposite " + c.name + ", " + places.countryName(c.country),
        prompt: { label: "Opposite of", text: c.name, sub: "in " + B.inName(places.countryName(c.country)) },
        target: { type: "point", at: at },
        center: at.slice(),
        country: w.country || "sea:" + c.id,
        difficulty: c.difficulty,
        fact: placeLine("The point opposite " + c.name + " is", w),
        guides: { points: [c.at.slice()], line: false, frame: false }
      };
    });
  }

  /*
   * Coordinates: whole-degree points from 60°S to 75°N, some on land and
   * some at sea (kinds "land" and "sea"), drawn once with a fixed seed.
   * ids are co~<lat>~<lon>.
   */
  var COORDS = { land: 600, sea: 300, south: -60, north: 75, seed: "bearings:coords:points" };

  function coordItems(places, world, modeId) {
    var rand = B.mulberry32(B.hash(COORDS.seed));
    var want = { land: COORDS.land, sea: COORDS.sea };
    var have = { land: 0, sea: 0 };
    var done = {};
    var out = [];
    for (var tries = 0; (have.land < want.land || have.sea < want.sea) && tries < 200000; tries++) {
      var lat = COORDS.south + Math.floor(rand() * (COORDS.north - COORDS.south + 1));
      var lon = -180 + Math.floor(rand() * 360);
      var id = "co~" + lat + "~" + lon;
      if (done[id]) continue;
      var w = whatsAt(world, places, [lon, lat]);
      var kind = w.land ? "land" : "sea";
      if (have[kind] >= want[kind]) continue;
      done[id] = true;
      have[kind]++;
      var label = formatCoords(lat, lon);
      out.push({
        id: id,
        kind: kind,
        mode: modeId,
        generated: true,
        name: label,
        title: label,
        prompt: { label: "Coordinates", text: label, sub: "latitude, longitude" },
        target: { type: "point", at: [lon, lat] },
        center: [lon, lat],
        country: w.country || "sea:" + id,
        difficulty: w.land ? 2 : 3,
        fact: placeLine("This point is", w)
      });
    }
    return out;
  }

  var GENERATORS = { halfway: halfwayItems, antipode: antipodeItems, coords: coordItems };

  // ==========================================================================
  // Shapes: seas, lakes, islands, ranges, rivers, peaks (geo.js)
  // ==========================================================================

  /*
   * Items for one list of geo.js (water, islands, relief). Each entry has
   * id, name, what (the prompt's label), difficulty, fact, at (a point on
   * or inside it), and one of area (polygons), line (a river), or nothing
   * (a peak: just at). Shapes are decoded when the mode is first used.
   */
  function geoItems(list, q, modeId, kindOf) {
    return (list || []).map(function (g) {
      var shape = g.area || g.line ? B.loadShape(g, q) : null;
      var target = shape ? { type: shape.type, shape: shape } : { type: "point", at: g.at.slice() };
      return {
        id: g.id,
        kind: kindOf(g),
        mode: modeId,
        name: g.name,
        title: g.name,
        inName: g.the ? "the " + g.name : g.name,
        prompt: { label: g.what, text: g.name, sub: g.sub || "" },
        target: target,
        center: g.at.slice(),
        // Its own key: shapes don't belong to one country.
        country: "geo:" + g.id,
        difficulty: g.difficulty,
        fact: g.fact,
        extent: shape ? extentOf(shape, g.at) : 0,
        km2: g.km2 || 0
      };
    });
  }

  // How far (radians) a shape reaches from its label point, for framing
  // the reveal.
  function extentOf(shape, at) {
    var most = 0;
    shape.edges.forEach(function (e) {
      for (var i = 0; i < e.raw.length; i += 4) most = Math.max(most, B.distanceKm(at, e.raw[i]));
    });
    return most / C.EARTH_KM;
  }

  var GEO_SOURCES = {
    water: function (geo, modeId) { return geoItems(geo.water, geo.q, modeId, function () { return "water"; }); },
    islands: function (geo, modeId) { return geoItems(geo.islands, geo.q, modeId, function () { return "island"; }); },
    relief: function (geo, modeId) { return geoItems(geo.relief, geo.q, modeId, function (g) { return g.what.toLowerCase(); }); }
  };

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
   *   sources  { places } (BearingsCore.loadPlaces), geo (geo.js) for the
   *            shape modes, flags (flags.js) for Flag, and clues
   *            (clues.js) for Clue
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
      // Generated rounds are made the first time the mode is used, so
      // the page doesn't wait for them.
      if (places && cfg.generate) {
        return makeMode(cfg, function () { return makePool(GENERATORS[cfg.generate](places, world, cfg.id)); }, world, null);
      }
      // Flag: the countries with a flag in flags.js, asked by their flag.
      if (cfg.flags) {
        var flagItems = [];
        if (places && sources.flags) {
          (places.byType.country || []).forEach(function (p) {
            var spec = sources.flags[p.country];
            if (!spec || !B.flagShapes(spec)) return;
            var it = placeItem(p, places, cfg.id);
            it.prompt = { label: KIND_LABELS.flag, text: "Whose flag is this?", sub: spec.desc, flag: p.country };
            flagItems.push(it);
          });
        }
        return makeMode(cfg, makePool(flagItems), world, null);
      }
      // Clue: the countries with clues in clues.js.
      if (cfg.clues) {
        var clueItems = [];
        if (places && sources.clues) {
          (places.byType.country || []).forEach(function (p) {
            var list = sources.clues[p.id];
            if (!Array.isArray(list) || list.length !== cfg.clues.max.length) return;
            var it = placeItem(p, places, cfg.id);
            it.prompt = { label: KIND_LABELS.clue, text: "Which country is this?", sub: "", clues: list.slice() };
            clueItems.push(it);
          });
        }
        return makeMode(cfg, makePool(clueItems), world, null);
      }
      // So are shapes from geo.js.
      if (cfg.geo) {
        if (!sources.geo || !sources.geo[cfg.geo]) return makeMode(cfg, makePool([]), world, null);
        return makeMode(cfg, function () { return makePool(GEO_SOURCES[cfg.geo](sources.geo, cfg.id)); }, world, null);
      }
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
  function makeMode(cfg, source, world, retired) {
    retired = retired || makePool([]);
    // source is the pool, or a function that makes it (generated modes).
    var pool = typeof source === "function" ? null : source;
    var ready = function () {
      if (!pool) pool = source();
      return pool;
    };
    var perDay = cfg.mix.reduce(function (most, day) {
      return Math.max(most, day.reduce(function (a, b) { return a + b; }, 0));
    }, 0);
    // A generated mode always has enough rounds (the tests check); a
    // listed one needs enough places of each kind for a day.
    var enough = !pool || cfg.kinds.every(function (kind, t) {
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
      world: world,
      rounds: perDay,
      available: (!pool || pool.all.length > 0) && enough,
      get: function (id) {
        if (typeof id !== "string") return null;
        var p = ready();
        if (Object.prototype.hasOwnProperty.call(p.byId, id)) return p.byId[id];
        return Object.prototype.hasOwnProperty.call(retired.byId, id) ? retired.byId[id] : null;
      },
      daily: function (day) {
        return B.dailyPicks(ready(), plan, day, orderSeed);
      },
      deal: function (seen, previous, rand) {
        return dealFrom(ready(), seen, previous, rand);
      },
      unseen: function (seen) {
        var s = {};
        (seen || []).forEach(function (id) { s[id] = true; });
        return ready().all.filter(function (it) { return !s[it.id]; }).length;
      }
    };
    Object.defineProperty(mode, "pool", { enumerable: true, get: ready });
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
    } else if (t.type === "area" || t.type === "line") {
      // Inside an area, or within fullKm of its edge or of a line, is full
      // marks; otherwise the distance to the nearest edge counts.
      var s = B.shapeDistance(t.shape, pin);
      var near = !s.inside && s.km <= (sc.fullKm || 0);
      r = { km: s.km, inside: s.inside || near, how: s.inside ? "inside" : near ? "close" : "outside", target: s.inside ? null : s.nearest };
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

  // How many clues a Clue round showed: 1 to the mode's most.
  function clueCount(modeCfg, n) {
    var most = modeCfg.clues ? modeCfg.clues.max.length : 1;
    return typeof n === "number" && n >= 1 && n <= most ? Math.floor(n) : 1;
  }

  /*
   * Scores a saved guess { pin, hint, clues } for an item of a mode. In
   * Clue, the round's most points depend on how many clues it showed.
   */
  function scoreGuess(world, modeCfg, item, guess) {
    var sc = scoreConfig(modeCfg, item.kind);
    if (modeCfg.clues) {
      var n = clueCount(modeCfg, guess.clues);
      var copy = {};
      Object.keys(sc).forEach(function (k) { copy[k] = sc[k]; });
      copy.max = modeCfg.clues.max[n - 1];
      var r = scoreItem(world, item, guess.pin, false, copy);
      r.clues = n;
      return r;
    }
    return scoreItem(world, item, guess.pin, guess.hint, sc);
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
   *     (Clue adds clues, how many were shown, to each guess and to pending)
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
      var clean = { pin: pin, hint: g.hint === true };
      if (mode.cfg.clues) clean.clues = clueCount(mode.cfg, g.clues);
      guesses.push(clean);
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
    if (mode.cfg.clues) run.pending.clues = clueCount(mode.cfg, pending.clues);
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
    scoreGuess: scoreGuess,
    clueCount: clueCount,
    isStrike: isStrike,
    cleanRun: cleanRun,
    percent: percent,
    percentBucket: percentBucket,
    midpoint: midpoint,
    antipode: antipode,
    formatCoords: formatCoords,
    cleanModeStats: cleanModeStats,
    cleanAllStats: cleanAllStats,
    cleanPrefs: cleanPrefs,
    recommended: recommended,
    migrate: migrate
  };
});
