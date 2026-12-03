// Unit tests for Scurry: reading mazes, stepping, the chaser, solving,
// making mazes, rounds and saves, and scoring.
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../games/scurry/scurry-core.js");
const data = require("../games/scurry/levels.js");

const bank = S.loadBank(data);

// A loop: you in the top left, the chaser in the top right, a coin in each
// bottom corner.
const SMALL = [
  "#######",
  "#P...C#",
  "#.###.#",
  "#o...o#",
  "#######"
];

const cellOf = (lv, f) => lv.nav.floor[f];

test("scurry: reading a maze", () => {
  const lv = S.parse(SMALL);
  assert.ok(lv);
  assert.equal(lv.w, 7);
  assert.equal(lv.start, 8);
  assert.equal(lv.chaser, 12);
  assert.deepEqual(lv.coins, [22, 26]);
  assert.equal(lv.nav.F, 12);
  const bad = (rows, why) => assert.equal(S.parse(rows), null, why);
  bad(SMALL.slice(0, 4), "too short");
  bad(SMALL.map((r, i) => (i === 2 ? r + "." : r)), "ragged");
  bad(SMALL.map((r) => r.replace("P", ".")), "no start");
  bad(SMALL.map((r) => r.replace("C", ".")), "no chaser");
  bad(SMALL.map((r) => r.replace(/o/g, ".")), "no coins");
  bad(SMALL.map((r, i) => (i === 1 ? "#PP..C#" : r)), "two starts");
  bad(SMALL.map((r, i) => (i === 0 ? "###.###" : r)), "a gap in the wall");
  bad(SMALL.map((r) => r.replace("P", "x")), "unknown square");
  bad(["#######", "#P#..C#", "###.#.#", "#o...o#", "#######"], "walled in");
  bad(["#########", "#Poooooo#", "#oo..C..#", "#.......#", "#########"], "too many coins");
  assert.ok(S.parse(["#########", "#Poooooo#", "#o...C..#", "#.......#", "#########"]), "seven coins is fine");
});

test("scurry: the chaser steps after every second step, by the shortest way", () => {
  const lv = S.parse(SMALL);
  let st = S.startState(lv);
  st = S.step(lv, st, "D");
  assert.ok(st.moved && !st.chased, "first step: the chaser waits");
  assert.equal(cellOf(lv, st.c), 12);
  assert.ok(S.chaserNext(st));
  st = S.step(lv, st, "D");
  assert.equal(st.picked, 0, "picked up the first coin");
  assert.ok(st.chased);
  // Both ways round the loop are 6 long; it prefers up, right, down, left.
  assert.equal(cellOf(lv, st.c), 19, "took the tie downward");
  assert.ok(!S.step(lv, st, "L").moved, "a wall doesn't move you");
  assert.ok(!S.step(lv, st, "X").moved, "unknown direction");
  const caught = S.replay(lv, "DDRRRR");
  assert.ok(caught.caught, "walking into the chaser is a catch");
  assert.equal(caught.n, 6);
  const hunted = S.parse(["#######", "#P..C.#", "#.###.#", "#o...o#", "#######"]);
  const end = S.replay(hunted, "RR");
  assert.ok(end.caught, "the chaser stepping onto you is a catch too");
  assert.equal(cellOf(hunted, end.c), cellOf(hunted, end.p));
});

test("scurry: the last coin wins before the chaser moves", () => {
  const lv = S.parse(["#######", "#Po.C.#", "#.###.#", "#.....#", "#######"]);
  const st = S.replay(lv, "R");
  assert.ok(st.won);
  assert.equal(st.n, 1);
  const two = S.parse(["#######", "#P.oC.#", "#.###.#", "#.....#", "#######"]);
  const end = S.replay(two, "RR");
  assert.ok(end.won && !end.caught, "the chaser next door doesn't get a last step");
});

