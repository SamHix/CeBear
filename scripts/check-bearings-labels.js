#!/usr/bin/env node
/*
 * Checks that no place name shows during a Bearings round, in any mode,
 * Daily or Unlimited: not drawn on the globe, not anywhere in the page
 * (text or attributes, hidden or not), and not in the accessibility tree.
 * The only exception is the prompt card (and the screen-reader line that
 * reads it out), which names what to find.
 *
 * For each mode it:
 *   1. starts a round and zooms the globe all the way in, both where the
 *      view happens to be and centered on the answer itself
 *   2. records every string drawn with fillText or strokeText
 *   3. scans the canvas text, the page, and the accessibility snapshot for
 *      every place name in every mode's pool (whole words, any case)
 *   4. confirms a pin and checks the answer's name IS then drawn
 *   5. goes on to the next round and scans again (nothing left over)
 * Then it checks that Study mode does draw country names.
 *
 * Needs a local server for the site and Playwright:
 *   python3 -m http.server 8123
 *   node scripts/check-bearings-labels.js [http://127.0.0.1:8123/]
 * Exits with 1 if anything leaks.
 */
"use strict";

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch (e) {
  console.error("This check needs Playwright: npm install --no-save playwright && npx playwright install chromium");
  process.exit(2);
}

const B = require("../games/bearings/bearings-core.js");
const Modes = require("../games/bearings/bearings-modes.js");

const base = (process.argv[2] || "http://127.0.0.1:8123/").replace(/\/?$/, "/");
const url = base + "games/bearings/";

// ---------- Every place name the game knows ----------

const world = B.loadBorders(require("../games/bearings/borders.js"));
const places = B.loadPlaces(require("../games/bearings/places.js"), world);
const modes = Modes.buildModes({ places, geo: require("../games/bearings/geo.js"), flags: require("../games/bearings/flags.js"), clues: require("../games/bearings/clues.js") }, world);

const names = new Set();
function addName(n) {
  if (typeof n === "string" && n.trim().length >= 3) names.add(n.trim());
}
places.all.forEach((p) => {
  addName(p.name);
  p.alt.forEach(addName);
});
// Generated rounds (Halfway, Antipode, Coordinates) are named after the
// cities above, or by their numbers; their own names aren't places.
modes.list.forEach((m) => m.pool.all.forEach((it) => {
  if (it.generated) return;
  addName(it.name);
  addName(it.title);
}));
Object.keys(places.names).forEach((id) => addName(places.names[id]));

function escape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
const sorted = [...names].sort((a, b) => b.length - a.length);
const pattern = new RegExp("(?<![\\p{L}\\p{N}])(" + sorted.map(escape).join("|") + ")(?![\\p{L}\\p{N}])", "giu");

// Names that are also everyday words (the Don, the Orange) count only
// with their capital letter, and not as part of "Don't".
const COMMON = new Map([["don", "Don"], ["orange", "Orange"]]);

function find(text) {
  const hits = [];
  if (!text) return hits;
  pattern.lastIndex = 0;
  let m;
  while ((m = pattern.exec(text))) {
    const word = COMMON.get(m[1].toLowerCase());
    if (word && (m[1] !== word || /^['\u2019]/.test(text.slice(m.index + m[1].length)))) continue;
    hits.push(m[1]);
  }
  return hits;
}

// Removes the strings the prompt is allowed to show.
function without(text, allowed) {
  let out = text || "";
  allowed.filter(Boolean).sort((a, b) => b.length - a.length).forEach((a) => {
    out = out.split(a).join(" ");
  });
  return out;
}

// ---------- In the page ----------

// Records canvas text before any page script runs.
function recordCanvasText() {
  window.__drawn = [];
  const record = function (proto) {
    ["fillText", "strokeText"].forEach((fn) => {
      const orig = proto[fn];
      proto[fn] = function (text) {
        window.__drawn.push(String(text));
        return orig.apply(this, arguments);
      };
    });
  };
  record(CanvasRenderingContext2D.prototype);
  if (typeof OffscreenCanvasRenderingContext2D !== "undefined") record(OffscreenCanvasRenderingContext2D.prototype);
}

// All text and attribute values in the page, apart from scripts, the
// prompt card, and the live region (returned separately).
function pageText() {
  const outside = [];
  const prompt = [];
  const live = [];
  const zone = (node) => {
    const elNode = node.nodeType === 1 ? node : node.parentElement;
    if (!elNode) return outside;
    if (elNode.closest("[data-prompt]")) return prompt;
    if (elNode.closest("[aria-live]")) return live;
    return outside;
  };
  const walk = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let n = walk.currentNode;
  while (n) {
    if (n.nodeType === 3) {
      const parent = n.parentElement;
      if (parent && !/^(SCRIPT|STYLE)$/.test(parent.tagName)) zone(n).push(n.nodeValue);
    } else {
      for (const a of n.attributes) {
        if (a.name === "src" || a.name === "href" || a.name === "style" || a.name === "class") continue;
        zone(n).push(a.value);
      }
    }
    n = walk.nextNode();
  }
  return { outside: outside.join(" \n "), prompt: prompt.join(" \n "), live: live.join(" \n "), title: document.title };
}

// ---------- Running it ----------

const problems = [];
function report(where, kind, hits) {
  if (!hits.length) return;
  problems.push(where + ": " + kind + ": " + [...new Set(hits)].slice(0, 8).join(", "));
}

async function setUp(browser, variant, extra) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(recordCanvasText);
  await page.addInitScript(([v, more]) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.clear();
    localStorage.setItem("cebear:v1:profile", JSON.stringify({ name: "", welcomed: true }));
    localStorage.setItem("cebear:v1:bearings:help-seen", "true");
    localStorage.setItem("cebear:v1:bearings:mode", JSON.stringify(v));
    Object.keys(more || {}).forEach((k) => localStorage.setItem("cebear:v1:" + k, JSON.stringify(more[k])));
  }, [variant, extra || {}]);
  await page.goto(url);
  await page.waitForTimeout(600);
  return { ctx, page, errors };
}

// The round being played: its item, from the saved run.
async function currentItem(page, modeId, variant) {
  const run = await page.evaluate(([id, v]) => {
    const raw = JSON.parse(localStorage.getItem("cebear:v1:bearings:" + (v === "daily" ? "d:" : "u:") + id));
    return v === "daily" ? raw : raw.run;
  }, [modeId, variant]);
  const it = modes.byId[modeId].get(run.ids[run.guesses.length]);
  return { run, it };
}

async function zoomAround(page, steps) {
  await page.focus("[data-globe]");
  for (let i = 0; i < steps; i++) {
    await page.keyboard.press("+");
    await page.waitForTimeout(90);
    if (i % 3 === 2) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(60);
    }
  }
}

