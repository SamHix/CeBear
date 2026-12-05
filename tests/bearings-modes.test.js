// Unit tests for Bearings modes: the mode table, each mode's daily pick
// and scoring, saved runs, stats, and moving saves from before modes.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../games/bearings/bearings-core.js");
const M = require("../games/bearings/bearings-modes.js");
const C = require("../games/bearings/bearings-config.js");
const core = require("../js/core.js");
const world = B.loadBorders(require("../games/bearings/borders.js"));
const places = B.loadPlaces(require("../games/bearings/places.js"), world);
const geo = require("../games/bearings/geo.js");
const flags = require("../games/bearings/flags.js");
const clues = require("../games/bearings/clues.js");
const modes = M.buildModes({ places, geo, flags, clues }, world);

function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test("the mode table is complete and consistent", () => {
  const ids = new Set();
  const accents = new Set();
  for (const m of C.MODES) {
    assert.match(m.id, /^[a-z]+$/, m.id);
    assert.ok(!ids.has(m.id), "repeated id " + m.id);
    ids.add(m.id);
    assert.ok(!accents.has(m.accent), "repeated accent " + m.accent);
    accents.add(m.accent);
    assert.ok(["Easy", "Medium", "Hard", "Expert"].includes(m.level), m.id + " level");
    assert.ok(m.name && m.blurb && m.icon, m.id + " text");
    assert.ok(m.blurb.length <= 60, m.id + " blurb fits one line");
    assert.ok(Array.isArray(m.kinds) && m.kinds.length, m.id + " kinds");
    for (const day of m.mix) {
      assert.equal(day.length, m.kinds.length, m.id + " mix matches kinds");
      assert.equal(day.reduce((a, b) => a + b, 0), C.ROUNDS, m.id + " has five rounds a day");
    }
    // Every kind in a mode is worth the same, so a day's total is fair.
    const maxes = new Set(m.kinds.map((kind) => M.scoreConfig(m, kind).max));
    assert.equal(maxes.size, 1, m.id + " kinds share one maximum");
    for (const kind of m.kinds) {
      const sc = M.scoreConfig(m, kind);
      assert.ok(sc && sc.max > 0 && sc.k > 0 && sc.fullKm >= 0 && sc.hint >= 0 && sc.hint < sc.max, m.id + "/" + kind + " score");
      assert.ok(M.strikeKm(m, kind) > 0, m.id + " strike");
    }
    // Dark icons sit on the accent: 4.5:1 or better.
    assert.ok(contrast(m.accent, "#17112E") >= 4.5, m.id + " accent contrast " + contrast(m.accent, "#17112E").toFixed(2));
  }
});

test("modes built from places.js are available and hold only their kinds", () => {
  for (const m of modes.list) {
    assert.ok(m.available, m.id + " available");
    for (const it of m.pool.all) assert.ok(m.cfg.kinds.includes(it.kind), m.id + " " + it.id);
  }
  assert.equal(modes.byId.country.pool.all.length, places.byType.country.length);
  assert.equal(modes.byId.variety.pool.all.length, places.all.length);
});

test("an item's prompt has the place's name and its result title adds the country", () => {
  const city = modes.byId.city.pool.all[0];
  assert.equal(city.prompt.text, city.name);
  assert.match(city.title, /, /);
  assert.equal(city.target.type, "point");
  const country = modes.byId.country.pool.all[0];
  assert.equal(country.target.type, "country");
  assert.equal(country.prompt.sub, "");
});

test("Variety's daily five are the original daily five", () => {
  for (let day = -3; day < 400; day += 7) {
    assert.deepEqual(modes.byId.variety.daily(day), B.dailyIds(places, day), "day " + day);
  }
});

test("each mode's daily pick is fixed, five long, and one per country", () => {
  for (const m of modes.list) {
    for (let day = 0; day < 120; day++) {
      const ids = m.daily(day);
      assert.equal(ids.length, 5, m.id + " day " + day);
      assert.deepEqual(m.daily(day), ids);
      const countries = ids.map((id) => m.get(id).country);
      assert.equal(new Set(countries).size, 5, m.id + " day " + day + " countries");
      assert.ok(ids.filter((id) => m.get(id).difficulty === 3).length <= 2, m.id + " hard");
    }
  }
});

test("single-kind modes go through their places before repeating, with long gaps", () => {
  for (const id of ["country", "city", "landmark"]) {
    const m = modes.byId[id];
    const n = m.pool.all.length;
    const last = new Map();
    // Skipped places use up turns, so a pass ends a few days before n / 5.
    const clean = Math.floor(n / 5) - 4;
    for (let day = 0; day < Math.floor(n / 5) * 3; day++) {
      for (const pid of m.daily(day)) {
        if (last.has(pid)) {
          assert.ok(day >= clean, id + ": " + pid + " repeats on day " + day);
          // A place sits out at least a third of its pool's turns.
          assert.ok(day - last.get(pid) >= n / 18, id + ": " + pid + " back after " + (day - last.get(pid)) + " days");
        }
        last.set(pid, day);
      }
    }
    assert.equal(last.size, n, id + ": every place gets a turn");
  }
});