test("scurry: the solver finds the fewest safe steps", () => {
  const lv = S.parse(SMALL);
  const res = S.solve(lv);
  assert.equal(res.moves, 8);
  assert.equal(S.freeWalk(lv), 6, "without the chaser it would take 6");
  const end = S.replay(lv, res.path);
  assert.ok(end.won && !end.caught);
  assert.equal(S.hint(lv, S.startState(lv)), res.path[0]);
  assert.equal(S.solve(lv, S.replay(lv, "DDRRRR")), null, "nothing to solve once caught");
  const trapped = S.parse(["#######", "#P.C.o#", "#.....#".replace(/\./g, "#"), "#######", "#######"]);
  assert.ok(trapped);
  assert.equal(S.solve(trapped), null, "a chaser blocking the only corridor can't be passed");
});

test("scurry: every daily maze is sound and correctly rated", () => {
  assert.ok(data.levels.length >= 30, data.levels.length + " mazes");
  assert.equal(bank.all.length, data.levels.length, "all of them load");
  const seen = new Set();
  data.levels.forEach((l) => {
    const key = l.rows.join("/");
    assert.ok(!seen.has(key), l.id + " repeats a maze");
    seen.add(key);
    const lv = S.parse(l.rows);
    assert.ok(lv, l.id);
    const res = S.solve(lv);
    assert.equal(res.moves, l.par, l.id);
    const spec = S.SPECS[l.band];
    assert.ok(res.moves >= spec.min && res.moves <= spec.max, l.id + " par in band");
    assert.ok(res.moves - S.freeWalk(lv) >= spec.detour, l.id + " the chaser matters");
    assert.ok(S.replay(lv, res.path).won, l.id + " solver path wins");
  });
  for (const band of S.BANDS) assert.ok(bank.bands[band].length >= 10, band);
});

