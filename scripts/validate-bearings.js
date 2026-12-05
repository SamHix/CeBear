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
 *   - in geo.js: a malformed water body or island, a contested name, an
 *     island named like a country round, a label point outside its shape,
 *     or a fill that doesn't cover its shape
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

// ---------- geo.js: water bodies and other shapes ----------

var geo = require(path.join(__dirname, "../games/bearings/geo.js"));
// Names that are disputed or contested; see NEEDS_REVIEW.md.
var CONTESTED = [/sea of japan/i, /east sea/i, /persian gulf/i, /arabian gulf/i, /gulf of mexico/i, /gulf of america/i,
  /south china sea/i, /sea of azov/i, /malvinas/i, /falkland/i, /kuril/i, /spratly/i, /paracel/i, /senkaku/i, /diaoyu/i,
  /dokdo/i, /takeshima/i, /chagos/i, /k'gari/i, /fraser island/i];
var GEO_KINDS = {
  water: ["Ocean", "Sea", "Bay", "Gulf", "Strait", "Channel", "Estuary", "Lake"],
  islands: ["Island", "Islands"],
  relief: ["Peak", "Range", "River"]
};
if (!geo || !geo.source || !geo.q) errors.push("geo.js: missing source or q");
var geoIds = {};
Object.keys(GEO_KINDS).forEach(function (group) {
  var names = {}, byWhat = {};
  var list = geo[group] || [];
  list.forEach(function (w) {
    var at = group + " " + w.id;
    if (!/^[a-z0-9-]+$/.test(w.id || "")) errors.push(at + ": bad id");
    if (geoIds[w.id]) errors.push(at + ": repeated id (ids are shared by every group in geo.js)");
    geoIds[w.id] = true;
    if (!w.name || names[w.name.toLowerCase()]) errors.push(at + ": missing or repeated name");
    names[(w.name || "").toLowerCase()] = true;
    if (GEO_KINDS[group].indexOf(w.what) < 0) errors.push(at + ": unknown kind " + w.what);
    byWhat[w.what] = (byWhat[w.what] || 0) + 1;
    if ([1, 2, 3].indexOf(w.difficulty) < 0) errors.push(at + ": difficulty");
    if (!w.fact || w.fact.length > 160) errors.push(at + ": fact missing or longer than 160 characters");
    if (w.sub !== undefined && (typeof w.sub !== "string" || !w.sub)) errors.push(at + ": empty sub");
    CONTESTED.forEach(function (re) {
      if (re.test(w.name) || re.test(w.fact || "") || re.test(w.sub || "")) errors.push(at + ": uses a contested name (" + re.source + ")");
    });
    // A peak is a point: it only needs to be on the globe.
    if (!w.area && !w.line) {
      if (!Array.isArray(w.at) || !(Math.abs(w.at[0]) <= 180 && Math.abs(w.at[1]) <= 90)) errors.push(at + ": bad point");
      return;
    }
    if (w.area && !(w.km2 > 0)) errors.push(at + ": no area");
    var shape;
    try { shape = B.loadShape(w, geo.q); } catch (e) { errors.push(at + ": shape doesn't decode (" + e.message + ")"); return; }
    if (!shape.edges.length) errors.push(at + ": no outline to measure from");
    if (shape.type === "line") {
      if (B.shapeDistance(shape, w.at).km > 1) errors.push(at + ": its label point is off its line");
      if (!(w.km > 0)) errors.push(at + ": no length");
      return;
    }
    if (!B.inShape(w.at, shape)) errors.push(at + ": its label point is outside it");
    // The fill drawn on the globe covers the same ground as the shape.
    var area = function (polys) {
      return polys.reduce(function (sum, rings) {
        return sum + rings.reduce(function (t, r, i) { return t + (i ? -1 : 1) * Math.abs(B.signedArea(r)); }, 0);
      }, 0);
    };
    var whole = area(shape.polys.map(function (p) { return p.rings; }));
    var fill = area(B.fillPolygons(shape));
    if (Math.abs(fill - whole) > whole * 0.01 + 1e-6) errors.push(at + ": its fill (" + fill.toFixed(2) + ") doesn't match its shape (" + whole.toFixed(2) + ")");
  });
  console.log("  " + group + " " + list.length + " (" + GEO_KINDS[group].filter(function (k) { return byWhat[k]; }).map(function (k) {
    return k.toLowerCase() + " " + byWhat[k];
  }).join(", ") + ")");
});
// Islands that share a name with a country round would make a round that
// a Country player has already seen, or a name that hints at the answer.
(geo.islands || []).forEach(function (w) {
  places.byType.country.forEach(function (c) {
    if (c.name.toLowerCase() === w.name.toLowerCase()) errors.push("islands " + w.id + ": shares its name with the country round " + c.id);
  });
});

// ---------- flags.js: Flag mode ----------

var flags = require(path.join(__dirname, "../games/bearings/flags.js"));
var countryByCode = {};
places.byType.country.forEach(function (c) { countryByCode[c.country] = c; });
var HEX = /^#[0-9A-F]{6}$/;
Object.keys(flags).forEach(function (code) {
  var f = flags[code], at = "flags " + code;
  var country = countryByCode[code];
  if (!country) errors.push(at + ": no country round has this code");
  if (!B.flagShapes(f)) { errors.push(at + ": a layer can't be read"); return; }
  if (!(f.size[0] > 0 && f.size[1] > 0)) errors.push(at + ": bad size");
  if (!f.desc || f.desc.length > 140 || !/\.$/.test(f.desc)) errors.push(at + ": description missing, too long, or without a full stop");
  // The description is shown during the round, so it never names a place.
  if (country) {
    [country.name].concat(country.alt || []).forEach(function (n) {
      if (f.desc.toLowerCase().indexOf(n.toLowerCase()) >= 0) errors.push(at + ": description names " + n);
    });
  }
  // Every color is written the same way, and every layer is inside the flag.
  JSON.stringify(f.draw).replace(/"(#[^"]*)"/g, function (m, c) {
    if (!HEX.test(c)) errors.push(at + ": color " + c + " isn't #RRGGBB");
    return m;
  });
});
console.log("  flags " + Object.keys(flags).length);

