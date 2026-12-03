// Unit tests for Yearmark: the event list, reading years, scoring, and the
// timeline strip.
const test = require("node:test");
const assert = require("node:assert/strict");
const Y = require("../games/yearmark/yearmark-core.js");
const DATA = require("../games/yearmark/events.js");

const bank = Y.load(DATA);

test("yearmark: 150+ complete events with unique ids", () => {
  assert.ok(DATA.length >= 150, DATA.length + " events");
  assert.equal(bank.all.length, DATA.length, "nothing dropped when loading");
  const ids = new Set();
  const texts = new Set();
  DATA.forEach((e) => {
    assert.ok(!ids.has(e.id), "repeated id " + e.id);
    ids.add(e.id);
    assert.ok(!texts.has(e.text), "repeated event " + e.id);
    texts.add(e.text);
    assert.ok(Number.isInteger(e.year) && e.year >= Y.FIRST && e.year <= Y.LAST, e.id + " year in range");
    assert.match(e.text, /[.!"”]$/, e.id + " is a full sentence");
    ["explain", "notes"].forEach((k) => assert.ok(e[k].trim().length > 3, e.id + " " + k));
    assert.ok(e.text.length <= 120, e.id + " fits on the card");
    assert.ok(e.explain.length <= 120, e.id + " explanation fits");
  });
});

test("yearmark: event text never gives its own year away", () => {
  DATA.forEach((e) => {
    assert.ok(!e.text.includes(String(e.year)), e.id + " names its year");
    assert.ok(!/\b1\d{3}s\b|\b20\d0s\b|century/i.test(e.text), e.id + " hints at the era");
  });
});

test("yearmark: typed years are checked", () => {
  assert.deepEqual(Y.parseYear("1969"), { value: 1969 });
  assert.deepEqual(Y.parseYear("  1066 "), { value: 1066 });
  assert.equal(Y.parseYear("").error, "empty");
  assert.equal(Y.parseYear(null).error, "empty");
  ["19.5", "1,969", "abc", "-1066", "1e3", "20000"].forEach((t) => assert.equal(Y.parseYear(t).error, "invalid", t));
  assert.equal(Y.parseYear("999").error, "range");
  assert.equal(Y.parseYear("2099").error, "range");
  assert.equal(Y.clampYear(5), Y.FIRST);
  assert.equal(Y.clampYear(9999), Y.LAST);
  assert.equal(Y.clampYear(1850.4), 1850);
});

test("yearmark: scoring is generous near the answer and zero far away", () => {
  assert.equal(Y.points(1969, 1969), 100);
  assert.equal(Y.points(1970, 1969), 98);
  assert.equal(Y.points(1968, 1969), Y.points(1970, 1969), "early and late score the same");
  assert.equal(Y.points(1979, 1969), 76);
  assert.ok(Y.points(1974, 1969) > Y.points(1989, 1969));
  assert.equal(Y.points(1969 + Y.ZERO_AT, 1969), 0);
  assert.equal(Y.points(1500, 1969), 0);
  assert.equal(Y.points(1969.5, 1969), 0, "whole years only");
  assert.equal(Y.points(999, 1969), 0);
  assert.equal(Y.howFar(1969, 1969), "Exactly right");
  assert.equal(Y.howFar(1968, 1969), "1 year early");
  assert.equal(Y.howFar(1981, 1969), "12 years late");
});

test("yearmark: the timeline strip always holds both years", () => {
  [[1969, 1969], [1960, 1969], [1000, 2030], [2030, 1000], [1492, 1498], [1850, 1066]].forEach(([g, a]) => {
    const win = Y.timeline(g, a);
    assert.ok(win.to - win.from >= 20, "at least 20 years wide");
    [g, a].forEach((yr) => {
      const at = Y.spot(yr, win);
      assert.ok(at >= 0.1 && at <= 0.9, g + "/" + a + " sits inside with room: " + at);
    });
    assert.ok(win.ticks.length >= 3 && win.ticks.length <= 7, "a few labels: " + win.ticks.join(","));
    win.ticks.forEach((t) => assert.ok(t >= win.from && t <= win.to));
  });
});

test("yearmark: totals, bands, and the share row", () => {
  assert.equal(Y.bucket(0), 0);
  assert.equal(Y.bucket(99), 0);
  assert.equal(Y.bucket(250), 2);
  assert.equal(Y.bucket(500), 4);
  const ids = Y.dailyIds(bank, 0);
  const perfect = { ids, guesses: ids.map((id) => bank.byId[id].year) };
  assert.equal(Y.total(perfect, bank), 500);
  assert.equal(Y.shareRow(perfect, bank), "🟩🟩🟩🟩🟩");
  const far = bank.byId[ids[0]].year > 1500 ? Y.FIRST : Y.LAST;
  assert.equal(Y.shareRow({ ids, guesses: [far] }, bank), "🟥⬜⬜⬜⬜");
  assert.equal(Y.verdictTitle(500), "Time traveler!");
  assert.equal(Y.verdictTitle(0), "Lost in time");
});

test("yearmark: daily rounds are repeatable and use every event before any repeat", () => {
  const per = Math.floor(bank.all.length / 5);
  const seen = new Set();
  for (let day = 0; day < per; day++) {
    const ids = Y.dailyIds(bank, day);
    assert.equal(ids.length, 5);
    assert.deepEqual(Y.dailyIds(bank, day), ids);
    ids.forEach((id) => { assert.ok(!seen.has(id), id + " repeated"); seen.add(id); });
  }
  assert.equal(Y.dailyIds(bank, -1).length, 5, "dates before launch still work");
});

test("yearmark: saved rounds and decks are checked", () => {
  const ids = Y.dailyIds(bank, 2);
  assert.equal(Y.cleanRound(null, bank), null);
  assert.equal(Y.cleanRound({ ids: ids.slice(0, 3) }, bank), null);
  assert.deepEqual(Y.cleanRound({ ids, guesses: [1900, 12, 1950] }, bank), { ids, guesses: [1900] });
  assert.deepEqual(Y.cleanRound({ ids, guesses: [1900, 1900.5] }, bank).guesses, [1900]);
  assert.deepEqual(Y.cleanRound({ ids, guesses: [1900, "1950"] }, bank).guesses, [1900]);
  let rand = Y.mulberry32(3);
  let deck = Y.cleanDeck({ order: "x" }, bank, rand);
  assert.equal(deck.order.length, bank.all.length);
  const seen = new Set();
  for (let r = 0; r < Math.floor(bank.all.length / 5); r++) {
    const dealt = Y.dealPractice(deck, bank, rand);
    dealt.ids.forEach((id) => { assert.ok(!seen.has(id)); seen.add(id); });
    deck = dealt.deck;
  }
  const wrap = Y.dealPractice(deck, bank, rand);
  assert.equal(new Set(wrap.ids).size, 5);
});
