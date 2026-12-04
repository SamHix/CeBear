#!/usr/bin/env node
/*
 * Checks games/bearings/places.js against the border data, and prints
 * how many places each mode can ask.
 *
 *   node scripts/validate-bearings.js
 *
 * Errors (the run fails):
 *   - a missing or malformed field, or a value out of range
 *   - a repeated id, or a repeated name within a type
 *   - a country id that isn't in borders.js
 *   - a city or landmark that is more than NEAR_KM outside its stated
 *     country (it names the country the point is really in)
 *   - an excluded target (disputed territories), or a city or landmark
 *     inside a contested zone
 *   - fewer places than the game needs
 *   - a capital that isn't a listed city or a full entry, a second capital
 *     for one country, or one for an excluded territory
 *   - a mode without enough places for a day
 *
 * Notes (listed, but the run passes):
 *   - a city or landmark just outside its country's simplified outline,
 *     within NEAR_KM: usually a coastal or border point the simplified
 *     shapes miss
 *   - a landmark marked sea: true, such as a reef, with its distance
 *
 * Nothing is fixed here: fix the entry in places.js and run this again.
 */
"use strict";

var path = require("path");
var B = require(path.join(__dirname, "../games/bearings/bearings-core.js"));
var borders = require(path.join(__dirname, "../games/bearings/borders.js"));
var raw = require(path.join(__dirname, "../games/bearings/places.js"));

var NEAR_KM = 25;
var MIN = { countries: 200, cities: 250, landmarks: 150 };
var MIN_CAPITALS = 150;
// Territories that are never targets, and whose land doesn't host cities
// or landmarks in the game.
var EXCLUDED = ["TWN", "KOS", "SAH", "SOL", "CYN", "FLK", "IOT", "SGS", "KAS", "ISR", "PSX", "ATA", "ATC", "ATF", "HMD", "IOA", "ALD", "HKG", "MAC"];

var world = B.loadBorders(borders);
var errors = [];
var notes = [];

function where(p) {
  return p.lat.toFixed(4) + ", " + p.lon.toFixed(4);
}

function label(group, p, i) {
  return group + "[" + i + "] " + (p && p.id ? p.id : "(no id)");
}

var ids = {};
var names = { country: {}, city: {}, landmark: {} };
var counts = {};

[["countries", "country"], ["cities", "city"], ["landmarks", "landmark"]].forEach(function (g) {
  var list = raw[g[0]];
  if (!Array.isArray(list)) {
    errors.push(g[0] + " is missing");
    return;
  }
  counts[g[0]] = list.length;
  list.forEach(function (p, i) {
    var name = label(g[0], p, i);
    var problems = B.placeProblems(p, world);
    if (p && p.type !== g[1]) problems.push("type should be " + g[1]);
    problems.forEach(function (msg) { errors.push(name + ": " + msg); });
    if (problems.length) return;

    if (ids[p.id]) errors.push(name + ": id is also used by " + ids[p.id]);
    else ids[p.id] = name;
    var key = p.name.toLowerCase() + "|" + (p.type === "country" ? "" : p.country);
    if (names[p.type][key]) errors.push(name + ": name repeats " + names[p.type][key]);
    else names[p.type][key] = name;

    if (EXCLUDED.indexOf(p.country) !== -1) errors.push(name + ": " + p.country + " is excluded from the game");
    var at = [p.lon, p.lat];

    if (p.type === "country") {
      // The point marks the country on the end-of-round map.
      if (!B.inFeature(at, world.byId[p.country])) {
        notes.push(name + ": its point (" + where(p) + ") is outside " + p.country + "'s outline");
      }
      return;
    }

    var zones = B.zonesAt(world, at);
    if (zones.length) errors.push(name + ": " + where(p) + " is in a contested zone (" + zones.map(function (z) { return z.name; }).join(", ") + ")");

    var d = B.countryDistance(world, [p.country], at);
    if (d.how === "inside") return;
    var actual = B.featureAt(world, at);
    var inside = actual ? actual.id + " (" + actual.ne + ")" : "the sea";
    if (p.sea) {
      notes.push(name + ": out at sea by design, " + Math.round(d.km) + " km from " + p.country);
    } else if (d.km <= NEAR_KM) {
      notes.push(name + ": " + where(p) + " is " + d.km.toFixed(1) + " km outside " + p.country + ", in " + inside);
    } else {
      errors.push(name + ": " + where(p) + " is " + Math.round(d.km) + " km outside " + p.country + "; the point is in " + inside);
    }
  });
});

Object.keys(MIN).forEach(function (k) {
  if ((counts[k] || 0) < MIN[k]) errors.push(k + ": " + (counts[k] || 0) + " entries, at least " + MIN[k] + " needed");
});

