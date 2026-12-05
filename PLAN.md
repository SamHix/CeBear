# Plan: Stature (replaces Sizewise) and Ballpark modes

This plan covers two pieces of work on cebear:

- **Part A** replaces Sizewise, the slider game, with **Stature**. In Stature you drag an object bigger or smaller until it's the right size next to a human silhouette.
- **Part B** adds a mode select screen and difficulty modes to Ballpark.

Progress and mistakes found along the way go in `AUDIT.md`. Facts I couldn't confirm go in `NEEDS_REVIEW.md`. Earlier plans (Bearings modes, Hightail) are in the git history of this file.

## 1. The codebase today

- **Stack.**
  - Plain HTML, CSS and JavaScript, with no build step and no framework.
  - Each page has a strict CSP: no inline scripts and no inline `style` attributes. Setting `element.style` from JavaScript is allowed.
  - Logic modules are UMD, so the same file runs in the browser and in Node tests (`npm test`, which runs `node --test`).
- **Shell** (`js/cebear.js`, exposed as `window.CB`):
  - `CB.store`: JSON in localStorage under `cebear:v1:`. It survives blocked or corrupted storage.
  - `CB.settings`: a whitelisted settings object, plus the `cb:settings` event.
  - `CB.ui`: elements, dialogs, toasts, the live region and the focus fallback.
  - `CB.sound` and `CB.fx`, which respect reduce motion.
  - `CB.stats`: daily stats in the shape of `core.cleanStats`.
  - `CB.game.setup`, the frame around every game: the header with the Daily / Unlimited switch, tools, help, stats and result dialog, the progress bar, pause, midnight rollover and first-visit help.
- **Registry** (`js/games.js`). It drives the sidebar, the games sheet, the home cards (art in `js/home.js`) and routing (`games/<id>/index.html`). `scripts/check-accents.js` checks accent contrast and distinctness.
- **Modes, as Bearings does them.**
  - A mode screen inside the stage, with a card per mode. A card has an icon, name, difficulty meter, one-line blurb, status, and a Play or Continue button.
  - Each mode has a Daily and an Unlimited run.
  - Per-mode stats are kept in `<game>:modes`. An overall record in percent is kept in `<game>:stats`, which feeds streaks and the home page.
  - The stats dialog has a mode picker.
  - A one-time migration moves the old keys over and leaves the originals untouched.
- **Sizewise** (`games/sizewise/`). Five items a day are guessed on a log `<input type=range>` from 0.1 µm to 10 million km. There are 160 items with notes. Its keys:
  - `sizewise:stats`: daily totals out of 1,000.
  - `sizewise:daily`, `sizewise:practice`, `sizewise:mode`, `sizewise:today` and `sizewise:help-seen`.
- **Ballpark** (`games/ballpark/`).
  - Five typed estimates a day. There are 130 questions: `b(id, question, answer, unit, explain, notes)`, with no difficulty or category.
  - Scoring is `100 × (1 − e/1.3)²` with e = |log10(guess/answer)|, and full marks within about 1 percent.
  - Keys: `ballpark:stats` (daily totals out of 500), `ballpark:daily`, `ballpark:practice` and `ballpark:mode`.

## 2. Shared pieces (written once, used by both games)

- **`js/modes-core.js`** (UMD, tested in Node). Holds the logic both games share:
  - per-mode stats (clean, record, Unlimited bests and history);
  - the overall record in percent;
  - an Unlimited deck that deals with no repeats until the pool runs out;
  - a seeded daily pick from a pool;
  - a deadline timer that runs on timestamps (start, remaining, pause and resume, expired);
  - helpers to clean run lengths.
- **`js/modes-ui.js`**. Builds the mode screen: the card grid, Unlimited options (run length, and filters a game passes in), and the stats body with its per-mode picker. It's written once and both games call it with their own config.
- **`css/modes.css`**. The mode screen and card styles, matching Bearings' cards so the site stays consistent. Bearings keeps its own copy; I won't refactor working code.

## 3. Part A: Stature

**Name:** Stature. **Tagline:** "Stretch it or shrink it until it stands true beside a person."

