#!/usr/bin/env node
/*
 * Builds games/scurry/levels.js: the Scurry mazes used for the daily game,
 * made by the same generator practice uses (games/scurry/scurry-core.js),
 * from a fixed seed so a rebuild gives the same file.
 *
 *   node scripts/build-scurry.js
 *
 * For each band it makes a pool of mazes, then picks them so the pars
 * spread across the band's range. scripts/validate-scurry.js solves every
 * maze again and checks its par.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const S = require("../games/scurry/scurry-core.js");

const OUT = path.join(__dirname, "..", "games", "scurry", "levels.js");
const PER_BAND = 25;
const POOL = 300;

const levels = [];
let n = 1;
for (const band of S.BANDS) {
  const seen = new Set();
  const byPar = new Map();
  for (let i = 0; i < POOL; i++) {
    const g = S.generate(band, S.mulberry32(S.hash("scurry-build:" + band + ":" + i)));
    const key = g.rows.join("/");
    if (seen.has(key)) continue;
    seen.add(key);
    if (!byPar.has(g.par)) byPar.set(g.par, []);
    byPar.get(g.par).push(g);
  }
  // Take one maze per par in turn, lowest first, until the band is full.
  const pars = [...byPar.keys()].sort((a, b) => a - b);
  const made = [];
  for (let round = 0; made.length < PER_BAND; round++) {
    let took = false;
    for (const par of pars) {
      const list = byPar.get(par);
      if (round < list.length && made.length < PER_BAND) {
        made.push(list[round]);
        took = true;
      }
    }
    if (!took) break;
  }
  made.sort((a, b) => a.par - b.par);
  made.forEach((g) => levels.push({ id: "sc-" + String(n++).padStart(3, "0"), band, par: g.par, rows: g.rows }));
  console.log(band + ": " + made.length + " mazes, par " + made[0].par + "–" + made[made.length - 1].par);
}

const body = levels.map((l) => "    m(" + JSON.stringify(l.id) + ", " + JSON.stringify(l.band) + ", " + l.par + ", [\n" +
  l.rows.map((r) => "      " + JSON.stringify(r)).join(",\n") + "\n    ])").join(",\n");

const file = `/*
 * Scurry mazes for the daily game, made by scripts/build-scurry.js for
 * cebear. Each is m(id, band, par, rows): par is the fewest steps that
 * pick up every coin without being caught, and rows draw the maze, outer
 * wall included.
 *   "#" wall   "." floor   "P" you   "C" the chaser   "o" a coin
 * Run \`npm run validate:scurry\` after any change: it solves every maze
 * again and checks its par.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.CB_SCURRY = data;
})(this, function () {
  "use strict";

  function m(id, band, par, rows) {
    return { id: id, band: band, par: par, rows: rows };
  }

  var levels = [
${body}
  ];

  return { levels: levels };
});
`;
fs.writeFileSync(OUT, file);
console.log("Wrote " + levels.length + " mazes to " + path.relative(process.cwd(), OUT));
