#!/usr/bin/env node
/*
 * Checks every game's accent color in js/games.js:
 *   1. Dark text (--on-accent, #17112E) on the accent passes WCAG AA (4.5:1).
 *   2. No two accents are too alike (CIEDE2000 difference of at least
 *      MIN_DIFF), so each game keeps its own color.
 *
 *   node scripts/check-accents.js            check the registry
 *   node scripts/check-accents.js "#AABBCC"  also try a new color against it
 *
 * Exits with code 1 if anything fails.
 */
"use strict";

var REG = require("../js/games.js");

var ON_ACCENT = "#17112E";
var MIN_CONTRAST = 4.5;
var MIN_DIFF = 10;
// Pairs from before this check existed. They're told apart by their icons
// and names; recoloring them would change games players already know.
var KNOWN_CLOSE = ["Huddle/Ringside"];

function rgb(hex) {
  var n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channel(c) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
  var c = rgb(hex).map(channel);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function contrast(a, b) {
  var la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function lab(hex) {
  var c = rgb(hex).map(channel);
  var x = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047;
  var y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  var z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
  var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

// CIEDE2000 color difference.
function deltaE(hex1, hex2) {
  var p1 = lab(hex1), p2 = lab(hex2);
  var L1 = p1[0], a1 = p1[1], b1 = p1[2], L2 = p2[0], a2 = p2[1], b2 = p2[2];
  var rad = Math.PI / 180;
  var C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
  var Cb = (C1 + C2) / 2;
  var G = 0.5 * (1 - Math.sqrt(Math.pow(Cb, 7) / (Math.pow(Cb, 7) + Math.pow(25, 7))));
  var a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  var C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  var h = function (b, ap) { if (!b && !ap) return 0; var v = Math.atan2(b, ap) / rad; return v < 0 ? v + 360 : v; };
  var h1p = h(b1, a1p), h2p = h(b2, a2p);
  var dLp = L2 - L1, dCp = C2p - C1p;
  var dhp = 0;
  if (C1p * C2p) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  var dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);
  var Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  var hbp = h1p + h2p;
  if (C1p * C2p) {
    if (Math.abs(h1p - h2p) > 180) hbp += h1p + h2p < 360 ? 360 : -360;
    hbp /= 2;
  }
  var T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.2 * Math.cos((4 * hbp - 63) * rad);
  var dTheta = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
  var RC = 2 * Math.sqrt(Math.pow(Cbp, 7) / (Math.pow(Cbp, 7) + Math.pow(25, 7)));
  var SL = 1 + (0.015 * Math.pow(Lbp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
  var SC = 1 + 0.045 * Cbp, SH = 1 + 0.015 * Cbp * T;
  var RT = -Math.sin(2 * dTheta * rad) * RC;
  return Math.sqrt(Math.pow(dLp / SL, 2) + Math.pow(dCp / SC, 2) + Math.pow(dHp / SH, 2) + RT * (dCp / SC) * (dHp / SH));
}

if (require.main !== module) {
  module.exports = { deltaE: deltaE, contrast: contrast, MIN_DIFF: MIN_DIFF, MIN_CONTRAST: MIN_CONTRAST, ON_ACCENT: ON_ACCENT };
  return;
}

var list = REG.games.map(function (g) { return { name: g.name, accent: g.accent }; });
process.argv.slice(2).forEach(function (hex, i) { list.push({ name: "candidate " + (i + 1), accent: hex.toUpperCase() }); });

var problems = [];
list.forEach(function (g) {
  if (!/^#[0-9A-F]{6}$/i.test(g.accent)) { problems.push(g.name + ": " + g.accent + " is not a #RRGGBB color"); return; }
  var c = contrast(g.accent, ON_ACCENT);
  if (c < MIN_CONTRAST) problems.push(g.name + ": dark text contrast " + c.toFixed(2) + " is below " + MIN_CONTRAST);
});
var closest = [];
for (var i = 0; i < list.length; i++) {
  for (var j = i + 1; j < list.length; j++) {
    var d = deltaE(list[i].accent, list[j].accent);
    closest.push([d, list[i].name, list[j].name]);
    var known = KNOWN_CLOSE.indexOf(list[i].name + "/" + list[j].name) !== -1 || KNOWN_CLOSE.indexOf(list[j].name + "/" + list[i].name) !== -1;
    if (d < MIN_DIFF && !known) problems.push(list[i].name + " and " + list[j].name + " are too alike (difference " + d.toFixed(1) + ", need " + MIN_DIFF + ")");
  }
}
closest.sort(function (a, b) { return a[0] - b[0]; });

console.log(list.length + " accents checked. Closest pairs:");
closest.slice(0, 5).forEach(function (c) { console.log("  " + c[1] + " / " + c[2] + ": " + c[0].toFixed(1)); });
if (problems.length) {
  console.log("\nProblems:\n  " + problems.join("\n  "));
  process.exit(1);
}
console.log("All accents pass.");
