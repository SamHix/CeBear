# Plan: Bearings modes and a new endless runner

This plan covers two pieces of work on cebear:

- **Part A** upgrades Bearings, the globe game, with a mode select screen and per-mode data, scoring and stats.
- **Part B** adds a new endless runner called Hightail.

Progress and mistakes found along the way go in `AUDIT.md`. Facts I couldn't confirm go in `NEEDS_REVIEW.md`.

## 1. The codebase today

- **Stack.** Plain HTML, CSS and JavaScript with no build step and no framework. There's a strict CSP on every page (no inline scripts or styles).
- **Module pattern.** Modules are UMD, so pure logic loads in the browser and in Node tests (`node --test tests/*.test.js`).
- **Shared shell** (`js/cebear.js`), exposed as `window.CB`:
  - **Storage.** `CB.store` saves JSON in localStorage under `cebear:v1:` and survives blocked or corrupted storage.
  - **Settings.** `CB.settings` keeps a whitelisted settings object. Its `cb:settings` event drives the theme, colorblind colors, reduce motion, sound, hard mode and units.
  - **Game frame.** `CB.game.setup` builds every game's header (Daily / Practice toggle, tools, help, stats), the stats and result dialog, daily status for the home page, midnight rollover and first-visit help.
  - **Stats.** These live in `<game>:stats` in the shape set by `core.cleanStats`. Streaks key on `recorded` entries written as `"day:slot"`.
  - Also: `CB.ui` (elements, dialogs, toasts, live region), `CB.sound` (small Web Audio tones) and `CB.fx` (animations that respect reduce motion).
- **Pure helpers** (`js/core.js`): dates, the seeded random generator (mulberry32 with FNV-1a seeds), and stats math.
- **Registry** (`js/games.js`): the list of games. The sidebar, home cards and routing are all built from it (`games/<id>/index.html`).
- **Home page** (`js/home.js`): cards with SVG art, daily status ("New today", "In progress", "Solved today"), streaks, the "Continue" card and the week tracker.
- **Bearings** today, in `games/bearings/`:
  - `bearings-config.js` holds the constants.
  - `bearings-core.js` has distances, point-in-polygon, nearest edge, scoring, the daily pick, Unlimited dealing and save cleaning.
  - `bearings-globe.js` is the d3-geo orthographic canvas renderer with pointer, pinch, wheel and keys.
  - `bearings.js` is the controller.
  - `borders.js` holds Natural Earth 1:50m shapes, built by `scripts/build-bearings.js`.
  - `places.js` has 223 countries, 339 cities and 184 landmarks.
  - Validators and tests: `scripts/validate-bearings.js`, `scripts/bearings-days.js` and `tests/bearings.test.js`.
- **The label problem.** Country names are drawn on the globe from zoom 1.9 during rounds. Only the target country's own label is hidden, and an "Expert: no labels" setting turns them all off. In City, Landmark and every new mode, those labels give answers away.

## 2. Part A: Bearings modes

### 2.1 Mode list

Every mode has its own data pool, accent color, icon and scoring config in `bearings-modes.js`. Each has Daily (5 rounds, the same for everyone) and Unlimited (5, 10 or Endless), plus its own best scores and stats.

