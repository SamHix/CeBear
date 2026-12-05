// Unit tests for Budge: reading lots, sliding, solving, the jam bank,
// rounds and saves, and scoring.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../games/budge/budge-core.js");
const data = require("../games/budge/puzzles.js");

const bank = B.loadBank(data);
const lot = (rows) => rows.join("");

// A blocked by B, which can drop out of the way: two moves.
const SMALL = lot([
  "......",
  "..B...",
  "AAB...",
  "......",
  "......",
  "......"
]);

test("budge: reading a lot", () => {
  const p = B.parse(SMALL);
  assert.ok(p);
  assert.deepEqual(p.cars.map((c) => c.id), ["A", "B"]);
  assert.deepEqual(p.cars[0], { id: "A", across: true, len: 2, line: 2, pos: 0 });
  assert.deepEqual(p.cars[1], { id: "B", across: false, len: 2, line: 2, pos: 1 });
  assert.deepEqual(p.start, [0, 1]);
  assert.equal(B.toBoard(p.cars, p.start), SMALL, "reads back the same");

  assert.equal(B.parse(SMALL.slice(1)), null, "35 squares");
  assert.equal(B.parse(SMALL.replace("B", "b")), null, "lower case");
  assert.equal(B.parse(SMALL.replace(/A/g, ".")), null, "no A");
  assert.equal(B.parse(lot(["AA....", "......", "......", "......", "......", "......"])), null, "A in the wrong row");
  assert.equal(B.parse(lot(["......", "......", "AAA...", "......", "......", "......"])), null, "A too long");
  assert.equal(B.parse(lot(["......", "A.....", "A.....", "......", "......", "......"])), null, "A up and down");
  assert.equal(B.parse(lot(["......", "......", "AA....", "BBBB..", "......", "......"])), null, "four long");
  assert.equal(B.parse(lot(["......", "......", "AA....", "B.....", "......", "......"])), null, "one long");
  assert.equal(B.parse(lot(["......", "......", "AA...B", "B.....", "......", "......"])), null, "wraps a row");
  assert.equal(B.parse(lot(["......", "......", "AA....", "BB....", ".B....", "......"])), null, "bent");
});

test("budge: vehicles slide along their length until blocked", () => {
  const p = B.parse(SMALL);
  assert.deepEqual(B.reach(p.cars, p.start, 0), { min: 0, max: 0 }, "A is boxed in by B");
  assert.deepEqual(B.reach(p.cars, p.start, 1), { min: 0, max: 4 });
  const all = B.moves(p.cars, p.start);
  assert.deepEqual(all, [[1, 0], [1, 2], [1, 3], [1, 4]]);
  assert.ok(B.legal(p.cars, p.start, [1, 3]));
  assert.ok(!B.legal(p.cars, p.start, [1, 1]), "staying put isn't a move");
  assert.ok(!B.legal(p.cars, p.start, [0, 3]), "A can't pass B");
  assert.ok(!B.legal(p.cars, p.start, [1, 5]), "off the lot");
  assert.ok(!B.legal(p.cars, p.start, [2, 0]), "no such vehicle");
  assert.ok(!B.legal(p.cars, p.start, ["1", 3]));
  assert.ok(!B.legal(p.cars, p.start, [1, 2.5]));
  const next = B.apply(p.start, [1, 3]);
  assert.deepEqual(next, [0, 3]);
  assert.deepEqual(p.start, [0, 1], "apply doesn't change the old state");
  assert.ok(B.solved([B.GOAL, 3]));
  assert.ok(!B.solved(next));
});

test("budge: the solver finds the fewest moves", () => {
  const p = B.parse(SMALL);
  const res = B.solve(p.cars, p.start);
  assert.equal(res.moves, 2);
  assert.equal(res.path[1][0], 0, "A drives out last");
  assert.deepEqual(B.hint(p.cars, p.start)[0], 1, "the hint moves B");
  const stuck = B.parse(lot(["......", "......", "AA.BB.", "......", "......", "......"]));
  assert.equal(B.solve(stuck.cars, stuck.start), null, "a car across A's row never gets out of the way");
  assert.equal(B.hint(stuck.cars, stuck.start), null);
  const ready = B.parse(lot(["......", "......", "....AA", "......", "......", "......"]));
  assert.equal(B.solve(ready.cars, ready.start).moves, 0);
});

