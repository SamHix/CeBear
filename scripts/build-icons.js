#!/usr/bin/env node
/*
 * Makes the app icons from one source: the bear logo in
 * assets/favicon.svg (drawn for this site). The logo's dark tile is
 * taken off and the bear is placed on a new background for each icon:
 *
 *   apple-touch-icon.png    180  square, opaque, no rounded corners (iOS
 *                                rounds them itself)
 *   icon-192.png            192  rounded tile, like the favicon
 *   icon-512.png            512  rounded tile, like the favicon
 *   icon-maskable-512.png   512  full-bleed and opaque, with the bear
 *                                inside the central safe zone (a circle 80%
 *                                of the width) so any mask shape keeps it
 *
 * Rendering uses the Chromium that comes with Playwright, already used by
 * the repo's browser checks (no package is added). Each file is then read
 * back with scripts/png.js and checked: size, opacity, square corners,
 * and the maskable safe zone. tests/pwa.test.js runs the same checks.
 *
 *   node scripts/build-icons.js           make and check the icons
 *   node scripts/build-icons.js --check   only check the files there
 */
"use strict";

const fs = require("fs");
const path = require("path");
const png = require("./png.js");

const ROOT = path.join(__dirname, "..");
const SOURCE = path.join(ROOT, "assets", "favicon.svg");
const OUT = path.join(ROOT, "assets", "icons");
const BG = "#14102A";

// scale: the bear's size against the 40-unit logo; tile: background shape.
const ICONS = [
  { file: "apple-touch-icon.png", size: 180, tile: "square", scale: 0.9, opaque: true },
  { file: "icon-192.png", size: 192, tile: "rounded", scale: 0.9, opaque: false },
  { file: "icon-512.png", size: 512, tile: "rounded", scale: 0.9, opaque: false },
  { file: "icon-maskable-512.png", size: 512, tile: "square", scale: 0.74, opaque: true, maskable: true }
];

// The bear: everything in the logo after its background tile.
function bearMarkup() {
  const svg = fs.readFileSync(SOURCE, "utf8");
  const m = /<svg[^>]*viewBox="0 0 40 40"[^>]*>\s*<rect width="40" height="40"[^>]*\/>([\s\S]*)<\/svg>\s*$/.exec(svg);
  if (!m) throw new Error("assets/favicon.svg: expected a 40x40 logo starting with its background tile");
  return m[1];
}

function iconSvg(spec, bear) {
  const bg = spec.tile === "rounded" ?
    `<rect width="40" height="40" rx="10" fill="${BG}"/>` :
    `<rect width="40" height="40" fill="${BG}"/>`;
  // The bear's middle is at (20, 20.2); scale it about that point.
  const t = `translate(20 20.2) scale(${spec.scale}) translate(-20 -20.2)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="${spec.size}" height="${spec.size}">${bg}<g transform="${t}">${bear}</g></svg>`;
}

function hex(c) {
  return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
}

// Problems with one icon file, as a list of sentences (empty if fine).
function checkIcon(spec) {
  const file = path.join(OUT, spec.file);
  if (!fs.existsSync(file)) return ["missing"];
  const img = png.decode(fs.readFileSync(file));
  const problems = [];
  if (img.width !== spec.size || img.height !== spec.size) problems.push(`is ${img.width}x${img.height}, not ${spec.size}x${spec.size}`);
  const px = img.pixels, n = img.width;
  const at = (x, y) => Array.from(px.subarray((y * n + x) * 4, (y * n + x) * 4 + 4));
  if (spec.opaque) {
    if (img.channels !== 3) problems.push("has an alpha channel");
    for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) { problems.push("has transparent pixels"); break; }
    const bg = hex(BG);
    for (const [x, y] of [[0, 0], [n - 1, 0], [0, n - 1], [n - 1, n - 1]]) {
      const c = at(x, y);
      if (c[0] !== bg[0] || c[1] !== bg[1] || c[2] !== bg[2]) { problems.push("corner is not the background (rounded?)"); break; }
    }
  } else {
    if (at(0, 0)[3] !== 0) problems.push("corner should be transparent (rounded tile)");
    if (at(n >> 1, n >> 1)[3] !== 255) problems.push("middle should be opaque");
  }
  if (spec.maskable) {
    // Outside the safe zone (a circle with radius 40% of the width) only
    // the background may show.
    const bg = hex(BG), r = 0.4 * n, mid = n / 2;
    let outside = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - mid, dy = y + 0.5 - mid;
      if (dx * dx + dy * dy <= r * r) continue;
      const c = at(x, y);
      if (Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]) > 6) outside++;
    }
    if (outside) problems.push(outside + " drawn pixels outside the maskable safe zone");
  }
  return problems;
}

function checkAll() {
  let bad = 0;
  for (const spec of ICONS) {
    const problems = checkIcon(spec);
    const label = `${spec.file} (${spec.size}x${spec.size}${spec.opaque ? ", opaque" : ""}${spec.maskable ? ", maskable" : ""})`;
    if (problems.length) {
      bad++;
      console.log("FAIL " + label + ": " + problems.join("; "));
    } else console.log("ok   " + label);
  }
  return bad === 0;
}

async function build() {
  const { chromium } = require("playwright");
  const bear = bearMarkup();
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const spec of ICONS) {
      const page = await browser.newPage({ viewport: { width: spec.size, height: spec.size }, deviceScaleFactor: 1 });
      await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${iconSvg(spec, bear)}</body></html>`);
      const shot = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: spec.size, height: spec.size } });
      await page.close();
      const img = png.decode(shot);
      fs.writeFileSync(path.join(OUT, spec.file), png.encode(img.width, img.height, img.pixels, !spec.opaque));
    }
  } finally {
    await browser.close();
  }
}

module.exports = { ICONS, checkIcon };

if (require.main === module) {
  (async () => {
    if (!process.argv.includes("--check")) await build();
    if (!checkAll()) process.exit(1);
    console.log("Every icon checks out.");
  })().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
