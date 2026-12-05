// Unit tests for Ballpark: the question bank, reading guesses, and scoring.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../games/ballpark/ballpark-core.js");
const DATA = require("../games/ballpark/questions.js");

const bank = B.load(DATA);

test("ballpark: 100+ complete questions with unique ids", () => {
  assert.ok(DATA.length >= 100, DATA.length + " questions");
  assert.equal(bank.all.length, DATA.length, "nothing dropped when loading");
  const ids = new Set();
  DATA.forEach((q) => {
    assert.ok(!ids.has(q.id), "repeated id " + q.id);
    ids.add(q.id);
    assert.ok(typeof q.answer === "number" && q.answer > 0 && isFinite(q.answer), q.id);
    assert.match(q.question, /\?$/, q.id + " is a question");
    assert.equal(typeof q.unit, "string");
    ["explain", "notes"].forEach((k) => assert.ok(q[k].trim().length > 3, q.id + " " + k));
    assert.ok(q.question.length <= 130, q.id + " question fits on the card");
    assert.ok(q.explain.length <= 150, q.id + " explanation fits");
  });
});

test("ballpark: every answer reads back from its own formatted text", () => {
  DATA.forEach((q) => {
    const shown = B.formatNumber(q.answer);
    const back = B.parseGuess(shown);
    assert.ok(!back.error, q.id + " " + shown);
    assert.ok(B.points(back.value, q.answer) >= 99, q.id + " " + shown);
  });
});

test("ballpark: typed numbers are read generously", () => {
  const v = (t) => B.parseGuess(t).value;
  assert.equal(v("1200"), 1200);
  assert.equal(v("1,200"), 1200);
  assert.equal(v("1 200 000"), 1200000);
  assert.equal(v("1.5k"), 1500);
  assert.equal(v("2.3 Million"), 2300000);
  assert.equal(v("4e9"), 4e9);
  assert.equal(v(".5"), 0.5);
  assert.equal(v("43 quintillion"), 43e18);
  assert.equal(B.parseGuess("").error, "empty");
  assert.equal(B.parseGuess("   ").error, "empty");
  assert.equal(B.parseGuess("0").error, "zero");
  ["abc", "-5", "1,5", "10 apples", "5 5", "1..2", "e5"].forEach((t) => assert.equal(B.parseGuess(t).error, "invalid", t));
  assert.equal(B.parseGuess("1e40").error, "huge");
  assert.equal(B.parseGuess("1e21").error, "huge");
  assert.equal(B.parseGuess("999 quintillion").value, 999e18);
  assert.equal(B.parseGuess(null).error, "empty");
});

test("ballpark: scoring is symmetric on a log scale", () => {
  assert.equal(B.points(828, 828), 100);
  assert.equal(B.points(832, 828), 100, "within about 1 percent");
  assert.equal(B.points(2 * 828, 828), B.points(828 / 2, 828), "twice and half score the same");
  assert.ok(B.points(1.1 * 828, 828) > B.points(1.5 * 828, 828));
  assert.ok(B.points(1.5 * 828, 828) > B.points(3 * 828, 828));
  assert.equal(B.points(20 * 828, 828), 0);
  assert.equal(B.points(1e9, 828), 0);
  assert.ok(B.points(850, 828) < 100, "only spot on gets 100");
  assert.equal(B.points(0, 828), 0);
  assert.equal(B.howFar(828, 828), "Spot on");
  assert.equal(B.howFar(1200, 828), "45% too high");
  assert.equal(B.howFar(414, 828), "2 times too low");
  assert.equal(B.howFar(8280, 828), "10 times too high");
});

test("ballpark: ruler spots, totals, and chart bands", () => {
  assert.deepEqual(B.rulerSpot(10, 10), { at: 0.5, clipped: false });
  assert.equal(B.rulerSpot(100, 10).at, 0.75);
  assert.deepEqual(B.rulerSpot(1e6, 10), { at: 1, clipped: true });
  assert.deepEqual(B.rulerSpot(1e-6, 10), { at: 0, clipped: true });
  assert.equal(B.bucket(0), 0);
  assert.equal(B.bucket(99), 0);
  assert.equal(B.bucket(250), 2);
  assert.equal(B.bucket(500), 4);
  const ids = B.dailyIds(bank, 0);
  const perfect = { ids, guesses: ids.map((id) => bank.byId[id].answer) };
  assert.equal(B.total(perfect, bank), 500);
  assert.equal(B.shareRow(perfect, bank), "🟩🟩🟩🟩🟩");
  assert.equal(B.shareRow({ ids, guesses: [B.points(1e20, bank.byId[ids[0]].answer) < 20 ? 1e20 : 1e-6] }, bank), "🟥⬜⬜⬜⬜");
});

test("ballpark: daily rounds are repeatable and use every question before any repeat", () => {
  const per = Math.floor(bank.all.length / 5);
  const seen = new Set();
  for (let day = 0; day < per; day++) {
    const ids = B.dailyIds(bank, day);
    assert.equal(ids.length, 5);
    assert.deepEqual(B.dailyIds(bank, day), ids);
    ids.forEach((id) => { assert.ok(!seen.has(id), id + " repeated"); seen.add(id); });
  }
  assert.equal(B.dailyIds(bank, -1).length, 5, "dates before launch still work");
});

test("ballpark: saved rounds and decks are checked", () => {
  const ids = B.dailyIds(bank, 2);
  assert.equal(B.cleanRound(null, bank), null);
  assert.equal(B.cleanRound({ ids: ids.slice(0, 3) }, bank), null);
  assert.deepEqual(B.cleanRound({ ids, guesses: [5, -1, 7] }, bank), { ids, guesses: [5] });
  assert.deepEqual(B.cleanRound({ ids, guesses: [5, "7"] }, bank).guesses, [5]);
  let rand = B.mulberry32(3);
  let deck = B.cleanDeck({ order: "x" }, bank, rand);
  assert.equal(deck.order.length, bank.all.length);
  const seen = new Set();
  for (let r = 0; r < Math.floor(bank.all.length / 5); r++) {
    const dealt = B.dealPractice(deck, bank, rand);
    dealt.ids.forEach((id) => { assert.ok(!seen.has(id)); seen.add(id); });
    deck = dealt.deck;
  }
  const wrap = B.dealPractice(deck, bank, rand);
  assert.equal(new Set(wrap.ids).size, 5);
});
