// Unit tests for Stature: scoring at the boundaries, tiers, sizes in
// metric and imperial, starting guesses, and the object checks.
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../games/stature/stature-core.js");
const C = S.config;

const MED = S.scoreCfg(C.MODES.find((m) => m.id === "medium"));

test("stature scoring: exact, 10 percent, 2x, 10x, 100x", () => {
  const t = 4.6;
  assert.equal(S.points(t, t, MED), 1000, "exact");
  assert.equal(S.points(t * 1.1, t, MED), 991, "10% too big");
  assert.equal(S.points(t / 1.1, t, MED), 991, "10% too small (by ratio)");
  assert.ok(S.points(t * 1.15, t, MED) >= 980, "15% off is still excellent");
  assert.equal(S.points(t * 2, t, MED), 824, "2x");
  assert.equal(S.points(t * 3, t, MED), 667, "3x");
  assert.equal(S.points(t * 10, t, MED), 196, "10x");
  assert.equal(S.points(t * 20, t, MED), 30, "20x");
  assert.equal(S.points(t * 30, t, MED), 0, "30x is where it reaches 0");
  assert.equal(S.points(t * 100, t, MED), 0, "100x");
  assert.equal(S.points(t / 100, t, MED), 0, "100x too small");
});

test("stature scoring: 2x too big and 2x too small are equally wrong", () => {
  [1e-7, 0.02, 1.7, 381, 1.3927e9, 9.46e20].forEach((t) => {
    [1.05, 1.5, 2, 4, 9, 25].forEach((r) => {
      assert.equal(S.points(t * r, t, MED), S.points(t / r, t, MED), t + " x" + r);
    });
  });
});

test("stature scoring: never goes up as the guess gets worse", () => {
  let prev = 1001;
  for (let e = 0; e <= 2; e += 0.005) {
    const p = S.points(Math.pow(10, e), 1, MED);
    assert.ok(p <= prev, "e=" + e);
    assert.ok(p >= 0 && p <= 1000);
    prev = p;
  }
});

test("stature scoring: bad and extreme guesses score 0 without throwing", () => {
  [0, -1, -0, NaN, Infinity, -Infinity, null, undefined, "5", {}].forEach((g) => {
    assert.equal(S.points(g, 1, MED), 0, String(g));
  });
  assert.equal(S.points(1, 0, MED), 0, "no answer");
  assert.equal(S.points(1e-300, 1, MED), 0);
  assert.equal(S.points(1e300, 1, MED), 0);
  assert.equal(S.points(1e300, 1e300, MED), 1000);
  assert.equal(S.points(5e-324, 5e-324, MED), 1000, "the smallest double still compares");
  assert.equal(S.points(1.7e308, 1, MED), 0);
});

test("stature scoring: each mode's curve, from kind to strict", () => {
  const cfg = (id) => S.scoreCfg(C.MODES.find((m) => m.id === id));
  const at3x = ["easy", "medium", "hard", "expert"].map((id) => S.points(3, 1, cfg(id)));
  for (let i = 1; i < at3x.length; i++) assert.ok(at3x[i] < at3x[i - 1], "stricter: " + at3x.join(", "));
  assert.equal(S.points(60, 1, cfg("easy")), 0, "Easy reaches 0 at 60x");
  assert.ok(S.points(30, 1, cfg("easy")) > 0);
  assert.equal(S.points(15, 1, cfg("hard")), 0, "Hard at 15x");
  assert.equal(S.points(10, 1, cfg("expert")), 0, "Expert at 10x");
  // a mode with no score settings uses the default curve
  assert.deepEqual(S.scoreCfg({}), { Z: C.SCORE.Z, p: C.SCORE.p, q: C.SCORE.q });
  assert.deepEqual(S.scoreCfg(null), S.scoreCfg({}));
  assert.deepEqual(S.scoreCfg({ score: { Z: -1, p: "x" } }), S.scoreCfg({}), "bad numbers fall back");
});

