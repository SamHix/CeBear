// Unit tests for Ballpark: the question bank, reading guesses, scoring on
// each mode's curve, Easy's range hint, the modes, saves, and the move
// from Ballpark before modes.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../games/ballpark/ballpark-core.js");
const M = require("../games/ballpark/ballpark-modes.js");
const MC = require("../js/modes-core.js");
const core = require("../js/core.js");
const DATA = require("../games/ballpark/questions.js");

const C = B.config;
const bank = B.load(DATA);
const modes = M.build(bank);
const has = (id) => !!bank.byId[id];
const NOW = 1.7e12;

test("ballpark: 300+ complete questions with unique ids, categories, and difficulties", () => {
  assert.ok(DATA.length >= 300, DATA.length + " questions");
  assert.equal(bank.all.length, DATA.length, "nothing dropped when loading");
  const ids = new Set();
  const texts = new Set();
  const cats = C.CATEGORIES.map((c) => c.id);
  DATA.forEach((q) => {
    assert.ok(!ids.has(q.id), "repeated id " + q.id);
    ids.add(q.id);
    assert.match(q.id, /^bp-\d{3}$/, q.id);
    assert.ok(!texts.has(q.question), "repeated question " + q.id);
    texts.add(q.question);
    assert.ok(typeof q.answer === "number" && q.answer > 0 && isFinite(q.answer) && q.answer < C.LIMIT, q.id);
    assert.match(q.question, /\?$/, q.id + " is a question");
    assert.equal(typeof q.unit, "string");
    ["explain", "notes"].forEach((k) => assert.ok(q[k].trim().length > 3, q.id + " " + k));
    assert.ok(q.question.length <= 130, q.id + " question fits on the card");
    assert.ok(q.explain.length <= 150, q.id + " explanation fits");
    assert.ok(cats.includes(q.cat), q.id + " category " + q.cat);
    assert.ok([1, 2, 3].includes(q.diff), q.id + " difficulty");
  });
  // The ids from before modes are all still here, so old saves load.
  for (let i = 1; i <= 130; i++) assert.ok(has("bp-" + String(i).padStart(3, "0")), "old id " + i);
});

test("ballpark: every mode has enough questions", () => {
  modes.list.forEach((m) => {
    assert.ok(m.pool.length >= 40, m.id + " has " + m.pool.length);
    assert.ok(m.pool.length >= m.rounds * 8, m.id + " can deal over a week of Dailies");
  });
  C.CATEGORIES.forEach((c) => assert.ok(modes.byId[c.id], "a pack for " + c.id));
  assert.equal(modes.byId.easy.pool.every((id) => bank.byId[id].diff === 1), true);
  assert.equal(modes.byId.hard.pool.every((id) => bank.byId[id].diff === 3), true);
  assert.equal(modes.byId.expert.pool.every((id) => bank.byId[id].diff >= 2), true);
  assert.equal(modes.byId.money.pool.every((id) => bank.byId[id].cat === "money"), true);
});

