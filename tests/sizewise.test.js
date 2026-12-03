// Unit tests for Sizewise: the item list, the slider scale, and scoring.
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../games/sizewise/sizewise-core.js");
const DATA = require("../games/sizewise/items.js");

const bank = S.load(DATA);

test("sizewise: 150+ complete items with unique ids", () => {
  assert.ok(DATA.items.length >= 150, DATA.items.length + " items");
  assert.equal(bank.all.length, DATA.items.length, "nothing dropped when loading");
  const ids = new Set();
  DATA.items.forEach((q) => {
    assert.ok(!ids.has(q.id), "repeated id " + q.id);
    ids.add(q.id);
    assert.ok(q.meters >= S.MIN && q.meters <= S.MAX, q.id + " fits on the slider");
    assert.match(q.question, /\?$/, q.id + " is a question");
    ["label", "explain", "notes"].forEach((k) => assert.ok(q[k].trim().length > 1, q.id + " " + k));
    assert.ok(q.question.length <= 110, q.id + " question fits on the card");
    assert.ok(q.label.length <= 24, q.id + " label fits under its bar");
    assert.ok(q.explain.length <= 130, q.id + " explanation fits");
  });
});

test("sizewise: references are sorted and every answer is reachable on the slider", () => {
  assert.ok(bank.references.length >= 20);
  for (let i = 1; i < bank.references.length; i++) {
    assert.ok(bank.references[i].meters >= bank.references[i - 1].meters);
  }
  DATA.items.forEach((q) => {
    const m = S.stepToMeters(S.metersToStep(q.meters));
    assert.equal(S.points(m, q.meters), S.PER, q.id + " can score full marks");
  });
  assert.equal(S.stepToMeters(0), S.MIN);
  assert.equal(S.stepToMeters(S.STEPS), S.MAX);
  assert.equal(S.stepToMeters(-50), S.MIN, "clamped");
  assert.equal(S.stepToMeters(1e6), S.MAX, "clamped");
  assert.equal(S.stepToMeters(S.metersToStep(1)), 1);
  assert.equal(S.tickSpot(S.MIN), 0);
  assert.equal(S.tickSpot(S.MAX), 1);
});

test("sizewise: scoring is symmetric on a log scale", () => {
  assert.equal(S.points(5, 5), 200);
  assert.equal(S.points(5.2, 5), 200, "within about 5 percent");
  assert.ok(S.points(5.6, 5) < 200);
  assert.equal(S.points(10, 5), S.points(2.5, 5), "twice and half score the same");
  assert.ok(Math.abs(S.points(10, 5) - 130) <= 5, "twice scores about 130");
  assert.ok(S.points(6, 5) > S.points(8, 5));
  assert.equal(S.points(5 * 40, 5), 0);
  assert.equal(S.points(0, 5), 0);
  assert.equal(S.points(1e12, 5), 0, "off the slider");
  assert.equal(S.howFar(5, 5), "Spot on");
  assert.equal(S.howFar(6, 5), "20% too big");
  assert.equal(S.howFar(4, 5), "20% too small");
  assert.equal(S.howFar(12.5, 5), "2.5 times too big");
  assert.equal(S.howFar(5, 500), "100 times too small");
});

test("sizewise: lengths are shown in sensible units", () => {
  assert.equal(S.formatLength(1e-7), "100 nm");
  assert.equal(S.formatLength(7.5e-6), "7.5 µm");
  assert.equal(S.formatLength(0.003), "3 mm");
  assert.equal(S.formatLength(0.0505), "5.05 cm");
  assert.equal(S.formatLength(2.03), "2.03 m");
  assert.equal(S.formatLength(10935), "10.9 km");
  assert.equal(S.formatLength(10935, 4), "10.94 km");
  assert.equal(S.formatLength(384400000), "384,400 km");
  assert.equal(S.formatLength(1392700000), "1.39 million km");
  assert.equal(S.formatImperial(1e-5), "");
  assert.equal(S.formatImperial(0.0254), "1 in");
  assert.equal(S.formatImperial(2.03), "6.7 ft");
  assert.equal(S.formatImperial(1609.344 * 26.2), "26.2 mi");
  assert.equal(S.spokenLength(0.0505), "5.05 centimeters");
  assert.equal(S.spokenLength(1392700000), "1.39 million kilometers");
  DATA.items.forEach((q) => assert.ok(!/e[+-]/.test(S.formatLength(q.meters, 4)), q.id));
});

