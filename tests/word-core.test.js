const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../js/word-core.js");

const C = "correct";
const P = "present";
const A = "absent";

test("evaluate: exact match and no overlap", () => {
  assert.deepEqual(core.evaluate("crane", "crane"), [C, C, C, C, C]);
  assert.deepEqual(core.evaluate("plumb", "crane"), [A, A, A, A, A]);
});

test("evaluate: letters in the wrong spot", () => {
  assert.deepEqual(core.evaluate("nacre", "crane"), [P, P, P, P, C]);
});

test("evaluate: a repeated guess letter is only present once if the answer has it once", () => {
  // answer has one "e"; guess has two
  assert.deepEqual(core.evaluate("geese", "crane"), [A, A, A, A, C]);
  assert.deepEqual(core.evaluate("eerie", "crane"), [A, A, P, A, C]);
  assert.deepEqual(core.evaluate("level", "hello"), [P, C, A, A, P]);
});

test("evaluate: correct letters are counted before present ones", () => {
  // answer "abbey": one a, two b, one e, one y
  assert.deepEqual(core.evaluate("babes", "abbey"), [P, P, C, C, A]);
  assert.deepEqual(core.evaluate("kebab", "abbey"), [A, P, C, P, P]);
  // guess has three b's; answer has two, both already matched
  assert.deepEqual(core.evaluate("bbbxx", "xbbxx"), [A, C, C, C, C]);
});

test("evaluate: answer has a repeated letter, guess has it once", () => {
  assert.deepEqual(core.evaluate("ropes", "error"), [P, P, A, P, A]);
  assert.deepEqual(core.evaluate("rrxxx", "error"), [P, C, A, A, A]);
});

test("evaluate: six-letter words", () => {
  assert.deepEqual(core.evaluate("banana", "bandit"), [C, C, C, A, A, A]);
  assert.deepEqual(core.evaluate("bandit", "bandit"), [C, C, C, C, C, C]);
});

test("mergeKeyStates never downgrades a key", () => {
  let keys = core.mergeKeyStates({}, "crane", [A, P, A, A, C]);
  assert.deepEqual(keys, { c: A, r: P, a: A, n: A, e: C });
  keys = core.mergeKeyStates(keys, "error", [A, C, A, A, A]);
  assert.equal(keys.e, C, "correct stays correct");
  assert.equal(keys.r, C, "present upgrades to correct");
  assert.equal(keys.o, A);
  const once = core.mergeKeyStates({}, "eerie", [A, A, P, A, C]);
  assert.equal(once.e, C, "best result for a repeated letter wins");
});

test("dayIndex counts local calendar days from launch", () => {
  assert.equal(core.dayIndex(new Date(2026, 11, 2, 0, 0, 1), "2026-12-02"), 0);
  assert.equal(core.dayIndex(new Date(2026, 11, 2, 23, 59, 59), "2026-12-02"), 0);
  assert.equal(core.dayIndex(new Date(2026, 11, 3, 0, 0, 0), "2026-12-02"), 1);
  assert.equal(core.dayIndex(new Date(2027, 11, 2, 12), "2026-12-02"), 365);
  assert.equal(core.dayIndex(new Date(2026, 0, 1), "2026-12-02"), 0, "before launch clamps to 0");
  // Across a daylight-saving change (US: 2027-03-14)
  assert.equal(core.dayIndex(new Date(2027, 2, 15, 0, 30), "2027-03-13"), 2);
});

test("answerFor wraps around the list", () => {
  const list = ["aaaaa", "bbbbb", "ccccc"];
  assert.equal(core.answerFor(list, 0), "aaaaa");
  assert.equal(core.answerFor(list, 4), "bbbbb");
});

test("countdown to midnight", () => {
  assert.equal(core.msUntilTomorrow(new Date(2026, 11, 2, 23, 59, 0)), 60000);
  assert.equal(core.formatCountdown(3600000 + 61000), "01:01:01");
  assert.equal(core.formatCountdown(0), "00:00:00");
  assert.equal(core.formatCountdown(999), "00:00:01", "rounds up so it never shows 00:00:00 early");
});

test("recordResult: wins, losses, streaks, distribution", () => {
  let s = core.emptyStats(6);
  s = core.recordResult(s, 0, true, 3);
  assert.equal(s.played, 1);
  assert.equal(s.wins, 1);
  assert.equal(s.currentStreak, 1);
  assert.deepEqual(s.distribution, [0, 0, 1, 0, 0, 0]);
  s = core.recordResult(s, 1, true, 4);
  assert.equal(s.currentStreak, 2);
  assert.equal(s.maxStreak, 2);
  s = core.recordResult(s, 2, false, 6);
  assert.equal(s.currentStreak, 0);
  assert.equal(s.maxStreak, 2);
  assert.equal(s.played, 3);
  assert.equal(core.winPercent(s), 67);
  s = core.recordResult(s, 3, true, 1);
  assert.equal(s.currentStreak, 1);
  s = core.recordResult(s, 5, true, 2);
  assert.equal(s.currentStreak, 1, "a skipped day restarts the streak");
  assert.deepEqual(s.distribution, [1, 1, 1, 1, 0, 0]);
});

