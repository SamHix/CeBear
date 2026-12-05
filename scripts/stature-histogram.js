#!/usr/bin/env node
/*
 * Prints how Stature's objects are spread, for reviewing balance:
 *   - true sizes by power of ten (one row per factor of 10)
 *   - size bands (tiny, small, human-size, large, huge)
 *   - categories, difficulty, and measures
 *   - how many objects each mode deals
 *
 *   node scripts/stature-histogram.js
 */
"use strict";

var path = require("path");
var DIR = path.join(__dirname, "..", "games", "stature");
var SHAPES = require(path.join(DIR, "stature-shapes.js"));
var OBJECTS = require(path.join(DIR, "stature-objects.js"));
var S = require(path.join(DIR, "stature-core.js"));
var M = require(path.join(DIR, "stature-modes.js"));
var C = S.config;

var bank = S.load(OBJECTS, SHAPES);
var list = bank.list;
var WIDTH = 50;

function bar(n, most) {
  var len = most ? Math.round((n / most) * WIDTH) : 0;
  return new Array(len + 1).join("█") + (n && !len ? "▏" : "");
}

function pad(s, n) {
  s = String(s);
  return s + new Array(Math.max(0, n - s.length) + 1).join(" ");
}

function lpad(s, n) {
  s = String(s);
  return new Array(Math.max(0, n - s.length) + 1).join(" ") + s;
}

function table(title, rows) {
  console.log("\n" + title);
  var most = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat([0]));
  var w = Math.max.apply(null, rows.map(function (r) { return String(r[0]).length; }).concat([4]));
  rows.forEach(function (r) {
    console.log("  " + pad(r[0], w) + " " + lpad(r[1], 4) + "  " + bar(r[1], most));
  });
}

console.log("Stature: " + list.length + " objects");

// Powers of ten, from the smallest object to the largest.
if (list.length) {
  var logs = list.map(function (o) { return Math.floor(S.log10(o.meters) + 1e-9); });
  var lo = Math.min.apply(null, logs), hi = Math.max.apply(null, logs);
  var rows = [];
  for (var p = lo; p <= hi; p++) {
    var n = logs.filter(function (x) { return x === p; }).length;
    rows.push(["10^" + p + " m (" + S.metric(Math.pow(10, p), 3).text + ")", n]);
  }
  table("True sizes by power of ten (from 10^p up to 10^(p+1))", rows);
  var empty = rows.filter(function (r) { return !r[1]; }).map(function (r) { return r[0].split(" ")[0]; });
  if (empty.length) console.log("  Empty: " + empty.join(", "));
}

table("Size bands", C.BANDS.map(function (b) {
  return [b.name, list.filter(function (o) { return S.bandOf(o.meters) === b.id; }).length];
}));

table("Categories", C.CATEGORIES.map(function (c) {
  return [c.name, list.filter(function (o) { return o.category === c.id; }).length];
}));

table("Difficulty", [1, 2, 3].map(function (d) {
  return [["Familiar", "Broader", "Surprising"][d - 1] + " (" + d + ")", list.filter(function (o) { return o.difficulty === d; }).length];
}));

table("Measures", C.MEASURES.map(function (m) {
  return [m, list.filter(function (o) { return o.measure === m; }).length];
}));

var modes = M.build(bank, SHAPES);
table("Objects each mode deals", modes.list.map(function (m) { return [m.cfg.name, m.pool.length]; }));

// Per mode, the bands its pool covers (Daily wants one of each).
console.log("\nBands per mode (tiny / small / human / large / huge)");
modes.list.forEach(function (m) {
  var counts = C.BANDS.map(function (b) {
    return m.pool.filter(function (id) { return S.bandOf(bank.byId[id].meters) === b.id; }).length;
  });
  console.log("  " + pad(m.cfg.name, 18) + counts.map(function (c) { return lpad(c, 4); }).join(" "));
});
