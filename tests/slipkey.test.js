// Unit tests for Slipkey: reading rooms, sliding, keys and the door,
// solving, making levels, rounds and saves, and scoring.
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../games/slipkey/slipkey-core.js");
const data = require("../games/slipkey/levels.js");

const bank = S.loadBank(data);

// Start in the top left. Sliding right passes key 1 and stops at the
// wall; sliding down then reaches the open door below.
const SMALL = [
  "######",
  "#S.1.#",
  "#....#",
  "#..#.#",
  "#....#",
  "####E#"
];

test("slipkey: reading a room", () => {
  const lv = S.parse(SMALL);
  assert.ok(lv);
  assert.equal(lv.w, 6);
  assert.equal(lv.start, 7);
  assert.deepEqual(lv.keys, [9]);
  assert.equal(lv.exit, 34);
  assert.equal(S.inside(lv.exit, lv.w, lv.h), 28);
  const bad = (rows, why) => assert.equal(S.parse(rows), null, why);
  bad(SMALL.slice(0, 4), "too short");
  bad(SMALL.map((r, i) => (i === 2 ? r + "." : r)), "ragged");
  bad(SMALL.map((r) => r.replace("S", ".")), "no start");
  bad(SMALL.map((r) => r.replace("E", "#")), "no door");
  bad(SMALL.map((r) => r.replace("1", ".")), "no keys");
  bad(SMALL.map((r) => r.replace("1", "2")), "key 2 without key 1");
  bad(["E#####", "#S.1.#", "#....#", "#..#.#", "#....#", "######"], "door in a corner");
  bad(SMALL.map((r, i) => (i === 0 ? "##.###" : r)), "a gap in the wall");
  bad(SMALL.map((r, i) => (i === 4 ? "#..E.#" : r)), "door inside the room");
  bad(SMALL.map((r, i) => (i === 4 ? "#...##" : r)), "wall behind the door");
  bad(SMALL.map((r) => r.replace(".", "x")), "unknown square");
});

test("slipkey: sliding stops at walls and picks up keys in order", () => {
  const lv = S.parse(SMALL);
  const right = S.slide(lv, lv.start, 0, "R");
  assert.equal(right.pos, 10, "stops at the wall, past the key");
  assert.equal(right.got, 1, "picked up key 1 on the way");
  assert.deepEqual(right.path, [8, 9, 10]);
  assert.ok(!S.slide(lv, lv.start, 0, "U").moved, "wall straight up");
  assert.ok(!S.slide(lv, lv.start, 0, "X").moved, "unknown direction");
  const out = S.slide(lv, 10, 1, "D");
  assert.ok(out.out, "the open door lets you out");
  const shut = S.slide(lv, 10, 0, "D");
  assert.ok(!shut.out);
  assert.equal(shut.pos, 28, "a locked door stops you like a wall");
  const two = S.parse(["######", "#S2.1#", "#....#", "#....#", "#....#", "####E#"]);
  const r = S.slide(two, two.start, 0, "R");
  assert.equal(r.got, 1, "key 2 out of order is passed over; key 1 is taken");
  assert.equal(S.slide(two, 8, 1, "R").got, 1, "key 2 is only taken while it's next");
});

test("slipkey: the solver finds the fewest slides", () => {
  const lv = S.parse(SMALL);
  const res = S.solve(lv);
  assert.equal(res.moves, 2);
  assert.equal(res.path, "RD");
  assert.equal(S.hint(lv, lv.start, 0), "R");
  const end = S.replay(lv, "URD");
  assert.ok(end.out);
  assert.equal(end.moves, 2, "a slide that doesn't move isn't counted");
  const sealed = S.parse(["######", "#S#1.#", "###..#", "#....#", "#....#", "####E#"]);
  assert.equal(S.solve(sealed), null, "walled in");
});

test("slipkey: every daily level is sound and correctly rated", () => {
  assert.ok(data.levels.length >= 40, data.levels.length + " levels");
  assert.equal(bank.all.length, data.levels.length, "all of them load");
  const seen = new Set();
  data.levels.forEach((l) => {
    const key = l.rows.join("/");
    assert.ok(!seen.has(key), l.id + " repeats a room");
    seen.add(key);
    const lv = S.parse(l.rows);
    assert.ok(lv, l.id);
    const res = S.solve(lv);
    assert.equal(res.moves, l.par, l.id);
    const spec = S.SPECS[l.band];
    assert.ok(res.moves >= spec.min && res.moves <= spec.max, l.id + " par in band");
    assert.ok(S.replay(lv, res.path).out, l.id + " solver path clears it");
  });
  for (const band of S.BANDS) assert.ok(bank.bands[band].length >= 10, band);
});

test("slipkey: made levels are solvable, in band, and repeatable", () => {
  for (let k = 0; k < 30; k++) {
    const set = S.practiceLevels("t" + k);
    assert.equal(set.length, 3);
    set.forEach((lv, i) => {
      assert.equal(lv.band, S.BANDS[i]);
      const res = S.solve(lv);
      assert.ok(res, lv.id);
      assert.equal(res.moves, lv.par);
      assert.ok(res.moves >= S.SPECS[lv.band].min && res.moves <= S.SPECS[lv.band].max, lv.id + " " + res.moves);
    });
  }
  assert.deepEqual(S.practiceLevels("same")[2].rows, S.practiceLevels("same")[2].rows);
  assert.notDeepEqual(S.practiceLevels("one")[0].rows, S.practiceLevels("two")[0].rows);
  const g = S.generate("medium", S.mulberry32(9), 60, 11);
  assert.equal(g.par, 11, "a target par is met");
});