| # | Mode | Rating | Pool and data source | Scoring (max / K / full-marks radius) |
|---|------|--------|----------------------|---------------------------------------|
| 1 | Country | Easy | 223 countries, Natural Earth admin-0 1:50m | 200 / 1500 km / inside the border; small-country fair zone of 100 km of open sea |
| 2 | Capital | Easy | National capitals from Natural Earth populated places (`adm0cap`). Countries with split or disputed capitals are left out (listed in NEEDS_REVIEW) | 200 / 1200 / 15 km |
| 3 | City | Medium | Existing 339 cities, minus those that are capitals (they move to Capital) | 200 / 1000 / 10 km |
| 4 | Landmark | Hard | Existing 184 landmarks | 200 / 1000 / 5 km |
| 5 | Flag | Medium | Flags drawn as original SVG from a small flag description format I write, for countries whose flags are simple geometry (stripes, crosses, triangles, discs, stars). Flags with coats of arms or detailed seals are left out, as are near-identical pairs (Chad and Romania, Indonesia and Monaco). Each flag id must match a country id | as Country |
| 6 | Variety | Medium | Countries, capitals, cities and landmarks, a different type each round | each type's own config |
| 7 | Water | Hard | Seas, gulfs, bays, straits and channels from Natural Earth marine polygons, and large lakes from Natural Earth lakes. Names in active naming disputes are left out | 200 / 1200 / inside the polygon; otherwise distance to its nearest edge |
| 8 | Island | Hard | Islands and island groups from Natural Earth geographic regions polygons. Disputed islands and names that are also country names are left out | 200 / 1200 / inside; small-island fair zone of 50 km |
| 9 | Peaks and rivers | Hard | Peaks from Natural Earth elevation points, mountain ranges from Natural Earth region polygons, rivers from Natural Earth river centerlines | peaks 200 / 800 / 10 km; ranges inside the polygon; rivers within 25 km of the course |
| 10 | Blind | Expert | Country and City pools, with borders hidden at every zoom (coastlines only) | 300 / 1200; countries inside the border; cities 10 km |
| 11 | Clue | Expert | Countries with three progressive clues I write myself | starts at 300 max; each extra clue revealed lowers it (300, 225, 150) |
| 12 | Halfway | Hard | Pairs of well-known cities. Find the great-circle midpoint | 200 / 900 / 50 km |
| 13 | Antipode (new) | Expert | Well-known cities. Find the point on the exact opposite side of Earth | 250 / 1200 / 50 km |
| 14 | Coordinates (new) | Hard | A latitude and longitude to find, with the grid always shown | 200 / 600 / 25 km |

**Neighbors, choice made: Halfway.** "Find a country that borders X" depends on adjacency taken from simplified borders. That data:

- misses tiny borders, such as Spain and Morocco at Ceuta and Melilla;
- includes disputed ones, such as India and Afghanistan through Kashmir;
- changes with politics.

The midpoint of two named places is pure math, so it's always correct and neutral, and it tests the same feel for where places are relative to each other.

**Modes not added, and why:**

- **Time zone.** Natural Earth's time zones are nominal bands, not the legal zones people live by (which also change), so "find a place in UTC+5:45" could be marked wrong when it's right.
- **River source or mouth.** Natural Earth river lines aren't reliably drawn from source to mouth, and the "source" of many rivers is itself debated. Scoring by distance to the river's course is accurate and fair, so Peaks and rivers does that instead.

**Hints.** One hint per round. Its cost is set per mode in the config.

**Endless strikes.** The strike distance is set per mode.

### 2.2 Screens

**Mode select.** This shows first, over a dimmed, still globe:

- The header's Daily / Unlimited toggle picks the variant.
- In Unlimited, a row offers the run length (5, 10, Endless) and a Study mode switch (off by default).
- 14 cards in a grid. Each has an icon, name, one-line description, rating chip, best score for the variant, and a Play button ("Continue" for a run in progress).
- The last-played mode is highlighted. A "Recommended for you" tag goes on the first mode the player hasn't tried yet.
- At 1366×768 the grid fits without scrolling. On small screens the grid scrolls inside its panel; the page itself never scrolls.

**During a round.**
- A header strip shows the mode name and icon, the round count and the score.
- A "Modes" tool returns to the mode select. Runs are kept per mode, so nothing is lost.

**Result card, summary and share text.** These name the mode, for example "cebear Bearings Capital No. 3".

**Stats dialog.**
- A mode switcher, with "All modes" first.
- Per mode: played, best, average and streak for Daily; a distance histogram (rounds by distance band); and Unlimited best scores and history.
- Overall: totals across modes, the any-mode streak, and the overall histogram.

