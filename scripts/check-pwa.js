#!/usr/bin/env node
/*
 * Browser checks for the installable app, run in the Chromium that comes
 * with Playwright (no package is added). npm test covers the files; this
 * covers how the pages behave:
 *
 *   install      Chrome's own manifest parser reports no errors or warnings
 *                (DevTools Page.getAppManifest; it does flag a bad display,
 *                start_url, color or icon), and every icon is served
 *   themes       every page in the dark and light themes: no console errors
 *                or warnings, and the title-bar color follows the theme
 *   settings     a setting changed in Settings is kept after a reload, and
 *                Statistics opens on every game
 *   insets       iPhone and iPad notch and home-indicator insets
 *                (DevTools Emulation.setSafeAreaInsetsOverride): nothing
 *                fixed or on a game page sits under them
 *   no-scroll    no game page scrolls at 390x844, 820x1180, 1366x768 and
 *                1920x1080
 *   home         every page has a visible way back to Home (or, in focus
 *                mode, the button that brings the sidebar back) and no
 *                link leaves the site
 *   app          the iPhone and iPad "Add to Home Screen" note and Chrome's
 *                Install app in Settings
 *   worker       the service worker saves the site, plays offline with
 *                progress kept, waits for the player to approve an update
 *                (meanwhile a changed page gets its new files with it),
 *                deletes the old cache, falls back to the saved page on a
 *                slow connection, and follows a folder redirect
 *
 *   subpath      home and worker again with the site in a folder, as
 *                GitHub Pages serves a project site
 *
 * It serves a copy of the site from a temporary folder (the worker check
 * changes files there to stage a new deploy), with the 10-minute cache
 * header GitHub Pages sends.
 *
 *   node scripts/check-pwa.js              every check
 *   node scripts/check-pwa.js insets home  only those
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const cp = require("child_process");
const assert = require("assert/strict");
const { chromium } = require("playwright");
const { games } = require("../js/games.js");

const ROOT = path.join(__dirname, "..");
const GAME_IDS = games.map((g) => g.id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The site's pages, as served addresses.
const PAGES = ["", "about.html", "credits.html", "404.html"].concat(
  fs.readdirSync(path.join(ROOT, "games")).sort()
    .filter((d) => fs.existsSync(path.join(ROOT, "games", d, "index.html")))
    .map((d) => "games/" + d + "/")
);

// --- A copy of the site, served the way a static host serves it ----------

function copySite() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cebear-pwa-"));
  for (const f of fs.readdirSync(ROOT)) {
    if ([".git", "node_modules", "tests"].includes(f) || f.endsWith(".md")) continue;
    fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  }
  return dir;
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json" };

// HTML is held for 9 s while SITE/.slow exists (the slow-connection check).
// With a prefix ("/cebear-site/") the site sits in a folder, as on GitHub
// Pages; anything outside it is a 404.
function serve(site, prefix = "/") {
  const server = http.createServer((req, res) => {
    const full = decodeURIComponent(req.url.split("?")[0]);
    if (full + "/" === prefix) { res.writeHead(301, { Location: prefix }); return res.end(); }
    if (!full.startsWith(prefix)) { res.writeHead(404); return res.end(); }
    const url = "/" + full.slice(prefix.length);
    let file = path.join(site, url);
    if (!file.startsWith(site)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!url.endsWith("/")) { res.writeHead(301, { Location: full + "/" }); return res.end(); }
      file = path.join(file, "index.html");
    }
    if (!fs.existsSync(file)) {
      res.writeHead(404, { "Content-Type": TYPES[".html"] });
      return res.end(fs.readFileSync(path.join(site, "404.html")));
    }
    const send = () => {
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "max-age=600" });
      res.end(fs.readFileSync(file));
    };
    if (file.endsWith(".html") && fs.existsSync(path.join(site, ".slow"))) setTimeout(send, 9000);
    else send();
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

// --- Helpers ---------------------------------------------------------------

// Skips the first-visit welcome and each game's how-to-play.
function seed() {
  return (extra) => {
    if (location.protocol !== "http:") return;
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("cebear:v1:profile", '{"welcomed":true}');
    for (const g of extra.games) localStorage.setItem("cebear:v1:" + g + ":help-seen", "true");
    for (const k in extra.store) localStorage.setItem("cebear:v1:" + k, extra.store[k]);
  };
}

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block" }, opts.ctx || {}));
  await ctx.addInitScript(seed(), { games: GAME_IDS, store: opts.store || {} });
  if (opts.init) await ctx.addInitScript(opts.init.fn, opts.init.arg);
  const page = await ctx.newPage();
  page.problems = [];
  page.on("console", (m) => {
    // With service workers switched off for speed, Playwright itself logs
    // that it refused the registration (the site catches it quietly).
    if (/registration blocked by Playwright/.test(m.text())) return;
    if (m.type() === "error" || m.type() === "warning") page.problems.push(m.text());
  });
  page.on("pageerror", (e) => page.problems.push("uncaught: " + e.message));
  return { ctx, page };
}

// Ballpark and Stature open on a mode menu; start a round so the play
// screen is what's checked.
async function startRound(page, address) {
  if (/ballpark|stature/.test(address) && await page.$('[data-play="medium"]')) {
    await page.click('[data-play="medium"]');
    await wait(400);
  }
}

async function openSettings(page) {
  await page.evaluate(() => [...document.querySelectorAll(".nav__link")].find((a) => /Settings/.test(a.textContent) && a.offsetParent).click());
  await page.waitForSelector("dialog[open]");
}

// --- The checks ------------------------------------------------------------

const CHECKS = {};

CHECKS.install = async (browser, base) => {
  const { ctx, page } = await newPage(browser, { ctx: { serviceWorkers: "allow" } });
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await ctx.newCDPSession(page);
  const manifest = await cdp.send("Page.getAppManifest");
  assert.deepEqual(manifest.errors, [], "manifest parse errors");
  assert.equal(manifest.url, base + "manifest.webmanifest");
  // Also asked, though this headless Chrome answers [] even for a manifest
  // with no 512 icon and display "browser", so it isn't the evidence.
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  assert.deepEqual(installabilityErrors, [], "installability errors");
  const m = JSON.parse(manifest.data);
  for (const icon of m.icons) {
    const r = await page.request.get(new URL(icon.src, manifest.url).href);
    assert.equal(r.status(), 200, icon.src);
    assert.equal(r.headers()["content-type"], "image/png", icon.src);
  }
  const touch = await page.request.get(base + "assets/icons/apple-touch-icon.png");
  assert.equal(touch.status(), 200, "apple-touch-icon");
  assert.deepEqual(page.problems, []);
  await ctx.close();
  return "Chrome's manifest parser: no errors or warnings; every icon and the apple-touch-icon served as PNG";
};

CHECKS.themes = async (browser, base) => {
  let runs = 0;
  for (const theme of ["dark", "light"]) {
    for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
      const { ctx, page } = await newPage(browser, { ctx: { viewport: vp }, store: { settings: JSON.stringify({ theme }) } });
      for (const address of PAGES) {
        page.problems.length = 0;
        await page.goto(base + address);
        await wait(300);
        await startRound(page, address);
        const got = await page.evaluate(() => ({
          theme: document.documentElement.getAttribute("data-theme"),
          bars: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content)
        }));
        const where = theme + " " + vp.width + " " + (address || "home");
        // 404.html stands alone and is always dark, title bar included.
        const shown = address === "404.html" ? "dark" : theme;
        if (address !== "404.html") assert.equal(got.theme, theme, where + ": theme");
        assert.deepEqual(got.bars, shown === "light" ? ["#F3F1FB", "#F3F1FB"] : ["#14102A", "#14102A"], where + ": title-bar color");
        assert.deepEqual(page.problems, [], where + ": console");
        // No inset here, so the light theme's status-bar strip has no height.
        assert.ok(await page.evaluate(() => (parseFloat(getComputedStyle(document.body, "::before").height) || 0) === 0), where + ": no strip without an inset");
        runs++;
      }
      await ctx.close();
    }
  }
  return runs + " page loads (every page, dark and light, phone and desktop): no console errors or warnings, title bar matches the theme";
};

CHECKS.settings = async (browser, base) => {
  const { ctx, page } = await newPage(browser);
  await page.goto(base);
  await openSettings(page);
  await page.locator("dialog[open] button", { hasText: "Light" }).click();
  await page.reload();
  await wait(200);
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "light", "Light theme kept after a reload");
  assert.equal(await page.evaluate(() => document.querySelector('meta[name="theme-color"]').content), "#F3F1FB");
  await openSettings(page);
  await page.locator("dialog[open] button", { hasText: "Dark" }).click();
  for (const id of GAME_IDS) {
    await page.goto(base + "games/" + id + "/");
    await wait(250);
    await page.click('button[aria-label="Statistics"]');
    await page.waitForSelector("dialog[open]", { timeout: 3000 });
    await page.keyboard.press("Escape");
  }
  assert.deepEqual(page.problems, []);
  await ctx.close();
  return "theme choice kept across a reload; Statistics opens on all " + GAME_IDS.length + " games";
};

const DEVICES = [
  { name: "iPhone portrait", vp: [390, 844], insets: { top: 47, bottom: 34, left: 0, right: 0 } },
  { name: "iPhone landscape", vp: [844, 390], insets: { top: 0, bottom: 21, left: 47, right: 47 } },
  { name: "iPad portrait", vp: [820, 1180], insets: { top: 24, bottom: 20, left: 0, right: 0 } }
];

// Things a player reads or taps, outside the safe area. Scrolling page
// content may pass under the home indicator; fixed chrome and game pages
// (which don't scroll) may not.
function underInsets([ins, isGame, label]) {
  const W = innerWidth, H = innerHeight, out = [];
  if (isGame && (document.documentElement.scrollHeight > H + 1 || document.documentElement.scrollWidth > W + 1)) out.push(label + ": page scrolls");
  const host = document.querySelector("dialog[open]") || document;
  for (const e of host.querySelectorAll("a, button, input, select, textarea, [tabindex], h1, h2, .toast, .nav__link, .game-head, .stage")) {
    if (e.classList.contains("skip-link") || e.closest("[hidden]") || e.closest(".visually-hidden")) continue;
    const cs = getComputedStyle(e);
    if (cs.visibility === "hidden" || cs.display === "none") continue;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) continue;
    let fixed = false;
    for (let n = e; n && n !== document.body; n = n.parentElement) {
      const p = getComputedStyle(n).position;
      if (p === "fixed" || p === "sticky") { fixed = true; break; }
    }
    if (!isGame && !fixed && (r.top < 0 || r.bottom > H)) continue;
    let clipped = false;
    for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n).overflowY;
      if (o === "auto" || o === "scroll" || o === "hidden") {
        const pr = n.getBoundingClientRect();
        if (r.top < pr.top - 1 || r.bottom > pr.bottom + 1) { clipped = true; break; }
      }
    }
    if (clipped) continue;
    const bottom = isGame || fixed ? ins.bottom : 0;
    if (r.top < ins.top - 0.5 || r.left < ins.left - 0.5 || r.right > W - ins.right + 0.5 || r.bottom > H - bottom + 0.5) {
      out.push(label + ": " + (typeof e.className === "string" && e.className ? e.className : e.tagName) + ' "' + (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 24) + '" at ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(","));
    }
  }
  return out;
}

CHECKS.insets = async (browser, base) => {
  const problems = [];
  let runs = 0;
  for (const d of DEVICES) {
    for (const address of PAGES.filter((p) => p !== "404.html")) {
      const { ctx, page } = await newPage(browser, { ctx: { viewport: { width: d.vp[0], height: d.vp[1] }, hasTouch: true, isMobile: true } });
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: d.insets });
      await page.goto(base + address);
      await wait(400);
      await startRound(page, address);
      const isGame = address.startsWith("games/");
      const found = await page.evaluate(underInsets, [d.insets, isGame, "page"]);
      if (!isGame) {
        // Scrolled to the end, the footer clears the bottom bar or the home indicator.
        const end = await page.evaluate((ins) => {
          window.scrollTo(0, 1e6);
          const nav = document.querySelector(".nav");
          const limit = getComputedStyle(nav).position === "fixed" ? nav.getBoundingClientRect().top : innerHeight - ins.bottom;
          const last = [...document.querySelectorAll(".site-foot a, .site-foot p")].pop().getBoundingClientRect();
          return { bottom: Math.round(last.bottom), limit: Math.round(limit) };
        }, d.insets);
        if (end.bottom > end.limit) found.push("scrolled to the end: the footer ends at " + end.bottom + ", below " + end.limit);
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      await page.evaluate(() => CB.ui.toast("Copied to clipboard", 5000));
      await wait(350);
      found.push(...await page.evaluate(underInsets, [d.insets, isGame, "toast"]));
      await openSettings(page);
      await wait(350);
      found.push(...await page.evaluate(underInsets, [d.insets, isGame, "Settings"]));
      // Light theme: the dark strip under the white status-bar text is
      // exactly the top inset (none where there's no inset).
      await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
      const strip = await page.evaluate(() => {
        const cs = getComputedStyle(document.body, "::before");
        return { h: parseFloat(cs.height) || 0, bg: cs.backgroundColor, pos: cs.position };
      });
      if (strip.h !== d.insets.top || (strip.h && (strip.bg !== "rgb(20, 16, 42)" || strip.pos !== "fixed"))) found.push("light theme status-bar strip: " + JSON.stringify(strip));
      for (const f of new Set(found)) problems.push(d.name + " " + (address || "home") + ": " + f);
      for (const c of page.problems) problems.push(d.name + " " + (address || "home") + ": console: " + c);
      runs++;
      await ctx.close();
    }
  }
  assert.deepEqual(problems, []);
  return runs + " page and device runs (iPhone portrait and landscape, iPad), each with a toast and Settings open: nothing under the insets; in the light theme a dark strip fills the status bar";
};

CHECKS["no-scroll"] = async (browser, base) => {
  const problems = [];
  let runs = 0;
  for (const [w, h, touch] of [[390, 844, true], [820, 1180, true], [1366, 768, false], [1920, 1080, false]]) {
    const { ctx, page } = await newPage(browser, { ctx: { viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch } });
    for (const id of GAME_IDS) {
      await page.goto(base + "games/" + id + "/");
      await wait(400);
      await startRound(page, id);
      const fits = await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1);
      if (!fits) problems.push(w + "x" + h + " " + id + " scrolls");
      runs++;
    }
    problems.push(...page.problems);
    await ctx.close();
  }
  assert.deepEqual(problems, []);
  return runs + " game and size runs: no page scroll during play";
};

CHECKS.home = async (browser, base, site, pages = PAGES) => {
  const problems = [];
  let runs = 0;
  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
    for (const focus of [false, true]) {
      const { ctx, page } = await newPage(browser, { ctx: { viewport: vp }, store: focus ? { focus: "true" } : {} });
      for (const address of pages) {
        await page.goto(base + address);
        await wait(200);
        const r = await page.evaluate((home) => {
          const out = { home: false, external: [], focusBtn: false };
          for (const a of document.querySelectorAll("a[href]")) {
            const u = new URL(a.href, location.href);
            if (u.origin !== location.origin) out.external.push(a.href);
            if (a.getClientRects().length && getComputedStyle(a).visibility !== "hidden" && (u.href === home || u.href === home + "index.html")) out.home = true;
          }
          const t = document.querySelector(".game-head__focus");
          out.focusBtn = !!(t && t.getClientRects().length);
          return out;
        }, base);
        const where = vp.width + (focus ? " focus mode " : " ") + (address || "home");
        if (!r.home && !(focus && r.focusBtn)) problems.push(where + ": no way back to Home");
        if (r.external.length) problems.push(where + ": off-site links " + r.external.join(" "));
        runs++;
      }
      await ctx.close();
    }
  }
  assert.deepEqual(problems, []);
  return runs + " page loads: every page has a way back to Home and no off-site links";
};

const UA = {
  iPhoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iPhoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1",
  // iPadOS Safari asks for desktop sites by default and says Macintosh.
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15"
};
function fakeDevice(o) {
  if (location.protocol !== "http:") return;
  if (o.touch) Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 });
  if (o.standalone) Object.defineProperty(navigator, "standalone", { get: () => true });
}

CHECKS.app = async (browser, base) => {
  const hint = async (page) => !!(await page.$(".install-hint"));
  // iPhone Safari: shown once on the home page; closing it keeps it closed.
  {
    const { ctx, page } = await newPage(browser, { ctx: { userAgent: UA.iPhoneSafari, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, init: { fn: fakeDevice, arg: { touch: true } } });
    await page.goto(base);
    await wait(300);
    assert.ok(await hint(page), "iPhone Safari: note shown");
    assert.match(await page.innerText(".install-hint"), /Share.*Add to Home Screen.*Add/s);
    await page.goto(base + "games/hunch/");
    assert.equal(await hint(page), false, "not on game pages");
    await page.goto(base);
    await page.click('.install-hint [aria-label="Dismiss"]');
    await page.reload();
    await wait(300);
    assert.equal(await hint(page), false, "stays closed");
    await openSettings(page);
    const s = await page.innerText("dialog[open]");
    assert.match(s, /Add to Home Screen/, "Settings explains it");
    assert.doesNotMatch(s, /Install app/);
    assert.deepEqual(page.problems, []);
    await ctx.close();
  }
  // iPad (desktop-mode Safari): shown.
  {
    const { ctx, page } = await newPage(browser, { ctx: { userAgent: UA.macSafari, viewport: { width: 820, height: 1180 }, hasTouch: true }, init: { fn: fakeDevice, arg: { touch: true } } });
    await page.goto(base);
    await wait(300);
    assert.ok(await hint(page), "iPad: note shown");
    await ctx.close();
  }
  // Never inside the app, in other iOS browsers, on a Mac or on desktop Chrome.
  for (const [label, ctxOpts, arg] of [
    ["installed app", { userAgent: UA.iPhoneSafari, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { touch: true, standalone: true }],
    ["Chrome on iPhone", { userAgent: UA.iPhoneChrome, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { touch: true }],
    ["Mac Safari", { userAgent: UA.macSafari }, {}],
    ["desktop Chrome", {}, {}]
  ]) {
    const { ctx, page } = await newPage(browser, { ctx: ctxOpts, init: { fn: fakeDevice, arg } });
    await page.goto(base);
    await wait(300);
    assert.equal(await hint(page), false, label + ": no note");
    if (arg.standalone) assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-display")), "standalone");
    await openSettings(page);
    assert.doesNotMatch(await page.innerText("dialog[open]"), /Add to Home Screen|Install app/, label + ": nothing offered in Settings");
    await ctx.close();
  }
  // Chrome: the install offer is kept for Settings > Install app.
  {
    const { ctx, page } = await newPage(browser);
    await page.goto(base);
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt", { cancelable: true });
      window.prompted = 0;
      e.prompt = () => { window.prompted++; return Promise.resolve(); };
      e.userChoice = Promise.resolve({ outcome: "accepted" });
      window.offer = e;
      window.dispatchEvent(e);
    });
    assert.equal(await page.evaluate(() => window.offer.defaultPrevented), true, "Chrome's own banner held back");
    await openSettings(page);
    const btn = page.locator("dialog[open] button", { hasText: "Install app" });
    assert.ok(await btn.isVisible(), "Install app shown");
    await btn.click();
    await wait(200);
    assert.equal(await page.evaluate(() => window.prompted), 1, "Chrome's install prompt opened");
    assert.equal(await btn.isVisible(), false, "hidden once used");
    assert.deepEqual(page.problems, []);
    await ctx.close();
  }
  return "iPhone and iPad Safari get the one-time note; the app, other browsers and desktops don't; Chrome gets Install app in Settings";
};

CHECKS.worker = async (browser, base, site) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(seed(), { games: GAME_IDS, store: {} });
  const problems = [];
  ctx.on("page", (p) => {
    p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(p.url() + " " + m.text()); });
    p.on("pageerror", (e) => problems.push("uncaught: " + e.message));
  });
  const page = await ctx.newPage();
  const state = () => page.evaluate(async () => {
    const out = {};
    for (const k of await caches.keys()) out[k] = (await (await caches.open(k)).keys()).length;
    return { controlled: !!navigator.serviceWorker.controller, caches: out };
  });
  const version = () => /var VERSION = "([0-9a-f]+)"/.exec(fs.readFileSync(path.join(site, "sw.js"), "utf8"))[1];
  const notes = [];

  // First visit: registers, saves every file, takes over without asking.
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  for (let i = 0; i < 40 && !(await page.evaluate(() => !!navigator.serviceWorker.controller)); i++) await wait(250);
  const v1 = version();
  const files = require(path.join(site, "scripts/build-sw.js")).files().length;
  let s = await state();
  assert.ok(s.controlled, "the page is controlled");
  assert.deepEqual(s.caches, { ["cebear-" + v1]: files }, "every file saved under this version");
  assert.equal(!!(await page.$(".app-update")), false, "no update prompt on first install");
  notes.push("installed and saved " + files + " files");

  // Progress made online, then everything offline.
  await page.goto(base + "games/ballpark/");
  await wait(400);
  await page.click('[data-play="medium"]');
  await page.fill("[data-input]", "1000");
  await page.click("[data-submit]");
  await wait(200);
  const saved = await page.evaluate(() => localStorage.getItem("cebear:v1:ballpark:d:medium"));
  assert.ok(saved, "an answer was saved");
  await ctx.setOffline(true);
  for (const address of PAGES.filter((p) => p !== "404.html").concat(["index.html", "games/hunch/index.html"])) {
    const r = await page.goto(base + address);
    await wait(200);
    assert.equal(r.status(), 200, "offline: " + (address || "home"));
    assert.ok(address.includes("sizewise") || await page.$(".nav"), "offline: " + (address || "home") + " drew its page");
  }
  await page.goto(base + "games/ballpark/");
  await wait(300);
  assert.equal(await page.evaluate(() => localStorage.getItem("cebear:v1:ballpark:d:medium")), saved, "progress kept");
  await page.click("[data-next]");
  await page.fill("[data-input]", "50");
  await page.click("[data-submit]");
  await wait(200);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("cebear:v1:ballpark:d:medium")).answers.length), 2, "an answer made offline is saved");
  const unknown = await page.goto(base + "no-such-page.html");
  assert.equal(unknown.status(), 503);
  assert.match(await page.textContent("h1"), /offline/);
  await ctx.setOffline(false);
  notes.push("every page opened offline, Ballpark played offline, progress kept");

  // A new deploy waits for the player.
  fs.appendFileSync(path.join(site, "css/cebear.css"), "\n/* next deploy */\n");
  const about = path.join(site, "about.html");
  fs.writeFileSync(about, fs.readFileSync(about, "utf8").replace("</h1>", " (next)</h1>"));
  cp.execFileSync(process.execPath, [path.join(site, "scripts/build-sw.js")]);
  const v2 = version();
  assert.notEqual(v2, v1);
  await page.goto(base + "about.html");
  await page.waitForSelector(".app-update", { timeout: 20000 });
  const nextCss = () => page.evaluate(async () => (await (await fetch("css/cebear.css")).text()).includes("next deploy"));
  assert.match(await page.textContent("h1"), /\(next\)/, "pages come from the network first");
  assert.equal(await nextCss(), true, "a changed page gets the new files with it, not the old scripts");
  await page.goto(base + "credits.html");
  assert.equal(await nextCss(), false, "an unchanged page keeps the saved files until the player agrees");
  await ctx.setOffline(true);
  await page.goto(base + "about.html");
  assert.doesNotMatch(await page.textContent("h1"), /\(next\)/, "offline, the saved version: its page with its files");
  assert.equal(await nextCss(), false);
  await ctx.setOffline(false);
  await page.goto(base + "about.html");
  await page.waitForSelector(".app-update", { timeout: 10000 });
  s = await state();
  assert.ok(s.caches["cebear-" + v1] && s.caches["cebear-" + v2], "both versions saved while waiting");
  await page.click('.app-update [aria-label="Not now"]');
  assert.equal(!!(await page.$(".app-update")), false, "Not now hides it");
  await page.goto(base + "credits.html");
  await page.waitForSelector(".app-update", { timeout: 10000 });
  // A second tab shows the bar too; Reload in the first clears it here.
  const other = await ctx.newPage();
  await other.goto(base + "games/hunch/");
  await other.waitForSelector(".app-update", { timeout: 10000 });
  const reloaded = page.waitForNavigation({ timeout: 15000 });
  await page.click(".app-update .btn");
  await reloaded;
  await wait(800);
  assert.equal(!!(await other.$(".app-update")), false, "the other tab's bar goes once the update is done");
  assert.equal(await other.evaluate(() => navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL.length > 0), true);
  await other.close();
  s = await state();
  assert.deepEqual(Object.keys(s.caches), ["cebear-" + v2], "the old version's cache deleted");
  assert.equal(await page.evaluate(async () => (await (await fetch("css/cebear.css")).text()).includes("next deploy")), true, "the new files in use");
  assert.equal(!!(await page.$(".app-update")), false, "no prompt once updated");
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("cebear:v1:ballpark:d:medium")).answers.length), 2, "progress kept through the update");
  notes.push("update waited for Reload, then replaced the old cache");

  // A very slow connection falls back to the saved page after 4 s.
  fs.writeFileSync(path.join(site, ".slow"), "");
  const t0 = Date.now();
  await page.goto(base + "credits.html", { timeout: 30000 });
  const ms = Date.now() - t0;
  fs.unlinkSync(path.join(site, ".slow"));
  assert.ok(ms > 3500 && ms < 8000, "saved page after about 4 s (took " + ms + " ms)");
  assert.ok(await page.$(".nav"));
  notes.push("slow server: saved page shown after " + ms + " ms");

  // A folder address the host redirects keeps working links.
  const r = await page.goto(base + "games/hunch");
  await wait(300);
  assert.equal(r.status(), 200);
  assert.equal(page.url(), base + "games/hunch/");
  assert.ok(["sticky", "fixed"].includes(await page.evaluate(() => getComputedStyle(document.querySelector(".nav")).position)), "stylesheets loaded");

  // The deliberate 503 for the unknown page offline is the only message.
  assert.deepEqual(problems.filter((p) => !/no-such-page\.html .*503/.test(p)), [], "console");
  await ctx.close();
  return notes.join("; ");
};