test("stature scoring: Daily weights rise, and Expert blends the blind guess", () => {
  const w = C.DAILY_WEIGHTS;
  assert.equal(w.length, C.ROUNDS);
  for (let i = 1; i < w.length; i++) assert.ok(w[i] > w[i - 1]);
  const max = w.reduce((a, b) => a + b, 0) * C.MAX;
  assert.equal(max, 7500);
  const med = C.MODES.find((m) => m.id === "medium");
  assert.equal(S.roundPoints({ guess: 2 }, 2, med, 2), 2000);
  assert.equal(S.roundPoints({ guess: 2 }, 2, med), 1000, "no weight is x1");
  assert.equal(S.roundPoints({ guess: 2 }, 2, med, -3), 1000, "a bad weight is x1");
  const ex = C.MODES.find((m) => m.id === "expert");
  // blind guess 10x off (0 in Expert), final exact: 60% of 1000
  assert.equal(S.roundPoints({ first: 20, guess: 2 }, 2, ex, 1), 600);
  // blind guess exact, final 10x off: 40%
  assert.equal(S.roundPoints({ first: 2, guess: 20 }, 2, ex, 1), 400);
  // Expert without a first guess saved scores the final alone
  assert.equal(S.roundPoints({ guess: 2 }, 2, ex, 1), 1000);
});

test("stature tiers: by ratio, the same in every mode", () => {
  const name = (g) => S.tier(g, 1).name;
  assert.equal(name(1), "Spot on");
  assert.equal(name(1.15), "Spot on", "15% is the edge of Spot on");
  assert.equal(name(1 / 1.15), "Spot on");
  assert.equal(name(1.16), "Close");
  assert.equal(name(1.5), "Close");
  assert.equal(name(2), "Roughly");
  assert.equal(name(3), "Roughly");
  assert.equal(name(1 / 3), "Roughly");
  assert.equal(name(3.01), "Off");
  assert.equal(name(10), "Off");
  assert.equal(name(10.01), "Way off");
  assert.equal(name(1e30), "Way off");
  assert.equal(name(0), "Way off");
  assert.equal(name(NaN), "Way off");
  assert.equal(C.TIERS.length, 5);
  assert.equal(new Set(C.TIERS.map((t) => t.emoji)).size, 5, "five different share marks");
});

test("stature: how far off, in words", () => {
  assert.equal(S.howFar(1, 1), "Spot on");
  assert.equal(S.howFar(1.1, 1), "10% too big");
  assert.equal(S.howFar(0.9, 1), "10% too small");
  assert.equal(S.howFar(2, 1), "2 times too big");
  assert.equal(S.howFar(0.5, 1), "2 times too small");
  assert.equal(S.howFar(3.24, 1), "3.2 times too big");
  assert.equal(S.howFar(1400, 1), "1,400 times too big");
  assert.equal(S.howFar(2.4e6, 1), "2.4 million times too big");
  assert.equal(S.howFar(1e-20, 1), "10²⁰ times too small");
  assert.equal(S.howFar(0, 1), "No guess");
});