test("budge: every jam in the bank is sound and correctly rated", () => {
  assert.ok(data.puzzles.length >= 60, data.puzzles.length + " jams");
  assert.equal(bank.all.length, data.puzzles.length, "all of them load");
  for (const band of B.BANDS) assert.ok(bank.bands[band].length >= 20, band + ": " + bank.bands[band].length);
  const boards = new Set();
  data.puzzles.forEach((p) => {
    assert.ok(!boards.has(p.board), p.id + " repeats a jam");
    boards.add(p.board);
    const parsed = B.parse(p.board);
    assert.ok(parsed, p.id);
    assert.ok(!B.solved(parsed.start), p.id + " starts solved");
    assert.equal(B.solve(parsed.cars, parsed.start).moves, p.moves, p.id);
  });
  const avg = (band) => bank.bands[band].reduce((n, id) => n + bank.byId[id].par, 0) / bank.bands[band].length;
  assert.ok(avg("easy") < avg("medium") && avg("medium") < avg("hard"), "bands get harder");
});

test("budge: daily and practice sets", () => {
  for (let day = 0; day < 400; day++) {
    const ids = B.dailyIds(bank, day);
    assert.equal(ids.length, 3);
    ids.forEach((id, i) => assert.equal(bank.byId[id].band, B.BANDS[i], "day " + day));
  }
  assert.deepEqual(B.dailyIds(bank, 9), B.dailyIds(bank, 9), "the same every time");
  const n = bank.bands.hard.length;
  const seen = new Set();
  for (let day = 0; day < n; day++) seen.add(B.dailyIds(bank, day)[2]);
  assert.equal(seen.size, n, "every hard jam once before any repeats");
  const sets = B.practiceSets(bank);
  const firsts = new Set();
  for (let k = 0; k < sets; k++) {
    const ids = B.practiceIds(bank, "abc", k);
    ids.forEach((id, i) => assert.equal(bank.byId[id].band, B.BANDS[i]));
    firsts.add(ids[0]);
  }
  assert.equal(firsts.size, sets, "no easy jam twice in one deck");
  assert.notDeepEqual(B.practiceIds(bank, "abc", 0), B.practiceIds(bank, "xyz", 0));
});

// A bank with one tiny jam per band, for round tests.
const tiny = B.loadBank({
  puzzles: [
    { id: "t-1", band: "easy", moves: 2, board: SMALL },
    { id: "t-2", band: "medium", moves: 2, board: SMALL },
    { id: "t-3", band: "hard", moves: 2, board: SMALL }
  ]
});

test("budge: playing a round", () => {
  const r = B.freshRound(["t-1", "t-2", "t-3"]);
  assert.equal(B.play(r, tiny, [0, 3]), "illegal");
  assert.equal(B.play(r, tiny, [1, 2]), "moved");
  assert.equal(B.play(r, tiny, [1, 4]), "moved");
  assert.deepEqual(r.history, [[1, 4]], "sliding B again joins the same move");
  assert.equal(B.play(r, tiny, [1, 1]), "moved");
  assert.deepEqual(r.history, [], "sliding B back where it began takes the move away");
  B.play(r, tiny, [1, 3]);
  assert.ok(B.undo(r));
  assert.deepEqual(r.history, []);
  assert.ok(!B.undo(r), "nothing to undo");
  B.play(r, tiny, [1, 3]);
  assert.equal(B.play(r, tiny, [0, B.GOAL]), "cleared");
  assert.equal(r.at, 1);
  assert.deepEqual(r.results, [{ moves: 2, hints: 0 }]);
  assert.ok(r.between, "the next jam waits");
  assert.equal(B.play(r, tiny, [1, 3]), "illegal", "no moves while it waits");
  r.between = false;
  B.play(r, tiny, [1, 3]);
  B.play(r, tiny, [0, B.GOAL]);
  r.between = false;
  B.play(r, tiny, [1, 0]);
  B.play(r, tiny, [0, B.GOAL]);
  assert.ok(B.done(r));
  assert.ok(!r.between);
  assert.equal(B.current(r, tiny), null);
});

