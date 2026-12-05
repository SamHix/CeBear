#!/usr/bin/env node
/*
 * Checks Stature's objects and silhouettes and prints a report:
 *   - every object has every field, in range (see StatureCore.checkObject)
 *   - no repeated ids or names
 *   - sizes are realistic for their category
 *   - every shape builds into a path that fills its declared box (so the
 *     drawing has the proportions it claims), and every shape is used
 *   - diameters are drawn round-ish, lengths drawn long
 *   - every mode has enough objects for Daily and Unlimited
 *
 *   node scripts/stature-validate.js           (fails under 300 objects)
 *   node scripts/stature-validate.js --min 0   (while adding batches)
 *
 * Exits with code 1 on any error. Warnings don't fail it.
 */
"use strict";

var path = require("path");
var DIR = path.join(__dirname, "..", "games", "stature");
var D = require(path.join(DIR, "stature-draw.js"));
var SHAPES = require(path.join(DIR, "stature-shapes.js"));
var OBJECTS = require(path.join(DIR, "stature-objects.js"));
var S = require(path.join(DIR, "stature-core.js"));
var M = require(path.join(DIR, "stature-modes.js"));
var C = S.config;

var args = process.argv.slice(2);
var minAt = args.indexOf("--min");
var MIN_OBJECTS = minAt >= 0 ? Number(args[minAt + 1]) : 300;

var errors = [];
var warnings = [];
function err(where, msg) { errors.push(where + ": " + msg); }
function warn(where, msg) { warnings.push(where + ": " + msg); }

// Realistic size limits per category, in meters (a typo of a few powers
// of ten lands outside these).
var LIMITS = {
  micro: [1e-10, 2e-3],
  critters: [1e-4, 0.5],
  animals: [0.02, 40],
  sea: [1e-3, 40],
  plants: [1e-4, 130],
  food: [1e-3, 2],
  home: [1e-3, 15],
  tools: [5e-4, 10],
  sport: [0.01, 200],
  vehicles: [0.3, 500],
  buildings: [0.5, 3000],
  body: [1e-5, 3],
  earth: [10, 1e7],
  space: [10, 1e27],
  giant: [10, 1e7]
};

// ---------- Shapes ----------

var shapeIds = SHAPES.ids();
shapeIds.forEach(function (id) {
  var problems;
  try {
    problems = D.check(SHAPES.get(id));
  } catch (e) {
    problems = ["failed to build: " + e.message];
  }
  problems.forEach(function (p) { err("shape " + id, p); });
  try {
    var b = D.build(SHAPES.get(id));
    var all = b.fill + b.detail + b.lines.map(function (l) { return l.d; }).join("");
    if (/NaN|Infinity|undefined/.test(all)) err("shape " + id, "path has a bad number");
    if (all.length > 9000) warn("shape " + id, "path is long (" + all.length + " characters)");
  } catch (e) { /* reported above */ }
});
if (!SHAPES.get("human")) err("shapes", "the person (human) is missing");
else {
  var hb = SHAPES.get("human");
  if (Math.abs(hb.h - C.HUMAN_HEIGHT) > 1e-9) err("shape human", "must be drawn " + C.HUMAN_HEIGHT + " tall in meters");
}

// ---------- Objects ----------

var ids = {};
var names = {};
var used = {};
OBJECTS.forEach(function (o, i) {
  var where = (o && o.id) || "object #" + (i + 1);
  S.checkObject(o, SHAPES).forEach(function (p) { err(where, p); });
  if (!o || typeof o !== "object") return;
  if (ids[o.id]) err(where, "repeated id");
  ids[o.id] = true;
  var key = String(o.name).toLowerCase();
  if (names[key]) err(where, "repeated name " + o.name + " (also " + names[key] + ")");
  names[key] = o.id;
  if (o.shape) used[o.shape] = (used[o.shape] || 0) + 1;
  var lim = LIMITS[o.category];
  if (lim && (o.meters < lim[0] || o.meters > lim[1])) err(where, "size " + o.meters + " m isn't realistic for " + o.category);
  var sh = SHAPES.get(o.shape);
  if (sh) {
    var aspect = sh.w / sh.h;
    if (o.measure === "diameter" && (aspect < 0.7 || aspect > 1.45)) warn(where, "diameter, but the shape is " + aspect.toFixed(2) + " wide per unit tall");
    if (o.measure === "length" && aspect < 1) warn(where, "length, but the shape is taller than wide");
    if (o.measure === "height" && aspect > 12) warn(where, "height, but the shape is very wide");
  }
  if (typeof o.meters === "number") {
    var leak = S.giveaway(o.name, o.meters) || S.giveaway(o.measureNote, o.meters);
    if (leak) err(where, "the name or measure gives the answer away (\"" + leak + "\")");
  }
  if (o.name && o.fact && o.fact.toLowerCase().indexOf(o.name.toLowerCase()) === 0 && o.fact.length < 40) warn(where, "fact is very short");
});
shapeIds.forEach(function (id) {
  if (id !== "human" && !used[id]) warn("shape " + id, "not used by any object");
});

var bank = S.load(OBJECTS, SHAPES);
if (bank.all.length < MIN_OBJECTS) err("objects", bank.all.length + " usable objects; need at least " + MIN_OBJECTS);

// ---------- Modes ----------

var modes = M.build(bank, SHAPES);
modes.list.forEach(function (m) {
  var n = m.pool.length;
  var need = 40;
  if (n < C.ROUNDS) err("mode " + m.id, "only " + n + " objects");
  else if (n < need) warn("mode " + m.id, "only " + n + " objects (" + need + " or more keeps Daily from repeating within weeks)");
});

// ---------- Report ----------

var cats = {};
OBJECTS.forEach(function (o) { cats[o.category] = (cats[o.category] || 0) + 1; });
console.log("Stature data check");
console.log("  shapes:  " + shapeIds.length + " (" + Object.keys(used).length + " used)");
console.log("  objects: " + OBJECTS.length + " (" + bank.all.length + " usable)");
console.log("  modes:   " + modes.list.map(function (m) { return m.id + " " + m.pool.length; }).join(", "));
if (warnings.length) {
  console.log("\nWarnings (" + warnings.length + "):");
  warnings.forEach(function (w) { console.log("  - " + w); });
}
if (errors.length) {
  console.log("\nErrors (" + errors.length + "):");
  errors.forEach(function (e) { console.log("  x " + e); });
  process.exit(1);
}
console.log("\nNo errors.");