test("ballpark: every answer reads back from its own formatted text", () => {
  DATA.forEach((q) => {
    const shown = B.formatNumber(q.answer);
    const back = B.parseGuess(shown);
    assert.ok(!back.error, q.id + " " + shown);
    modes.list.forEach((m) => assert.ok(B.points(back.value, q.answer, m.cfg.Z) >= 99, q.id + " " + shown + " in " + m.id));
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

test("ballpark: scoring is symmetric on a log scale, with each mode's curve", () => {
  assert.equal(B.points(828, 828), 100);
  assert.equal(B.points(832, 828), 100, "within about 1 percent");
  assert.equal(B.points(2 * 828, 828), B.points(828 / 2, 828), "twice and half score the same");
  assert.ok(B.points(1.1 * 828, 828) > B.points(1.5 * 828, 828));
  assert.ok(B.points(1.5 * 828, 828) > B.points(3 * 828, 828));
  assert.equal(B.points(20 * 828, 828), 0);
  assert.equal(B.points(1e9, 828), 0);
  assert.ok(B.points(850, 828) < 100, "only spot on gets 100");
  assert.equal(B.points(0, 828), 0);
  assert.equal(B.points(null, 828, 1.6), 0, "a blank answer scores 0");
  // The numbers ballpark-config.js gives for twice off.
  const twice = (id) => B.points(200, 100, modes.byId[id].cfg.Z);
  assert.deepEqual(["easy", "medium", "hard", "expert"].map(twice), [66, 59, 49, 32]);
  assert.equal(B.points(200, 100), twice("medium"), "Medium is the original curve");
  // The curve hits 0 at Z powers of ten off.
  assert.equal(B.points(100 * Math.pow(10, 1.6), 100, 1.6), 0);
  assert.ok(B.points(100 * Math.pow(10, 1.4), 100, 1.6) > 0);
  assert.equal(B.points(500, 100, 0.7), 0, "Expert: five times off scores nothing");
  // Harder curves never score more for the same guess.
  [1.01, 1.2, 2, 4, 9, 30].forEach((r) => {
    const z = [1.6, 1.3, 1.0, 0.7].map((Z) => B.points(100 * r, 100, Z));
    for (let i = 1; i < z.length; i++) assert.ok(z[i] <= z[i - 1], r + " " + z);
  });
  assert.equal(B.howFar(828, 828), "Spot on");
  assert.equal(B.howFar(1200, 828), "45% too high");
  assert.equal(B.howFar(414, 828), "2 times too low");
  assert.equal(B.howFar(8280, 828), "10 times too high");
  assert.equal(B.howFar(null, 828), "No answer");
});

test("ballpark: tiers go by how many times off, the same in every mode", () => {
  assert.equal(B.tier(100, 100).name, "Spot on");
  assert.equal(B.tier(109, 100).index, 0);
  assert.equal(B.tier(140, 100).index, 1);
  assert.equal(B.tier(100, 140).index, 1, "too low counts the same");
  assert.equal(B.tier(290, 100).index, 2);
  assert.equal(B.tier(900, 100).index, 3);
  assert.equal(B.tier(2000, 100).index, 4);
  const blank = B.tier(null, 100);
  assert.equal(blank.index, C.TIERS.length - 1);
  assert.equal(blank.emoji, C.BLANK_EMOJI);
  assert.equal(blank.name, "No answer");
});

test("ballpark: ruler spots and the old chart bands map onto percent bands", () => {
  assert.deepEqual(B.rulerSpot(10, 10), { at: 0.5, clipped: false });
  assert.equal(B.rulerSpot(100, 10).at, 0.75);
  assert.deepEqual(B.rulerSpot(1e6, 10), { at: 1, clipped: true });
  assert.deepEqual(B.rulerSpot(1e-6, 10), { at: 0, clipped: true });
  assert.equal(C.PERCENT_LABELS.length, C.PERCENT_LIMITS.length + 1);
  // Before modes, totals out of 500 were charted in hundreds: the same
  // bands as the percent ones, so the old chart carries over as it was.
  for (let sum = 0; sum <= 500; sum++) {
    assert.equal(MC.bucket(sum / 5, C.PERCENT_LIMITS), Math.min(4, Math.floor(sum / 100)), String(sum));
  }
  // New results go by the percentage shown: 99/500 shows as 20%.
  assert.equal(MC.bucket(MC.percent(99, 500), C.PERCENT_LIMITS), 1);
});

test("ballpark: Easy's range hint holds the answer, off the middle, the same every time", () => {
  let checked = 0;
  modes.byId.easy.pool.concat(bank.all.slice(0, 60)).forEach((id) => {
    const a = bank.byId[id].answer;
    for (let s = 0; s < 15; s++) {
      const h = B.hintRange(a, id + ":" + s);
      assert.ok(h.low < a && a < h.high, id + " " + JSON.stringify(h));
      assert.ok(Math.abs(h.at - 0.5) >= 0.08, id + " not in the middle " + h.at);
      assert.ok(h.at >= 0.16 && h.at <= 0.84, id + " not at an end " + h.at);
      assert.deepEqual(B.hintRange(a, id + ":" + s), h, "seeded");
      assert.equal(B.roundOne(h.low, false), h.low, "low is a round number");
      assert.equal(B.roundOne(h.high, true), h.high, "high is a round number");
      if (Number.isInteger(a) && a >= 4) assert.ok(h.low >= 1, id + " counts start at 1 or more");
      checked++;
    }
  });
  assert.ok(checked > 1000);
  // The spot moves between seeds: both sides of the middle are used.
  const sides = new Set();
  for (let s = 0; s < 40; s++) sides.add(B.hintRange(206, "s" + s).at > 0.5);
  assert.equal(sides.size, 2);
  assert.equal(B.roundOne(1234, false), 1000);
  assert.equal(B.roundOne(1234, true), 2000);
  assert.equal(B.roundOne(0.067, true), 0.07);
  assert.equal(B.roundOne(300, false), 300);
  assert.deepEqual(B.hintSpot(10, { low: 1, high: 100 }), { at: 0.5, clipped: false });
  assert.deepEqual(B.hintSpot(1000, { low: 1, high: 100 }), { at: 1, clipped: true });
});

test("ballpark: Dailies are repeatable, easiest first, and don't repeat soon", () => {
  modes.list.forEach((m) => {
    const gap = M.dailyGap(m);
    assert.ok(gap >= 6, m.id + " gap " + gap);
    const last = {};
    for (let day = -3; day < 120; day++) {
      const ids = m.daily(day);
      assert.equal(ids.length, m.rounds, m.id);
      assert.equal(new Set(ids).size, ids.length, m.id + " no repeats in a run");
      assert.deepEqual(m.daily(day), ids, "repeatable");
      ids.forEach((id, i) => {
        assert.ok(m.pool.includes(id), m.id + " deals from its pool");
        if (i) assert.ok(bank.byId[ids[i - 1]].diff <= bank.byId[id].diff, m.id + " easiest first");
        if (last[id] !== undefined) assert.ok(day - last[id] >= gap, m.id + " " + id + " came back after " + (day - last[id]));
        last[id] = day;
      });
    }
  });
  assert.equal(modes.byId.sprint.rounds, 10);
  assert.notDeepEqual(modes.byId.easy.daily(5), modes.byId.medium.daily(5));
});

test("ballpark: saved runs are checked", () => {
  const med = modes.byId.medium, exp = modes.byId.expert, spr = modes.byId.sprint;
  const ids = med.daily(3);
  const ok = { mode: "medium", day: 3, ids, answers: [{ g: 5 }, { g: 7 }], acked: 2, pending: { text: "12" } };
  const run = M.cleanRun(ok, med, has, NOW);
  assert.deepEqual(run, { mode: "medium", day: 3, ids, answers: [{ g: 5 }, { g: 7 }], acked: 2, pending: { text: "12" } });
  assert.equal(M.cleanRun(null, med, has, NOW), null);
  assert.equal(M.cleanRun(Object.assign({}, ok, { mode: "hard" }), med, has, NOW), null, "another mode's run");
  assert.equal(M.cleanRun(Object.assign({}, ok, { ids: ids.slice(0, 4) }), med, has, NOW), null, "a Daily has every question");
  assert.equal(M.cleanRun(Object.assign({}, ok, { ids: [ids[0], ids[0]].concat(ids.slice(2)) }), med, has, NOW), null, "repeated id");
  assert.equal(M.cleanRun(Object.assign({}, ok, { ids: ["bp-999"].concat(ids.slice(1)) }), med, has, NOW), null, "unknown id");
  assert.equal(M.cleanRun(Object.assign({}, ok, { answers: [{ g: -1 }] }), med, has, NOW), null);
  assert.equal(M.cleanRun(Object.assign({}, ok, { answers: [{ g: 1e30 }] }), med, has, NOW), null);
  assert.equal(M.cleanRun(Object.assign({}, ok, { answers: [{ g: null }] }), med, has, NOW), null, "no blanks without a clock");
  assert.equal(M.cleanRun(Object.assign({}, ok, { acked: 9 }), med, has, NOW).acked, 2);
  assert.equal(M.cleanRun(Object.assign({}, ok, { pending: { text: "x".repeat(41) } }), med, has, NOW).pending.text, "");
  assert.equal(M.cleanRun(Object.assign({}, ok, { answers: [{ g: 5, late: true }] }), med, has, NOW).answers[0].late, undefined, "no late answers without a clock");

  // Expert: a blank answer from the clock, and a clock that can't buy time.
  const eIds = exp.daily(3);
  const e = M.cleanRun({ mode: "expert", day: 3, ids: eIds, answers: [{ g: null }, { g: 40, late: true }], acked: 1, pending: { text: "", timer: { endsAt: NOW + 999999 } } }, exp, has, NOW);
  assert.deepEqual(e.answers, [{ g: null, late: true }, { g: 40, late: true }]);
  assert.equal(e.pending.timer.endsAt, NOW + 20000);
  assert.deepEqual(M.cleanRun({ mode: "expert", day: 3, ids: eIds, answers: [], pending: { timer: { left: 1e9 } } }, exp, has, NOW).pending.timer, { left: 20000 });

  // Sprint: the run's clock and time-up flag.
  const sIds = spr.daily(3);
  const s = M.cleanRun({ mode: "sprint", day: 3, ids: sIds, answers: [{ g: 3 }], acked: 1, pending: {}, clock: { left: 99999999 }, timeUp: true }, spr, has, NOW);
  assert.deepEqual(s.clock, { left: 180000 });
  assert.equal(s.timeUp, true);
  assert.equal(M.cleanRun({ mode: "sprint", day: 3, ids: ids, answers: [] }, spr, has, NOW), null, "a Sprint Daily has ten questions");

  // Unlimited: one question dealt ahead at most, a known length.
  const u = { mode: "medium", ids: ids.slice(0, 3), answers: [{ g: 1 }, { g: 2 }], acked: 2, pending: {}, length: 5, seed: 7 };
  assert.deepEqual(M.cleanRun(u, med, has, NOW), { mode: "medium", ids: ids.slice(0, 3), answers: [{ g: 1 }, { g: 2 }], acked: 2, pending: { text: "" }, length: 5, seed: 7 });
  assert.equal(M.cleanRun(Object.assign({}, u, { ids: ids }), med, has, NOW), null, "dealt too far ahead");
  assert.equal(M.cleanRun(Object.assign({}, u, { length: 7 }), med, has, NOW), null);
  assert.equal(M.cleanRun(Object.assign({}, u, { length: 0 }), med, has, NOW).length, 0, "Endless");
  assert.equal(M.cleanRun(Object.assign({}, u, { recorded: true }), med, has, NOW).recorded, true);
  assert.equal(M.cleanRun({ mode: "sprint", ids: [sIds[0]], answers: [], pending: {}, length: 5 }, spr, has, NOW), null, "Sprint is always ten");
  assert.equal(M.cleanRun({ mode: "sprint", ids: [sIds[0]], answers: [], pending: {}, length: 10 }, spr, has, NOW).length, 10);
});

test("ballpark: saves from before modes move to Medium, once and safely", () => {
  const today = 400;
  const old = {
    played: 12, wins: 12, streak: 3, maxStreak: 5, lastWonDay: 399,
    dist: [1, 2, 4, 3, 2], recorded: ["397:main", "398:main", "399:main"], best: 470, total: 3300
  };
  const oldIds = ["bp-001", "bp-050", "bp-100", "bp-120", "bp-130"];
  const out = M.migrate({
    stats: old,
    daily: { day: today, ids: oldIds, guesses: [200, 7] },
    practice: { deck: { order: bank.all.slice(0, 40), pos: 20 }, round: { ids: bank.all.slice(15, 20), guesses: [3, 4] } }
  }, today, modes, bank, core.cleanStats);

  // Medium's Daily record is the old one, in the same points.
  assert.equal(out.medium.played, 12);
  assert.equal(out.medium.best, 470);
  assert.equal(out.medium.total, 3300);
  assert.deepEqual(out.medium.dist, [1, 2, 4, 3, 2]);
  assert.deepEqual(out.medium.recorded, ["397:medium", "398:medium", "399:medium"]);
  // The overall record is in percent, with streaks as they were.
  assert.equal(out.overall.best, 94);
  assert.equal(out.overall.total, 660);
  assert.equal(out.overall.streak, 3);
  assert.equal(out.overall.lastWonDay, 399);
  assert.deepEqual(out.overall.dist, [1, 2, 4, 3, 2]);
  assert.deepEqual(out.overall.recorded, ["397:medium", "398:medium", "399:medium"]);
  assert.equal(out.carried, 12);
  // A finished day can't be counted again under its new slot.
  const again = core.applyResult(out.overall, { day: 399, won: true, bucket: 3, slot: "medium", score: 70 });
  assert.equal(again.played, 12);

  // Today's run carries on as Medium's.
  const d = M.cleanRun(out.daily, modes.byId.medium, has, NOW);
  assert.deepEqual(d.ids, oldIds);
  assert.deepEqual(d.answers, [{ g: 200 }, { g: 7 }]);
  assert.equal(d.day, today);
  assert.equal(d.acked, 2);
  assert.equal(out.prefs.screen, "run");
  assert.equal(out.prefs.lastMode, "medium");
  assert.deepEqual(out.prefs.tried, ["medium"]);

  // The practice round becomes an Unlimited run, dealt one at a time.
  const u = M.cleanRun(out.unlimited.run, modes.byId.medium, has, NOW);
  assert.deepEqual(u.ids, bank.all.slice(15, 18));
  assert.deepEqual(u.answers, [{ g: 3 }, { g: 4 }]);
  assert.equal(u.length, 5);
  assert.ok(!out.unlimited.seen.includes(bank.all[18]), "questions never asked go back in the deck");
  assert.ok(out.unlimited.seen.every((id) => modes.byId.medium.pool.includes(id)));
});

test("ballpark: the move from before modes leaves out anything broken", () => {
  const today = 50;
  const none = M.migrate({}, today, modes, bank, core.cleanStats);
  assert.equal(none.overall, null);
  assert.equal(none.medium, null);
  assert.equal(none.daily, null);
  assert.equal(none.unlimited, null);
  assert.equal(none.prefs.screen, "modes");
  assert.deepEqual(none.prefs.tried, []);

  const junk = M.migrate({
    stats: { played: "lots", best: -4, dist: "x" },
    daily: { day: today, ids: ["bp-001", "nope", "bp-003", "bp-004", "bp-005"], guesses: [1] },
    practice: { deck: 7, round: { ids: [1, 2, 3], guesses: "x" } }
  }, today, modes, bank, core.cleanStats);
  assert.equal(junk.overall, null);
  assert.equal(junk.daily, null, "a run with an unknown question is dropped");
  assert.equal(junk.unlimited, null);

  // Yesterday's run doesn't carry over; a finished practice round isn't a run.
  const stale = M.migrate({
    daily: { day: today - 1, ids: ["bp-001", "bp-002", "bp-003", "bp-004", "bp-005"], guesses: [1, 2] },
    practice: { round: { ids: ["bp-001", "bp-002", "bp-003", "bp-004", "bp-005"], guesses: [1, 2, 3, 4, 5] } }
  }, today, modes, bank, core.cleanStats);
  assert.equal(stale.daily, null);
  assert.equal(stale.unlimited, null);

  // A finished run today carries over finished, and doesn't reopen the run.
  const done = M.migrate({
    stats: { played: 1, wins: 1, streak: 1, maxStreak: 1, lastWonDay: today, dist: [0, 0, 1, 0, 0], recorded: [today + ":main"], best: 250, total: 250 },
    daily: { day: today, ids: ["bp-001", "bp-002", "bp-003", "bp-004", "bp-005"], guesses: [1, 2, 3, 4, 5] }
  }, today, modes, bank, core.cleanStats);
  assert.equal(done.daily.answers.length, 5);
  assert.equal(done.prefs.screen, "modes");
  assert.equal(done.overall.best, 50);
  assert.deepEqual(done.overall.recorded, [today + ":medium"]);
});