- **Accent:** `#FF9EC7`, a soft pink. `check-accents.js` passes it: it's at least 12 CIEDE2000 from every accent once Sizewise is retired, and dark text on it is AA.
- **Icon:** a small person beside a tall box with a corner arrow.
- **Group:** Intuition, taking Sizewise's place.

### 3.1 Replacing Sizewise safely

- Sizewise leaves the registry and Stature takes its place.
- `games/sizewise/index.html` becomes a small page that sends players to Stature. It uses a meta refresh plus a link, since inline scripts aren't allowed. Old links and bookmarks keep working.
- Sizewise's own code and tests are removed.
- Saved data: the `sizewise:*` keys are never deleted.
  - On Stature's first load, the old daily record moves into Stature's overall record in percent (scores out of 1,000 become percent; streaks and recorded days carry over).
  - A note in the stats says how many of the days came from Sizewise.
  - The registry gets a `retired` list, so the home page's week tracker still counts Sizewise days before Stature has ever been opened.

### 3.2 Art direction

- **Scene.** A soft scene on a gentle vertical gradient backdrop, with theme-aware light and dark versions. There's a ground line and a faint horizon.
  - A subtle grid steps with the camera: lines at powers of ten of the current view, so it helps judge scale. There are no labels during play.
- **Human.** An original, neutral, gender-free standing figure in a calm slate ink. It's exactly 1.7 m tall in the code (`HUMAN_HEIGHT = 1.7`).
  - A thin height marker sits beside it: a bracket with a tick at the head. Its number shows only after Confirm.
- **Objects.** Flat filled silhouettes in one ink (a deep plum in light mode, a pale pink in dark mode), all in the same simple, clean style.
  - Details are cut out in the backdrop color: windows, eyes, rings.
  - The colors are colorblind-safe: the guess ghost is a dashed outline and the truth is solid, so they never rely on color alone.
- **Drag handle.** A 44 px round grip at the object's top-right corner, with a diagonal double arrow. It has a hover ring, a pressed state and a focus ring. Its touch target is larger than the drawn circle.

### 3.3 Scale control and camera

- **State.** The guess is one number, `logS` = log10 of the guessed size in meters, along the object's measure.
  - It's clamped to a global range of 10⁻¹⁰ m to 10²⁷ m. The range is the same for every object, so the limits never point at an answer.
  - Easy mode has its own fixed range, explained below.
- **Drag** (mouse, touch, pen):
  - Pointer events with pointer capture, starting from the handle or anywhere on the scene.
  - Δ`logS` = (Δx − Δy) / `PX_PER_DECADE` (200 px per factor of 10), so moving up or right makes the object bigger.
  - It's relative, not absolute, so the camera moving can't feed back into the drag.
  - Holding Shift while dragging is five times finer.
- **Keyboard.** The handle is a focusable `role="slider"` with `aria-valuetext` that has no numbers during play ("bigger than the person", "about the same height", "much smaller"…):
  - arrows: ±0.01 decade (2.3%);
  - Shift + arrows: ±0.1 decade (26%);
  - Page Up / Page Down: ±1 decade;
  - Enter confirms.
- **Wheel.** Δ`logS` = −deltaY × 0.0015 (pixel deltas; line deltas are scaled), smoothed. Ctrl+wheel (browser zoom, or a trackpad pinch) is left alone.
- **Camera.** It depends only on the current guess and the object's drawn proportions, never on the answer.
  - The object's bottom-left corner is pinned to an anchor on the ground at a fixed screen point. The human stands just to its left. The only camera variable is zoom, in pixels per meter.
  - Base zoom puts the human at 40% of the usable height.
  - When the object outgrows a fit box (80% of the height, or the width to the right edge), the zoom becomes `fit`. The object then fills the view and the human shrinks toward a speck.
  - Below 1.5 px the human is drawn as a speck marker, so you can still see where it is.
