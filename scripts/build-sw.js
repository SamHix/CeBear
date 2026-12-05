#!/usr/bin/env node
/*
 * Fills in sw.js's precache list and version.
 *
 * The list is every file the pages use: each HTML page, and everything
 * its src and href attributes point to (scripts, stylesheets, icons, the
 * manifest), plus anything a stylesheet's url() points to that isn't
 * inline data. VERSION is a hash of all those files and of sw.js itself,
 * so a change to any of them gives the cache a new name, and players get
 * the "Update available" prompt.
 *
 * Run it after changing any file the site serves:
 *
 *   node scripts/build-sw.js           write sw.js
 *   node scripts/build-sw.js --check   exit 1 if sw.js is out of date
 *
 * tests/pwa.test.js runs the check, so `npm test` fails until it's run.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const SW = path.join(ROOT, "sw.js");
const START = "// <generated>";
const END = "// </generated>";

function pages() {
  const list = ["index.html", "about.html", "credits.html", "404.html"];
  for (const dir of fs.readdirSync(path.join(ROOT, "games")).sort()) {
    const f = "games/" + dir + "/index.html";
    if (fs.existsSync(path.join(ROOT, f))) list.push(f);
  }
  return list;
}

// Site-relative paths of every file the pages use, sorted.
function files() {
  const found = new Set();
  const add = (from, ref) => {
    if (!ref || /^(?:[a-z]+:|\/\/|#|\/)/i.test(ref)) return; // other sites, data:, anchors, absolute paths
    const clean = ref.split("#")[0].split("?")[0];
    if (!clean) return;
    let rel = path.posix.normalize(path.posix.join(path.posix.dirname(from), clean));
    if (rel.endsWith("/")) rel += "index.html";
    if (rel.startsWith("..")) return;
    if (!fs.existsSync(path.join(ROOT, rel))) throw new Error(from + " points to a missing file: " + ref);
    found.add(rel);
  };
  for (const page of pages()) {
    found.add(page);
    const html = fs.readFileSync(path.join(ROOT, page), "utf8");
    for (const m of html.matchAll(/\s(?:src|href)="([^"]+)"/g)) add(page, m[1]);
  }
  for (const f of [...found]) {
    if (!f.endsWith(".css")) continue;
    const css = fs.readFileSync(path.join(ROOT, f), "utf8");
    for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) add(f, m[1]);
  }
  // The manifest's icons.
  if (found.has("manifest.webmanifest")) {
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
    for (const icon of m.icons || []) add("manifest.webmanifest", icon.src);
  }
  return [...found].sort();
}

function generated(list, version) {
  return [
    START,
    `var VERSION = "${version}";`,
    "var PRECACHE = [",
    list.map((f) => `  "${f}"`).join(",\n"),
    "];",
    END
  ].join("\n");
}

function build() {
  const list = files();
  const sw = fs.readFileSync(SW, "utf8");
  const at = sw.indexOf(START), end = sw.indexOf(END);
  if (at === -1 || end === -1) throw new Error("sw.js: generated markers not found");
  const hash = crypto.createHash("sha256");
  // sw.js without its generated block, then every file, in order.
  hash.update(sw.slice(0, at) + sw.slice(end + END.length));
  for (const f of list) {
    hash.update("\0" + f + "\0");
    hash.update(fs.readFileSync(path.join(ROOT, f)));
  }
  const version = hash.digest("hex").slice(0, 12);
  const next = sw.slice(0, at) + generated(list, version) + sw.slice(end + END.length);
  return { sw, next, list, version };
}

module.exports = { build, files };

if (require.main === module) {
  const { sw, next, list, version } = build();
  const bytes = list.reduce((sum, f) => sum + fs.statSync(path.join(ROOT, f)).size, 0);
  if (process.argv.includes("--check")) {
    if (next !== sw) {
      console.log("sw.js is out of date: run npm run sw");
      process.exit(1);
    }
    console.log(`sw.js is up to date: version ${version}, ${list.length} files.`);
  } else {
    fs.writeFileSync(SW, next);
    console.log(`sw.js: version ${version}, ${list.length} files, ${Math.round(bytes / 1024)} KB to save for offline play.`);
  }
}
