/*
 * The installable-app pieces: the manifest, the tags in every page's head,
 * and the icons. (The service worker's checks are at the end.)
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const png = require("../scripts/png.js");
const icons = require("../scripts/build-icons.js");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

function pages() {
  const list = ["index.html", "about.html", "credits.html", "404.html"];
  for (const dir of fs.readdirSync(path.join(ROOT, "games")).sort()) {
    if (fs.existsSync(path.join(ROOT, "games", dir, "index.html"))) list.push("games/" + dir + "/index.html");
  }
  return list;
}

test("manifest: valid JSON with every field an install needs", () => {
  const m = JSON.parse(read("manifest.webmanifest"));
  for (const k of ["id", "name", "short_name", "start_url", "scope", "display", "background_color", "theme_color", "icons"]) {
    assert.ok(m[k], "manifest has " + k);
  }
  assert.ok(m.short_name.length <= 12, "short_name is 12 characters or fewer");
  assert.equal(m.display, "standalone");
  // Relative, so the site works at a domain root or under a subpath.
  assert.equal(m.start_url, "./");
  assert.equal(m.scope, "./");
  assert.match(m.background_color, /^#[0-9A-Fa-f]{6}$/);
  assert.match(m.theme_color, /^#[0-9A-Fa-f]{6}$/);
  const has = (size, purpose) => m.icons.some((i) => i.sizes === size && (i.purpose || "any").split(" ").includes(purpose));
  assert.ok(has("192x192", "any"), "a 192 icon");
  assert.ok(has("512x512", "any"), "a 512 icon");
  assert.ok(has("512x512", "maskable"), "a maskable 512 icon");
  for (const icon of m.icons) {
    const file = path.join(ROOT, icon.src);
    assert.ok(fs.existsSync(file), icon.src + " exists");
    const img = png.decode(fs.readFileSync(file));
    assert.equal(img.width + "x" + img.height, icon.sizes, icon.src + " is the size the manifest says");
    assert.equal(icon.type, "image/png");
  }
});

test("every page has the app tags, once each, with paths that resolve", () => {
  const list = pages();
  assert.ok(list.length >= 27, "all pages found");
  for (const file of list) {
    const html = read(file);
    const count = (re) => (html.match(re) || []).length;
    assert.equal(count(/<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/g), 1, file + ": viewport");
    assert.equal(count(/<link rel="manifest" href="[^"]*manifest\.webmanifest">/g), 1, file + ": manifest link");
    assert.equal(count(/<meta name="mobile-web-app-capable" content="yes">/g), 1, file + ": mobile-web-app-capable");
    assert.equal(count(/<meta name="apple-mobile-web-app-capable" content="yes">/g), 1, file + ": apple-mobile-web-app-capable");
    assert.equal(count(/<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">/g), 1, file + ": status bar style");
    assert.equal(count(/<meta name="apple-mobile-web-app-title" content="cebear">/g), 1, file + ": app title");
    assert.equal(count(/<meta name="theme-color" content="#[0-9A-F]{6}" media="\(prefers-color-scheme: dark\)">/g), 1, file + ": dark theme-color");
    assert.equal(count(/<meta name="theme-color" content="#[0-9A-F]{6}" media="\(prefers-color-scheme: light\)">/g), 1, file + ": light theme-color");
    assert.equal(count(/<meta name="theme-color"/g), 2, file + ": no other theme-color");
    assert.equal(count(/<link rel="apple-touch-icon" href="[^"]*apple-touch-icon\.png">/g), 1, file + ": apple-touch-icon");
    // Relative links must reach the real files from this page's folder.
    if (file !== "404.html") {
      for (const href of [/rel="manifest" href="([^"]*)"/.exec(html)[1], /rel="apple-touch-icon" href="([^"]*)"/.exec(html)[1]]) {
        assert.ok(!href.startsWith("/"), file + ": relative " + href);
        assert.ok(fs.existsSync(path.join(ROOT, path.dirname(file), href)), file + ": " + href + " exists");
      }
    }
  }
});

test("icons: sizes, opacity, square apple icon, maskable safe zone", () => {
  for (const spec of icons.ICONS) {
    assert.deepEqual(icons.checkIcon(spec), [], spec.file);
  }
});

test("layout: safe-area insets and dynamic viewport height", () => {
  const css = read("css/cebear.css");
  for (const side of ["top", "right", "bottom", "left"]) {
    assert.ok(css.includes(`--safe-${side}: env(safe-area-inset-${side}, 0px);`), "inset variable for " + side);
  }
  // Every full-height 100vh is followed by its 100dvh replacement.
  const files = ["css/cebear.css", "css/game.css", "css/modes.css", "css/crossword.css", "404.html"];
  for (const dir of fs.readdirSync(path.join(ROOT, "games"))) {
    for (const f of fs.readdirSync(path.join(ROOT, "games", dir))) if (f.endsWith(".css")) files.push("games/" + dir + "/" + f);
  }
  for (const f of files) {
    if (!fs.existsSync(path.join(ROOT, f))) continue;
    const lines = read(f).split("\n");
    lines.forEach((line, i) => {
      const m = /^\s*((?:min-|max-)?height):\s*100vh;/.exec(line);
      if (m) assert.match(lines[i + 1] || "", new RegExp("^\\s*" + m[1] + ":\\s*100dvh;"), f + ":" + (i + 1) + " has a 100dvh line after 100vh");
    });
  }
  // Pinch zoom stays available.
  for (const f of ["index.html", "games/hunch/index.html"]) assert.doesNotMatch(read(f), /maximum-scale|user-scalable/);
});

test("service worker: precache list and version match the site's files", () => {
  const sw = require("../scripts/build-sw.js");
  const { sw: now, next, list, version } = sw.build();
  assert.equal(now, next, "sw.js is up to date (run npm run sw)");
  assert.match(version, /^[0-9a-f]{12}$/);
  for (const must of ["index.html", "manifest.webmanifest", "css/cebear.css", "js/cebear.js", "assets/icons/icon-192.png", "games/hunch/index.html", "games/ballpark/questions.js", "data/dict-common.js"]) {
    assert.ok(list.includes(must), "precached: " + must);
  }
  // Only skipWaiting when the page asks (the player tapped Reload).
  const code = read("sw.js");
  assert.equal((code.match(/skipWaiting\(\)/g) || []).length, 1);
  assert.match(code, /data\.type === "SKIP_WAITING"\) self\.skipWaiting\(\)/);
});

test("links stay inside the app: no page or script links off-site", () => {
  // The installed app has no address bar, so a link to another site would
  // strand the player; any added later must be marked (see PWA_PLAN.md).
  for (const file of pages()) {
    const html = read(file).replace(/<!--[\s\S]*?-->/g, "");
    assert.doesNotMatch(html, /\s(?:href|src|action)="(?:https?:)?\/\//i, file + ": no off-site link");
  }
  for (const f of ["js/cebear.js", "js/home.js", "js/page.js", "js/games.js"]) {
    assert.doesNotMatch(read(f), /href[^\n]*["'](?:https?:)?\/\//i, f + ": no off-site link");
  }
});