- **Smoothing.** The displayed zoom eases toward its target in log space, with a time constant of about 110 ms. Reduce motion snaps it.
- **Tiny objects.** When the object is under about 28 px on screen, a magnified inset (a rounded panel with a leader line to the speck) shows it.
  - The magnified size moves in proportion to log size (a set number of pixels per decade), so dragging still visibly changes it.
  - The handle moves into the inset.
  - The inset never shows a magnification number.
- **Rendering.** SVG, with every coordinate computed in screen pixels in JavaScript, in double precision. World meters never go into the SVG, so 10⁻¹⁰ to 10²⁷ never hits float limits. Shapes are unit-box paths drawn with `transform`.
- **Start scale.**
  - The true size × 10^(±u), with u uniform in [0.6, 2.4] decades and a random sign, both seeded per round (so it's the same after a refresh).
  - The starting point is never closer than 4× or farther than 250× off, and it's equally likely to start too big or too small.
  - It does narrow the answer to a 5-decade window. That's a deliberate trade-off (dragging 20 decades would be miserable), documented in the code.
- **No giveaways.**
  - During play there are no numbers, units or scale labels anywhere: no scale bar, and no `aria-valuetext` with numbers.
  - The page title and live region carry nothing that hints at the answer.
  - Before Confirm, the DOM holds the true size only in the JavaScript data. An automated check reads the DOM text and attributes during play.
- **Easy.** The human stays a fixed size on screen (the camera never zooms). The pool is only familiar objects that fit the frame, and the guess range is limited to what fits, the same range for every Easy object.

### 3.4 Confirm and reveal

- Confirm is guarded against double presses: a second press while revealing does nothing.
- The reveal:
  - The guess becomes a dashed ghost outline.
  - The solid object animates in log space from the guess to the true size, about 900 ms, eased; reduce motion snaps it.
  - The camera animates to fit both.
  - A scale bar appears, with a nice round length in metric and imperial.
- The result panel shows:
  - the grade tier;
  - points and the round's multiplier;
  - the true size in both systems (unit chosen automatically, nm to light-years);
  - your guess in both systems;
  - "You were 3.2 times too big" or "…too small", or a percentage when it's within 2×;
  - the measure ("shoulder height");
  - the fun fact.

### 3.5 Scoring (in `stature-config.js`)

- **Error:** e = |log10(guess / true)|.
- **Points:** P(e) = round(1000 × (1 − min(1, e / Z)^p)^q), with p = 1.5 and q = 2.
  - Z is where the score reaches 0: log10(30) = 1.477 for Medium.
  - The curve is flat at 0 (generous when close) and falls smoothly to 0 at Z.
- **Medium values:** exact 1000; 10% off 991; 15% off 983; 2× 824; 3× 666; 10× 196; 20× 30; 30× and beyond 0.
- **Per mode:** Easy Z = log10(60); Medium log10(30); Hard log10(15); Expert log10(10). Each mode sets its own Z, p and q.
- **Daily weights:** later rounds are worth more, ×1, ×1.25, ×1.5, ×1.75, ×2, so a perfect daily run is 7,500. Unlimited rounds are ×1.
- **Grade tiers** go by the ratio, not points, so they mean the same in every mode and in share text:

  | Tier | Ratio | Share mark |
  |------|-------|------------|
  | Spot on | within ×1.15 | 🎯 |
  | Close | within ×1.5 | 🟢 |
  | Roughly | within ×3 | 🟡 |
  | Off | within ×10 | 🟠 |
  | Way off | beyond ×10 | ⚪ |

- **Expert:** the round has a blind first guess (silhouette only), then the name appears and you make a final guess. Points = 40% of the first guess's score + 60% of the final's.
- **Tests:** boundaries (exact, 10%, 2×, 10×, 100×, 0, negative, NaN, Infinity, 10⁻³⁰⁰, 10³⁰⁰), symmetry, monotonicity, tiers and weights.

### 3.6 Data schema (`stature-objects.js`, `stature-shapes.js`)

- **Object fields:**
  `{ id, name, category, measure, meters, difficulty, shape, measureNote, fact, source }`
  - `measure`: one of height, length, width or diameter.
  - `meters`: the true size along the measure.
  - `difficulty`: 1 familiar, 2 broader, 3 surprising or extreme.
  - `shape`: a key in the shape library.
  - `measureNote`: worded exactly, for example "shoulder height of an adult male African bush elephant".
  - `fact`: one original sentence.
  - `source`: where to check it (not shown).
- **Shapes:** `{ w, h, parts }` in the shape's own units, with the real proportions of the object as drawn. Height is measured along `h`; length, width and diameter along `w`.
  - Parts are built from primitives: rect, rounded rect, ellipse, polygon, and a smooth closed curve through points (Catmull-Rom to Bézier).
  - A part is `fill`, or `cut` (drawn in the backdrop color).
  - Paths are built once at load, from code. There are no image files and nothing is fetched.
- **Categories:** microscopic, small creatures, animals, sea life, plants, food, household, tools, sports, vehicles, buildings, landmarks, body, geography, space, giant structures.
- **Size bands for the daily pick:** tiny < 1 cm; small 1 cm to 1 m; human-scale 1 to 10 m; large 10 m to 10 km; huge > 10 km.
- **Scripts:**
  - `scripts/stature-validate.js` checks fields, ranges, categories, duplicate names and ids, that each shape builds into a valid path whose bounding box matches its declared proportions within 3%, that every shape is used, and that facts and notes are present. It prints a report.
  - `scripts/stature-histogram.js` prints the sizes by power of ten, plus categories, difficulty and size bands.
  - `scripts/stature-days.js` prints the next 30 days.

### 3.7 Modes

Each mode has its own config: pool filter, scoring Z, hint flags, camera and timer. All modes share one code path.

| Mode | Rating | Pool | Scoring | Extras |
|------|--------|------|---------|--------|
| Easy | Easy | difficulty 1, and fits the fixed frame (1 cm to 12 m) | Z = log10(60) | fixed human; category hint shown |
| Medium | Medium | difficulty 1 to 2 | Z = log10(30) | standard |
| Hard | Hard | difficulty 2 to 3, plus extremes | Z = log10(15) | no category hint |
| Expert | Expert | everything | Z = log10(10) | blind first guess, name after |
| Giants | Medium | true size over 50 m | Z = log10(30) | |
| Tiny things | Medium | true size under 2 cm | Z = log10(30) | |
| Against the clock | Hard | difficulty 1 to 2 | Z = log10(30) | 15 s per round on timestamps; auto-confirms when time runs out; pause supported |

- **Daily:** 5 rounds per mode, the same for everyone on a local date.
  - The pick is seeded by `stature:<mode>:<day>` and takes one object from each size band (tiny, small, human, large, huge) where the mode's pool allows. Otherwise it takes the most even spread it can, with difficulty rising across the run.
  - No object repeats within 30 days for a mode, where the pool allows.
  - The order goes from easier to harder, so later rounds, which are worth more, are harder.
- **Unlimited:** 5, 10 or Endless, plus a category filter. There are no repeats until the filtered pool is used up. Endless ends after three Way off rounds.
- **Stats:** per mode (Daily record, Unlimited bests per length, recent history), plus the overall record in percent.

### 3.8 Files

- `games/stature/`, with `index.html` and `stature.css`, plus these scripts:
  - `stature-config.js`: modes, scoring and camera numbers;
  - `stature-shapes.js`: the shape library;
  - `stature-objects.js`: the data;
  - `stature-core.js`: scoring, units, daily pick and save cleaning;
  - `stature-scene.js`: the SVG scene, camera and handle;
  - `stature.js`: the controller.
- `js/modes-core.js`, `js/modes-ui.js` and `css/modes.css`.
- Scripts and `tests/stature.test.js` and `tests/modes.test.js`.

## 4. Part B: Ballpark modes

- **Question bank.** It grows from 130 to at least 300 questions. The format becomes `b(id, question, answer, unit, explain, notes, { cat, diff })`. Existing ids are kept, and each gets a category and a difficulty.
- **Categories:** Science, History, Geography, Food, Sport, Space and Money, plus the body, animals and built things, which fold into Science and Geography.
- **Money rule.** Only fixed facts, such as coin specifications and dates, never prices or anything that changes.
- **Modes:**

| Mode | Rating | Pool | Scoring | Extras |
|------|--------|------|---------|--------|
| Easy | Easy | difficulty 1 | Z = 1.6 (about 40×) | hint: a range bar from low to high, with the answer at a seeded random spot inside it, never centered; your typed number shows on the bar |
| Medium | Medium | difficulty 1 to 2 | Z = 1.3, the original curve | the original game; old saves move here |
| Hard | Hard | difficulty 3 | Z = 1.0 (10×) | no hints |
| Expert | Expert | difficulty 2 to 3 | Z = 0.7 (5×) | 20 s per question on timestamps; when time is up, whatever valid number is typed is locked in, otherwise 0 |
| Themed packs (7) | by pack | category | Z = 1.3 | Lab Notes (science), Times Past (history), Map Room (geography), Kitchen (food), Scoreboard (sport), Far Out (space), Pocket Change (money) |
| Sprint | Hard | difficulty 1 to 2 | Z = 1.3 | 10 questions, one 3-minute clock for the run; unanswered questions score 0 |

- **Every mode:** Daily (5 questions, or 10 for Sprint) and Unlimited, each with its own best scores and stats.
- **Points:** 100 per question, × the mode's curve: P = round(100 × (1 − e/Z)²), full marks within 1%.
- **Migration** (one time, versioned; old keys left as they were):
  - `ballpark:stats` becomes Medium's Daily record and the overall record (500 becomes percent).
  - Today's `ballpark:daily` run carries on as Medium's daily run for today, with its ids kept.
  - The practice round becomes Medium's Unlimited run.
- **Validation.** `scripts/ballpark-validate.js` checks fields, categories, difficulty, duplicate ids and questions, number formatting round trips, explain lengths and per-mode pool sizes, and prints a report.

## 5. Order of work (with a self-audit after each stage)

1. **(a)** Shared modes core, the Stature schema, the shape library builder, and the validation, histogram and days scripts.
2. **(b)** The scene: scale control, camera, inset and handle. Headless checks of drag, wheel and keys, the clamp and the no-leak check.
3. **(c)** Scoring, units and tiers, with unit tests.
4. **(d)** The object pool in batches of about 60. Each batch is validated, and a contact sheet of the silhouettes is checked by eye at 1366×768.
5. **(e)** Daily and Unlimited: the run engine, saves, refresh mid-round and migration from Sizewise.
6. **(f)** Stature's difficulty modes and per-mode stats.
7. **(g)** Ballpark modes, new questions, migration, validator and tests.
8. **(h)** Polish and integration (sidebar, home art, help, share, credits, docs), then three full audits and the final report.

## 6. Risks

| Risk | What I'll do about it |
|------|------------------------|
| 300+ silhouettes with correct proportions are slow to draw and easy to get wrong | A primitive-based shape library, a bounding box check in the validator, and contact sheets reviewed in batches |
| Wrong or disputed sizes | Typical values with precise wording, a source on every entry, and anything uncertain left out or listed in NEEDS_REVIEW |
| The camera leaks the answer | The camera is a pure function of the guess and shape, the same limits apply to every object, there are no labels during play, and an automated DOM check runs during play |
| Float precision at 10²⁶ | Screen-space math in JavaScript; no world units in the SVG |
| Drag feedback loops with a moving camera | Relative log drag, not mapped to absolute position |
| The starting scale hinting at the answer | A wide random offset (4× to 250× either way) |
| Breaking Sizewise players' data or links | Redirect page, untouched old keys, and migration into the overall record |
| Ballpark migration | A versioned one-time migration that keeps old keys, with unit tests on damaged data |
| Fitting 1366×768 without page scroll | Stage-sized scene, a compact panel, and checks at 1366×768 and 1920×1080 plus tablet and phone sizes |
| Timers drifting or broken by refresh | Absolute deadlines stored in the save; remaining time worked out from timestamps |
| The name "Stature" may be used elsewhere | I can't check trademarks from here, so it's listed in NEEDS_REVIEW |