test("stature: sizes pick a sensible unit, in metric and imperial", () => {
  const m = (v, d) => S.metric(v, d).text;
  const i = (v, d) => S.imperial(v, d).text;
  assert.equal(m(1e-7), "100 nm");
  assert.equal(m(7.5e-6), "7.5 µm");
  assert.equal(m(0.0065), "6.5 mm");
  assert.equal(m(0.0856), "8.56 cm");
  assert.equal(m(1.7), "1.7 m");
  assert.equal(m(8849, 4), "8.849 km");
  assert.equal(m(12742000, 4), "12,742 km");
  assert.equal(m(1.3927e9, 4), "1.39 million km");
  assert.equal(m(S.LY * 100000, 3), "100,000 light-years");
  assert.equal(m(S.LY, 3), "1 light-year");
  assert.equal(m(0.99999, 3), "100 cm");
  assert.equal(m(999.96, 4), "1 km", "rounding up moves to the next unit");
  assert.equal(i(1e-7), "1/250,000 of an inch");
  assert.equal(i(0.0254), "1 in");
  assert.equal(i(1.7, 3), "5.58 ft");
  assert.equal(i(8849, 4), "5.499 mi");
  assert.equal(i(S.LY * 2, 3), "2 light-years");
  assert.equal(S.bothUnits(1.7, 3), "1.7 m (5.58 ft)");
  assert.equal(S.bothUnits(4.3, 4), "4.3 m (14.1 ft)", "the conversion keeps three figures");
  assert.equal(S.bothUnits(8849, 4), "8.849 km (5.5 mi)");
  assert.equal(S.bothUnits(S.LY * 3, 3), "3 light-years");
  assert.equal(S.spoken(1000, 3), "1 kilometer (3,281 feet)");
  [0, -1, NaN, Infinity].forEach((v) => {
    assert.doesNotThrow(() => S.metric(v));
    assert.doesNotThrow(() => S.imperial(v));
  });
  // Every size from 0.1 nm to 10^27 m reads without NaN or "Infinity".
  for (let e = -10; e <= 27; e += 0.37) {
    const v = Math.pow(10, e);
    assert.doesNotMatch(S.bothUnits(v, 3) + S.spoken(v, 4), /NaN|Infinity|undefined/, String(v));
  }
});

test("stature: a round starts 4x to 250x off, either way, the same every time", () => {
  let big = 0, small = 0;
  for (let k = 0; k < 2000; k++) {
    const truth = Math.pow(10, -8 + (k % 30));
    const v = S.startLog(truth, "seed-" + k);
    const off = Math.abs(v - Math.log10(truth));
    assert.ok(off >= C.START_OFF[0] - 1e-9 && off <= C.START_OFF[1] + 1e-9, "off by " + off);
    assert.equal(S.startLog(truth, "seed-" + k), v, "repeatable");
    if (v > Math.log10(truth)) big++; else small++;
  }
  assert.ok(big > 800 && small > 800, "both directions: " + big + " / " + small);
  // Inside a narrow range (Easy), the start stays in range
  for (let k = 0; k < 500; k++) {
    const v = S.startLog(0.5, "e" + k, [-2.3, 0.6]);
    assert.ok(v >= -2.3 && v <= 0.6);
    assert.ok(Math.abs(v - Math.log10(0.5)) >= 0.3, "still away from the answer");
  }
  // near the global limits it turns around
  const v = S.startLog(Math.pow(10, 26.8), "edge");
  assert.ok(v <= C.LOG_MAX && v >= C.LOG_MIN);
});

test("stature: object checks catch missing and wrong fields", () => {
  const ok = { id: "st-001", name: "Thing", category: "home", measure: "height", meters: 0.5, difficulty: 1, shape: "human", measureNote: "height of a thing", fact: "It is a thing.", source: "A book." };
  assert.deepEqual(S.checkObject(ok, null), []);
  const bad = (patch) => S.checkObject(Object.assign({}, ok, patch), null);
  assert.ok(bad({ id: "x1" }).length);
  assert.ok(bad({ category: "pets" }).length);
  assert.ok(bad({ measure: "depth" }).length);
  assert.ok(bad({ meters: 0 }).length);
  assert.ok(bad({ meters: -2 }).length);
  assert.ok(bad({ meters: NaN }).length);
  assert.ok(bad({ meters: 1e30 }).length, "past the playable range");
  assert.ok(bad({ difficulty: 4 }).length);
  assert.ok(bad({ fact: "no full stop" }).length);
  assert.ok(bad({ source: "" }).length);
  assert.ok(bad({ measureNote: undefined }).length);
  assert.deepEqual(S.checkObject(null, null), ["not an object"]);
  // load() skips broken entries and repeats
  const bank = S.load([ok, Object.assign({}, ok), Object.assign({}, ok, { id: "st-002" }), Object.assign({}, ok, { id: "st-003", name: "Other", meters: -1 })], null);
  assert.deepEqual(bank.all, ["st-001"]);
  assert.deepEqual(S.load("nope", null).all, []);
});

