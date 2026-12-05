// Unit tests for js/modes-core.js: stats and prefs cleaning, Unlimited
// dealing, the Daily stream, and timers.
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../js/modes-core.js");
const core = require("../js/core.js");

const OPTS = { cleanStats: core.cleanStats, buckets: 5, lengths: [5, 10, 0], history: 20, tiers: 5 };
const ids = (n, p = "x") => Array.from({ length: n }, (_, i) => p + i);

test("modes: percent and buckets", () => {
  assert.equal(M.percent(3750, 7500), 50);
  assert.equal(M.percent(7500, 7500), 100);
  assert.equal(M.percent(9000, 7500), 100, "capped");
  assert.equal(M.percent(-5, 100), 0);
  assert.equal(M.percent(5, 0), 0);
  assert.equal(M.percent(NaN, 10), 0);
  const L = [40, 60, 80, 90];
  assert.deepEqual([0, 39, 40, 59, 60, 80, 89, 90, 100].map((p) => M.bucket(p, L)), [0, 0, 1, 1, 2, 3, 3, 4, 4]);
  assert.equal(M.bucket(50, undefined), 0);
});

test("modes: stats survive damaged saves", () => {
  [null, undefined, 5, "x", [], { daily: "x", best: [], history: {}, tiers: "no" }].forEach((raw) => {
    const st = M.cleanModeStats(raw, OPTS);
    assert.equal(st.daily.played, 0);
    assert.deepEqual(st.best, {});
    assert.deepEqual(st.history, []);
    assert.deepEqual(st.tiers, [0, 0, 0, 0, 0]);
  });
  const st = M.cleanModeStats({
    best: { 5: 3200.4, 10: -1, 0: "9", 7: 50 },
    history: [
      { length: 5, score: 10, rounds: 5, date: 1, max: 5000, filter: "animals" },
      { length: 3, score: 10, rounds: 5, date: 1 },
      { length: 0, score: NaN, rounds: 5, date: 1 },
      { length: 0, score: 9, rounds: 12, date: 2, filter: "x".repeat(99) }
    ].concat(Array(30).fill({ length: 10, score: 1, rounds: 10, date: 3 })),
    tiers: [1, -2, 3.7, "4"]
  }, OPTS);
  assert.deepEqual(st.best, { 5: 3200 });
  assert.equal(st.history.length, 20, "capped at 20");
  assert.deepEqual(st.history[0], { length: 5, score: 10, rounds: 5, date: 1, max: 5000, filter: "animals" });
  assert.deepEqual(st.history[1], { length: 0, score: 9, rounds: 12, date: 2 }, "a too-long filter is dropped");
  assert.deepEqual(st.tiers, [1, 0, 3, 0, 0]);
  const all = M.cleanAllStats({ easy: { best: { 5: 1 } }, gone: {} }, ["easy", "hard"], OPTS);
  assert.deepEqual(Object.keys(all), ["easy", "hard"]);
  assert.equal(all.easy.best[5], 1);
});

test("modes: Unlimited bests count only finished, unfiltered runs", () => {
  const st = M.cleanModeStats(null, OPTS);
  M.addRun(st, { length: 5, score: 3000, rounds: 5, date: 1 }, true, 20);
  assert.equal(st.best[5], 3000);
  M.addRun(st, { length: 5, score: 4000, rounds: 3, date: 2 }, false, 20);
  assert.equal(st.best[5], 3000, "left early");
  M.addRun(st, { length: 5, score: 4500, rounds: 5, date: 3, filter: "space" }, true, 20);
  assert.equal(st.best[5], 3000, "filtered");
  M.addRun(st, { length: 5, score: 2000, rounds: 5, date: 4 }, true, 20);
  assert.equal(st.best[5], 3000, "lower");
  assert.equal(st.history.length, 4);
  assert.equal(st.history[0].date, 4, "newest first");
  for (let i = 0; i < 30; i++) M.addRun(st, { length: 0, score: i, rounds: i, date: 10 + i }, true, 20);
  assert.equal(st.history.length, 20);
  assert.equal(st.best[0], 29);
});

test("modes: prefs", () => {
  const o = { ids: ["easy", "hard"], lengths: [5, 10, 0], filters: ["all", "space"] };
  assert.deepEqual(M.cleanPrefs(null, o), { lastMode: null, length: 5, filter: "all", tried: [], screen: "modes" });
  assert.deepEqual(M.cleanPrefs({ lastMode: "hard", length: 0, filter: "space", tried: ["hard", "hard", "nope", 3], screen: "run" }, o),
    { lastMode: "hard", length: 0, filter: "space", tried: ["hard"], screen: "run" });
  assert.equal(M.cleanPrefs({ length: "5", filter: "moon" }, o).length, 5);
  assert.equal(M.cleanPrefs({ filter: "moon" }, o).filter, "all");
  assert.equal(M.cleanPrefs({}, { ids: [], lengths: [5] }).filter, "all", "no filters given");
  const list = [{ id: "easy" }, { id: "hard", available: false }, { id: "x" }];
  assert.equal(M.recommended(list, { tried: [] }), "easy");
  assert.equal(M.recommended(list, { tried: ["easy"] }), "x", "skips unavailable");
  assert.equal(M.recommended(list, { tried: ["easy", "x"] }), null);
});