test("scurry: made mazes are solvable, in band, and repeatable", () => {
  for (let k = 0; k < 20; k++) {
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
});

test("scurry: daily sets rise in difficulty and don't repeat early", () => {
  for (let day = 0; day < 300; day++) {
    S.dailyIds(bank, day).forEach((id, i) => assert.equal(bank.byId[id].band, S.BANDS[i]));
  }
  const n = bank.bands.easy.length;
  const firsts = new Set();
  for (let day = 0; day < n; day++) firsts.add(S.dailyIds(bank, day)[0]);
  assert.equal(firsts.size, n);
});

const small = S.parse(SMALL);
small.par = 8;
const trio = [small, small, small];

test("scurry: playing a round", () => {
  const r = S.freshRound();
  assert.equal(S.play(r, trio, "U"), null, "a wall isn't a step");
  assert.equal(r.history, "");
  for (const d of "DDRRRR") S.play(r, trio, d);
  assert.equal(r.history, "DDRRRR");
  assert.equal(r.catches, 1, "the catch is counted");
  assert.equal(S.play(r, trio, "L"), null, "nothing moves once caught");
  assert.ok(S.undo(r));
  assert.equal(r.history, "DDRRR");
  assert.ok(!S.stateOf(r, trio).caught);
  r.history = "";
  for (const d of "RLDDRRR") S.play(r, trio, d);
  const last = S.play(r, trio, "R");
  assert.ok(last.won);
  assert.equal(r.at, 1);
  assert.deepEqual(r.results[0], { moves: 8, hints: 0, catches: 1 });
  assert.equal(r.catches, 0, "the next maze starts clean");
  assert.ok(r.between);
  assert.equal(S.play(r, trio, "R"), null, "nothing moves while the next maze waits");
  assert.ok(!S.undo(r));
  r.between = false;
  for (const d of "RLDDRRRR") S.play(r, trio, d);
  r.between = false;
  for (const d of "RLDDRRRR") S.play(r, trio, d);
  assert.ok(S.done(r));
  assert.ok(!r.between);
  assert.equal(S.stateOf(r, trio), null);
  assert.equal(S.totalCatches(r), 1);
});

test("scurry: hints count once until you step", () => {
  const r = S.freshRound();
  assert.equal(S.takeHint(r, trio), "R");
  assert.equal(S.takeHint(r, trio), "R");
  assert.equal(r.hints, 1);
  S.play(r, trio, "R");
  assert.equal(r.hint, "");
  assert.equal(S.takeHint(r, trio), "L");
  assert.equal(r.hints, 2);
  for (const d of "LDDRRRR") S.play(r, trio, d);
  assert.deepEqual(r.results[0], { moves: 8, hints: 2, catches: 0 });
  assert.equal(S.overPar(r, trio), 2, "hints count as steps over par");
  const c = S.freshRound();
  for (const d of "DDRRRR") S.play(c, trio, d);
  assert.equal(S.takeHint(c, trio), "", "no hint once caught; undo first");
  assert.equal(c.hints, 0);
});

test("scurry: saved rounds are checked step by step", () => {
  assert.equal(S.cleanRound(null, trio), null);
  let r = S.cleanRound({ history: "DDQR", hints: "x" }, trio);
  assert.equal(r.history, "DD", "stops at the first unknown step");
  assert.equal(r.hints, 0);
  r = S.cleanRound({ history: "UD" }, trio);
  assert.equal(r.history, "", "a step into a wall ends the replay");
  r = S.cleanRound({ history: "DDRRRRLL" }, trio);
  assert.equal(r.history, "DDRRRR", "nothing after a catch");
  assert.equal(r.catches, 1, "a saved catch is counted");
  r = S.cleanRound({ history: "RLDDRRRR", catches: 3 }, trio);
  assert.equal(r.at, 1, "a save that already won counts the maze");
  assert.deepEqual(r.results[0], { moves: 8, hints: 0, catches: 3 });
  assert.ok(r.between);
  r = S.cleanRound({ at: 2, results: [{ moves: 7, hints: 0 }, { moves: 8, hints: 0 }] }, trio);
  assert.equal(r.at, 0, "a result under par can't be real");
  r = S.cleanRound({ at: 1, results: [{ moves: 10, hints: 1, catches: -4 }], between: true }, trio);
  assert.ok(r.between);
  assert.equal(r.results[0].catches, 0, "a bad catch count is dropped");
  r = S.cleanRound({ at: 1, results: [{ moves: 10, hints: 1 }], history: "R", between: true }, trio);
  assert.ok(!r.between, "a maze with steps on it isn't waiting");
  assert.equal(S.cleanRound({ hints: 1, hint: "U" }, trio).hint, "", "a hint into a wall is dropped");
  assert.equal(S.cleanRound({ hints: 1, hint: "R" }, trio).hint, "R");
  assert.equal(S.cleanRound({ hints: 0, hint: "R" }, trio).hint, "", "a hint nobody paid for is dropped");
  r = S.cleanRound({ at: 3, results: [{ moves: 8, hints: 0 }, { moves: 9, hints: 0 }, { moves: 14, hints: 1 }] }, trio);
  assert.ok(S.done(r));
  assert.equal(S.overPar(r, trio), 8);
});

test("scurry: scores, buckets, and the share", () => {
  assert.equal(S.formatScore(0), "Par");
  assert.equal(S.formatScore(4), "+4");
  assert.deepEqual([0, 1, 4, 5, 10, 11, 20, 21, 90].map(S.bucket), [0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(S.mark(8, 8), "🟩");
  assert.equal(S.mark(12, 8), "🟨");
  assert.equal(S.mark(13, 8), "🟧");
  const r = S.freshRound();
  r.results = [{ moves: 8, hints: 0, catches: 0 }, { moves: 12, hints: 1, catches: 2 }];
  assert.deepEqual(S.shareLines(r, trio), ["🟩 8 steps, par 8", "🟨 12 steps, par 8, 1 hint, caught 2 times"]);
  assert.equal(S.verdictTitle(0), "Not one step wasted!");
});