test("stature: size bands and axes", () => {
  assert.equal(S.bandOf(0.005), "tiny");
  assert.equal(S.bandOf(0.01), "small");
  assert.equal(S.bandOf(1.7), "human");
  assert.equal(S.bandOf(828), "large");
  assert.equal(S.bandOf(1e7), "huge");
  assert.equal(S.axisOf("height"), "h");
  ["length", "width", "diameter"].forEach((m) => assert.equal(S.axisOf(m), "w"));
});

test("stature: names and measures can't hand over the answer", () => {
  assert.equal(S.giveaway("diameter of a 14-inch pizza", 0.3556), "14-inch");
  assert.equal(S.giveaway("the 105-by-68-meter pitch", 105), "105-by-68-meter");
  assert.equal(S.giveaway("a 4-by-8-foot sheet", 2.438), "4-by-8-foot");
  assert.equal(S.giveaway("a 3.5 mm plug", 0.0035), "3.5 mm");
  assert.equal(S.giveaway("a 20-foot container", 6.058), "20-foot");
  assert.equal(S.giveaway("the 2 miles of track", 3200), "2 miles");
  // lengths far from the answer, and numbers that aren't lengths, are fine
  assert.equal(S.giveaway("a hurdle in the men's 110-meter hurdles", 1.067), "");
  assert.equal(S.giveaway("including its 8-meter pedestal", 38), "");
  assert.equal(S.giveaway("a 55-inch TV's screen height", 0.6848), "", "a 2x difference is the puzzle");
  assert.equal(S.giveaway("a standard 12-ounce can", 0.122), "");
  assert.equal(S.giveaway("Paris 2024 medal", 0.085), "");
  assert.equal(S.giveaway("a C60 molecule", 7.1e-10), "");
  assert.equal(S.giveaway("", 1), "");
  assert.equal(S.giveaway(undefined, 1), "");
  // it can run twice in a row (the pattern keeps state between matches)
  assert.equal(S.giveaway("a 14-inch pizza", 0.3556), "14-inch");
});

// ---------- Modes: the Daily pick, saves and the Sizewise carry-over ----------

const M = require("../games/stature/stature-modes.js");
const SHAPES = require("../games/stature/stature-shapes.js");
const OBJECTS = require("../games/stature/stature-objects.js");
const core = require("../js/core.js");
const BANK = S.load(OBJECTS, SHAPES);
const MODES = M.build(BANK, SHAPES);

test("stature modes: each Daily is five different objects from the mode, the same every time", () => {
  MODES.list.forEach((mode) => {
    assert.ok(mode.pool.length >= 5, mode.id + " has too few objects");
    const pool = new Set(mode.pool);
    for (let day = 0; day < 120; day++) {
      const ids = mode.daily(day);
      assert.equal(ids.length, C.ROUNDS, mode.id + " day " + day);
      assert.equal(new Set(ids).size, ids.length, mode.id + " day " + day + " repeats an object");
      ids.forEach((id) => assert.ok(pool.has(id), mode.id + " deals " + id + " from outside its pool"));
      assert.deepEqual(mode.daily(day), ids, "repeatable");
      // familiar first: difficulty never falls along the run
      for (let k = 1; k < ids.length; k++) assert.ok(BANK.byId[ids[k]].difficulty >= BANK.byId[ids[k - 1]].difficulty);
    }
    assert.notDeepEqual(mode.daily(0), mode.daily(1), mode.id + ": days differ");
  });
  assert.notDeepEqual(MODES.byId.medium.daily(7), MODES.byId.timed.daily(7), "modes with the same pool still differ");
});