test("modes: Unlimited deals every id once before any repeats", () => {
  const pool = ids(37);
  const rand = M.rng("deal");
  let seen = [], prev = null;
  for (let lap = 0; lap < 4; lap++) {
    const got = new Set();
    for (let i = 0; i < pool.length; i++) {
      const d = M.deal(pool, seen, prev, rand);
      assert.ok(!got.has(d.id), "repeat in lap " + lap);
      if (i === 0 && lap) assert.notEqual(d.id, prev, "the next lap doesn't start with the last");
      got.add(d.id);
      seen = d.seen;
      prev = d.id;
    }
    assert.equal(got.size, pool.length);
  }
});

test("modes: a filter deals within itself and keeps the rest of seen", () => {
  const all = ids(20);
  const space = all.slice(0, 4);
  let seen = ["x10", "x11"];
  let prev = null;
  for (let i = 0; i < 9; i++) {
    const d = M.deal(space, seen, prev, M.rng("f" + i));
    assert.ok(space.includes(d.id));
    seen = d.seen;
    prev = d.id;
  }
  assert.ok(seen.includes("x10") && seen.includes("x11"), "other filters' history kept");
  // a pool of one repeats it; an empty pool deals nothing
  assert.equal(M.deal(["a"], ["a"], "a", Math.random).id, "a");
  assert.equal(M.deal([], [], null, Math.random), null);
  assert.equal(M.deal(null, null, null), null);
  // a damaged seen list is cleaned, not trusted
  const d = M.deal(["a", "b"], [5, null, "a", "a"], null, () => 0);
  assert.equal(d.id, "b");
  assert.deepEqual(d.seen, ["a", "b"]);
});

test("modes: the Daily stream never repeats within its window", () => {
  [1, 2, 3, 5, 7, 12, 16, 41, 91, 223].forEach((n) => {
    const pool = ids(n);
    const win = 30;
    const gap = M.cycleGap(n, win);
    const last = {};
    let minGap = Infinity;
    for (let pos = -300; pos < 2500; pos++) {
      const id = M.cycleAt(pool, "t:" + n, pos, win);
      assert.ok(pool.includes(id));
      if (last[id] !== undefined) minGap = Math.min(minGap, pos - last[id]);
      last[id] = pos;
    }
    assert.ok(minGap >= gap, "n=" + n + " min gap " + minGap + ", promised " + gap);
    assert.ok(gap >= Math.min(win, Math.floor(n * 3 / 4)), "n=" + n + ": a gap of " + gap + " is too short");
    // each round of the pool deals every id exactly once
    for (let e = -2; e < 5; e++) {
      const round = new Set();
      for (let i = 0; i < n; i++) round.add(M.cycleAt(pool, "t:" + n, e * n + i, win));
      assert.equal(round.size, n);
    }
  });
  const pool = ids(50);
  assert.equal(M.cycleAt(pool, "s", 123, 30), M.cycleAt(pool, "s", 123, 30), "repeatable");
  assert.notDeepEqual(
    Array.from({ length: 10 }, (_, i) => M.cycleAt(pool, "a", i, 30)),
    Array.from({ length: 10 }, (_, i) => M.cycleAt(pool, "b", i, 30)), "seeds differ");
  assert.equal(M.cycleAt([], "s", 0, 30), null);
  assert.equal(M.cycleAt(pool, "s", NaN, 30), null);
  assert.ok(pool.includes(M.cycleAt(pool, "s", 1e9, 30)), "far in the future");
});

test("modes: timers run on timestamps", () => {
  let t = M.timerStart(1000, 15000);
  assert.equal(M.timerLeft(t, 1000), 15000);
  assert.equal(M.timerLeft(t, 9000), 7000);
  assert.equal(M.timerLeft(t, 99999), 0, "never negative");
  t = M.timerPause(t, 9000);
  assert.deepEqual(t, { left: 7000 });
  assert.equal(M.timerLeft(t, 500000), 7000, "paused time doesn't pass");
  assert.equal(M.timerPause(t, 600000), t, "pausing twice changes nothing");
  t = M.timerResume(t, 600000);
  assert.deepEqual(t, { endsAt: 607000 });
  assert.equal(M.timerResume(t, 0), t, "resuming a running timer changes nothing");
  assert.equal(M.timerLeft(null, 0), 0);
  // saves are capped, so a clock set back or an edit can't buy time
  assert.deepEqual(M.cleanTimer({ endsAt: 1e15 }, 1000, 15000), { endsAt: 16000 });
  assert.deepEqual(M.cleanTimer({ left: 1e9 }, 1000, 15000), { left: 15000 });
  assert.deepEqual(M.cleanTimer({ left: -4 }, 1000, 15000), { left: 0 });
  assert.equal(M.cleanTimer({ endsAt: "soon" }, 1000, 15000), null);
  assert.equal(M.cleanTimer(null, 1000, 15000), null);
});
