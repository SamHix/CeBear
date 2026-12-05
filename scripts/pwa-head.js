#!/usr/bin/env node
/*
 * Adds the install-as-an-app tags to the <head> of every page.
 *
 * The site has no shared head template (each page is plain HTML), so the
 * tags live in each file between two markers:
 *
 *   <!-- app:start --> ... <!-- app:end -->
 *
 * Running it again rewrites that block and changes nothing else, so the
 * tags can't be duplicated. Paths are relative to each page's data-root,
 * so the site works at a domain root, under a subpath, or from a folder.
 * The page's old single theme-color tag is replaced by the pair here, and
 * its viewport tag gets viewport-fit=cover.
 *
 * 404.html is served at any missing address, so a relative path can't be
 * trusted there. Its manifest and icon links start at "/" and the page's
 * own script corrects them on GitHub Pages project sites, as it already
 * does for its home link.
 *
 *   node scripts/pwa-head.js           write every page
 *   node scripts/pwa-head.js --check   exit 1 if any page is out of date
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const START = "<!-- app:start -->";
const END = "<!-- app:end -->";
const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">';

// The theme colors: the dark theme's header and the light theme's page.
const DARK = "#14102A";
const LIGHT = "#F3F1FB";

function pages() {
  const list = ["index.html", "about.html", "credits.html", "404.html"];
  for (const dir of fs.readdirSync(path.join(ROOT, "games")).sort()) {
    const f = path.join("games", dir, "index.html");
    if (fs.existsSync(path.join(ROOT, f))) list.push(f);
  }
  return list;
}

function block(root, indent) {
  const lines = [
    START,
    `<link rel="manifest" href="${root}manifest.webmanifest">`,
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
    '<meta name="apple-mobile-web-app-title" content="cebear">',
    `<meta name="theme-color" content="${DARK}" media="(prefers-color-scheme: dark)">`,
    `<meta name="theme-color" content="${LIGHT}" media="(prefers-color-scheme: light)">`,
    `<link rel="apple-touch-icon" href="${root}assets/icons/apple-touch-icon.png">`,
    END
  ];
  return lines.join("\n" + indent);
}

function rootOf(file, html) {
  if (file === "404.html") return "/";
  const m = /<html[^>]*\sdata-root="([^"]*)"/.exec(html);
  if (m) return m[1];
  // No data-root: work it out from the folder depth.
  const depth = file.split("/").length - 1;
  return "../".repeat(depth);
}

function update(file, html) {
  const root = rootOf(file, html);
  let out = html;
  // Drop the old block, then the old lone theme-color tag.
  out = out.replace(new RegExp("[ \\t]*" + START + "[\\s\\S]*?" + END + "\\n?"), "");
  out = out.replace(/[ \t]*<meta name="theme-color" content="[^"]*">\n?/g, "");
  out = out.replace(/<meta name="viewport" content="[^"]*">/, VIEWPORT);
  if (out.indexOf(VIEWPORT) === -1) throw new Error(file + ": no viewport tag");
  // The block goes after the viewport tag's line, with its indent.
  const at = out.indexOf(VIEWPORT);
  const lineStart = out.lastIndexOf("\n", at) + 1;
  const indent = out.slice(lineStart, at);
  const lineEnd = out.indexOf("\n", at) + 1;
  return out.slice(0, lineEnd) + indent + block(root, indent) + "\n" + out.slice(lineEnd);
}

const check = process.argv.includes("--check");
let stale = 0;
for (const file of pages()) {
  const full = path.join(ROOT, file);
  const html = fs.readFileSync(full, "utf8");
  const next = update(file, html);
  if (next === html) continue;
  if (check) {
    stale++;
    console.log("Out of date: " + file);
  } else {
    fs.writeFileSync(full, next);
    console.log("Updated " + file);
  }
}
if (check && stale) process.exit(1);
if (check) console.log("Every page has the app tags.");