test("stature modes: a Daily object doesn't come back within the mode's gap", () => {
  MODES.list.forEach((mode) => {
    const gap = M.dailyGap(mode);
    assert.ok(gap >= 5, mode.id + ": a gap of " + gap + " days is too short");
    const last = {};
    for (let day = -10; day < 400; day++) {
      mode.daily(day).forEach((id) => {
        if (last[id] !== undefined) assert.ok(day - last[id] >= gap, mode.id + ": " + id + " after " + (day - last[id]) + " days, promised " + gap);
        last[id] = day;
      });
    }
  });
});

test("stature modes: the plan shares five slots among the size bands", () => {
  MODES.list.forEach((mode) => {
    const slots = mode.plan.reduce((n, b) => n + b.slots, 0);
    assert.equal(slots, C.ROUNDS, mode.id);
    mode.plan.forEach((b) => assert.ok(b.slots >= 1 && b.ids.length >= b.slots));
  });
  const fake = { byId: { a: { meters: 1 }, b: { meters: 1 } } };
  assert.deepEqual(M.plan(fake, ["a", "b"]), [{ band: "all", ids: ["a", "b"], slots: C.ROUNDS }], "a thin pool shares one stream");
  assert.deepEqual(M.plan(fake, []), []);
});

test("stature modes: Easy's guess range is its frame, other modes the full range", () => {
  const easy = MODES.byId.easy, medium = MODES.byId.medium;
  easy.pool.forEach((id) => {
    const o = BANK.byId[id];
    const r = M.guessRange(o, SHAPES.get(o.shape), easy.cfg);
    assert.ok(r[0] < S.log10(o.meters) && S.log10(o.meters) < r[1], o.name + " fits its range");
  });
  const o = BANK.byId[medium.pool[0]];
  assert.deepEqual(M.guessRange(o, SHAPES.get(o.shape), medium.cfg), [C.LOG_MIN, C.LOG_MAX]);
});

test("stature modes: saved runs are cleaned, and bad ones dropped", () => {
  const has = (id) => !!BANK.byId[id];
  const medium = MODES.byId.medium, expert = MODES.byId.expert, timed = MODES.byId.timed;
  const ids = medium.daily(3);
  const daily = { mode: "medium", day: 3, ids, guesses: [{ guess: 2, late: true, first: 4 }], acked: 1, pending: { l: 0.2 } };
  assert.deepEqual(M.cleanRun(daily, medium, has, 0), { mode: "medium", ids, guesses: [{ guess: 2, late: true }], acked: 1, pending: { l: 0.2 }, day: 3 }, "first is Expert's only");
  [null, 5, [], { ...daily, mode: "hard" }, { ...daily, ids: ids.slice(0, 4) }, { ...daily, ids: [ids[0], ids[0], ids[1], ids[2], ids[3]] },
    { ...daily, ids: ["nope"].concat(ids.slice(1)) }, { ...daily, guesses: [{ guess: -1 }] }, { ...daily, guesses: [{ guess: "2" }] },
    { ...daily, guesses: Array(6).fill({ guess: 1 }) }].forEach((bad, i) => assert.equal(M.cleanRun(bad, medium, has, 0), null, "bad run " + i));
  assert.equal(M.cleanRun({ ...daily, acked: 9 }, medium, has, 0).acked, 1, "acked can't pass the guesses");
  assert.equal(M.cleanRun({ ...daily, pending: { l: 99 } }, medium, has, 0).pending.l, C.LOG_MAX, "the guess is clamped");
  assert.equal(M.cleanRun({ ...daily, pending: "x" }, medium, has, 0).pending.l, null);
  // Expert keeps the blind guess; Timed caps a saved clock
  const ex = M.cleanRun({ ...daily, mode: "expert", guesses: [{ guess: 2, first: 4 }], pending: { l: 0, first: 3 } }, expert, has, 0);
  assert.equal(ex.guesses[0].first, 4);
  assert.equal(ex.pending.first, 3);
  const tm = M.cleanRun({ ...daily, mode: "timed", pending: { l: 0, timer: { endsAt: 1e15 } } }, timed, has, 1000);
  assert.deepEqual(tm.pending.timer, { endsAt: 1000 + timed.cfg.timed * 1000 });
  // Unlimited
  const u = { mode: "medium", ids: ids.slice(0, 2), guesses: [{ guess: 1 }], acked: 1, pending: {}, length: 0, filter: "animals", seed: 7, recorded: true };
  assert.deepEqual(M.cleanRun(u, medium, has, 0), { mode: "medium", ids: ids.slice(0, 2), guesses: [{ guess: 1 }], acked: 1, pending: { l: null }, length: 0, filter: "animals", seed: 7, recorded: true });
  assert.equal(M.cleanRun({ ...u, filter: "moon" }, medium, has, 0).filter, "all");
  assert.equal(M.cleanRun({ ...u, length: 7 }, medium, has, 0), null, "unknown length");
  assert.equal(M.cleanRun({ ...u, length: 5, ids: ids.concat(ids.slice(0, 1)) }, medium, has, 0), null, "longer than its length");
  assert.equal(M.cleanRun({ ...u, ids: ids.slice(0, 3) }, medium, has, 0), null, "dealt ahead of the guesses");
});