test("Capital: one capital per country, none split, moved, or disputed, and City leaves them out", () => {
  const cap = modes.byId.capital;
  const countries = new Set();
  for (const it of cap.pool.all) {
    assert.equal(it.kind, "capital");
    assert.ok(!countries.has(it.country), "two capitals for " + it.country);
    countries.add(it.country);
    assert.match(it.prompt.sub, /^capital of /);
    assert.equal(it.target.type, "point");
  }
  // Countries whose capital is split between cities, has moved or is
  // moving, or is disputed (see NEEDS_REVIEW.md) have no round.
  for (const a3 of ["BOL", "ZAF", "NLD", "CIV", "BEN", "TZA", "LKA", "MYS", "MMR", "SWZ", "BDI", "YEM", "IDN", "EGY", "SDN",
    "ISR", "PSX", "KOS", "TWN", "SOL", "SAH", "CHE", "PLW", "GNQ", "CYP", "MCO", "SGP", "VAT", "SDS"]) {
    assert.ok(!countries.has(a3), a3 + " should have no capital round");
  }
  assert.ok(cap.pool.all.length >= 150, String(cap.pool.all.length));
  // City doesn't deal a capital, but a run saved before Capital existed
  // can still hold one.
  const city = modes.byId.city;
  for (const c of places.capitals) {
    if (c.city) assert.ok(!city.pool.byId[c.city], c.city + " is still dealt in City");
  }
  assert.ok(city.get("paris"), "an old City run with Paris still loads");
  assert.ok(modes.byId.variety.pool.byId.paris, "Variety keeps its cities");
  const seen = [];
  const rand = B.mulberry32(3);
  for (let i = 0; i < city.pool.all.length; i++) seen.push(city.deal(seen, null, rand).id);
  assert.ok(seen.every((id) => city.pool.byId[id]));
});

test("Capital: full marks within 15 km, then the mode's falloff", () => {
  const m = C.MODES.find((x) => x.id === "capital");
  const it = modes.byId.capital.get("new-delhi");
  assert.equal(it.name, "New Delhi");
  assert.equal(it.title, "New Delhi, India");
  const near = M.scoreItem(world, it, B.destination(it.target.at, 14.9, 120), false, m.score);
  assert.equal(near.points, 200);
  assert.equal(near.how, "close");
  const off = M.scoreItem(world, it, B.destination(it.target.at, 15 + 300, 120), false, m.score);
  assert.equal(off.points, B.curveWith(300, 200, m.score.k));
  assert.equal(M.scoreItem(world, it, B.destination(it.target.at, 5, 0), true, m.score).points, 200 - m.score.hint);
});

test("Blind: countries and cities out of 300, each kind with its own falloff", () => {
  const cfg = C.MODES.find((m) => m.id === "blind");
  const blind = modes.byId.blind;
  assert.equal(cfg.borders, false);
  assert.deepEqual(Object.keys(blind.pool.byType).sort(), ["city", "country"]);
  for (let day = 0; day < 6; day++) {
    const kinds = blind.daily(day).map((id) => blind.get(id).kind);
    const want = cfg.mix[day % cfg.mix.length];
    assert.equal(kinds.filter((k) => k === "country").length, want[0], "day " + day);
    assert.equal(kinds.filter((k) => k === "city").length, want[1], "day " + day);
  }
  const city = M.scoreConfig(cfg, "city");
  const country = M.scoreConfig(cfg, "country");
  assert.equal(city.k, 1000);
  assert.equal(country.k, 1200);
  assert.equal(M.strikeKm(cfg, "city"), 1500);
  assert.equal(M.strikeKm(cfg, "country"), 2000);
  const france = blind.get("france");
  const inside = M.scoreItem(world, france, [2.35, 46.5], true, country);
  assert.equal(inside.points, 300 - 60);
  assert.equal(inside.max, 300);
  const paris = blind.get("paris");
  assert.equal(M.scoreItem(world, paris, B.destination(paris.target.at, 9.5, 10), false, city).points, 300);
});

test("midpoints and antipodes, across the date line and the poles", () => {
  const near = (a, b) => Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3;
  assert.ok(near(M.midpoint([0, 0], [90, 0]), [45, 0]));
  const dl = M.midpoint([170, 10], [-170, 10]);
  assert.ok(Math.abs(Math.abs(dl[0]) - 180) < 1e-3 && dl[1] > 10, String(dl));
  // The halfway point of a long east-west route bends toward the pole.
  assert.ok(M.midpoint([-74, 40.7], [139.7, 35.7])[1] > 60);
  // It is equally far from both ends, and half the whole way.
  const a = [-0.13, 51.5], b = [151.2, -33.9];
  const m = M.midpoint(a, b);
  assert.ok(Math.abs(B.distanceKm(a, m) - B.distanceKm(m, b)) < 1);
  assert.ok(Math.abs(B.distanceKm(a, m) * 2 - B.distanceKm(a, b)) < 1);
  assert.deepEqual(M.antipode([2.35, 48.85]), [-177.65, -48.85]);
  assert.deepEqual(M.antipode([-58.4, -34.6]), [121.6, 34.6]);
  assert.ok(Math.abs(B.distanceKm([2.35, 48.85], M.antipode([2.35, 48.85])) - Math.PI * 6371.0088) < 1);
  assert.equal(M.formatCoords(35, 139), "35°N, 139°E");
  assert.equal(M.formatCoords(-12, -77), "12°S, 77°W");
  assert.equal(M.formatCoords(0, 0), "0°, 0°");
  assert.equal(M.formatCoords(5, -180), "5°N, 180°");
});