test("recordResult ignores a second result for the same day", () => {
  let s = core.recordResult(core.emptyStats(6), 4, true, 2);
  const again = core.recordResult(s, 4, true, 2);
  assert.deepEqual(again, s);
});

test("visibleStreak drops to zero after a missed day", () => {
  const s = core.recordResult(core.recordResult(core.emptyStats(6), 0, true, 3), 1, true, 3);
  assert.equal(core.visibleStreak(s, 1), 2);
  assert.equal(core.visibleStreak(s, 2), 2, "still alive the next day before playing");
  assert.equal(core.visibleStreak(s, 3), 0);
});

test("cleanStats repairs bad stored data", () => {
  const s = core.cleanStats({ played: "x", wins: 9, currentStreak: 3, maxStreak: 1, distribution: [1, -1, 2.5, 4] }, 6);
  assert.equal(s.played, 0);
  assert.equal(s.wins, 0, "wins can't exceed played");
  assert.equal(s.maxStreak, 3);
  assert.deepEqual(s.distribution, [1, 0, 0, 4, 0, 0]);
  assert.deepEqual(core.cleanStats(null, 6), core.emptyStats(6));
});

test("cleanState keeps only today's valid guesses", () => {
  const isWord = (w) => ["crane", "slate"].includes(w);
  assert.deepEqual(core.cleanState({ day: 3, guesses: ["crane", "slate"] }, 3, 5, 6, isWord), { day: 3, guesses: ["crane", "slate"] });
  assert.deepEqual(core.cleanState({ day: 2, guesses: ["crane"] }, 3, 5, 6, isWord), { day: 3, guesses: [] }, "old day resets");
  assert.deepEqual(core.cleanState({ day: 3, guesses: ["CRANE"] }, 3, 5, 6, isWord), { day: 3, guesses: [] });
  assert.deepEqual(core.cleanState({ day: 3, guesses: ["zzzzz"] }, 3, 5, 6, isWord), { day: 3, guesses: [] });
  assert.deepEqual(core.cleanState("junk", 3, 5, 6, isWord), { day: 3, guesses: [] });
  const id = core.puzzleId("blunt");
  assert.notEqual(id, core.puzzleId("blund"));
  assert.ok(!id.includes("blunt"), "fingerprint doesn't reveal the answer");
  assert.deepEqual(core.cleanState({ day: 3, puzzle: id, guesses: ["crane"] }, 3, 5, 6, isWord, id), { day: 3, guesses: ["crane"] });
  assert.deepEqual(core.cleanState({ day: 3, puzzle: "other", guesses: ["crane"] }, 3, 5, 6, isWord, id), { day: 3, guesses: [] }, "different answer resets");
  const many = { day: 3, guesses: ["crane", "crane", "crane", "crane", "crane", "crane", "crane"] };
  assert.equal(core.cleanState(many, 3, 5, 6, isWord).guesses.length, 6);
});

test("statusOf", () => {
  assert.equal(core.statusOf([], "crane", 6), "playing");
  assert.equal(core.statusOf(["slate", "crane"], "crane", 6), "won");
  assert.equal(core.statusOf(["slate", "slate", "slate", "slate", "slate", "slate"], "crane", 6), "lost");
  assert.equal(core.statusOf(["slate", "slate", "slate", "slate", "slate", "crane"], "crane", 6), "won");
});

test("shareText has no letters, only the colored grid", () => {
  const text = core.shareText({
    name: "Hunch", day: 0, maxGuesses: 6, answer: "crane", guesses: ["slate", "crane"], status: "won", dark: false, highContrast: false
  });
  assert.equal(text, "Hunch #1 2/6\n\n⬜⬜🟩⬜🟩\n🟩🟩🟩🟩🟩");
  assert.ok(!/[a-z]{5}/i.test(text.split("\n").slice(1).join("")), "no words in the grid");
});

test("shareText: loss, dark, high contrast, link", () => {
  const text = core.shareText({
    name: "Hunch", day: 9, maxGuesses: 6, answer: "crane", guesses: ["nacre"], status: "lost",
    dark: true, highContrast: true, url: "https://example.org/play"
  });
  const lines = text.split("\n");
  assert.equal(lines[0], "Hunch #10 X/6");
  assert.equal(lines[2], "🟦🟦🟦🟦🟧");
  assert.equal(lines[4], "https://example.org/play");
});