test("sizewise: comparisons never name the answer itself", () => {
  assert.equal(S.compareTo(1.7, bank), "About the same as an adult person");
  assert.equal(S.compareTo(9, bank), "About 2 times a car");
  assert.match(S.compareTo(1e-8, bank), /^About 0\.1 times a flu virus$/);
  DATA.items.forEach((q) => {
    const like = S.compareTo(q.meters, bank, q.meters);
    const same = bank.references.find((r) => Math.abs(Math.log10(r.meters / q.meters)) < 0.01);
    if (same) assert.ok(like.indexOf(same.name) === -1, q.id + " gave away " + same.name);
  });
});

test("sizewise: totals, bands, and the share row", () => {
  assert.equal(S.bucket(0), 0);
  assert.equal(S.bucket(199), 0);
  assert.equal(S.bucket(650), 3);
  assert.equal(S.bucket(1000), 4);
  const ids = S.dailyIds(bank, 0);
  const perfect = { ids, guesses: ids.map((id) => bank.byId[id].meters) };
  assert.equal(S.total(perfect, bank), 1000);
  assert.equal(S.shareRow(perfect, bank), "🟩🟩🟩🟩🟩");
  const far = bank.byId[ids[0]].meters > 1 ? S.MIN : S.MAX;
  assert.equal(S.shareRow({ ids, guesses: [far] }, bank), "🟥⬜⬜⬜⬜");
  assert.equal(S.verdictTitle(1000), "Uncanny!");
  assert.equal(S.verdictTitle(0), "Lost in scale");
});

test("sizewise: daily rounds are repeatable and use every item before any repeat", () => {
  const per = Math.floor(bank.all.length / 5);
  const seen = new Set();
  for (let day = 0; day < per; day++) {
    const ids = S.dailyIds(bank, day);
    assert.equal(ids.length, 5);
    assert.deepEqual(S.dailyIds(bank, day), ids);
    ids.forEach((id) => { assert.ok(!seen.has(id), id + " repeated"); seen.add(id); });
  }
  assert.equal(S.dailyIds(bank, -1).length, 5, "dates before launch still work");
});

test("sizewise: saved rounds and decks are checked", () => {
  const ids = S.dailyIds(bank, 2);
  assert.equal(S.cleanRound(null, bank), null);
  assert.equal(S.cleanRound({ ids: ids.slice(0, 3) }, bank), null);
  assert.equal(S.cleanRound({ ids: ids.slice(0, 4).concat(["nope"]) }, bank), null);
  assert.deepEqual(S.cleanRound({ ids, guesses: [5, -1, 7] }, bank), { ids, guesses: [5] });
  assert.deepEqual(S.cleanRound({ ids, guesses: [5, 1e30] }, bank).guesses, [5], "off the slider");
  assert.deepEqual(S.cleanRound({ ids, guesses: [5, "7"] }, bank).guesses, [5]);
  let rand = S.mulberry32(3);
  let deck = S.cleanDeck({ order: "x" }, bank, rand);
  assert.equal(deck.order.length, bank.all.length);
  const seen = new Set();
  for (let r = 0; r < Math.floor(bank.all.length / 5); r++) {
    const dealt = S.dealPractice(deck, bank, rand);
    dealt.ids.forEach((id) => { assert.ok(!seen.has(id)); seen.add(id); });
    deck = dealt.deck;
  }
  const wrap = S.dealPractice(deck, bank, rand);
  assert.equal(new Set(wrap.ids).size, 5);
  assert.deepEqual(S.load(null), { byId: {}, all: [], references: [] });
});