test("budge: hints count once until you move", () => {
  const r = B.freshRound(["t-1", "t-2", "t-3"]);
  const h = B.takeHint(r, tiny);
  assert.equal(h[0], 1);
  assert.equal(r.hints, 1);
  assert.deepEqual(B.takeHint(r, tiny), h, "the same hint again");
  assert.equal(r.hints, 1, "without counting it twice");
  B.play(r, tiny, h);
  assert.equal(r.hint, null);
  assert.deepEqual(B.takeHint(r, tiny), [0, B.GOAL]);
  assert.equal(r.hints, 2);
  B.play(r, tiny, [0, B.GOAL]);
  assert.deepEqual(r.results[0], { moves: 2, hints: 2 });
  assert.equal(r.hints, 0, "a new jam starts with none");
  // Every hint from a bank jam is a step on a shortest way out.
  const p = bank.byId[bank.bands.medium[0]];
  const move = B.hint(p.cars, p.start);
  assert.equal(B.solve(p.cars, B.apply(p.start, move)).moves, p.par - 1);
});

test("budge: saved rounds are checked move by move", () => {
  const ids = ["t-1", "t-2", "t-3"];
  assert.equal(B.cleanRound(null, tiny), null);
  assert.equal(B.cleanRound({ ids: ["t-1", "t-2"] }, tiny), null);
  assert.equal(B.cleanRound({ ids: ["t-1", "t-2", "nope"] }, tiny), null);
  assert.equal(B.cleanRound({ ids: ["t-2", "t-1", "t-3"] }, tiny, ids), null, "not today's jams");
  const r = B.cleanRound({ ids, at: 0, history: [[1, 3], [0, 9], [1, 0]], usedMs: -5, hints: "x" }, tiny, ids);
  assert.deepEqual(r.history, [[1, 3]], "stops at the first illegal move");
  assert.equal(r.usedMs, 0);
  assert.equal(r.hints, 0);
  assert.equal(B.cleanRound({ ids, usedMs: 1e12 }, tiny).usedMs, B.MAX_MS);
  const skipped = B.cleanRound({ ids, at: 2, results: [{ moves: 1, hints: 0 }, { moves: 3, hints: 0 }] }, tiny);
  assert.equal(skipped.at, 0, "a result under par can't be real");
  const ok = B.cleanRound({ ids, at: 1, results: [{ moves: 4, hints: 1 }], history: [], between: true }, tiny);
  assert.equal(ok.at, 1);
  assert.ok(ok.between);
  const half = B.cleanRound({ ids, at: 1, results: [{ moves: 4, hints: 1 }], history: [[1, 3]], between: true }, tiny);
  assert.ok(!half.between, "a jam with moves on it isn't waiting");
  const out = B.cleanRound({ ids, at: 0, history: [[1, 3], [0, B.GOAL]] }, tiny);
  assert.equal(out.at, 1, "a save that already drove out counts the jam");
  assert.deepEqual(out.results, [{ moves: 2, hints: 0 }]);
  const hinted = B.cleanRound({ ids, hints: 1, hint: [1, 3] }, tiny);
  assert.deepEqual(hinted.hint, [1, 3]);
  assert.equal(B.cleanRound({ ids, hints: 1, hint: [0, 4] }, tiny).hint, null, "a hint that isn't a legal move is dropped");
  const fin = B.cleanRound({ ids, at: 3, results: [{ moves: 2, hints: 0 }, { moves: 2, hints: 0 }, { moves: 5, hints: 2 }] }, tiny);
  assert.ok(B.done(fin));
});

test("budge: time, buckets, and the share", () => {
  const r = B.freshRound(["t-1", "t-2", "t-3"]);
  r.usedMs = 61999;
  assert.equal(B.seconds(r), 61);
  r.hints = 2;
  assert.equal(B.seconds(r), 91, "each hint adds 15 seconds");
  assert.equal(B.formatTime(0), "0:00");
  assert.equal(B.formatTime(65), "1:05");
  assert.equal(B.formatTime(5999), "99:59");
  assert.equal(B.bucket(0), 0);
  assert.equal(B.bucket(179), 0);
  assert.equal(B.bucket(180), 1);
  assert.equal(B.bucket(479), 2);
  assert.equal(B.bucket(719), 3);
  assert.equal(B.bucket(720), 4);
  assert.equal(B.mark(7, 7), "🟩");
  assert.equal(B.mark(9, 7), "🟨");
  assert.equal(B.mark(10, 7), "🟧");
  assert.equal(B.mark(25, 20), "🟨");
  assert.equal(B.mark(26, 20), "🟧");
  r.results = [{ moves: 2, hints: 0 }, { moves: 3, hints: 1 }];
  assert.deepEqual(B.shareLines(r, tiny), ["🟩 2 moves, par 2", "🟨 3 moves, par 2, 1 hint"]);
  assert.equal(B.verdictTitle(100), "Clear roads!");
  assert.equal(B.verdictTitle(900), "Home safe");
});