test("stature modes: Sizewise's record carries over in percent", () => {
  assert.equal(M.migrateSizewise(null, core.cleanStats), null);
  assert.equal(M.migrateSizewise({ played: 0 }, core.cleanStats), null, "never played");
  const old = { played: 6, wins: 6, streak: 3, maxStreak: 4, lastWonDay: 120, dist: [1, 2, 0, 1, 2], recorded: ["119", "120"], best: 905, total: 3600 };
  const out = M.migrateSizewise(old, core.cleanStats);
  assert.equal(out.played, 6);
  assert.equal(out.streak, 3);
  assert.equal(out.maxStreak, 4);
  assert.equal(out.lastWonDay, 120);
  assert.deepEqual(out.recorded, ["119", "120"]);
  assert.equal(out.best, 91, "905 of 1,000 is 91%");
  assert.equal(out.total, 360, "the average stays 60%");
  assert.deepEqual(out.dist, [3, 0, 1, 2, 0], "0-399 is under 40%, and 800-1,000 counts as 80-89%");
  assert.equal(out.dist.length, C.PERCENT_LABELS.length);
  assert.equal(M.migrateSizewise({ played: 2, dist: "x", best: "big" }, core.cleanStats).best, null, "damaged parts are cleaned");
  assert.deepEqual(old.dist, [1, 2, 0, 1, 2], "the old record isn't changed");
});

test("stature: the slider describes the guess in words, never digits", () => {
  const t = (r, a = "h") => S.relationText(r, a);
  assert.equal(t(1), "About as tall as the person");
  assert.equal(t(1, "w"), "About as long as the person is tall");
  assert.equal(t(1.3), "A little taller than the person");
  assert.equal(t(2.5, "w"), "A few times longer than the person is tall");
  assert.equal(t(7), "Several times taller than the person");
  assert.equal(t(10), "Dozens of times taller than the person");
  assert.equal(t(450), "Hundreds of times taller than the person");
  assert.equal(t(2e6), "Millions of times taller than the person");
  assert.equal(t(5e10), "Tens of billions of times taller than the person");
  assert.equal(t(1 / 1.3), "A little under the person's height");
  assert.equal(t(1 / 2), "Well under the person's height");
  assert.equal(t(1 / 6), "A small fraction of the person's height");
  assert.equal(t(1 / 65000), "Tens of thousands of times smaller than the person");
  // every size the slider can reach, both ways, reads without a digit
  for (let l = C.LOG_MIN; l <= C.LOG_MAX; l += 0.037) {
    const r = Math.pow(10, l) / C.HUMAN_HEIGHT;
    ["h", "w"].forEach((a) => assert.doesNotMatch(t(r, a), /\d|undefined|NaN/, l.toFixed(3)));
  }
  assert.doesNotMatch(t(NaN) + t(0) + t(Infinity), /\d|undefined/);
});