// ---------- clues.js: Clue mode ----------

var clues = require(path.join(__dirname, "../games/bearings/clues.js"));
// Words for a country's people or language that don't start like its name.
var DEMONYMS = {
  france: ["French"], spain: ["Spanish"], "united-kingdom": ["British", "English"], netherlands: ["Dutch"],
  switzerland: ["Swiss"], greece: ["Greek"], ireland: ["Irish"], denmark: ["Danish", "Dane"], sweden: ["Swedish", "Swede"],
  finland: ["Finnish", "Finn"], poland: ["Polish", "Pole"], portugal: ["Portuguese"], turkey: ["Turkish", "Turk"],
  philippines: ["Filipino"], "new-zealand": ["Kiwi"], "united-states": ["American"], thailand: ["Thai"],
  "saudi-arabia": ["Saudi"], "united-arab-emirates": ["Emirati"], iceland: ["Icelander"], norway: ["Norwegian"],
  czechia: ["Czech"], "south-korea": ["Korean"], "north-korea": ["Korean"], "south-africa": ["South African"],
  madagascar: ["Malagasy"], bangladesh: ["Bangla", "Bengali"], uzbekistan: ["Uzbek"], kazakhstan: ["Kazakh"],
  afghanistan: ["Afghan"], pakistan: ["Pakistani"], peru: ["Peruvian"], iran: ["Iranian"], iraq: ["Iraqi"]
};
var placeById = {};
places.byType.country.forEach(function (c) { placeById[c.id] = c; });
Object.keys(clues).forEach(function (id) {
  var list = clues[id], at = "clues " + id, c = placeById[id];
  if (!c) { errors.push(at + ": no country round has this id"); return; }
  if (!Array.isArray(list) || list.length !== 3) { errors.push(at + ": needs three clues"); return; }
  var banned = [c.name].concat(c.alt || [], DEMONYMS[id] || []);
  // A one-word name also bans words that start like it (Mexico, Mexican).
  if (!/\s/.test(c.name) && c.name.length >= 5) banned.push(c.name.slice(0, c.name.length - 1));
  list.forEach(function (text, k) {
    var where = at + " clue " + (k + 1);
    if (typeof text !== "string" || !/^[A-Z0-9"]/.test(text) || !/[.!?"]$/.test(text)) errors.push(where + ": not a sentence");
    if (text.length > 120) errors.push(where + ": longer than 120 characters");
    banned.forEach(function (b) {
      // At the start of a word: "Ital" is banned, "capital" isn't.
      var re = new RegExp("(^|[^\\p{L}])" + b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "iu");
      if (re.test(text)) errors.push(where + ": gives away the answer (" + b + ")");
    });
    CONTESTED.forEach(function (re) { if (re.test(text)) errors.push(where + ": uses a contested name (" + re.source + ")"); });
  });
  if (list[0] === list[1] || list[1] === list[2]) errors.push(at + ": repeated clue");
});
console.log("  clues " + Object.keys(clues).length + " countries");

// Each mode: how many places it can ask, by kind and difficulty.
var M = require(path.join(__dirname, "../games/bearings/bearings-modes.js"));
var modes = M.buildModes({ places: places, geo: geo, flags: flags, clues: clues }, world);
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
