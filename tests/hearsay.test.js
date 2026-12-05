// Unit tests for Hearsay: the claim bank, the daily round, and the practice deck.
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../games/hearsay/hearsay-core.js");
const DATA = require("../games/hearsay/claims.js");

const bank = H.load(DATA);
const TOPICS = ["science", "history", "nature", "food", "space"];

test("hearsay: the bank has 300+ claims, 100+ for daily, every topic present", () => {
  assert.ok(bank.all.length >= 300, bank.all.length + " claims");
  const daily = bank.topics.reduce((n, t) => n + t.daily.length, 0);
  assert.ok(daily >= 100, daily + " daily claims");
  assert.deepEqual(bank.topics.map((t) => t.id), TOPICS);
  bank.topics.forEach((t) => assert.ok(t.daily.length >= 20, t.id));
});

test("hearsay: every claim in the file is complete and has a unique id", () => {
  const ids = new Set();
  let total = 0;
  let falses = 0;
  DATA.forEach((topic) => {
    ["daily", "practice"].forEach((part) => {
      topic[part].forEach((c) => {
        total++;
        assert.ok(!ids.has(c.id), "repeated id " + c.id);
        ids.add(c.id);
        assert.equal(typeof c.answer, "boolean", c.id);
        ["text", "explain", "notes"].forEach((k) => assert.ok(typeof c[k] === "string" && c[k].trim().length > 5, c.id + " " + k));
        assert.match(c.text, /[.!?]”?$/, c.id + " ends with punctuation");
        assert.ok(c.text.length <= 120, c.id + " is short enough to read at a glance");
        assert.ok(c.explain.length <= 160, c.id + " explanation fits");
        if (!c.answer) falses++;
      });
    });
  });
  assert.equal(total, bank.all.length, "nothing was dropped when loading");
  assert.ok(falses / total > 0.3 && falses / total < 0.6, "a fair mix of true and false");
});

test("hearsay: the daily round is five claims, one per topic, and repeatable", () => {
  for (let day = -3; day < 60; day++) {
    const ids = H.dailyIds(bank, day);
    assert.equal(ids.length, 5);
    assert.deepEqual(ids.map((id) => bank.byId[id].topic).sort(), TOPICS.slice().sort());
    assert.deepEqual(H.dailyIds(bank, day), ids, "same day, same round");
  }
});

test("hearsay: no daily claim repeats until its topic's list is used up", () => {
  const n = Math.min.apply(null, bank.topics.map((t) => t.daily.length));
  const seen = new Set();
  for (let day = 0; day < n; day++) {
    H.dailyIds(bank, day).forEach((id) => {
      assert.ok(!seen.has(id), id + " repeated on day " + day);
      seen.add(id);
    });
  }
});

test("hearsay: practice deals every claim once before any repeats", () => {
  let rand = H.mulberry32(7);
  let deck = H.cleanDeck(null, bank, rand);
  const seen = new Set();
  const rounds = Math.floor(bank.all.length / 5);
  for (let r = 0; r < rounds; r++) {
    const dealt = H.dealPractice(deck, bank, rand);
    assert.equal(dealt.ids.length, 5);
    dealt.ids.forEach((id) => { assert.ok(!seen.has(id), "repeat " + id); seen.add(id); });
    deck = dealt.deck;
  }
  // The next deal finishes the old deck and starts a new shuffle, with no
  // claim twice in the same round.
  const wrap = H.dealPractice(deck, bank, rand);
  assert.equal(new Set(wrap.ids).size, 5);
  const leftover = bank.all.filter((id) => !seen.has(id));
  leftover.forEach((id) => assert.ok(wrap.ids.includes(id), "leftover " + id + " dealt"));
  assert.equal(wrap.deck.order.length, bank.all.length);
});

test("hearsay: saved data is checked before use", () => {
  const ids = H.dailyIds(bank, 3);
  assert.equal(H.cleanRound(null, bank), null);
  assert.equal(H.cleanRound({ ids: ["nope", 1, 2, 3, 4] }, bank), null);
  assert.equal(H.cleanRound({ ids: ids.slice(0, 4) }, bank), null);
  assert.deepEqual(H.cleanRound({ ids, picks: [true, "x", false] }, bank), { ids, picks: [true] });
  assert.deepEqual(H.cleanRound({ ids, picks: [true, false, true, false, true, true] }, bank).picks.length, 5);
  const fresh = H.cleanDeck({ order: ["a"], pos: 0 }, bank, H.mulberry32(1));
  assert.equal(fresh.order.length, bank.all.length);
  assert.equal(fresh.pos, 0);
  assert.equal(H.cleanDeck({ order: fresh.order, pos: 9.5 }, bank, H.mulberry32(1)).pos, 0);
});

test("hearsay: scoring and the share row", () => {
  const ids = H.dailyIds(bank, 0);
  const right = ids.map((id) => bank.byId[id].answer);
  const round = { ids, picks: right.slice() };
  assert.equal(H.score(round, bank), 5);
  assert.equal(H.shareRow(round, bank), "✅✅✅✅✅");
  round.picks[1] = !round.picks[1];
  assert.equal(H.score(round, bank), 4);
  assert.equal(H.shareRow(round, bank), "✅❌✅✅✅");
  assert.ok(H.done(round));
  assert.ok(!H.done({ ids, picks: [true] }));
  assert.equal(H.load(null).all.length, 0);
});
