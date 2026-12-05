#!/usr/bin/env node
/*
 * Prints the Stature Daily objects for every mode, for the next 30 days
 * (or N days from a date), or for one mode, and checks that no object
 * comes back sooner than the mode promises:
 *
 *   node scripts/stature-days.js [days] [YYYY-MM-DD] [mode]
 *
 * Uses the same pick as the game (each mode's daily()), so it's what
 * players will see on each local date. Exits with code 1 if a Daily
 * repeats an object within its gap, or holds the same object twice.
 */
"use strict";

var path = require("path");
var DIR = path.join(__dirname, "..", "games", "stature");
var S = require(path.join(DIR, "stature-core.js"));
var M = require(path.join(DIR, "stature-modes.js"));
var SHAPES = require(path.join(DIR, "stature-shapes.js"));
var OBJECTS = require(path.join(DIR, "stature-objects.js"));
var core = require(path.join(__dirname, "../js/core.js"));
var registry = require(path.join(__dirname, "../js/games.js"));

var bank = S.load(OBJECTS, SHAPES);
var modes = M.build(bank, SHAPES);

var args = process.argv.slice(2);
var count = 30;
var start = new Date();
var only = null;
args.forEach(function (a) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a);
  if (m) start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  else if (/^\d+$/.test(a)) count = Math.max(1, Math.min(366, parseInt(a, 10)));
  else if (modes.byId[a]) only = a;
  else {
    console.error("Unknown argument " + a + ". Give a number of days, a date as YYYY-MM-DD, or a mode: " +
      modes.list.map(function (x) { return x.id; }).join(", "));
    process.exit(1);
  }
});

function stamp(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}

var problems = [];

modes.list.forEach(function (mode) {
  if (only && mode.id !== only) return;
  var gap = M.dailyGap(mode);
  console.log("== " + mode.cfg.name + ": " + mode.pool.length + " objects, none repeats within " + gap + " days ==");
  var lastDay = {};
  for (var i = 0; i < count; i++) {
    var date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    var day = core.dayNumber(date, registry.site.launch);
    var ids = mode.daily(day);
    console.log(stamp(date) + "  No. " + (day + 1));
    if (new Set(ids).size !== ids.length) problems.push(mode.id + " day " + day + ": the same object twice");
    ids.forEach(function (id, k) {
      var o = bank.byId[id];
      var again = lastDay[id] !== undefined ? "  (again after " + (day - lastDay[id]) + " days)" : "";
      if (lastDay[id] !== undefined && day - lastDay[id] < gap) problems.push(mode.id + ": " + o.name + " again after " + (day - lastDay[id]) + " days");
      lastDay[id] = day;
      console.log("  " + (k + 1) + ". " + o.name.padEnd(34) + S.bothUnits(o.meters, 3).padEnd(28) + "difficulty " + o.difficulty + again);
    });
  }
  console.log("");
});

if (problems.length) {
  console.log(problems.length + " problem(s):");
  problems.forEach(function (p) { console.log("  " + p); });
  process.exit(1);
}
console.log("No repeats within any mode's gap.");