### 2.3 No giveaway labels (A2)

- **Nothing named during a round.** No names are drawn on the canvas, and the globe's `aria-label` is generic.
  - Pin announcements give latitude and longitude, never the country under the pin.
  - Old result and summary text is cleared when a round starts.
  - Round pips carry points only, never names.
- **After Confirm.** The true place's name is drawn next to its marker for that round only.
- **Flag, Clue and Coordinates prompts.** These never contain the answer's name. A flag's accessible description is its design ("Three vertical stripes: green, white, red").
- **Study mode** (Unlimited only, off by default). Country names show from zoom 1.9. Results are marked "Study" and don't count toward best scores, history or streaks. A banner says so.
- **The old "Expert: no labels" setting** is removed, since no labels is now the rule.
- **Automated check** (`scripts/check-bearings-labels.js`), run with Playwright. For every mode, in Daily and Unlimited, it:
  1. starts a round;
  2. zooms in on the target and elsewhere;
  3. records every `fillText` and `strokeText` call through an init-script patch;
  4. scans all DOM text and attributes and the accessibility snapshot for every place name in every pool (word-bounded, ignoring case);
  5. allows only what the prompt is meant to show;
  6. fails on any hit.

  It also checks that the name does appear after Confirm, and that Study mode does draw labels.

### 2.4 Data quality (A3)

- `scripts/build-bearings-modes.js` builds `water.js`, `islands.js`, `peaks.js`, `capitals.js` and the other mode pools from Natural Earth, with curated lists. Output is committed, and nothing is fetched at runtime.
- `scripts/validate-bearings.js` grows a report for each mode. It checks:
  - required fields and coordinate ranges;
  - duplicate ids and names;
  - that every city, landmark and capital point is inside its stated country's polygon (mismatches are listed, never fixed silently);
  - that every flag id has a country and a flag spec;
  - that polygons and lines exist and are valid;
  - pool sizes.
- `scripts/bearings-days.js` prints the next 30 days for every mode.
- Tests cover each mode's scoring boundaries, small countries and islands, multi-part countries, the 180° meridian, midpoint and antipode math, the daily pick, and save migration.

### 2.5 Saved data and migration (A4)

**New keys** (all `cebear:v1:` prefixed):

- `bearings:v` holds the data version (2).
- `bearings:run:<mode>:daily` and `bearings:run:<mode>:unlimited` hold the runs.
- `bearings:mode-stats` holds per-mode stats: `{ <mode>: { daily: {...}, unlimited: {...} } }`.
- `bearings:prefs` holds `{ lastMode, length, study, tried: [] }`.

**What stays:**

- `bearings:stats` remains the overall daily record, so the home streak and week tracker keep working. It's migrated from a 1,000-point total to a percentage.
- `bearings:today` keeps the home status.

**Old to new:**

| Old | New |
|-----|-----|
| `bearings:stats` | Variety mode's daily stats, plus the overall record in percent |
| `bearings:daily` | Variety's daily run for its day |
| `bearings:unlimited` run, history and best (by kind) | Variety, or Country, City or Landmark for runs filtered to one kind |

Migration runs once, and corrupted values fall back to empty. Tests cover old-format, empty and corrupted data.

## 3. Part B: Hightail, an endless runner

- **Name:** Hightail.
- **Tagline:** "Jump the logs, duck the birds, and see how far the bear gets."
- **Group:** Classics.
- **Accent:** a new color chosen with `scripts/check-accents.js`.
- **Icon:** a bear mid-leap over a log, as a 24×24 stroke icon.

### 3.1 Art direction

A flat, modern style built from rounded shapes, drawn on canvas with no image files.

- **The bear.** Warm brown with a lighter muzzle. A rounded body with ears. A 4-frame leg cycle, squash on landing and stretch on takeoff, and a startled pose when it crashes.
- **Biomes.** They change with distance and loop:
  1. Pine forest
  2. Snowy peaks
  3. Aurora tundra
  4. Autumn hills

  Each has 3 parallax layers (far ridges, mid hills or trees, near ground details) plus moving clouds.