test("Halfway: fixed pairs of well-known cities in different countries, 2,000 to 12,000 km apart", () => {
  const m = modes.byId.halfway;
  assert.ok(m.pool.all.length >= 300, String(m.pool.all.length));
  const uses = {};
  const pairs = new Set();
  for (const it of m.pool.all) {
    const [, ida, idb] = it.id.split("~");
    const a = places.byId[ida], b = places.byId[idb];
    assert.ok(a && b && a.type === "city" && b.type === "city", it.id);
    assert.notEqual(a.country, b.country, it.id);
    assert.ok(a.difficulty <= 2 && b.difficulty <= 2, it.id);
    const km = B.distanceKm(a.at, b.at);
    assert.ok(km >= 2000 && km <= 12000, it.id + " " + km);
    const key = [ida, idb].sort().join("~");
    assert.ok(!pairs.has(key), "repeated pair " + key);
    pairs.add(key);
    uses[ida] = (uses[ida] || 0) + 1;
    uses[idb] = (uses[idb] || 0) + 1;
    assert.deepEqual(it.target.at, M.midpoint(a.at, b.at));
    assert.equal(it.prompt.text, a.name + " and " + b.name);
    assert.equal(it.generated, true);
    assert.equal(it.guides.points.length, 2);
  }
  assert.ok(Math.max(...Object.values(uses)) <= 3);
  // The same pool every time it's built.
  const again = M.buildModes({ places, geo, flags, clues }, world).byId.halfway;
  assert.deepEqual(again.pool.all.map((it) => it.id), m.pool.all.map((it) => it.id));
  const sc = C.MODES.find((x) => x.id === "halfway").score;
  const it = m.pool.all[0];
  assert.equal(M.scoreItem(world, it, B.destination(it.target.at, 49, 200), false, sc).points, 200);
  assert.equal(M.scoreItem(world, it, B.destination(it.target.at, 150, 200), false, sc).points, B.curveWith(100, 200, sc.k));
});

test("Antipode: the opposite point of each well-known city", () => {
  const m = modes.byId.antipode;
  assert.equal(m.pool.all.length, places.byType.city.filter((c) => c.difficulty <= 2).length);
  for (const it of m.pool.all) {
    const c = places.byId[it.id.slice(3)];
    assert.ok(c, it.id);
    assert.deepEqual(it.target.at, M.antipode(c.at));
    assert.equal(it.prompt.text, c.name);
    assert.match(it.fact, /^The point opposite /);
  }
  assert.equal(C.MODES.find((x) => x.id === "antipode").score.max * 5, 1250);
});

test("Coordinates: whole degrees from 60°S to 75°N, at least three on land each day", () => {
  const cfg = C.MODES.find((x) => x.id === "coords");
  const m = modes.byId.coords;
  assert.equal(cfg.grid, true);
  for (const it of m.pool.all) {
    const [, lat, lon] = it.id.split("~").map(Number);
    assert.ok(Number.isInteger(lat) && Number.isInteger(lon) && lat >= -60 && lat <= 75 && lon >= -180 && lon < 180, it.id);
    assert.deepEqual(it.target.at, [lon, lat]);
    assert.equal(it.prompt.text, M.formatCoords(lat, lon));
    assert.equal(it.kind === "land", !!B.featureAt(world, [lon, lat]), it.id);
  }
  for (let day = -5; day < 60; day++) {
    const land = m.daily(day).filter((id) => m.get(id).kind === "land").length;
    assert.ok(land >= 3, "day " + day + ": " + land + " on land");
  }
});

test("generated facts name only countries that are rounds themselves", () => {
  const named = new Set(places.byType.country.map((p) => p.name));
  for (const id of ["halfway", "antipode", "coords"]) {
    for (const it of modes.byId[id].pool.all) {
      const m = / is in (?:the )?(.+?)\./.exec(it.fact);
      if (m) assert.ok(named.has(m[1]) || named.has("the " + m[1]), it.id + ": " + it.fact);
      else assert.match(it.fact, / (on land|out at sea)\./, it.id);
    }
  }
});

test("different modes have different days", () => {
  const a = modes.byId.city.daily(50);
  const b = modes.byId.variety.daily(50).filter((id) => modes.byId.city.get(id));
  assert.notDeepEqual(a, b);
});

