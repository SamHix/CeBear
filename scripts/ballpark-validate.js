#!/usr/bin/env node
/*
 * Checks Ballpark's questions and prints a report:
 *   - every question has every field, a category, and a difficulty
 *   - no repeated ids or questions; ids are bp-NNN
 *   - questions end in "?" and fit the card (130 characters); the
 *     explanation fits too (150)
 *   - every answer, written the way the game shows it, reads back as a
 *     full-marks guess in every mode (so typing what you'd see works)
 *   - Easy's range hint holds every Easy answer off the middle
 *   - every mode has enough questions for its Daily and Unlimited runs
 *   - counts per category and difficulty
 *
 *   node scripts/ballpark-validate.js           (fails under 300 questions)
 *   node scripts/ballpark-validate.js --min 0
 *
 * Exits with code 1 on any error. Warnings don't fail it.
 */
"use strict";

var path = require("path");
var DIR = path.join(__dirname, "..", "games", "ballpark");
var B = require(path.join(DIR, "ballpark-core.js"));
var M = require(path.join(DIR, "ballpark-modes.js"));
var DATA = require(path.join(DIR, "questions.js"));
var C = B.config;

var args = process.argv.slice(2);
var minAt = args.indexOf("--min");
var MIN_QUESTIONS = minAt >= 0 ? Number(args[minAt + 1]) : 300;

var errors = [];
var warnings = [];
function err(where, msg) { errors.push(where + ": " + msg); }
function warn(where, msg) { warnings.push(where + ": " + msg); }

var ids = {};
var texts = {};
var cats = {};
var diffs = {};
C.CATEGORIES.forEach(function (c) { cats[c.id] = [0, 0, 0]; });

DATA.forEach(function (q, i) {
  var where = q && q.id ? q.id : "entry " + i;
  if (!B.validQuestion(q)) {
    err(where, "missing or bad field (id, question, answer, unit, explain, notes, cat, diff)");
    return;
  }
  if (!/^bp-\d{3}$/.test(q.id)) err(where, "id should look like bp-123");
  if (ids[q.id]) err(where, "repeated id");
  ids[q.id] = true;
  var key = q.question.toLowerCase();
  if (texts[key]) err(where, "same question as " + texts[key]);
  texts[key] = q.id;
  if (!/\?$/.test(q.question)) err(where, "question should end with ?");
  if (q.question.length > 130) err(where, "question is " + q.question.length + " characters (130 at most)");
  if (q.explain.length > 150) err(where, "explanation is " + q.explain.length + " characters (150 at most)");
  if (q.unit !== q.unit.trim()) err(where, "unit has spaces around it");
  if (/\s{2,}/.test(q.question + q.explain)) warn(where, "double space");
  var shown = B.formatNumber(q.answer);
  var back = B.parseGuess(shown);
  if (back.error) err(where, "the answer as shown (" + shown + ") doesn't read back: " + back.error);
  else {
    C.MODES.forEach(function (m) {
      if (B.points(back.value, q.answer, m.Z) < 99) err(where, "typing " + shown + " scores under 99 in " + m.name);
    });
  }
  cats[q.cat][q.diff - 1]++;
  diffs[q.diff] = (diffs[q.diff] || 0) + 1;
});

var bank = B.load(DATA);
var modes = M.build(bank);

// Easy's hint, for every Easy question, over many seeds.
modes.byId.easy.pool.forEach(function (id) {
  var a = bank.byId[id].answer;
  for (var s = 0; s < 40; s++) {
    var h = B.hintRange(a, "check:" + s);
    if (!(h.low < a && a < h.high)) err(id, "hint range " + h.low + " to " + h.high + " misses the answer");
    else if (Math.abs(h.at - 0.5) < 0.08) err(id, "hint puts the answer in the middle");
  }
});

if (bank.all.length < MIN_QUESTIONS) err("bank", bank.all.length + " questions; at least " + MIN_QUESTIONS + " needed");

console.log("Ballpark questions: " + bank.all.length + "\n");
console.log("By category      diff 1  diff 2  diff 3  total");
C.CATEGORIES.forEach(function (c) {
  var n = cats[c.id];
  console.log("  " + c.name.padEnd(15) + String(n[0]).padStart(6) + String(n[1]).padStart(8) + String(n[2]).padStart(8) + String(n[0] + n[1] + n[2]).padStart(7));
});
console.log("  " + "All".padEnd(15) + String(diffs[1] || 0).padStart(6) + String(diffs[2] || 0).padStart(8) + String(diffs[3] || 0).padStart(8) + String(bank.all.length).padStart(7));

console.log("\nModes            pool  per Daily  no repeat within");
modes.list.forEach(function (m) {
  var gap = M.dailyGap(m);
  console.log("  " + m.cfg.name.padEnd(15) + String(m.pool.length).padStart(5) + String(m.rounds).padStart(11) + String(gap).padStart(12) + " days");
  if (m.pool.length < m.rounds * 8) err(m.id, "only " + m.pool.length + " questions: not enough for a week of Dailies");
  else if (m.pool.length < 40) warn(m.id, "only " + m.pool.length + " questions");
});

if (warnings.length) {
  console.log("\n" + warnings.length + " warning(s):");
  warnings.forEach(function (w) { console.log("  " + w); });
}
if (errors.length) {
  console.log("\n" + errors.length + " error(s):");
  errors.forEach(function (e) { console.log("  " + e); });
  process.exit(1);
}
console.log("\nAll questions check out.");
