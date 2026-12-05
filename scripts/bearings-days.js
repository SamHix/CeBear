#!/usr/bin/env node
/*
 * Prints the Bearings Daily places for every mode, for the next 30 days
 * (or N days from a date), or for one mode:
 *
 *   node scripts/bearings-days.js [days] [YYYY-MM-DD] [mode]
 *
 * Uses the same pick as the game (each mode's daily()), so it's what
 * players will see on each local date.
 */
"use strict";

var path = require("path");
var B = require(path.join(__dirname, "../games/bearings/bearings-core.js"));
var M = require(path.join(__dirname, "../games/bearings/bearings-modes.js"));
var core = require(path.join(__dirname, "../js/core.js"));
var registry = require(path.join(__dirname, "../js/games.js"));
var world = B.loadBorders(require(path.join(__dirname, "../games/bearings/borders.js")));
var places = B.loadPlaces(require(path.join(__dirname, "../games/bearings/places.js")), world);
var modes = M.buildModes({ places: places, geo: require(path.join(__dirname, "../games/bearings/geo.js")), flags: require(path.join(__dirname, "../games/bearings/flags.js")), clues: require(path.join(__dirname, "../games/bearings/clues.js")) }, world);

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

modes.list.forEach(function (mode) {
  if (only && mode.id !== only) return;
  console.log("== " + mode.cfg.name + (mode.available ? "" : " (not available)") + " ==");
  if (!mode.available) return;
  for (var i = 0; i < count; i++) {
    var date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    var day = core.dayNumber(date, registry.site.launch);
    var items = mode.daily(day).map(function (id) { return mode.get(id); });
    console.log(stamp(date) + "  No. " + (day + 1));
    items.forEach(function (it, k) {
      console.log("  " + (k + 1) + ". " + it.prompt.label.padEnd(9) + it.title + "  (difficulty " + it.difficulty + ")");
    });
  }
  console.log("");
});