- **Day and night.** The sky, light and ground colors blend smoothly. Night brings stars and a moon.
- **Obstacle colors.** Obstacles use a two-tone "ink" (a dark fill with a light rim) chosen to keep at least 3:1 contrast against every sky and ground color in every biome and every phase. A unit test checks this.
- **Obstacles.**
  - Logs, rocks and stumps in several widths, in groups of 1 to 3.
  - Birds at three heights: high (safe while running), medium (duck) and low (jump).
  - Hanging branches at medium height (duck).
- **Accessibility options.** High-contrast mode (stronger outlines and plain backgrounds) and a colorblind-safe palette, both set in Settings.

### 3.2 Physics (in `hightail-config.js`, logical pixels and seconds)

**World**

- The logical view is 1000 × 360, and the ground line is at y = 300.
- The simulation runs on a fixed 1/120 s step with an accumulator, so 30, 60 and 144 fps play the same.
- Rendering interpolates between steps.

**Speed**

- Speed starts at 380 px/s and accelerates at 9 px/s² up to 920 px/s, about 60 s to top speed.
- Score is distance ÷ 40, so about 10 points a second at the start.

**Jumping**

- Gravity is 3,000 px/s² and the jump starts at 980 px/s.
- Holding the jump key uses 0.45× gravity for up to 0.20 s while rising. Releasing early cuts upward speed to 380 px/s, for a short hop.
- Holding Down in the air uses 2.6× gravity (fast fall).
- With these numbers, a short hop rises about 100 px and a full jump about 190 px.

**Hitboxes** (in config, inset about 15% from the visuals)

- Running: 46 × 50
- Ducking: 62 × 30
- Jumping: 44 × 46
- The debug overlay is toggled with H, and is always on in Practice.

### 3.3 Spawning (fair by construction)

- **The course is a pure function of seed and distance.** Speed depends only on distance, so the obstacles are fixed world positions. Daily Run seeds from the date, which makes the course identical for everyone and on every replay.
- **Minimum gap.** It scales with speed: `gap ≥ speed × (full-jump airtime + 0.18 s reaction) + width`, plus a random extra. Bird-to-log gaps also allow time to un-duck and jump.
- **Introducing obstacle types gradually.**
  - Under 200 points: only single small logs and rocks.
  - From 200: pairs.
  - From 350: high birds (harmless).
  - From 500: medium birds and branches (duck).
  - From 700: low birds (jump).
  - From 900: triples.
- **Proof.** A planner solves each generated course, searching jump times, hold lengths and ducks. Tests prove a path exists for thousands of seeded courses at every speed. A headless bot (`scripts/hightail-bot.js`) plays thousands of runs with a look-ahead policy and reports any course it couldn't survive, with the reason.

### 3.4 Modes, scoring and storage

- **Endless** is the main mode and the default. It's the header's second tab, named "Endless".
- **Daily Run:**
  - The same seeded course for everyone that day. Unlimited attempts; the best of the day is kept.
  - The home card shows "Best today 01234".
  - Midnight mid-run finishes that run on its own day's course, then the next run uses the new day's course.
- **Practice** (a switch in Settings): hitbox overlay on, a start-speed slider, and scores never saved.
- **Score display:** current and high score at the top, zero-padded to 5 digits. Every 100 points brings a chime and a brief score flash (no flash with reduce motion).
- **Stats:**
  - best score, games played, average score, total distance, and the last 20 runs, in the stats dialog;
  - Daily Run best per day and the streak;
  - share text with the score, the site name and an emoji row.
- **Cosmetic unlocks** (if they can be done cleanly): honey (1,000), polar (2,500) and midnight (5,000) bear colors. Cosmetic only.

### 3.5 Controls and edge cases

**Controls**

