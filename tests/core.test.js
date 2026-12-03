// Unit tests for js/core.js (shared pure logic).
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../js/core.js");

test("sanitizeName removes markup and limits length", () => {
  assert.equal(core.sanitizeName("  Sam  "), "Sam");
  assert.equal(core.sanitizeName("<img src=x onerror=alert(1)>"), "img srcx onerroraler");
  assert.ok(!/[<>&"]/.test(core.sanitizeName('<b>"Tom" & Jerry</b>')));
  assert.equal(core.sanitizeName("José-María O'Neil"), "José-María O'Neil");
  assert.equal(Array.from(core.sanitizeName("abcdefghijklmnopqrstuvwxyz")).length, 20);
  assert.equal(core.sanitizeName("a    b"), "a b");
  assert.equal(core.sanitizeName(null), "");
  assert.equal(core.sanitizeName(42), "");
  assert.equal(core.sanitizeName("\u0000\u0007Ann‮"), "Ann");
});

test("greeting follows the local clock", () => {
  const at = (h, m) => new Date(2026, 11, 2, h, m);
  assert.equal(core.greeting(at(4, 59), "Sam"), "Still up, Sam?");
  assert.equal(core.greeting(at(5, 0), "Sam"), "Good morning, Sam.");
  assert.equal(core.greeting(at(11, 59), ""), "Good morning.");
  assert.equal(core.greeting(at(12, 0), ""), "Good afternoon.");
  assert.equal(core.greeting(at(16, 59), ""), "Good afternoon.");
  assert.equal(core.greeting(at(17, 0), ""), "Good evening.");
  assert.equal(core.greeting(at(20, 59), ""), "Good evening.");
  assert.equal(core.greeting(at(21, 0), ""), "Still up?");
  assert.equal(core.greeting(at(0, 0), "<b>"), "Still up, b?");
});

test("dayNumber counts local days from launch, across DST", () => {
  const launch = "2026-12-02";
  assert.equal(core.dayNumber(new Date(2026, 11, 2, 0, 0), launch), 0);
  assert.equal(core.dayNumber(new Date(2026, 11, 2, 23, 59), launch), 0);
  assert.equal(core.dayNumber(new Date(2026, 11, 3, 0, 0), launch), 1);
  assert.equal(core.dayNumber(new Date(2026, 0, 1), launch), 0, "before launch clamps to 0");
  assert.equal(core.dayNumber(new Date(2027, 2, 14, 12), launch) - core.dayNumber(new Date(2027, 2, 13, 12), launch), 1);
  assert.equal(core.dayNumber(new Date(2027, 10, 7, 12), launch) - core.dayNumber(new Date(2027, 10, 6, 12), launch), 1);
  assert.equal(core.dayNumber(new Date(2027, 11, 2), launch), 365);
});

test("countdown and clock formats", () => {
  assert.equal(core.formatCountdown(3723000), "01:02:03");
  assert.equal(core.formatCountdown(1), "00:00:01");
  assert.equal(core.formatCountdown(-5), "00:00:00");
  assert.equal(core.formatClock(75), "1:15");
  assert.equal(core.formatClock(3725), "1:02:05");
  assert.equal(core.formatClock(0), "0:00");
  assert.equal(core.msUntilMidnight(new Date(2026, 11, 2, 23, 59, 30)), 30000);
});

test("seeded random is repeatable", () => {
  const a = core.mulberry32(42);
  const b = core.mulberry32(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
  const list = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(core.shuffle(list, core.mulberry32(7)), core.shuffle(list, core.mulberry32(7)));
  assert.deepEqual([...core.shuffle(list, core.mulberry32(7))].sort(), list);
  assert.equal(core.hashString("hunch"), core.hashString("hunch"));
  assert.notEqual(core.hashString("hunch"), core.hashString("huddle"));
});

test("stats: wins, streaks, and no double counting", () => {
  let s = core.cleanStats(null, 6);
  assert.deepEqual(s.dist, [0, 0, 0, 0, 0, 0]);
  s = core.applyResult(s, { day: 0, won: true, bucket: 3 });
  s = core.applyResult(s, { day: 0, won: true, bucket: 3 });
  assert.equal(s.played, 1, "same day counted once");
  s = core.applyResult(s, { day: 1, won: true, bucket: 2 });
  assert.equal(s.streak, 2);
  s = core.applyResult(s, { day: 3, won: true, bucket: 0 });
  assert.equal(s.streak, 1, "missed day resets");
  assert.equal(s.maxStreak, 2);
  s = core.applyResult(s, { day: 4, won: false });
  assert.equal(s.streak, 0);
  assert.equal(s.played, 4);
  assert.equal(s.wins, 3);
  assert.equal(core.winPercent(s), 75);
  assert.deepEqual(s.dist, [1, 0, 1, 1, 0, 0]);
});

test("stats: several daily puzzles in one game (slots)", () => {
  let s = core.cleanStats(null, 3);
  s = core.applyResult(s, { day: 5, won: true, bucket: 0, slot: "easy" });
  s = core.applyResult(s, { day: 5, won: true, bucket: 1, slot: "hard" });
  assert.equal(s.played, 2);
  assert.equal(s.streak, 1, "two wins on one day are one streak day");
  s = core.applyResult(s, { day: 5, won: false, slot: "medium" });
  assert.equal(s.streak, 1, "a loss after a win the same day keeps the streak");
});

test("stats: visible streak and corrupted data", () => {
  const s = core.cleanStats({ played: 5, wins: 9, streak: 4, maxStreak: 1, lastWonDay: 10, dist: [1, "x", -2] }, 3);
  assert.equal(s.wins, 5);
  assert.equal(s.maxStreak, 4);
  assert.deepEqual(s.dist, [1, 0, 0]);
  assert.equal(core.visibleStreak(s, 10), 4);
  assert.equal(core.visibleStreak(s, 11), 4);
  assert.equal(core.visibleStreak(s, 12), 0);
  assert.deepEqual(core.cleanStats("garbage", 2).dist, [0, 0]);
  assert.equal(core.cleanStats([1, 2], 2).played, 0);
});

test("activeStreak counts days in a row with something finished", () => {
  assert.equal(core.activeStreak([], 10), 0);
  assert.equal(core.activeStreak([10], 10), 1);
  assert.equal(core.activeStreak([9], 10), 1, "today not played yet keeps yesterday's run");
  assert.equal(core.activeStreak([8], 10), 0, "a missed day ends it");
  assert.equal(core.activeStreak([10, 9, 9, 8, 6], 10), 3);
  assert.equal(core.activeStreak([7, 8, 9], 10), 3);
});

test("scored games keep a best score and an average", () => {
  let s = core.cleanStats(null, 5);
  assert.equal(s.best, null);
  assert.equal(core.averageScore(s), 0);
  s = core.applyResult(s, { day: 0, won: true, bucket: 2, score: 600 });
  s = core.applyResult(s, { day: 0, won: true, bucket: 2, score: 900 }); // same day: ignored
  s = core.applyResult(s, { day: 1, won: true, bucket: 4, score: 900 });
  s = core.applyResult(s, { day: 2, won: true, bucket: 0, score: 0 });
  assert.equal(s.best, 900);
  assert.equal(s.total, 1500);
  assert.equal(core.averageScore(s), 500);
  assert.equal(s.streak, 3);
  const bad = core.cleanStats({ best: "x", total: -4 }, 5);
  assert.equal(bad.best, null);
  assert.equal(bad.total, 0);
});

test("stats: a lower-is-better score keeps the lowest as best", () => {
  const core = require("../js/core.js");
  let s = core.cleanStats(null, 5);
  s = core.applyResult(s, { day: 1, won: true, bucket: 2, score: 300, lowerBetter: true });
  s = core.applyResult(s, { day: 2, won: true, bucket: 1, score: 180, lowerBetter: true });
  s = core.applyResult(s, { day: 3, won: true, bucket: 3, score: 420, lowerBetter: true });
  assert.equal(s.best, 180);
  assert.equal(s.total, 900);
  let h = core.cleanStats(null, 5);
  h = core.applyResult(h, { day: 1, won: true, bucket: 2, score: 300 });
  h = core.applyResult(h, { day: 2, won: true, bucket: 1, score: 180 });
  assert.equal(h.best, 300, "higher is still better by default");
});