// The same site in a folder, as GitHub Pages serves a project site: the
// manifest, the worker's scope and every link must stay inside it.
// (404.html links to "/" and is fixed up only on github.io, so it's left out.)
CHECKS.subpath = async (browser) => {
  const site = copySite();
  const server = await serve(site, "/cebear-site/");
  const base = "http://127.0.0.1:" + server.address().port + "/cebear-site/";
  try {
    const { ctx, page } = await newPage(browser, { ctx: { serviceWorkers: "allow" } });
    await page.goto(base);
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    assert.equal(scope, base, "the worker's scope is the folder");
    const cdp = await ctx.newCDPSession(page);
    const manifest = await cdp.send("Page.getAppManifest");
    assert.deepEqual(manifest.errors, []);
    assert.equal(manifest.url, base + "manifest.webmanifest");
    await ctx.close();
    // A missing address deep in the site, on a github.io host: the 404
    // page's links are moved into the folder and all resolve.
    const gh = await chromium.launch({ args: ["--host-resolver-rules=MAP player.github.io 127.0.0.1:" + server.address().port] });
    try {
      const p = await gh.newPage();
      const problems = [];
      p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(m.location().url + " " + m.text()); });
      const r = await p.goto("http://player.github.io/cebear-site/no/such/page");
      assert.equal(r.status(), 404);
      const links = await p.evaluate(() => [document.getElementById("home-link").href].concat(
        [...document.querySelectorAll('link[rel="icon"], link[rel="manifest"], link[rel="apple-touch-icon"]')].map((l) => l.href)));
      assert.equal(links[0], "http://player.github.io/cebear-site/", "home link in the folder");
      for (const href of links.slice(1)) {
        assert.ok(href.startsWith("http://player.github.io/cebear-site/"), href);
        assert.equal(await p.evaluate((u) => fetch(u).then((x) => x.status), href), 200, href);
      }
      await wait(500);
      // Chrome logs the page's own 404 status, as on any host; nothing else.
      assert.deepEqual(problems.filter((m) => !/^\S+no\/such\/page Failed to load resource: .* 404/.test(m)), [], "404 page console");
    } finally {
      await gh.close();
    }
    const notes = ["404 page on a github.io host links inside the folder"];
    notes.push("home: " + await CHECKS.home(browser, base, site, PAGES.filter((p) => p !== "404.html")));
    notes.push("worker: " + await CHECKS.worker(browser, base, site));
    return "served at /cebear-site/: scope is the folder; " + notes.join("; ");
  } finally {
    server.close();
    fs.rmSync(site, { recursive: true, force: true });
  }
};

// --- Run -------------------------------------------------------------------

(async () => {
  const wanted = process.argv.slice(2);
  const names = Object.keys(CHECKS).filter((n) => !wanted.length || wanted.includes(n));
  const site = copySite();
  const server = await serve(site);
  const base = "http://127.0.0.1:" + server.address().port + "/";
  const browser = await chromium.launch();
  let failed = 0;
  for (const name of names) {
    try {
      console.log("PASS " + name + ": " + await CHECKS[name](browser, base, site));
    } catch (e) {
      failed++;
      console.log("FAIL " + name + ": " + String(e.message).split("\n").slice(0, 12).join("\n    "));
    }
  }
  await browser.close();
  server.close();
  fs.rmSync(site, { recursive: true, force: true });
  console.log(names.length - failed + " passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
})();