async function scan(page, where, it) {
  // Clue rounds name other places in their clues, on purpose.
  const allowed = [it.prompt.text, it.prompt.sub, it.prompt.label].concat(it.prompt.clues || []).filter(Boolean);
  const drawn = await page.evaluate(() => window.__drawn.splice(0));
  report(where, "drawn on the globe", find(drawn.join(" \n ")));
  const t = await page.evaluate(pageText);
  report(where, "in the page", find(t.outside));
  report(where, "in the title", find(t.title));
  report(where, "in the prompt beyond what it asks", find(without(t.prompt, allowed)));
  report(where, "in the live region beyond the prompt", find(without(t.live, allowed)));
  const tree = await page.locator("body").ariaSnapshot();
  report(where, "in the accessibility tree", find(without(tree, allowed)));
}

(async () => {
  const browser = await chromium.launch();
  const available = modes.list.filter((m) => m.available).map((m) => m.id);
  let checked = 0;

  for (const variant of ["daily", "practice"]) {
    for (const modeId of available) {
      const where = modeId + " (" + (variant === "daily" ? "Daily" : "Unlimited") + ")";
      const { ctx, page, errors } = await setUp(browser, variant);
      await page.click("[data-play='" + modeId + "']");
      await page.waitForTimeout(700);
      let { run, it } = await currentItem(page, modeId, variant);

      // 1. Zoomed in wherever the view is.
      await zoomAround(page, 9);
      await page.waitForTimeout(300);
      await scan(page, where + ", zoomed in", it);

      // 2. Centered on the answer: save a pin there and reload, which flies
      // to the pin, then zoom all the way in.
      await page.evaluate(([id, v, at]) => {
        const key = "cebear:v1:bearings:" + (v === "daily" ? "d:" : "u:") + id;
        const raw = JSON.parse(localStorage.getItem(key));
        const r = v === "daily" ? raw : raw.run;
        r.pending = { pin: at, hint: false };
        localStorage.setItem(key, JSON.stringify(raw));
      }, [modeId, variant, it.center]);
      await page.reload();
      await page.waitForTimeout(700);
      await page.evaluate(() => window.__drawn.splice(0));
      await zoomAround(page, 9);
      await page.waitForTimeout(300);
      await scan(page, where + ", on the answer", it);

      // 3. After Confirm the answer's name is drawn.
      await page.click("[data-confirm]");
      await page.waitForTimeout(1500);
      const drawn = await page.evaluate(() => window.__drawn.splice(0));
      if (!drawn.includes(it.name)) problems.push(where + ": the answer's name wasn't drawn after Confirm (" + it.name + ")");
      const card = await page.textContent("[data-result-name]");
      if (card !== it.title) problems.push(where + ": the result card says " + JSON.stringify(card) + ", not " + JSON.stringify(it.title));

      // 4. The next round shows nothing of the last answer. (What was drawn
      // up to the click belongs to the result.)
      await page.evaluate(() => {
        document.querySelector("[data-next]").click();
        window.__drawn.splice(0);
      });
      await page.waitForTimeout(900);
      ({ run, it } = await currentItem(page, modeId, variant));
      await zoomAround(page, 6);
      await page.waitForTimeout(300);
      await scan(page, where + ", next round", it);

      if (errors.length) problems.push(where + ": page errors: " + errors.join("; "));
      checked++;
      await ctx.close();
    }
  }

  // Study mode labels countries.
  {
    const { ctx, page } = await setUp(browser, "practice", { "bearings:v": 2, "bearings:prefs": { study: true, length: 5, tried: [], screen: "modes" } });
    await page.click("[data-play='country']");
    await page.waitForTimeout(700);
    await zoomAround(page, 4);
    await page.waitForTimeout(400);
    const drawn = await page.evaluate(() => window.__drawn.splice(0));
    const shown = find(drawn.join(" \n "));
    if (shown.length < 3) problems.push("Study mode: expected country names on the globe, saw " + shown.length);
    const badge = await page.isVisible("[data-study-badge]");
    if (!badge) problems.push("Study mode: the 'not counted' badge isn't showing");
    await ctx.close();
  }

  await browser.close();
  console.log("Checked " + checked + " mode runs against " + names.size + " place names.");
  if (problems.length) {
    console.log("\nPlace names showing during rounds:\n  " + problems.join("\n  "));
    process.exit(1);
  }
  console.log("No place names show during rounds. Study mode labels countries.");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
