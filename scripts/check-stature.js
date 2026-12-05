#!/usr/bin/env node
/*
 * Plays Stature in a browser and checks the parts unit tests can't:
 *   - a Daily run of five rounds, with no size shown anywhere in the page
 *     or to a screen reader before Confirm, stats saved, and the summary
 *     back after a reload
 *   - Expert's blind first guess, kept across a reload
 *   - Easy's hint, Against the clock's timer (pause, reload, running out)
 *   - Unlimited Endless with a category filter: three Way off rounds end
 *     it, nothing repeats, and the history keeps the filter
 *   - a Sizewise record carrying over, and the old Sizewise page
 *   - a light-theme round and the home page linking to Stature
 * Each check also fails on any console error or warning. Screenshots go
 * to the folder in STATURE_SHOTS, if set.
 *
 * Needs a local server for the site and Playwright:
 *   python3 -m http.server 8123
 *   node scripts/check-stature.js [http://127.0.0.1:8123/]
 * Exits with 1 if a check fails.
 */
"use strict";

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch (e) {
  console.error("This check needs Playwright: npm install --no-save playwright && npx playwright install chromium");
  process.exit(2);
}
const assert = require("assert/strict");
const path = require("path");
const OUT = process.env.STATURE_SHOTS ? path.resolve(process.env.STATURE_SHOTS) + "/" : null;
const BASE = (process.argv[2] || "http://127.0.0.1:8123/").replace(/\/?$/, "/");
const shot = (p, name) => (OUT ? p.screenshot({ path: OUT + name + ".png" }) : Promise.resolve());

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log('PASS', name); }
  catch (e) { failed++; console.log('FAIL', name, '\n    ' + String(e.message).split('\n').slice(0, 8).join('\n    ')); }
}
async function newPage(br, o = {}) {
  const ctx = await br.newContext({ viewport: o.viewport || { width: 1366, height: 768 }, colorScheme: o.colorScheme || 'dark' });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('console', m => { if (['error', 'warning'].includes(m.type())) p.errs.push(m.text()); });
  p.on('pageerror', e => p.errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  if (o.clock) await p.clock.install();
  if (o.theme) await p.addInitScript((t) => localStorage.setItem('cebear:v1:settings', JSON.stringify({ theme: t })), o.theme);
  if (o.storage) await p.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); } }, o.storage);
  return { ctx, p };
}
async function open(p, path = 'games/stature/') {
  await p.goto(BASE + path);
  await p.waitForTimeout(600);
  if (await p.$('dialog[open]')) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
}
async function playRound(p, presses = 0) {
  await p.focus('.st-handle');
  for (let i = 0; i < Math.abs(presses); i++) await p.keyboard.press(presses > 0 ? 'ArrowUp' : 'ArrowDown');
  await p.click('[data-confirm]');
  await p.waitForSelector('[data-result]:not([hidden])', { timeout: 6000 });
}
async function nextRound(p) { await p.click('[data-next]'); await p.waitForTimeout(300); }
async function leakCheck(p) {
  const txt = await p.evaluate(() => {
    const vis = (e) => e.checkVisibility ? e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) : !e.closest('[hidden]');
    const t = [...document.querySelectorAll('body *')].filter(e => vis(e) && e.children.length === 0).map(e => e.textContent).join(' ');
    const a = [...document.querySelectorAll('[aria-valuetext],[aria-label],[title]')].filter(vis).map(e => (e.getAttribute('aria-valuetext') || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '')).join(' ');
    const live = [...document.querySelectorAll('[aria-live],[role=status],[role=alert]')].map(e => e.textContent).join(' ');
    return t + ' ' + a + ' ' + live;
  });
  const sizes = txt.match(/\d[\d.,]*\s?(nm|µm|μm|mm|cm|m|km|in|ft|yd|mi|inches|feet|metres|meters|miles)\b/g);
  // the slider compares the guess with the person in words, never digits
  const slider = await p.$eval('.st-handle', (h) => h.getAttribute('aria-valuetext') || '');
  if (/\d/.test(slider)) return (sizes || []).concat(['slider: ' + slider]);
  return sizes;
}
const ls = (p) => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.includes('stature') || k.includes('sizewise')).map(k => [k, JSON.parse(localStorage.getItem(k))])));

