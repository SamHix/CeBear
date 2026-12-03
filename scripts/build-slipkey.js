#!/usr/bin/env node
/*
 * Builds games/slipkey/levels.js: the Slipkey levels used for the daily
 * game, made by the same generator practice uses (games/slipkey/
 * slipkey-core.js), from a fixed seed so a rebuild gives the same file.
 *
 *   node scripts/build-slipkey.js
 *
 * Each band's pars are spread across its range: level n of a band aims
 * for the nth par in turn. scripts/validate-slipkey.js solves every level
 * again and checks its par.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const S = require("../games/slipkey/slipkey-core.js");

const OUT = path.join(__dirname, "..", "games", "slipkey", "levels.js");
const PER_BAND = 25;

const levels = [];
let n = 1;
for (const band of S.BANDS) {
  const spec = S.SPECS[band];
  const seen = new Set();
  const made = [];
  for (let i = 0; made.length < PER_BAND && i < PER_BAND * 20; i++) {
    const target = spec.min + (made.length % (spec.max - spec.min + 1));
    const g = S.generate(band, S.mulberry32(S.hash("slipkey-build:" + band + ":" + i)), 80, target);
    const key = g.rows.join("/");
    if (g.par !== target || seen.has(key)) continue;
    seen.add(key);
    made.push(g);
  }
  made.sort((a, b) => a.par - b.par);
  made.forEach((g) => levels.push({ id: "sk-" + String(n++).padStart(3, "0"), band, par: g.par, rows: g.rows }));
  console.log(band + ": " + made.length + " levels, par " + made[0].par + "–" + made[made.length - 1].par);
}

const body = levels.map((l) => "    l(" + JSON.stringify(l.id) + ", " + JSON.stringify(l.band) + ", " + l.par + ", [\n" +
  l.rows.map((r) => "      " + JSON.stringify(r)).join(",\n") + "\n    ])").join(",\n");

const file = `/*
 * Slipkey levels for the daily game, made by scripts/build-slipkey.js for
 * cebear. Each is l(id, band, par, rows): par is the fewest slides that
 * clear it, and rows draw the room, outer wall included.
 *   "#" wall   "." floor   "S" start   "1" "2" "3" keys, picked up in order
 *   "E" the door, in the outer wall
 * Run \`npm run validate:slipkey\` after any change: it solves every level
 * again and checks its par.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.CB_SLIPKEY = data;
})(this, function () {
  "use strict";

  function l(id, band, par, rows) {
    return { id: id, band: band, par: par, rows: rows };
  }

  var levels = [
${body}
  ];

  return { levels: levels };
});
`;
fs.writeFileSync(OUT, file);
console.log("Wrote " + levels.length + " levels to " + path.relative(process.cwd(), OUT));