test("Variety scores each kind as the original game did", () => {
  const v = C.MODES.find((m) => m.id === "variety");
  for (const kind of ["country", "city", "landmark"]) {
    const list = modes.byId.variety.pool.byType[kind];
    for (let i = 0; i < list.length; i += 9) {
      const it = list[i];
      const p = places.byId[it.id];
      for (const off of [[0.05, 0], [3, 2], [20, -10], [100, 30]]) {
        const pin = [((it.center[0] + off[0] + 540) % 360) - 180, Math.max(-89, Math.min(89, it.center[1] + off[1]))];
        const old = B.scoreGuess(world, p, pin, false);
        const now = M.scoreItem(world, it, pin, false, M.scoreConfig(v, kind));
        if (kind === "country") assert.equal(now.points, old.points, it.id);
        // Cities and landmarks now give full marks within a few km, and
        // otherwise follow their own falloff.
        else assert.ok(now.points >= 0 && now.points <= 200);
        assert.equal(now.max, 200);
      }
    }
  }
});

test("a point's full-marks radius is a sharp edge", () => {
  const sc = { max: 200, k: 1000, fullKm: 10, hint: 40 };
  const it = modes.byId.city.pool.all[0];
  const at = it.target.at;
  const inside = B.destination(at, 9.9, 45);
  const outside = B.destination(at, 60, 45);
  const r1 = M.scoreItem(world, it, inside, false, sc);
  assert.equal(r1.inside, true);
  assert.equal(r1.how, "close");
  assert.equal(r1.points, 200);
  const r2 = M.scoreItem(world, it, outside, false, sc);
  assert.equal(r2.inside, false);
  assert.ok(r2.points < 200 && r2.points > 180, String(r2.points));
  // A hint costs the mode's price and never takes points below 0.
  assert.equal(M.scoreItem(world, it, inside, true, sc).points, 160);
  const far = B.destination(at, 19000, 0);
  assert.equal(M.scoreItem(world, it, far, true, sc).points, 0);
});

test("countries: inside scores max; a small country's fair zone follows the mode", () => {
  const sc = C.MODES.find((m) => m.id === "country").score;
  const tuvalu = modes.byId.country.get("tuvalu");
  assert.ok(tuvalu);
  const f = world.byId[tuvalu.country];
  const edge = B.nearestEdge(world, f, B.destination(tuvalu.center, 300, 90)).point;
  const sea = B.destination(edge, 60, 90);
  assert.equal(B.featureAt(world, sea), null);
  assert.equal(M.scoreItem(world, tuvalu, sea, false, sc).inside, true);
  assert.equal(M.scoreItem(world, tuvalu, sea, false, Object.assign({}, sc, { reachKm: 20 })).inside, false);
});

test("strikes use each mode's distance", () => {
  assert.equal(M.isStrike({ inside: false, km: 1600 }, 1500), true);
  assert.equal(M.isStrike({ inside: false, km: 1600 }, 2000), false);
  assert.equal(M.isStrike({ inside: true, km: 0 }, 1), false);
  assert.equal(M.strikeKm(C.MODES.find((m) => m.id === "variety"), "city"), 1500);
});

