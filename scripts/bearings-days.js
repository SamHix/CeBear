#!/usr/bin/env node
/*
 * Prints the Bearings daily places for the next 30 days (or N days from a
 * date):
 *
 *   node scripts/bearings-days.js [days] [YYYY-MM-DD]
 *
 * Uses the same pick as the game (BearingsCore.dailyIds), so it's what
 * players will see on each local date.
 */
"use strict";

var path = require("path");
var B = require(path.join(__dirname, "../games/bearings/bearings-core.js"));
var core = require(path.join(__dirname, "../js/core.js"));
var registry = require(path.join(__dirname, "../js/games.js"));
var world = B.loadBorders(require(path.join(__dirname, "../games/bearings/borders.js")));
var places = B.loadPlaces(require(path.join(__dirname, "../games/bearings/places.js")), world);

var count = Math.max(1, Math.min(366, parseInt(process.argv[2], 10) || 30));
var start = new Date();
if (process.argv[3]) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(process.argv[3]);
  if (!m) {
    console.error("Give the date as YYYY-MM-DD.");
    process.exit(1);
  }
  start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

for (var i = 0; i < count; i++) {
  var date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
  var day = core.dayNumber(date, registry.site.launch);
  var ids = B.dailyIds(places, day);
  var stamp = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  console.log(stamp + "  No. " + (day + 1));
  ids.forEach(function (id, k) {
    var p = places.byId[id];
    var where = p.type === "country" ? "" : ", " + places.countryName(p.country);
    console.log("  " + (k + 1) + ". " + B.TYPE_NAMES[p.type].padEnd(9) + p.name + where + "  (difficulty " + p.difficulty + ")");
  });
}
