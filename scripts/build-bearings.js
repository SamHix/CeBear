#!/usr/bin/env node
/*
 * Builds the files Bearings loads, from Natural Earth (public domain) and
 * d3-geo (ISC). Nothing is fetched while the game runs: this script runs once
 * and its output is committed.
 *
 *   node scripts/build-bearings.js
 *
 * Writes:
 *   js/vendor/d3-geo.js            d3-array + d3-geo, minified, with notices
 *   games/bearings/borders.js      country shapes and contested zones
 *
 * Source files are downloaded with curl into .cache/ the first time (that
 * folder is not committed). Pass --offline to fail instead of downloading.
 *
 * How the borders are made small without gaps between countries:
 *   1. Every point is snapped to a 0.001° grid (about 110 m).
 *   2. Rings are cut into arcs wherever two shapes meet or part ("junctions"),
 *      and arcs two countries share are stored once. This is the same idea
 *      as TopoJSON, written out here.
 *   3. Each arc is simplified on its own (Douglas-Peucker, ends fixed), at two
 *      levels: fine for zoomed-in drawing and all scoring, coarse for the
 *      whole-globe view and while dragging. Shared borders stay shared.
 */
"use strict";

var fs = require("fs");
var path = require("path");
var childProcess = require("child_process");

var ROOT = path.join(__dirname, "..");
var CACHE = path.join(ROOT, ".cache");
var NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/";
var SOURCES = {
  countries: "ne_50m_admin_0_countries.geojson",
  zones: "ne_50m_admin_0_breakaway_disputed_areas.geojson"
};

var Q = 1000; // grid steps per degree
var FINE_TOL = 0.02; // degrees, Douglas-Peucker tolerance (~1.3 km)
var COARSE_TOL = 0.15; // degrees (~13 km)

/*
 * Contested zones. A pin inside one counts as inside every country listed
 * for it, so no claim is favored in scoring. The zone shapes come from
 * Natural Earth; the claimant lists are ours, from Natural Earth's notes.
 * Codes are Natural Earth ADM0_A3 codes.
 */
var ZONE_CLAIMANTS = {
  "Arunachal Pradesh": ["IND", "CHN"],
  "Tirpani Valleys": ["IND", "CHN"],
  "Bara Hotii Valleys": ["IND", "CHN"],
  "Demchok": ["IND", "CHN"],
  "Samdu Valleys": ["IND", "CHN"],
  "Jammu and Kashmir": ["IND", "PAK"],
  "Shaksam Valley": ["CHN", "IND", "PAK"],
  "Aksai Chin": ["CHN", "IND"],
  "Gilgit-Baltistan": ["PAK", "IND"],
  "Siachen Glacier": ["IND", "PAK"],
  "Junagadh and Manavadar": ["IND", "PAK"],
  "Abyei": ["SDN", "SDS"],
  "Ilemi Triangle": ["KEN", "SDS"],
  "Lawa Headwaters": ["FRA", "SUR"],
  "Courantyne Headwaters": ["GUY", "SUR"],
  "Golan Heights": ["ISR", "SYR"],
  "W. Sahara": ["MAR", "SAH"],
  "N. Cyprus": ["CYN", "CYP"],
  "Kuril Is.": ["RUS", "JPN"],
  "Somaliland": ["SOL", "SOM"],
  "Abkhazia": ["GEO"],
  "South Ossetia": ["GEO"],
  "Transnistria": ["MDA"],
  "Artsakh": ["AZE"],
  "Crimea": ["RUS", "UKR"],
  "Donetsk People's Republic": ["UKR", "RUS"],
  "Luhansk People's Republic": ["UKR", "RUS"]
};

// ---------- Downloads ----------