test("slipkey: daily sets rise in difficulty and don't repeat early", () => {
  for (let day = 0; day < 300; day++) {
    S.dailyIds(bank, day).forEach((id, i) => assert.equal(bank.byId[id].band, S.BANDS[i]));
  }
  const n = bank.bands.easy.length;
  const firsts = new Set();
  for (let day = 0; day < n; day++) firsts.add(S.dailyIds(bank, day)[0]);
  assert.equal(firsts.size, n);
});

const small = S.parse(SMALL);
small.par = 2;
const trio = [small, small, small];

test("slipkey: playing a round", () => {
  const r = S.freshRound();
  assert.equal(S.play(r, trio, "U"), null, "a blocked slide isn't a move");
  assert.equal(r.history, "");
  const a = S.play(r, trio, "R");
  assert.ok(a.picked);
  assert.equal(r.history, "R");
  assert.ok(S.undo(r));
  assert.equal(r.history, "");
  assert.ok(!S.undo(r));
  S.play(r, trio, "D");
  S.play(r, trio, "R");
  assert.equal(r.history, "DR");
  assert.equal(S.play(r, trio, "R"), null, "already against the wall");
  const locked = S.play(r, trio, "D");
  assert.equal(locked, null, "the locked door stops you where you are");
  r.history = "R";
  assert.ok(S.play(r, trio, "D").out);
  assert.equal(r.at, 1);
  assert.deepEqual(r.results[0], { moves: 2, hints: 0 });
  assert.ok(r.between);
  assert.equal(S.play(r, trio, "R"), null, "nothing moves while the next room waits");
  r.between = false;
  S.play(r, trio, "R");
  S.play(r, trio, "D");
  r.between = false;
  S.play(r, trio, "R");
  S.play(r, trio, "D");
  assert.ok(S.done(r));
  assert.ok(!r.between);
  assert.equal(S.stateOf(r, trio), null);
});

test("slipkey: hints count once until you slide", () => {
  const r = S.freshRound();
  assert.equal(S.takeHint(r, trio), "R");
  assert.equal(S.takeHint(r, trio), "R");
  assert.equal(r.hints, 1);
  S.play(r, trio, "R");
  assert.equal(r.hint, "");
  assert.equal(S.takeHint(r, trio), "D");
  assert.equal(r.hints, 2);
  S.play(r, trio, "D");
  assert.deepEqual(r.results[0], { moves: 2, hints: 2 });
  assert.equal(S.overPar(r, trio), 2, "hints count as slides over par");
});

test("slipkey: saved rounds are checked slide by slide", () => {
  assert.equal(S.cleanRound(null, trio), null);
  let r = S.cleanRound({ history: "RQD", hints: "x" }, trio);
  assert.equal(r.history, "R", "stops at the first unknown slide");
  assert.equal(r.hints, 0);
  r = S.cleanRound({ history: "UR" }, trio);
  assert.equal(r.history, "", "a slide that can't move ends the replay");
  r = S.cleanRound({ history: "RD" }, trio);
  assert.equal(r.at, 1, "a save that already slid out counts the room");
  assert.ok(r.between);
  r = S.cleanRound({ at: 2, results: [{ moves: 1, hints: 0 }, { moves: 2, hints: 0 }] }, trio);
  assert.equal(r.at, 0, "a result under par can't be real");
  r = S.cleanRound({ at: 1, results: [{ moves: 4, hints: 1 }], between: true }, trio);
  assert.ok(r.between);
  r = S.cleanRound({ at: 1, results: [{ moves: 4, hints: 1 }], history: "R", between: true }, trio);
  assert.ok(!r.between, "a room with slides on it isn't waiting");
  assert.equal(S.cleanRound({ hints: 1, hint: "U" }, trio).hint, "", "a hint that can't move is dropped");
  assert.equal(S.cleanRound({ hints: 1, hint: "R" }, trio).hint, "R");
  r = S.cleanRound({ at: 3, results: [{ moves: 2, hints: 0 }, { moves: 3, hints: 0 }, { moves: 9, hints: 1 }] }, trio);
  assert.ok(S.done(r));
  assert.equal(S.overPar(r, trio), 9);
});

test("slipkey: scores, buckets, and the share", () => {
  assert.equal(S.formatScore(0), "Par");
  assert.equal(S.formatScore(3), "+3");
  assert.equal(S.formatScore(2.25), "+2.3");
  assert.deepEqual([0, 1, 2, 3, 5, 6, 10, 11, 40].map(S.bucket), [0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(S.mark(5, 5), "🟩");
  assert.equal(S.mark(7, 5), "🟨");
  assert.equal(S.mark(8, 5), "🟧");
  const r = S.freshRound();
  r.results = [{ moves: 2, hints: 0 }, { moves: 4, hints: 1 }];
  assert.deepEqual(S.shareLines(r, trio), ["🟩 2 slides, par 2", "🟨 4 slides, par 2, 1 hint"]);
  assert.equal(S.verdictTitle(0), "Not one wasted slide!");
});