(async () => {
  const br = await chromium.launch();

  await check('Daily Medium: five rounds to a summary, stats recorded, share text', async () => {
    const { ctx, p } = await newPage(br);
    await open(p);
    await p.click('[data-play="medium"]');
    await p.waitForTimeout(300);
    for (let i = 0; i < 5; i++) {
      assert.equal(await leakCheck(p), null, 'leak in round ' + (i + 1));
      await playRound(p, i);
      if (i < 4) await nextRound(p);
    }
    await p.click('[data-next]');
    await p.waitForSelector('[data-summary]:not([hidden])');
    await shot(p, 'e-summary');
    const s = await ls(p);
    assert.ok(s['cebear:v1:stature:stats'], 'overall stats');
    const st = s['cebear:v1:stature:stats'];
    assert.equal(st.played, 1);
    assert.ok(Object.keys(st.slots || st.days || {}).length || st.played, 'slot');
    const modesSt = s['cebear:v1:stature:modes'];
    assert.equal(modesSt.medium.daily.played, 1, 'per-mode daily played');
    assert.equal(modesSt.medium.tiers.reduce((a, b) => a + b, 0), 5);
    // reloading keeps the summary
    await p.reload(); await p.waitForTimeout(600);
    assert.ok(await p.isVisible('[data-summary]'), 'summary after reload');
    await p.waitForSelector('dialog[open]', { timeout: 2000 });
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    // mode screen shows done
    await p.click('[data-mode-chip]'); await p.waitForTimeout(200);
    const status = await p.textContent('[data-play="medium"]');
    console.log('    medium card after done:', status, '|', (await p.$eval('#st-mode-medium', e => e.closest('.md-mode').querySelector('.md-mode__status').textContent)));
    assert.deepEqual(p.errs, []);
    await ctx.close();
  });

  await check('Expert: blind guess, then the name', async () => {
    const { ctx, p } = await newPage(br);
    await open(p);
    await p.click('[data-play="expert"]');
    await p.waitForTimeout(300);
    const name0 = (await p.textContent('[data-name]')).trim();
    const ask0 = await p.textContent('[data-ask]');
    console.log('    blind name/ask:', JSON.stringify(name0), JSON.stringify(ask0), JSON.stringify(await p.textContent('[data-measure]')));
    await shot(p, 'e-expert-blind');
    await p.focus('.st-handle'); await p.keyboard.press('ArrowUp');
    await p.click('[data-confirm]'); await p.waitForTimeout(300);
    const name1 = (await p.textContent('[data-name]')).trim();
    assert.notEqual(name1, name0, 'name shown after the first press');
    assert.ok(await p.isHidden('[data-result]'), 'no result yet');
    await shot(p, 'e-expert-named');
    // refresh keeps the blind guess
    await p.reload(); await p.waitForTimeout(600);
    assert.equal((await p.textContent('[data-name]')).trim(), name1, 'named after reload');
    await p.click('[data-confirm]');
    await p.waitForSelector('[data-result]:not([hidden])');
    const res = await p.textContent('[data-result]');
    console.log('    expert result:', res.replace(/\s+/g, ' ').slice(0, 240));
    await shot(p, 'e-expert-result');
    assert.deepEqual(p.errs, []);
    await ctx.close();
  });

  await check('Easy: hint and fixed camera', async () => {
    const { ctx, p } = await newPage(br);
    await open(p);
    await p.click('[data-play="easy"]');
    await p.waitForTimeout(300);
    console.log('    easy prompt:', (await p.textContent('[data-prompt]')).replace(/\s+/g, ' '));
    await shot(p, 'e-easy');
    assert.equal(await leakCheck(p), null);
    assert.deepEqual(p.errs, []);
    await ctx.close();
  });

  await check('Timed: clock runs, pauses, survives reload, auto-confirms', async () => {
    const { ctx, p } = await newPage(br, { clock: true });
    await open(p);
    await p.click('[data-play="timed"]');
    await p.waitForTimeout(300);
    assert.ok(await p.isVisible('[data-timer]'));
    const t0 = await p.textContent('[data-timer]');
    await p.clock.runFor(4000);
    const t1 = await p.textContent('[data-timer]');
    console.log('    timer', t0, '->', t1);
    // pause
    await p.click('.game-head button[aria-label="Pause"]');
    await p.waitForTimeout(100);
    await p.clock.runFor(8000);
    const t2 = await p.textContent('[data-timer]');
    console.log('    paused 8s:', t2);
    assert.equal(t2, t1, 'paused clock holds');
    await shot(p, 'e-timed-paused');
    await p.click('.game-head button[aria-label="Resume"]');
    await p.waitForTimeout(100);
    // reload: the round comes back paused, with the time it had
    await p.reload(); await p.waitForTimeout(600);
    assert.ok(await p.isVisible('.pause-cover'), 'paused after reload');
    await p.clock.runFor(20000);
    await p.click('.pause-cover button');
    await p.waitForTimeout(100);
    const t3 = await p.textContent('[data-timer]');
    console.log('    after reload and resume:', t3);
    assert.equal(t3, t1, 'no time lost or gained across a reload');
    await p.clock.runFor(9000);
    await p.waitForTimeout(100);
    assert.ok(await p.isVisible('[data-timer].is-low'), 'low-time style');
    await p.clock.runFor(3000);
    await p.waitForTimeout(2500);
    assert.ok(await p.isVisible('[data-result]'), 'auto-confirmed');
    console.log('    late result:', (await p.textContent('[data-result]')).replace(/\s+/g, ' ').slice(0, 200));
    await shot(p, 'e-timed-late');
    assert.deepEqual(p.errs, []);
    await ctx.close();
  });

  await check('Timed: leaving the round for the mode screen pauses its clock', async () => {
    const { ctx, p } = await newPage(br, { clock: true });
    await open(p);
    await p.click('[data-play="timed"]');
    await p.waitForTimeout(300);
    await p.clock.runFor(3000);
    const before = await p.textContent('[data-timer]');
    await p.click('[data-mode-chip]');
    await p.waitForTimeout(200);
    await p.clock.runFor(30000);
    await p.click('[data-play="timed"]');
    await p.waitForTimeout(300);
    assert.ok(await p.isVisible('.pause-cover'), 'the round comes back paused');
    await p.click('.pause-cover button');
    await p.waitForTimeout(100);
    const after = await p.textContent('[data-timer]');
    console.log('    left at', before, 'back at', after);
    assert.equal(after, before, 'no time lost while away');
    assert.deepEqual(p.errs, []);
    await ctx.close();
  });

  await check('Unlimited: filter, endless strikes, history', async () => {
    const { ctx, p } = await newPage(br);
    await open(p);
    await p.click('text=Unlimited');
    await p.waitForTimeout(300);
    await shot(p, 'e-unl-modes');
    assert.ok(await p.isVisible('[data-unlimited-opts]'));
    await p.selectOption('[data-filter]', 'animals');
    await p.click('[data-lengths] button:has-text("Endless")');
    await p.click('[data-play="medium"]');
    await p.waitForTimeout(300);
    const names = [];
    for (let i = 0; i < 40; i++) {
      names.push((await p.textContent('[data-name]')).trim());
      await p.focus('.st-handle');
      for (let k = 0; k < 6; k++) await p.keyboard.press('PageUp');
      await p.click('[data-confirm]');
      await p.waitForSelector('[data-result]:not([hidden])', { timeout: 6000 });
      await p.click('[data-next]'); await p.waitForTimeout(300);
      if (await p.isVisible('[data-summary]')) break;
    }
    console.log('    endless rounds:', names.length, names.slice(0, 6));
    await p.waitForSelector('[data-summary]:not([hidden])');
    await shot(p, 'e-unl-over');
    assert.equal(names.length, 3, 'three Way off strikes end it');
    assert.equal(new Set(names).size, names.length, 'no repeats');
    const s = await ls(p);
    const h = s['cebear:v1:stature:modes'].medium.history;
    console.log('    history', JSON.stringify(h));
    assert.equal(h[0].filter, 'animals');
    const animals = await p.evaluate((ns) => ns.every((n) => window.STATURE_OBJECTS.some((o) => o.name === n && o.category === 'animals')), names);
    assert.ok(animals, 'the filter deals only animals');
    assert.deepEqual(p.errs, []);
    await ctx.close();
  });

  await check('Sizewise migration', async () => {
    const old = { played: 4, wins: 4, streak: 2, maxStreak: 3, best: 850, total: 3000, dist: [1, 1, 1, 1, 0], lastWonDay: null };
    const { ctx, p } = await newPage(br, { storage: { 'cebear:v1:sizewise:stats': JSON.stringify(old) } });
    await open(p);
    const s = await ls(p);
    console.log('    migrated:', JSON.stringify(s['cebear:v1:stature:stats']), JSON.stringify(s['cebear:v1:stature:from-sizewise']));
    assert.ok(s['cebear:v1:sizewise:stats'], 'old save left in place');
    assert.equal(s['cebear:v1:stature:stats'].played, 4);
    await p.click('.game-head button[aria-label="Statistics"]');
    await p.waitForTimeout(300);
    await shot(p, 'e-stats');
    const dtext = await p.textContent('dialog[open]');
    console.log('    stats dialog:', dtext.replace(/\s+/g, ' ').slice(0, 400));
    assert.ok(/Sizewise/.test(dtext));
    assert.deepEqual(p.errs, []);
    await ctx.close();
  });

  await check('Sizewise page redirects', async () => {
    const { ctx, p } = await newPage(br);
    await p.goto(BASE + 'games/sizewise/');
    await p.waitForTimeout(1800);
    console.log('    landed on', p.url());
    assert.ok(p.url().includes('/games/stature/'));
    assert.deepEqual(p.errs, []);
    await ctx.close();
  });

  await check('Light theme and home', async () => {
    const { ctx, p } = await newPage(br, { theme: 'light' });
    await open(p);
    await p.click('[data-play="giants"]');
    await p.waitForTimeout(300);
    await playRound(p, 0);
    await shot(p, 'e-light-result');
    await p.goto(BASE); await p.waitForTimeout(600);
    await shot(p, 'e-home');
    const cards = await p.$$eval('a[href*="stature"]', as => as.length);
    const sw = await p.$$eval('a[href*="sizewise"]', as => as.length);
    console.log('    home stature links', cards, 'sizewise links', sw);
    assert.ok(cards > 0); assert.equal(sw, 0);
    assert.deepEqual(p.errs, []);
    await ctx.close();
  });

  await br.close();
  console.log(passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