function source(name) {
  var file = path.join(CACHE, SOURCES[name]);
  if (!fs.existsSync(file)) {
    if (process.argv.indexOf("--offline") !== -1) throw new Error("Missing " + file);
    fs.mkdirSync(CACHE, { recursive: true });
    console.log("Downloading " + SOURCES[name]);
    childProcess.execFileSync("curl", ["-sSfL", "--max-time", "120", "-o", file, NE + SOURCES[name]]);
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

// ---------- d3 bundle ----------

function buildVendor() {
  var nm = path.join(ROOT, "node_modules");
  var array = fs.readFileSync(path.join(nm, "d3-array/dist/d3-array.min.js"), "utf8").trim();
  var geo = fs.readFileSync(path.join(nm, "d3-geo/dist/d3-geo.min.js"), "utf8").trim();
  var vArray = require(path.join(nm, "d3-array/package.json")).version;
  var vGeo = require(path.join(nm, "d3-geo/package.json")).version;
  var head = [
    "/*",
    " * d3-array " + vArray + " and d3-geo " + vGeo + ", unchanged minified builds, bundled",
    " * so Bearings loads nothing from other sites. Built by",
    " * scripts/build-bearings.js. License texts: js/vendor/LICENSE-d3.txt",
    " *",
    " * d3-array and d3-geo: Copyright 2010-2024 Mike Bostock. ISC license.",
    " * Parts of d3-geo come from GeographicLib: Copyright 2008-2012 Charles",
    " * Karney. MIT license.",
    " */"
  ].join("\n");
  fs.mkdirSync(path.join(ROOT, "js/vendor"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "js/vendor/d3-geo.js"), head + "\n" + array + "\n" + geo + "\n");
  var lic = "d3-array " + vArray + "\n" + "=".repeat(20) + "\n\n" + fs.readFileSync(path.join(nm, "d3-array/LICENSE"), "utf8").trim() +
    "\n\n\nd3-geo " + vGeo + "\n" + "=".repeat(20) + "\n\n" + fs.readFileSync(path.join(nm, "d3-geo/LICENSE"), "utf8").trim() + "\n";
  fs.writeFileSync(path.join(ROOT, "js/vendor/LICENSE-d3.txt"), lic);
}

// ---------- Topology ----------

function snap(c) {
  return [Math.round(c[0] * Q), Math.round(c[1] * Q)];
}

function key(p) {
  return p[0] + "," + p[1];
}

// A ring as snapped points, closed (last equals first), no repeats.
function cleanRing(coords) {
  var out = [];
  coords.forEach(function (c) {
    var p = snap(c);
    var last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  });
  var first = out[0], end = out[out.length - 1];
  if (first[0] !== end[0] || first[1] !== end[1]) out.push([first[0], first[1]]);
  return out.length >= 4 ? out : null;
}

function polygonsOf(geometry) {
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  return [];
}

function buildTopology(features) {
  // Rings, with where they belong.
  var rings = [];
  features.forEach(function (f, fi) {
    f.polys = [];
    polygonsOf(f.geometry).forEach(function (poly) {
      var refs = [];
      poly.forEach(function (coords) {
        var r = cleanRing(coords);
        if (!r) return;
        refs.push(rings.length);
        rings.push(r);
      });
      if (refs.length) f.polys.push(refs);
    });
  });

  // Junctions: points that rings pass through with different neighbors.
  var seen = new Map();
  var junction = new Set();
  rings.forEach(function (r) {
    var n = r.length - 1; // last repeats first
    var local = new Set();
    for (var i = 0; i < n; i++) {
      var k = key(r[i]);
      var prev = key(r[(i - 1 + n) % n]), next = key(r[(i + 1) % n]);
      if (local.has(k)) { junction.add(k); continue; }
      local.add(k);
      var s = seen.get(k);
      if (!s) seen.set(k, [prev, next]);
      else if (!((s[0] === prev && s[1] === next) || (s[0] === next && s[1] === prev))) junction.add(k);
    }
  });

  var arcs = [];
  var arcIndex = new Map();

  function store(points) {
    var fwd = points.map(key).join(";");
    if (arcIndex.has(fwd)) return arcIndex.get(fwd);
    var rev = points.slice().reverse().map(key).join(";");
    if (arcIndex.has(rev)) return ~arcIndex.get(rev);
    arcIndex.set(fwd, arcs.length);
    arcs.push(points);
    return arcs.length - 1;
  }

  // A closed ring with no junctions: start it at its smallest point so the
  // same ring from two countries (an enclave and its hole) matches.
  function canonicalClosed(r) {
    var n = r.length - 1;
    var best = 0;
    for (var i = 1; i < n; i++) {
      if (r[i][0] < r[best][0] || (r[i][0] === r[best][0] && r[i][1] < r[best][1])) best = i;
    }
    var out = [];
    for (var j = 0; j <= n; j++) out.push(r[(best + j) % n]);
    return out;
  }

  var ringArcs = rings.map(function (r) {
    var n = r.length - 1;
    var cuts = [];
    for (var i = 0; i < n; i++) if (junction.has(key(r[i]))) cuts.push(i);
    if (!cuts.length) return [store(canonicalClosed(r))];
    var refs = [];
    for (var c = 0; c < cuts.length; c++) {
      var a = cuts[c], b = c + 1 < cuts.length ? cuts[c + 1] : cuts[0] + n;
      var pts = [];
      for (var k = a; k <= b; k++) pts.push(r[k % n]);
      refs.push(store(pts));
    }
    return refs;
  });

  return { arcs: arcs, ringArcs: ringArcs };
}

// ---------- Simplification ----------

// Douglas-Peucker on one arc, measuring in degrees with longitude shrunk by
// the cosine of latitude so high-latitude shapes aren't over-simplified.
function simplify(points, tol) {
  if (points.length <= 2) return points.slice();
  var closed = points[0][0] === points[points.length - 1][0] && points[0][1] === points[points.length - 1][1];
  var keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  var t = tol * Q;

  function xy(p) {
    return [p[0] * Math.cos(p[1] / Q * Math.PI / 180), p[1]];
  }
  var P = points.map(xy);

  function segDist(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var len = dx * dx + dy * dy;
    var u = len ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len : 0;
    u = Math.max(0, Math.min(1, u));
    var x = a[0] + u * dx - p[0], y = a[1] + u * dy - p[1];
    return Math.sqrt(x * x + y * y);
  }

  function dp(lo, hi) {
    var best = -1, far = 0;
    for (var i = lo + 1; i < hi; i++) {
      var d = segDist(P[i], P[lo], P[hi]);
      if (d > far) { far = d; best = i; }
    }
    if (best !== -1 && far > t) {
      keep[best] = 1;
      dp(lo, best);
      dp(best, hi);
    }
  }

  if (closed) {
    // A loop: split at the point farthest from the start, then also keep
    // the point farthest from that chord, so a loop never collapses.
    var far = 1, fd = -1;
    for (var i = 1; i < points.length - 1; i++) {
      var dx = P[i][0] - P[0][0], dy = P[i][1] - P[0][1];
      if (dx * dx + dy * dy > fd) { fd = dx * dx + dy * dy; far = i; }
    }
    keep[far] = 1;
    var side = -1, sd = -1;
    for (var j = 1; j < points.length - 1; j++) {
      if (j === far) continue;
      var d2 = segDist(P[j], P[0], P[far]);
      if (d2 > sd) { sd = d2; side = j; }
    }
    if (side !== -1) keep[side] = 1;
    var marks = [];
    for (var m = 0; m < points.length; m++) if (keep[m]) marks.push(m);
    for (var s = 0; s + 1 < marks.length; s++) dp(marks[s], marks[s + 1]);
  } else {
    dp(0, points.length - 1);
  }
  return points.filter(function (_, i) { return keep[i]; });
}

/*
 * Each arc is stored as text: the first point, then the step to each next
 * point, in grid units. Every number is zig-zagged (0, -1, 1, -2 ... become
 * 0, 1, 2, 3 ...) and written 5 bits at a time, low bits first, one
 * character per 5 bits from ALPHABET; characters from the second half of
 * the alphabet mean "more bits follow". bearings-core.js decodes it.
 */
var ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function encodeNumber(n) {
  var z = n < 0 ? -2 * n - 1 : 2 * n;
  var out = "";
  do {
    var chunk = z & 31;
    z = Math.floor(z / 32);
    out += ALPHABET[chunk + (z > 0 ? 32 : 0)];
  } while (z > 0);
  return out;
}

function encode(points) {
  var out = "";
  var px = 0, py = 0;
  points.forEach(function (p) {
    out += encodeNumber(p[0] - px) + encodeNumber(p[1] - py);
    px = p[0];
    py = p[1];
  });
  return out;
}

function main() {
  buildVendor();
  var d3 = require(path.join(ROOT, "node_modules/d3-geo"));

  var countries = source("countries").features;
  var zoneSrc = source("zones").features;

  countries.sort(function (a, b) { return a.properties.ADM0_A3 < b.properties.ADM0_A3 ? -1 : 1; });
  var topo = buildTopology(countries);

  var fine = topo.arcs.map(function (a) { return simplify(a, FINE_TOL); });
  var coarse = topo.arcs.map(function (a) { return simplify(a, COARSE_TOL); });

  var R = 6371.0088;
  var features = countries.map(function (f) {
    var p = f.properties;
    var area = d3.geoArea(f) * R * R;
    var c = d3.geoCentroid(f);
    var bounds = d3.geoBounds(f);
    // Bounding cap: the smallest circle around the centroid holding the shape.
    var reach = 0;
    polygonsOf(f.geometry).forEach(function (poly) {
      poly[0].forEach(function (pt) {
        var d = d3.geoDistance(c, pt);
        if (d > reach) reach = d;
      });
    });
    var polys = f.polys.map(function (poly) {
      return poly.map(function (ri) { return topo.ringArcs[ri]; });
    });
    var polyAreas = polygonsOf(f.geometry).map(function (poly) {
      return Math.round(d3.geoArea({ type: "Polygon", coordinates: poly }) * R * R);
    });
    return {
      id: p.ADM0_A3,
      ne: p.NAME,
      type: p.TYPE,
      area: Math.round(area),
      label: [Math.round(p.LABEL_X * 100) / 100, Math.round(p.LABEL_Y * 100) / 100],
      cap: [Math.round(c[0] * 100) / 100, Math.round(c[1] * 100) / 100, Math.round((reach * 180 / Math.PI + 0.5) * 100) / 100],
      wrap: bounds[0][0] > bounds[1][0] ? 1 : 0,
      polys: polys,
      polyAreas: polyAreas
    };
  });

  var zones = zoneSrc.map(function (f) {
    var name = f.properties.BRK_NAME;
    var claimants = ZONE_CLAIMANTS[name];
    if (!claimants) return null;
    var rings = [];
    polygonsOf(f.geometry).forEach(function (poly) {
      var r = cleanRing(poly[0]);
      if (r) rings.push(encode(simplify(r, FINE_TOL)));
    });
    return { name: name, claimants: claimants, rings: rings };
  }).filter(Boolean);

  var unused = Object.keys(ZONE_CLAIMANTS).filter(function (n) {
    return !zones.some(function (z) { return z.name === n; });
  });
  if (unused.length) throw new Error("Zones not found in Natural Earth: " + unused.join(", "));

  var data = {
    source: "Natural Earth 1:50m Admin 0 countries and breakaway/disputed areas (public domain)",
    q: Q,
    arcs: fine.map(encode),
    arcsLo: coarse.map(encode),
    features: features,
    zones: zones
  };

  var body = JSON.stringify(data);
  var out = [
    "/*",
    " * Bearings: country shapes for the globe and for scoring.",
    " * Made from Natural Earth 1:50m data (public domain, naturalearthdata.com)",
    " * by scripts/build-bearings.js. Don't edit by hand: rerun the script.",
    " *",
    " * Borders show approximate lines of current control as Natural Earth",
    " * draws them and imply no position on any dispute. Contested zones count",
    " * for every country that claims them.",
    " */",
    "(function (root) {",
    "  \"use strict\";",
    "  var data = " + body + ";",
    "  if (typeof module === \"object\" && module.exports) module.exports = data;",
    "  else root.CB_BEARINGS_BORDERS = data;",
    "})(typeof self !== \"undefined\" ? self : this);",
    ""
  ].join("\n");
  var file = path.join(ROOT, "games/bearings/borders.js");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, out);

  var count = function (list) { return list.reduce(function (s, a) { return s + a.length; }, 0); };
  console.log("Countries and areas   " + features.length);
  console.log("Contested zones       " + zones.length);
  console.log("Arcs                  " + topo.arcs.length);
  console.log("Points  source " + count(topo.arcs) + ", fine " + count(fine) + ", coarse " + count(coarse));
  console.log("borders.js            " + (out.length / 1024).toFixed(0) + " KB");
  console.log("d3-geo.js             " + (fs.statSync(path.join(ROOT, "js/vendor/d3-geo.js")).size / 1024).toFixed(0) + " KB");
}

// Other build scripts reuse the download, simplification, and encoding.
if (require.main === module) main();
else module.exports = { CACHE: CACHE, NE: NE, Q: Q, simplify: simplify, encode: encode, ALPHABET: ALPHABET };