test("percent and its chart buckets", () => {
  assert.equal(M.percent(1000, 1000), 100);
  assert.equal(M.percent(0, 1000), 0);
  assert.equal(M.percent(399, 1000), 40);
  assert.equal(M.percent(5, 0), 0);
  assert.equal(M.percent(NaN, 10), 0);
  assert.deepEqual([0, 39, 40, 59, 60, 79, 80, 89, 90, 100].map(M.percentBucket), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
});

test("unlimited dealing doesn't repeat until the pool is used up", () => {
  const m = modes.byId.landmark;
  let seen = [];
  let prev = null;
  const rand = B.mulberry32(7);
  const got = new Set();
  for (let i = 0; i < m.pool.all.length; i++) {
    const d = m.deal(seen, prev, rand);
    assert.ok(!got.has(d.id), d.id);
    got.add(d.id);
    seen = d.seen;
    prev = d.id;
  }
  assert.equal(m.unseen(seen), 0);
  const again = m.deal(seen, prev, rand);
  assert.notEqual(again.id, prev);
  assert.equal(again.seen.length, 1);
});

test("saved runs are checked against their mode", () => {
  const m = modes.byId.city;
  const ids = m.daily(10);
  const good = { mode: "city", day: 10, ids, guesses: [{ pin: [2, 48], hint: true }], acked: 1, pending: { pin: [1, 1], hint: false } };
  const r = M.cleanRun(good, m);
  assert.equal(r.day, 10);
  assert.equal(r.guesses[0].hint, true);
  assert.equal(M.cleanRun(good, modes.byId.country), null, "ids from another mode");
  assert.equal(M.cleanRun(Object.assign({}, good, { guesses: [{ pin: [200, 0] }] }), m), null);
  assert.equal(M.cleanRun(Object.assign({}, good, { acked: 9 }), m).acked, 1);
  assert.equal(M.cleanRun({ ids, guesses: [], length: 7 }, m), null, "unknown length");
  const u = M.cleanRun({ ids, guesses: [], length: 0, seed: 3, study: true }, m);
  assert.equal(u.length, 0);
  assert.equal(u.study, true);
  for (const bad of [null, 3, "x", [], { ids: "a" }, { ids: [], guesses: null }]) assert.equal(M.cleanRun(bad, m), null);
});

test("mode stats and prefs clean up anything broken", () => {
  const s = M.cleanAllStats("broken", core.cleanStats);
  for (const m of C.MODES) {
    assert.equal(s[m.id].daily.played, 0);
    assert.deepEqual(s[m.id].bands, [0, 0, 0, 0, 0]);
  }
  const t = M.cleanModeStats({ best: { 5: 700, 10: -1, 7: 3 }, history: [{ length: 5, score: 500, rounds: 5, date: 1, max: 1000 }, { length: 3 }], bands: [1, "x", -2] }, core.cleanStats);
  assert.deepEqual(t.best, { 5: 700 });
  assert.equal(t.history.length, 1);
  assert.deepEqual(t.bands, [1, 0, 0, 0, 0]);
  const p = M.cleanPrefs({ lastMode: "nope", length: 10, study: "yes", tried: ["city", "city", "zzz"], screen: "run" });
  assert.deepEqual(p, { lastMode: null, length: 10, study: false, tried: ["city"], screen: "run" });
  assert.equal(M.recommended(modes, M.cleanPrefs(null)), "country");
  assert.equal(M.recommended(modes, M.cleanPrefs({ tried: ["country", "city"] })), "capital");
  assert.equal(M.recommended(modes, M.cleanPrefs({ tried: C.MODES.map((m) => m.id) })), null);
});

test("migration: an old save moves into the modes", () => {
  const day = 30;
  const ids = B.dailyIds(places, day);
  const country = places.byId[ids[0]];
  const oldStats = core.applyResult(core.cleanStats(null, 5), { day: day - 1, won: true, bucket: 3, score: 850 });
  const old = {
    stats: oldStats,
    daily: { day, ids, guesses: [{ pin: country.at, hint: false }], acked: 1, pending: { pin: null, hint: false } },
    unlimited: {
      run: { ids: [places.byType.city[0].id], guesses: [], acked: 0, pending: {}, length: 10, kinds: "cities", seed: 5 },
      seen: [places.byType.city[0].id, places.byType.landmark[0].id, "gone"],
      prefs: { length: 10, kinds: "cities" },
      history: [
        { length: 5, kinds: "landmarks", score: 640, rounds: 5, date: 100 },
        { length: 5, kinds: "all", score: 400, rounds: 5, date: 90 },
        { length: 0, kinds: "all", score: 1234, rounds: 9, date: 80 }
      ],
      best: { 5: 640, 10: 300, 0: 1234 }
    }
  };
  const out = M.migrate(old, modes, core.cleanStats);
  // Variety keeps the old record as it was; the overall one is in percent.
  assert.equal(out.stats.variety.daily.played, 1);
  assert.equal(out.stats.variety.daily.best, 850);
  assert.deepEqual(out.stats.variety.daily.recorded, oldStats.recorded);
  assert.equal(out.overall.best, 85);
  assert.equal(out.overall.total, 85);
  assert.deepEqual(out.overall.dist, oldStats.dist);
  assert.deepEqual(out.overall.recorded, oldStats.recorded, "the streak's days carry over");
  // Today's run carries on as Variety's.
  assert.deepEqual(out.daily.variety.ids, ids);
  assert.equal(out.daily.variety.guesses.length, 1);
  // The Unlimited city run carries on in City, with only city ids seen.
  assert.equal(out.unlimited.city.run.length, 10);
  assert.deepEqual(out.unlimited.city.seen, [places.byType.city[0].id]);
  assert.deepEqual(out.unlimited.variety.seen, [places.byType.city[0].id, places.byType.landmark[0].id]);
  // History goes to each run's mode; bests to the matching run's mode.
  assert.equal(out.stats.landmark.history.length, 1);
  assert.equal(out.stats.landmark.history[0].max, 1000);
  assert.equal(out.stats.variety.history.length, 2);
  assert.equal(out.stats.landmark.best[5], 640);
  assert.equal(out.stats.variety.best[10], 300);
  assert.equal(out.stats.variety.best[0], 1234);
  assert.equal(out.prefs.length, 10);
  assert.deepEqual(out.prefs.tried.sort(), ["landmark", "variety"]);
  assert.equal(out.prefs.lastMode, "city", "the Unlimited run in progress was a city run");
  const noRun = M.migrate(Object.assign({}, old, { unlimited: null }), modes, core.cleanStats);
  assert.equal(noRun.prefs.lastMode, "variety");
});

test("migration: nothing saved, or broken saves, start fresh", () => {
  for (const old of [undefined, null, {}, "x", { stats: "x", daily: 5, unlimited: [] },
    { stats: { played: -4, dist: "x" }, daily: { day: "x", ids: [] }, unlimited: { run: { kinds: "all", ids: ["nope"] }, history: [null, 4, { kinds: "x" }], best: { 5: "a" }, seen: "x" } }]) {
    const out = M.migrate(old, modes, core.cleanStats);
    assert.equal(out.overall, null);
    assert.deepEqual(out.daily, {});
    for (const m of C.MODES) {
      assert.equal(out.stats[m.id].daily.played, 0);
      assert.deepEqual(out.stats[m.id].best, {});
      assert.equal(out.stats[m.id].history.length, 0);
    }
    assert.deepEqual(out.prefs.tried, []);
    assert.equal(out.prefs.lastMode, null);
    for (const k of Object.keys(out.unlimited)) assert.equal(out.unlimited[k].run, null);
  }
});

// ---------- Water: shapes from geo.js ----------

function fillArea(polys) {
  return polys.reduce((s, rings) => s + rings.reduce((t, r, i) => t + (i ? -1 : 1) * Math.abs(B.signedArea(r)), 0), 0);
}

test("Water rounds are areas with an outline, a label inside, and their own key", () => {
  const m = modes.byId.water;
  assert.ok(m.available);
  assert.equal(m.pool.all.length, geo.water.length);
  for (const it of m.pool.all) {
    assert.equal(it.target.type, "area", it.id);
    assert.ok(it.target.shape.edges.length > 0, it.id + " outline");
    assert.ok(B.inShape(it.center, it.target.shape), it.id + " label inside");
    assert.ok(it.extent > 0, it.id + " extent");
    assert.equal(it.country, "geo:" + it.id);
    // The fill drawn on the globe covers the shape, no more and no less.
    const whole = fillArea(it.target.shape.polys.map((p) => p.rings));
    assert.ok(Math.abs(fillArea(B.fillPolygons(it.target.shape)) - whole) <= whole * 0.01 + 1e-6, it.id + " fill");
  }
});

test("Water: a pin inside scores full marks, across the date line and the equator too", () => {
  const m = modes.byId.water;
  const sc = M.scoreConfig(m.cfg, "water");
  const cases = [["pacific-ocean", [179.5, 5]], ["pacific-ocean", [-179.5, 5]], ["pacific-ocean", [-140, 0]],
    ["bering-sea", [179.9, 58]], ["bering-sea", [-179.9, 58]], ["arctic-ocean", [0, 89.9]], ["southern-ocean", [0, -62]]];
  for (const [id, pin] of cases) {
    const r = M.scoreItem(world, m.get(id), pin, false, sc);
    assert.equal(r.how, "inside", id + " " + pin);
    assert.equal(r.km, 0);
    assert.equal(r.points, sc.max);
  }
});

test("Water: distance runs to the real shore, not to Natural Earth's cuts", () => {
  const m = modes.byId.water;
  const sc = M.scoreConfig(m.cfg, "water");
  // Antarctica is outside the Southern Ocean: the pin is measured to its
  // coast, so the target is on the coast, not on the 180° cut.
  const r = M.scoreItem(world, m.get("southern-ocean"), [20, -80], false, sc);
  assert.equal(r.how, "outside");
  assert.ok(r.km > 500 && r.km < 1500, "km " + r.km);
  assert.ok(Math.abs(r.target[0]) < 179.9, "target " + r.target);
  // A pin by Lake Volta, within the full-marks distance.
  const v = M.scoreItem(world, m.get("lake-volta"), [0, 7], false, sc);
  assert.equal(v.how, "close");
  assert.ok(v.km > 0 && v.km <= sc.fullKm);
  assert.equal(v.points, sc.max);
  // Just past full marks scores less.
  const far = M.scoreItem(world, m.get("lake-volta"), [-3, 7], false, sc);
  assert.equal(far.how, "outside");
  assert.ok(far.points < sc.max && far.points > 0);
});

test("Water names read naturally in a sentence", () => {
  const m = modes.byId.water;
  assert.equal(m.get("ross-sea").inName, "the Ross Sea");
  assert.equal(m.get("bosporus").inName, "the Bosporus");
  assert.equal(m.get("lake-volta").inName, "Lake Volta");
  assert.equal(m.get("great-salt-lake").inName, "the Great Salt Lake");
});

// ---------- Island: shapes from geo.js ----------

test("Island rounds are areas with an outline, a label inside, and their own key", () => {
  const m = modes.byId.island;
  assert.ok(m.available);
  assert.equal(m.pool.all.length, geo.islands.length);
  const countryNames = new Set(places.byType.country.map((c) => c.name.toLowerCase()));
  for (const it of m.pool.all) {
    assert.equal(it.kind, "island");
    assert.equal(it.target.type, "area", it.id);
    assert.ok(it.target.shape.edges.length > 0, it.id + " outline");
    assert.ok(B.inShape(it.center, it.target.shape), it.id + " label inside");
    assert.equal(it.country, "geo:" + it.id);
    assert.ok(["Island", "Islands"].includes(it.prompt.label), it.id + " label");
    assert.ok(!countryNames.has(it.name.toLowerCase()), it.id + " isn't named like a country round");
    const whole = fillArea(it.target.shape.polys.map((p) => p.rings));
    assert.ok(Math.abs(fillArea(B.fillPolygons(it.target.shape)) - whole) <= whole * 0.01 + 1e-6, it.id + " fill");
  }
  // Water and Island ids never collide: both live in geo.js.
  const water = new Set(geo.water.map((w) => w.id));
  for (const w of geo.islands) assert.ok(!water.has(w.id), w.id);
});

test("Island: pins inside score full marks; open sea scores by distance to the coast", () => {
  const m = modes.byId.island;
  const sc = M.scoreConfig(m.cfg, "island");
  for (const [id, pin] of [["borneo", [114, 0]], ["hawaii-island", [-155.5, 19.6]], ["great-britain", [-1.5, 53]],
    ["tierra-del-fuego", [-68.5, -54]]]) {
    const r = M.scoreItem(world, m.get(id), pin, false, sc);
    assert.equal(r.how, "inside", id);
    assert.equal(r.points, sc.max);
  }
  // A pin in the Irish Sea, about 100 km off Great Britain's coast.
  const r = M.scoreItem(world, m.get("great-britain"), [-5.2, 53.9], false, sc);
  assert.equal(r.how, "outside");
  assert.ok(r.km > 25 && r.km < 150, "km " + r.km);
  assert.ok(r.points > 0 && r.points < sc.max);
});

test("Island names read naturally, and an ambiguous name says where it is", () => {
  const m = modes.byId.island;
  assert.equal(m.get("azores").inName, "the Azores");
  assert.equal(m.get("outer-hebrides").inName, "the Outer Hebrides");
  assert.equal(m.get("svalbard").inName, "Svalbard");
  assert.equal(m.get("borneo").inName, "Borneo");
  assert.equal(m.get("south-island").inName, "the South Island");
  assert.equal(m.get("south-island").prompt.sub, "in New Zealand");
  assert.equal(m.get("borneo").prompt.sub, "");
});

// ---------- Mountains and rivers ----------

test("Mountains and rivers: peaks are points, ranges areas, rivers lines", () => {
  const m = modes.byId.relief;
  assert.ok(m.available);
  const byKind = { peak: 0, range: 0, river: 0 };
  for (const it of m.pool.all) {
    byKind[it.kind]++;
    assert.equal(it.country, "geo:" + it.id);
    if (it.kind === "peak") {
      assert.equal(it.target.type, "point", it.id);
    } else if (it.kind === "range") {
      assert.equal(it.target.type, "area", it.id);
      assert.ok(B.inShape(it.center, it.target.shape), it.id + " label inside");
    } else {
      assert.equal(it.target.type, "line", it.id);
      assert.ok(it.target.shape.edges.length > 0, it.id);
      assert.ok(B.shapeDistance(it.target.shape, it.center).km < 1, it.id + " label on the line");
    }
  }
  assert.ok(byKind.peak >= 40 && byKind.range >= 40 && byKind.river >= 40, JSON.stringify(byKind));
  // Every kind is worth the same, so a day's total is fair.
  assert.equal(M.scoreConfig(m.cfg, "peak").max, M.scoreConfig(m.cfg, "river").max);
});

test("Mountains and rivers: each day mixes peaks, ranges, and rivers", () => {
  const m = modes.byId.relief;
  for (let day = 0; day < 60; day++) {
    const kinds = m.daily(day).map((id) => m.get(id).kind);
    for (const k of ["peak", "range", "river"]) assert.ok(kinds.includes(k), "day " + day + " " + kinds);
  }
});

test("Mountains and rivers: a river scores by distance to its line", () => {
  const m = modes.byId.relief;
  const nile = m.get("nile");
  const sc = M.scoreConfig(m.cfg, "river");
  // Cairo sits on the Nile.
  const near = M.scoreItem(world, nile, [31.24, 30.04], false, sc);
  assert.equal(near.how, "close");
  assert.equal(near.points, sc.max);
  // The Red Sea coast at Port Sudan is a few hundred km from the river.
  const far = M.scoreItem(world, nile, [37.2, 19.6], false, sc);
  assert.equal(far.how, "outside");
  assert.ok(far.km > 300 && far.km < 700, "km " + far.km);
  assert.ok(far.points > 0 && far.points < sc.max);
  // A peak uses its own, tighter full-marks distance.
  const everest = m.get("everest");
  const psc = M.scoreConfig(m.cfg, "peak");
  assert.equal(psc.fullKm, 15);
  assert.equal(M.scoreItem(world, everest, B.destination(everest.target.at, 10, 45), false, psc).points, psc.max);
  assert.ok(M.scoreItem(world, everest, B.destination(everest.target.at, 40, 45), false, psc).points < psc.max);
});

test("Mountains and rivers: names read naturally", () => {
  const m = modes.byId.relief;
  assert.equal(m.get("nile").inName, "the Nile");
  assert.equal(m.get("alps").inName, "the Alps");
  assert.equal(m.get("matterhorn").inName, "the Matterhorn");
  assert.equal(m.get("everest").inName, "Mount Everest");
  assert.equal(m.get("sierra-nevada").prompt.sub, "in the United States");
});

test("Flag rounds are countries asked by their flag, never by name", () => {
  const m = modes.byId.flag;
  assert.ok(m.available);
  assert.equal(m.pool.all.length, Object.keys(flags).length);
  for (const it of m.pool.all) {
    const place = places.byType.country.find((c) => c.id === it.id);
    assert.ok(place, it.id + " is a country round");
    assert.equal(it.prompt.flag, place.country);
    assert.equal(it.target.type, "country");
    // The question and the description never give the country away.
    for (const n of [place.name].concat(place.alt || [])) {
      for (const text of [it.prompt.text, it.prompt.sub, it.prompt.label]) {
        assert.ok(!text.toLowerCase().includes(n.toLowerCase()), it.id + ": " + text);
      }
    }
  }
  // Scored as Country.
  assert.deepEqual(M.scoreConfig(m.cfg, "country"), M.scoreConfig(modes.byId.country.cfg, "country"));
  // Near-identical flags are left out (see flags.js).
  for (const code of ["TCD", "ROU", "IDN", "MCO", "LUX"]) assert.ok(!flags[code], code);
});

test("Flag shapes: stripes fill the flag, stars have ten points, bad specs are refused", () => {
  const fr = B.flagShapes(flags.FRA);
  assert.equal(fr.width, 3);
  assert.equal(fr.nodes.length, 3);
  // Each stripe runs to the far edge under the next, so none leaves a gap.
  assert.deepEqual(fr.nodes.map((n) => [n.attrs.x, n.attrs.width]), [["0", "3"], ["1", "2"], ["2", "1"]]);
  const lv = B.flagShapes(flags.LVA);
  assert.deepEqual(lv.nodes.map((n) => n.attrs.y), ["0", "0.4", "0.6"]);
  const vn = B.flagShapes(flags.VNM).nodes[1];
  assert.equal(vn.tag, "polygon");
  assert.equal(vn.attrs.points.split(" ").length, 10);
  // The first point is straight up from the center.
  assert.equal(vn.attrs.points.split(" ")[0], "1.5,0.4");
  assert.equal(B.flagShapes(null), null);
  assert.equal(B.flagShapes({ size: [3, 2], draw: [["wave", 1]] }), null);
  assert.equal(B.flagShapes({ size: [3, 2], draw: [["rect", 0, 0]] }), null);
  for (const code of Object.keys(flags)) {
    const svg = B.flagMarkup(flags[code], 90);
    assert.match(svg, /^<svg [^>]*viewBox="0 0 [\d.]+ [\d.]+"[^>]*>(<(rect|polygon|circle|path) [^>]*\/>)+<\/svg>$/, code);
    assert.ok(!/NaN|undefined/.test(svg), code);
  }
});

test("Clue rounds are countries with three clues, and never name the answer", () => {
  const m = modes.byId.clue;
  assert.ok(m.available);
  assert.equal(m.pool.all.length, Object.keys(clues).length);
  for (const it of m.pool.all) {
    const place = places.byType.country.find((c) => c.id === it.id);
    assert.equal(it.prompt.clues.length, 3);
    assert.equal(it.target.type, "country");
    for (const n of [place.name].concat(place.alt || [])) {
      for (const text of it.prompt.clues.concat(it.prompt.text)) assert.ok(!text.toLowerCase().includes(n.toLowerCase()), it.id + ": " + text);
    }
  }
});

test("Clue: each clue shown lowers the round's most points: 300, 225, 150", () => {
  const m = modes.byId.clue;
  const it = m.get("france");
  const inside = [2.35, 46.6];
  assert.deepEqual([1, 2, 3].map((n) => M.scoreGuess(world, m.cfg, it, { pin: inside, hint: false, clues: n }).points), [300, 225, 150]);
  // Missing or broken counts read as one clue.
  for (const bad of [undefined, 0, 4, "2", 1.5]) {
    const r = M.scoreGuess(world, m.cfg, it, { pin: inside, hint: false, clues: bad });
    assert.equal(r.clues, 1);
    assert.equal(r.points, 300);
  }
  // Farther pins fall off from the round's own maximum.
  const far = [13.4, 52.5]; // Berlin
  const one = M.scoreGuess(world, m.cfg, it, { pin: far, clues: 1 }).points;
  const three = M.scoreGuess(world, m.cfg, it, { pin: far, clues: 3 }).points;
  assert.ok(one > three && three > 0, one + " " + three);
  // There's no hint circle in Clue, so a stray hint flag costs nothing.
  assert.equal(M.scoreGuess(world, m.cfg, it, { pin: inside, hint: true, clues: 1 }).points, 300);
  // Other modes ignore clues.
  const c = modes.byId.country;
  assert.equal(M.scoreGuess(world, c.cfg, c.get("france"), { pin: inside, hint: false, clues: 3 }).points, 200);
});

test("Clue: saved runs keep the clue count; other modes' saves are unchanged", () => {
  const m = modes.byId.clue;
  const ids = m.daily(10);
  const run = M.cleanRun({ ids, guesses: [{ pin: [2, 46], hint: false, clues: 3 }, { pin: [2, 46], clues: 9 }], acked: 2, pending: { pin: null, clues: 2 }, day: 10 }, m);
  assert.deepEqual(run.guesses.map((g) => g.clues), [3, 1]);
  assert.equal(run.pending.clues, 2);
  const old = M.cleanRun({ ids, guesses: [], acked: 0, pending: { pin: null, hint: false }, day: 10 }, m);
  assert.equal(old.pending.clues, 1);
  const c = modes.byId.country;
  const plain = M.cleanRun({ ids: c.daily(10), guesses: [{ pin: [2, 46], hint: true, clues: 3 }], acked: 1, pending: {}, day: 10 }, c);
  assert.deepEqual(plain.guesses[0], { pin: [2, 46], hint: true });
  assert.ok(!("clues" in plain.pending));
});