// Every country entry's alternate names must not match another entry.
var allNames = {};
(raw.countries || []).forEach(function (p) {
  [p.name].concat(p.alt || []).forEach(function (n) {
    var k = n.toLowerCase();
    if (allNames[k] && allNames[k] !== p.id) errors.push("countries: the name " + n + " is used by both " + allNames[k] + " and " + p.id);
    allNames[k] = p.id;
  });
});

// Capitals: one per country, each a city entry or a place of its own.
var capCountries = {};
var capIds = {};
var partial = B.loadPlaces({ countries: raw.countries, cities: raw.cities, landmarks: raw.landmarks }, world);
(Array.isArray(raw.capitals) ? raw.capitals : []).forEach(function (c, i) {
  var name = "capitals[" + i + "] " + (c && (c.id || c.city) || "(no id)");
  var problems = B.capitalProblems(c, partial, world);
  problems.forEach(function (msg) { errors.push(name + ": " + msg); });
  if (problems.length) return;
  var p = c.city ? partial.byId[c.city] : { id: c.id, country: c.country, lat: c.lat, lon: c.lon, at: [c.lon, c.lat] };
  if (capIds[p.id]) errors.push(name + ": id is also used by " + capIds[p.id]);
  capIds[p.id] = name;
  if (!c.city && ids[c.id]) errors.push(name + ": id is also used by " + ids[c.id] + "; use { city } for a city already listed");
  if (capCountries[p.country]) errors.push(name + ": " + p.country + " already has a capital (" + capCountries[p.country] + ")");
  capCountries[p.country] = name;
  if (EXCLUDED.indexOf(p.country) !== -1) errors.push(name + ": " + p.country + " is excluded from the game");
  if (c.city) return; // checked with the cities
  var at = [c.lon, c.lat];
  var zones = B.zonesAt(world, at);
  if (zones.length) errors.push(name + ": in a contested zone (" + zones.map(function (z) { return z.name; }).join(", ") + ")");
  var d = B.countryDistance(world, [c.country], at);
  if (d.how === "inside") return;
  var actual = B.featureAt(world, at);
  var inside = actual ? actual.id + " (" + actual.ne + ")" : "the sea";
  if (d.km <= NEAR_KM) notes.push(name + ": " + c.lat.toFixed(4) + ", " + c.lon.toFixed(4) + " is " + d.km.toFixed(1) + " km outside " + c.country + ", in " + inside);
  else errors.push(name + ": " + Math.round(d.km) + " km outside " + c.country + "; the point is in " + inside);
});
counts.capitals = Object.keys(capIds).length;
if (counts.capitals < MIN_CAPITALS) errors.push("capitals: " + counts.capitals + " entries, at least " + MIN_CAPITALS + " needed");

var places = B.loadPlaces(raw, world);
var byDiff = { 1: 0, 2: 0, 3: 0 };
places.all.forEach(function (p) { byDiff[p.difficulty]++; });
var cityCountries = {};
places.byType.city.forEach(function (p) { cityCountries[p.country] = true; });

console.log("Bearings places");
console.log("  countries " + (counts.countries || 0) + ", cities " + (counts.cities || 0) + " (in " + Object.keys(cityCountries).length + " countries), landmarks " + (counts.landmarks || 0));
console.log("  difficulty 1: " + byDiff[1] + ", 2: " + byDiff[2] + ", 3: " + byDiff[3]);
console.log("  capitals " + (counts.capitals || 0));

// Each mode: how many places it can ask, by kind and difficulty.
var M = require(path.join(__dirname, "../games/bearings/bearings-modes.js"));
var modes = M.buildModes({ places: places }, world);
console.log("\nModes");
modes.list.forEach(function (m) {
  var kinds = Object.keys(m.pool.byType).map(function (k) { return k + " " + m.pool.byType[k].length; }).join(", ");
  var diff = { 1: 0, 2: 0, 3: 0 };
  m.pool.all.forEach(function (it) { diff[it.difficulty] = (diff[it.difficulty] || 0) + 1; });
  console.log("  " + (m.id + (m.available ? "" : " (not available)")).padEnd(14) + String(m.pool.all.length).padStart(4) + "  " + kinds +
    "  (difficulty 1: " + diff[1] + ", 2: " + diff[2] + ", 3: " + diff[3] + ")");
  if (!m.available) errors.push(m.id + ": not enough places for a day");
});
if (notes.length) {
  console.log("\nNotes (" + notes.length + "): country points off their outline, points within " + NEAR_KM + " km of their country, and landmarks at sea");
  notes.forEach(function (n) { console.log("  - " + n); });
}
if (errors.length) {
  console.log("\nErrors (" + errors.length + ")");
  errors.forEach(function (e) { console.log("  - " + e); });
  process.exitCode = 1;
} else {
  console.log("\nNo errors.");
}