- Space, Up or W jumps. Down or S ducks (and fast-falls in the air).
- Click or tap jumps; a swipe down ducks.
- The first press starts a run. After a crash, Space, Enter or R restarts after a 300 ms guard, so a held key doesn't restart by accident.

**Edge cases**

- Key repeat is ignored, so holding Space doesn't keep re-jumping.
- A blur or a hidden tab pauses the game. Returning shows a 3-2-1 countdown.
- Pressing jump and duck together: duck wins on the ground, and jump is buffered.
- Resizing mid-run rescales without restarting.
- A throttled tab clamps dt, so the bear never tunnels through obstacles.
- Storage that's off or corrupted falls back to defaults.

**Performance**

- Objects come from fixed pools, and particles are capped at 48.
- The render loop allocates nothing per frame.

**Audio**

- Web Audio only, created on the first user gesture.
- Sounds: jump, duck, land, milestone, crash and new best, with a volume slider.

### 3.6 Code layout

- **Files** in `games/hightail/`:
  - `hightail-config.js`
  - `hightail-core.js` (pure logic: physics, spawner, collisions, score, seeded daily; no DOM)
  - `hightail-solver.js` (the path finder)
  - `hightail-art.js` (the renderer)
  - `hightail-audio.js`
  - `hightail.js` (the controller)
  - `index.html`
  - `hightail.css`
- **Tests and tools:** `tests/hightail.test.js` and `scripts/hightail-bot.js`.

## 4. Order of work

1. **(a)** Bearings mode framework: the modes config, mode select, per-mode runs and stats, migration, and frame hooks (`statsBody`, `defaultMode`).
2. **(b)** Label hiding, Study mode, and the automated label check.
3. **(c)** Modes one at a time: Country, Capital, City, Landmark, Variety, Blind, Halfway, Antipode, Coordinates, Water, Island, Peaks and rivers, Flag, Clue. Each gets data, a validator report, tests and a playthrough.
4. **(d)** Hightail engine, tests, solver and bot.
5. **(e)** Hightail art, sound, UI and polish.
6. **(f)** Integration: sidebar, home, Settings, Credits, help, README and TESTING.
7. Three final audit passes: correctness, then UX and accessibility, then performance and robustness.

Each stage ends with tests, validators, a headless playthrough, an entry in AUDIT.md, a commit and a push.

## 5. Risks

| Risk | Mitigation |
|------|-----------|
| Flag artwork wrong in a color, order or ratio | Only geometric flags. Each spec is double-checked, a contact sheet is reviewed by eye, and a script compares each flag offline against an MIT-licensed reference set from npm (never shipped). Doubtful ones go in NEEDS_REVIEW |
| Clue facts wrong or unfair | Only well-established facts, three tiers from vague to near-giveaway. Anything uncertain goes in NEEDS_REVIEW |
| Natural Earth names that are dated, local or disputed (Sea of Japan, Persian Gulf, Gulf of Mexico, Falklands, Kurils, Spratlys, Taiwan) | Leave them out of the pools, with a list in NEEDS_REVIEW |
| Capitals that changed or are split (Burundi, Bolivia, Netherlands, South Africa, and others) | Leave them out, and list them |
| Range polygons are rough areas | Score by "inside or near", and only use well-known ranges |
| A name leaking during a round (canvas, DOM, accessibility tree) | The automated scan for every mode, run in CI-style before each commit |
| Saved data broken by the new structure | A versioned migration with tests for old-format, empty and corrupted input; old keys are left in place |
| Performance on Chromebooks (globe plus 14 modes of data) | Pools load lazily per mode. Polygons are simplified at build time, and draw time is measured with a throttled CPU |
| 14 cards not fitting at 1366×768 | A 5×3 grid of compact cards, checked by the layout script at 11 sizes |
| An impossible runner course | Fair spawning by construction, plus a solver proof and bot runs |
| Frame-rate dependence | Fixed-step simulation, with tests that step at 30, 60 and 144 Hz and compare positions |
| Audio starting before a gesture | The AudioContext is created only inside a user event handler |
