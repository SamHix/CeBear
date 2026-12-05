# Audit log

Each stage of the work in `PLAN.md` ends with a self-audit. This file records what each pass checked, what it found and how each finding was fixed. A stage is done only when a pass finds nothing new.

## Stage 0: plan

- Read the shell (`js/cebear.js`, `js/core.js`, `js/games.js`, `js/home.js`), all of Bearings, its build and validation scripts, and the tests.
- Checked that every proposed Bearings mode has a public-domain data source in Natural Earth (marine polygons, lakes, river centerlines, elevation points, region polygons, populated places).
- Found these giveaways during rounds, to fix in stage (b):
  - country labels drawn on the globe from zoom 1.9;
  - the globe's accessible name includes the target ("Globe. Find …");
  - the pin announcement names the country under the pin.

## Stage A-a: modes, mode screen, saves and migration

**Built:**

- The mode table lives in `bearings-config.js` (`MODES`, each with its own score settings).
- `bearings-modes.js` covers:
  - items
  - per-mode daily picks and Unlimited dealing
  - scoring with each mode's numbers
  - run cleaning, per-mode stats and prefs
  - migration of old saves
- The mode screen offers Daily and Unlimited, a run-length choice, the Study switch, and cards with a difficulty meter, best score, status, and Last played / Recommended tags.
- Per-mode runs are saved under `bearings:d:<mode>` and `bearings:u:<mode>`.
- Per-mode stats (`bearings:modes`) cover the Daily record, Unlimited bests and history, and the distance bands.
- The overall record (`bearings:stats`) is kept in percent.
- The stats panel has a mode picker.
- A `statsBody` hook was added to the shared game frame.

**Pass 1 found:**

1. The test claiming "no repeats until every place has had a turn" was wrong for single-kind modes. Skipped places use up turns, so a pass ends a few days early. This is the original daily's behavior, so I rewrote the test to state the real guarantee: no repeats until near the end of a pass, and a long gap after.
2. Endless "is the run over?" used the scores of the run previously on screen. Fixed with `runOverStored`, which scores the saved run itself.
3. The overall Average had a stray expression in it.
4. The home detail for Endless runs read "…/0".
5. The "Recommended for you" tag wrapped beside the status. It's now its own line.
6. Every Play button was filled. Only the last-played card, or a run to continue, is filled now.
7. After migrating, no card was marked Last played. It's now Variety, or the mode of an Unlimited run in progress.
8. The stats panel kept the last mode picked across opens. It now opens on the current run's mode.

**Pass 2 found nothing new.** Checks run:

- `npm test`: 198 tests.
- Browser run: mode screen, keyboard Daily in Country, Unlimited City with refresh, Daily/Unlimited switching, stats picker.
- Migration in the browser with an old-format save: the Variety daily continues at round 3, the landmark Unlimited run continues, and history and bests land in the right modes. Empty and corrupted saves load cleanly.
- axe in four themes, on the mode screen and in a round: clean.
- Layout at 11 sizes: all fit, with no page scrolling.
- Console: no errors or warnings.

**Kept on purpose:**

- The old keys `bearings:daily` and `bearings:unlimited` are left as they were.
- `bearings:stats` is converted to percent in place, and its raw scores are kept as Variety's Daily record.

## Stage A-b: no names during rounds, Study mode, leak check

**Built:**

- **No names during rounds.** Country labels are drawn only in Study mode, which is Unlimited only, off by default, carries a "Study mode: not counted" badge, and records nothing.
- **Answer tag.** After Confirm, the globe shows the answer's name in a tag, for that round only. It sits on the country, above a small country, or above a point.
- **Stale text.** At each new round the last result card and summary are emptied. The screen reader hears the new prompt in place of the old result.
- **Accessible name.** The globe's accessible name is now just "Globe. Place your pin".
- **Settings.** The "Expert: no labels" setting is gone, since no labels is now the rule. Its saved value is ignored, not deleted.
- **Leak check.** `scripts/check-bearings-labels.js` (`npm run bearings:labels`). For every available mode, in Daily and Unlimited, it:
  - records all canvas text;
  - zooms all the way in, both where the view happens to be and centered on the answer;
  - scans canvas text, every text node and attribute (hidden ones too), the title, and the accessibility snapshot against 1,311 place names;
  - lets through only the prompt's own text, in the prompt card and the live region;
  - checks the name is drawn after Confirm;
  - checks the next round carries nothing over;
  - checks that Study mode does draw names.

**Pass 1 found:**

1. Hits labeled "next round" were the previous answer's tag, drawn while its result card was up but recorded after the click. The check now discards drawing up to the moment Next is pressed; the page itself was correct.
2. The Study-mode check's saved prefs were replaced by the one-time migration because the save version wasn't seeded. That's correct behavior for a first visit, so the fix was in the check.

**Negative control:** a scratch copy of the check, run against a page forced to show labels and to hide "Paris" in an attribute, failed with both found. So the check can fail.

**Pass 2 found nothing new.** The check is clean for 8 mode runs, `npm test` passes, and axe is clean on a result card in four themes.

**Still to do:** TESTING.md still describes the Expert setting. It gets updated with the integration stage.

## Stage A-c: Capital

**Built:**

- A `capitals` list in `places.js`: 134 capitals that were already cities (used as they are) and 35 new ones, from Natural Earth's points, each with a fact. That makes 169 capitals, one per country.
- Countries whose capital is split, moving or disputed have no round. NEEDS_REVIEW.md lists each one with its reason.
- The Capital mode (Easy) scores full marks within 15 km, with falloff k = 1,200 km. Its prompt reads "capital of …".
- City no longer deals capitals (204 cities left). It can still load a saved run that holds one, so older runs carry on.
- Variety and its daily are unchanged.
- The validator checks capitals: a known city or a full entry, one per country, no excluded territory, and the point inside its country. It also prints a report for each mode.
- `scripts/bearings-days.js` prints every mode's next 30 days, or one mode's.

**Pass 1 found:**

1. City's pool shrank, so an old Unlimited City run holding a capital would have been thrown away. Fixed: modes keep "retired" items that `get` still finds but `deal` never hands out.
2. Several facts named contested seas (Persian Gulf, Sea of Japan, Gulf of Mexico). They're reworded neutrally and noted in NEEDS_REVIEW.md.
3. A test expected Landmark as the recommendation after Country and City. Capital now comes before it in screen order; the test is updated.

**Pass 2 found nothing new.** Checks run:

- `npm test`: 200 tests.
- Validator: no errors. Seven new island capitals sit within 0.1 km of their simplified coastlines and are listed as notes; the fair zone covers them.
- Leak check: 10 mode runs against 1,380 names, clean.
- A keyboard Daily run in Capital: the result card, stats and summary are right, with no console errors.
- axe in four themes, on the mode screen and on a Capital result: clean.

## Stage A-c: Blind

**Built:**

- Blind (Expert) asks for countries and cities, three of one and two of the other each day, each round out of 300.
- During the round the globe shows coastlines only. Borders come back with the result, so the reveal reads clearly.
- A `byKind` entry can now hold its own `{ score, strikeKm }`, not only another mode's id. Blind uses this to give cities their own falloff (k 1,000, full marks within 10 km) while keeping one maximum.
- The globe has a `borders` option. The page turns it off only in the play phase of a mode with `borders: false`.
- The page also honors a mode-level `grid: true`, for Coordinates later.

**Pass 1 found:** no defects. One test was added: every kind within a mode must share one maximum, so a day's total stays fair. Blind and Variety both pass it.

**Checks run:**

- `npm test`: 201 tests.
- Browser: a Blind round showed no borders while playing, borders and the answer tag on the result, the total out of 1,500, and no console errors.
- Leak check: 12 mode runs, clean.
- Validator: the mode report lists Blind with 562 places.

## Stage A-c: Halfway, Antipode, Coordinates

**Built:** three modes whose rounds are generated from the data, not listed.

- **Halfway (Hard).** 349 fixed pairs of well-known cities (difficulty 1–2). Each pair is in two different countries, 2,000 to 12,000 km apart, and no city appears more than three times. The pairs are drawn with a fixed seed. The answer is the midpoint of the great circle. The result shows both cities and the route between them.
- **Antipode (Expert).** The point opposite each of 235 well-known cities. Rounds are out of 250 points; a strike is anything over 2,500 km off. The result marks the starting city.
- **Coordinates (Medium).** 900 whole-degree points from 60°S to 75°N, 600 on land and 300 at sea, with at least three on land each day. The grid is always on.
- The facts say where the answer lies. They name a country only if it is itself a Country round, so they never name a disputed or excluded area.
- The globe gained a `guides` layer for the reveal. The grid is now drawn over land, not hidden under it, with the equator and prime meridian (and 180°) stronger.

**Pass 1 found:**

1. Two sea rounds couldn't share a day, because "sea" counted as one country under the one-country-per-day rule. Each sea point now has its own key.
2. Building the generated pools took about 90 ms at page load, which would be slower on a Chromebook. They are now built the first time a mode is used: about 3 ms to build all modes, then about 50 ms on first use of Coordinates.
3. The latitude and longitude grid was drawn beneath the land, so it vanished over continents. It now sits on top.
4. The leak check would have treated "Halfway point" and coordinate labels as place names. Generated rounds are now skipped there; the cities they come from are still checked.

**Pass 2 found nothing new.** Checks run:

- `npm test`: 206 tests. They cover midpoints across the date line, antipodes, coordinate labels, the pair rules, a fixed pool, at least three land rounds a day, and fact wording.
- Browser: a round of each mode in the dark theme, and Coordinates in the light theme. The grid is visible over land, the guides draw, and there are no console errors.
- Leak check: 18 mode runs, clean. axe: clean on a Coordinates round in four themes.

**Kept on purpose:** the generated pools come from `places.js`. Editing the cities changes them, and a saved run that holds a round that no longer exists is dropped cleanly by `cleanRun`.

## Stage A-c: Water

**Built:** Water (Medium), 105 seas, oceans, bays, gulfs, straits, channels, an estuary and lakes. The answer is the whole body of water, not a point.

- `scripts/build-bearings-geo.js` reads Natural Earth's 1:10m marine areas and 1:50m lakes (public domain) and writes `games/bearings/geo.js` (98 KB). Each shape is simplified by its size, slivers are dropped, and its label point is the spot farthest inside it.
- A pin inside the shape scores full marks. A pin within 25 km of its shore also scores full marks. Otherwise the score falls off with the distance to the nearest shore, and the result arc ends there.
- The reveal fills the shape and draws its outline. Lines and areas share one shape model (`loadShape`, `inShape`, `shapeDistance`, `fillPolygons`) that later modes will reuse.
- Each body's own key keeps the one-country-per-day rule from blocking water rounds.

**Pass 1 found:**

1. Natural Earth cuts oceans along the date line, at the poles, and between the halves of an ocean (the equator in the Pacific). Distance was measured to those cuts, and the outline drew them. The build now stores the real shoreline (`edge`) for the seven shapes with cuts, and distance and drawing use it.
2. The fill of the Southern Ocean covered Antarctica, and the Pacific's fill crossed itself. On a sphere, d3 reads a ring's direction to tell inside from outside, which fails for shapes closed along a pole or cut at the date line. Fills are now clipped into 60° strips, with a point every degree, and drawn even-odd.
3. Long straight edges along a parallel (the Southern Ocean's 60°S line) were drawn as great circles, bowing across Antarctica. Outlines now get a point every degree too.
4. A pin at 88°N scored as outside the Arctic Ocean, because simplifying dropped a corner at the pole. Points on the date line and the poles are now kept.
5. Lake Volta's source data holds the same polygon twice, so every edge looked shared and the lake had no outline: "Infinity miles away". Duplicate polygons are dropped in the build, and the validator and tests now fail any shape without an outline.
6. "Your pin is inside Ross Sea" read badly. Water rounds say "the Ross Sea" but "Lake Volta".

**Pass 2 found nothing new.** Checks run:

- `npm test`: 210 tests. They cover a pin inside on both sides of the date line, on the equator seam and at the pole; distance to Antarctica's coast rather than a cut; full marks within 25 km of a lake; a fill that matches its shape for all 105; and names in sentences.
- `node scripts/validate-bearings.js`: checks every water body (fields, contested names, label inside, an outline, fill against shape) and lists 105 by kind.
- Browser: reveals of the Southern Ocean, Arctic and Pacific Oceans, Ross, Bering and Chukchi Seas, the Bosporus, and Lakes Victoria and Volta, zoomed in and out. No console errors.
- Leak check: 20 mode runs, clean. axe: clean on a Water result in four themes.

**Kept on purpose:** facts were written for cebear. Contested names (see NEEDS_REVIEW.md) are left out, and the validator fails any name or fact that uses one.

## Stage A-c: Island

**Built:** Island (Medium), 98 islands and island groups from Natural Earth's 1:10m region polygons, with facts written for cebear. Rounds are scored like Water: inside, or within 25 km of the coast, is full marks; otherwise the score falls off with the distance to the coast.

- A few names that are ambiguous on their own say where they are under the name ("South Island, in New Zealand").
- Names read naturally in sentences ("the Azores", "Svalbard").
- The validator checks islands as it checks water, and fails any island named like a country round or using a contested name. Water and islands share one id space.

**Pass 1 found:**

1. On small shapes (Bora Bora, Crete, small lakes and straits), the answer's tag sat on top of the shape and hid it, and a pin inside left nothing marking the answer. A shape smaller than a "small country" (25,000 km²) now gets a marker with the tag above it, as small countries do. This applies to Water too.
2. A stray placeholder line in the island list was caught by review before the build.

**Pass 2 found nothing new.** Checks run:

- `npm test`: 213 tests. They cover every island's outline, label, key and fill; pins inside Borneo, Hawaiʻi Island, Great Britain and Tierra del Fuego; a pin in the Irish Sea scored by distance; articles; and the "in New Zealand" line.
- Browser: reveals of Borneo, Polynesia (across the date line), Bora Bora, Crete, the Aleutians and Svalbard. No console errors.
- Mode screen: 11 cards fit without scrolling at 1366×768, 1920×1080 and 1280×720, with room for a third row.
- Leak check: 22 mode runs, clean. axe: clean on an Island result in four themes.

## Stage A-c: Mountains and rivers

**Built:** Mountains and rivers (Hard), 160 rounds: 60 peaks (points), 47 ranges (areas) and 53 rivers (lines), each day mixing all three. Every kind is out of 200. Ranges and rivers give full marks inside the range or within 25 km of the river; peaks within 15 km, with a steeper falloff.

- Rivers are assembled from Natural Earth's river segments by river number, not by name. Names repeat across continents (two Colorados, several Negros), and one stretch of the Snake is labelled "Columbia".
- The build checks each river's line reaches its mouth or confluence, so a river can't silently lose its lower course.
- A river's label sits on the line, near the middle of its extent. The reveal draws the river over the map and tags it.
- The validator now handles points and lines as well as areas.

**Pass 1 found:**

1. The leak check flagged "Alps" and "Nile" during Coordinates rounds. They came from the new card's blurb, which is in the page (hidden) during play. The blurb no longer names places.
2. The leak check also flagged "Don" and "Orange", now river names, inside ordinary words such as "Don't". Names that are also everyday words now count only with their capital letter, and not before an apostrophe.

**Pass 2 found nothing new.** Checks run:

- `npm test`: 217 tests. They cover each kind's target type, a label on each river's line, all three kinds every day for 60 days, Cairo full marks on the Nile, Port Sudan scored by distance, the peak's 15 km edge, and names in sentences.
- `node scripts/validate-bearings.js`: no errors. It lists 160 rounds by kind.
- Browser: the Nile, the Alps, Everest, the Amazon and the Rhine, with no console errors. The mode screen fits 12 cards at 1366×768 and 1920×1080; the new title wraps to two lines.
- Leak check: 24 mode runs, clean. axe: clean on a river result in four themes.

## Stage A-c: Flag

**Built:** Flag (Medium), 75 rounds. The round shows a country's flag and a written description of it ("Three vertical stripes: blue, white, and red."), and you pin the country. It scores exactly as Country.

- Flags are drawn as SVG from short shape descriptions in `games/bearings/flags.js`: stripes, rectangles, triangles, discs, half discs, five-pointed stars and diagonal bands. The drawing code (`flagShapes` in `bearings-core.js`) runs each stripe to the far edge under the next one, so no hairline seam shows between stripes.
- Only flags made of simple shapes are included. Flags with arms, seals or writing, and near-identical pairs, are left out (see NEEDS_REVIEW.md).
- The picture is `role="img"` with the description as its name; the visible description line is hidden from screen readers so it isn't read twice. White flags get a hairline edge so they show on light themes.

**Pass 1 found:**

1. A pixel comparison against an MIT reference set (offline, not shipped) and a side-by-side contact sheet showed Micronesia's stars too small, Georgia's central cross too thin and its small crosses too small, and stars too small on about ten flags. All were redrawn and compared again.
2. Greenland's disc needed a half-disc shape; added `semi`, rather than stacking rectangles over a circle.
3. The UK's counterchanged red diagonals were too thin (2 units measured vertically rather than across the band). Redrawn at the correct width.

**Pass 2 found nothing new.** Checks run:

- `scripts/check-bearings-flags.js` (new): compares every flag with the reference set by broad color and writes a contact sheet. The largest remaining differences are shade (Armenia's orange) and the reference fitting 2:1 and 5:3 flags to 3:2.
- Leak check: 26 mode runs, clean.
- `npm test`: 219 tests. They cover every flag being a country round, no name in the question or description, Country scoring, the left-out pairs, seamless stripes, star points, refused bad specs, and well-formed SVG for every flag.
- `node scripts/validate-bearings.js`: no errors. It now checks each flag's code, layers, colors and description.
- Browser at 1366×768 (dark) and 1920×1080 (light): the flag sits beside the question, no page scroll, no console errors; the answer and fact show after Confirm.
- axe: clean on a Flag round in four themes. Mode screen: 13 cards fit at 1366×768 and 1920×1080.

## Stage A-c: Clue

**Built:** Clue (Expert), 104 countries with three clues each, from vague to nearly a giveaway. A round shows the first clue; "Next clue" shows another. The round's most points go 300, 225, 150. There's no hint circle. The modes are now in the planned order, 14 in all.

- Saves: a Clue round records how many clues it showed, in the pending round and in each guess. Older saves and other modes' saves are unchanged; a missing or broken count reads as one clue.
- Scoring for every mode now goes through `scoreGuess`, so the clue count can't be dropped at one call site and not another.
- Later clues aren't in the page until asked for. Each new clue is announced to screen readers with the round's new maximum.
- The validator fails a clue that names its country, another name for it, a word for its people or language (French, Kiwi, Mexican), is over 120 characters, or uses a contested name. The word check matches at word starts only, so "capital" doesn't trip "Ital".

**Pass 1 found:**

1. The validator's first version flagged "capital" for Italy. Fixed by matching at the start of a word.
2. New Zealand's first clue named the kiwi, which is also what its people are called. Replaced.
3. On the mode screen, Clue's accent sat next to Halfway's and looked the same. Changed to a pale yellow.
4. With all three clues shown, the button still said "Next clue". It now says "No more clues".

**Pass 2 found nothing new.** Checks run:

- `npm test`: 222 tests. They cover the pool, the answer never in a clue, 300/225/150, bad counts, falloff from the round's own maximum, a stray hint flag in Clue, other modes ignoring clues, and saves with and without counts.
- `node scripts/validate-bearings.js`: no errors.
- Browser at 1366×768 (dark) and 1920×1080 (light): clues reveal one at a time, survive a reload, cap at three; the result says "3 clues: this round was out of 150."; the next round starts at one clue. No page scroll, no console errors.
- Leak check: 28 mode runs, clean. axe: clean on a Clue round with three clues showing, in four themes. Mode screen: 14 cards fit at 1366×768 and 1920×1080.

## Stage B-d: Hightail engine, solver and bot

**Built:** the game's logic, with no drawing yet, in `games/hightail/`:

- `hightail-config.js`: every number the game plays by, with notes.
- `hightail-core.js`: the bear's physics on a fixed 1/120 s step, speed as a function of distance, the seeded course, collisions, score and milestones, plus stats, streaks, share text and unlocks. It has no DOM and runs in Node.
- `hightail-solver.js`: plans a way through a course one group at a time, using the game's own step function against every obstacle.
- `scripts/hightail-bot.js` (`npm run hightail:bot`): plays like a careful player. It sees only what's on screen, waits a reaction time, and plays through the frame loop at 30, 60 and 144 fps with jitter.

The jump numbers in PLAN.md didn't agree with each other: 980 px/s with that gravity rises 160 px before any hold. The config now uses 900 px/s, a 0.08–0.18 s hold, and a 560 px/s cut. A tap rises about 120 px, a full jump about 210 px, with 0.78 s in the air. These numbers are written in the config's header and checked by a test.

**Pass 1 found:**

1. The solver stopped planning at the target distance, but the bear's front edge reaches obstacles a little before its back edge does. One replay crashed just short of the end. The solver now plans groups up to a bear's length past the target.
2. Each jump's input in the replayed plan ran on for two seconds, covering the next action. Every action now records the step it ends.
3. The bot crashed in 16 of 300 runs, all at 30 fps and all while ducking under birds and branches at top speed. The planner ducked at the last safe step, and a 30 fps frame can land up to four steps late. It now ducks 0.1 s earlier than that, which costs nothing. No crashes since.
4. A press that arrived in a frame too short for a step (144 fps against 120 steps a second) was dropped. It now waits for the next step.
5. Practice can start farther along the course, but could start on top of an obstacle. Such runs now start just after the previous group, where there's full room.

**Pass 2 found nothing new.** Checks run:

- `npm test`: 236 tests in all; 14 for Hightail. They cover:
  - jump heights and airtime; a longer hold never goes lower; fast fall lands sooner;
  - about 60 s to top speed;
  - identical step-by-step runs at 30, 60 and 144 fps; the long-frame clamp;
  - no re-jump while held; duck winning on the ground; the jump buffer;
  - every obstacle against running, ducking and jumping, and edge contact;
  - the course matching for a seed however it's requested; daily seeds;
  - obstacle types arriving at 200, 350, 500, 700 and 900 points; every gap leaving airtime plus reaction time;
  - 300 courses solved to 2,500 points, with each plan replayed through a real run;
  - milestones; stats cleaning, records and streaks; share text; unlocks; safe Practice starts.
- Bot: 6,000 runs (2,000 seeds at three frame rates) each to 3,000 points, past top speed and every obstacle type. All got through.

## Stage B-e: Hightail art, sound and page

**Built:** the playable game at `games/hightail/`, listed under Classics with a meadow-green accent (#A5D6A7, passed `scripts/check-accents.js`), a bear-leaping-a-log icon, and home-card art.

- `hightail-art.js` draws everything on one canvas from rounded shapes, with no image files.
  - Four biomes in turn, one every 600 points, blending into each other: pine forest, snowy peaks, aurora tundra, autumn hills. Each has far ridges, mid trees or hills, near ground details, and clouds.
  - Day turns to night and back every 1,500 points, with stars, a moon, and (in the tundra) an aurora.
  - The bear: a 4-frame leg cycle, a stretch on takeoff, a squash on landing, tucked legs in the air, a duck pose, and a startled crash pose. Four coats: Brown, then Honey, Polar and Midnight at 1,000, 2,500 and 5,000 points.
  - Obstacles: logs, rocks, a stump, birds that flap, and a leafy hanging branch, all in one two-tone ink (dark fill, light rim).
  - Particles come from a fixed pool of 48. Mixed colors are made once and kept, so a frame makes no new objects once it has run.
  - The whole 1000 × 360 view always fits. Spare height mostly goes to sky, with the scenery scaled up to match; spare width shows more course ahead, never less.
- `hightail-audio.js`: jump, duck, land, milestone, crash and new-best sounds from Web Audio, started on the first key press or tap.
- `hightail.js` runs the page.
  - Tabs are Daily Run and Endless, and the game opens on Endless (`setupGame` gained a `defaultMode` option; every other game still opens on Daily).
  - The Daily Run allows any number of tries and keeps the best. The home card reads "Best today 01234", and the day counts toward the site's streak and week tracker.
  - A run that crosses midnight is saved to the day it started on.
  - Score and best show as five digits. Every 100 points brings a chime and a flash (no flash with Reduce motion), and screen readers hear every 500.
  - The crash card names what the bear hit, gives the score, and offers Run again, Copy result and See stats. Space, Enter or R also runs again, after a 0.3 s guard.
  - P, a blur or a hidden tab pauses; Resume counts 3, 2, 1 first. A dialog opening mid-run pauses it too.
  - Switching tabs mid-run asks before ending the run.
  - Resizing carries on without restarting.
  - Mouse: press to jump, hold for higher. Touch: tap to jump, swipe down to duck (a touch waits 60 ms to tell which). Held keys don't repeat jumps.
- Settings has a new Hightail group:
  - Practice runs (hitboxes shown, a start point from 0 to 2,000 points, nothing saved);
  - High contrast (a plain sky and ground, thick outlines, yellow rims);
  - a volume slider.
  - H shows or hides hitboxes at any time. Bear hitboxes are blue and obstacle hitboxes orange, which read with every kind of color blindness.
- Stats: best, runs, average, total distance, the Daily Run's best today, day streak and longest streak, the last 20 runs, and the coats with what unlocks them.

**Pass 1 found:**

1. On tall screens most of the view was empty sky. A first fix sent the spare height the wrong way, below the ground; now three quarters goes to sky and the scenery grows to fill it.
2. Birds and the branch had see-through holes where their shapes overlapped, because some parts were drawn in the opposite direction. Every part now winds the same way.
3. The hanging branch looked like a pole. It's now a bending stem with leaves and a leafy clump.
4. The sun and moon sat behind the score box. They're further left now.
5. The jumping bear's legs hung straight down. They tuck up now.
6. axe: the crash card's big score used the accent color as text (1.6:1 in the light theme). It uses the text color now.
7. After "Run again" in the stats dialog, focus went back to the header's stats button, so Space reopened the dialog. Focus now goes to the game.
8. After switching tabs with the keyboard, keys stayed on the tab button. Focus now moves to Start run.
9. A dialog opening during the 3-2-1 count didn't pause it. It does now.
10. The Run again button skipped the restart guard. It now waits like the keys do.

**Pass 2 found nothing new.** Checks run:

- `npm test`: 240 tests. The new ones check:
  - that the ink keeps at least 3:1 contrast with all 13,464 sky and ground colors sampled across biomes, blends and times of day (the lowest is 3.9:1);
  - the same for high contrast mode;
  - that biomes loop and day cycles;
  - that every unlock has a coat.
- Browser at 1366×768 and 1920×1080: no page scroll and no console errors while starting, jumping, crashing and restarting.
- Scripted checks, all passing:
  - help opens on the first visit, and Endless is the default tab;
  - Space starts a run, and resizing mid-run keeps it going;
  - P pauses and the score stops; Resume counts 3-2-1 with no movement until it ends;
  - blur pauses;
  - the crash card takes focus, and R runs again; Space within the guard doesn't;
  - an Endless run saves with no day, and a Daily run sets the home card to "Best today 00021";
  - the stats list shows, and both settings sliders work.
- All 22 game pages load with no console errors and no page scroll. The other games still open on Daily.
- axe: clean in four themes on the start card, the crash card, help, stats and settings, and on the home page.
- Drawing takes 3.8 ms a frame at 1636×990 in headless software rendering, through every biome with hitboxes on.
- Screenshots checked: every obstacle kind, the run, crash, jump and duck poses, snowy night, aurora, autumn, Practice hitboxes, and high contrast.

## Stage F: integration and final audits

**Integration:**

- README: Hightail is in the Classics table, with its own section on the config, solver, and bot. Bearings' row lists all its content. A new section covers the fourteen modes, their data files, and the label check.
- Settings: the Globe and Hightail groups were added to the features list.
- The README no longer claims hints in every game.
- Credits:
  - a Flags panel, which credits the MIT-licensed reference set used only to check the drawings;
  - Hightail's courses added under Levels.
- TESTING.md: a Hightail checklist and the new Settings groups.
- NEEDS_REVIEW.md: Hightail's judgment calls.
- geo.js and its build script still called a mode "Peaks and rivers". Both now say "Mountains and rivers", as the game does.

### Audit 1: correctness

**Found and fixed:**

1. A Daily Run started just after midnight could still use yesterday's course for up to 20 seconds, because the site checks the date every 20 s. Hightail now reads the date itself whenever a run starts or ends. Tested with a fake clock:
   - a run started at 23:59:58 saves to the old day and says so on its card;
   - the next run goes on the new day's course.
2. A Daily Run that crossed midnight said "Best today" for yesterday's course. It now says the run counts for yesterday.

**Checks run:**

- `npm test`: 240 pass.
- Validators: `bearings:check`, `validate:snug`, `validate:twine`, `validate:slipkey` and `validate:scurry` all pass. Accent check passes.
- Hightail bot: 6,000 more runs on new seeds (5,001 to 7,000), at three frame rates, to 3,000 points. All got through.
- Bearings label check: 28 mode runs against 1,724 place names. Clean, and Study mode labels countries.

### Audit 2: UX and accessibility

**Found and fixed:** nothing new in this audit; the Hightail fixes are in Stage B-e above.

**Checks run:**

- axe, WCAG 2.1 AA: every page and every game, in dark, light and both colorblind themes, each with help, stats and settings open. That's 380 states, all clean.
- All 22 game pages at 1366×768: no page scroll and no console errors. Hightail was also checked at 1920×1080.
- Reduce motion:
  - the score flash at each hundred shows normally and never with Reduce motion on;
  - the crash card appears at once;
  - particles, squash and parallax scrolling stop.
- Keyboard:
  - Hightail can be played, paused, resumed and restarted from the keyboard;
  - focus goes to Resume when paused, to Run again after a crash, and to Start run after switching tabs;
  - the settings sliders work with the arrow keys and say their values ("At 500 points", "70%").

### Audit 3: performance and robustness

**Found and fixed:** a damaged saved tab value made Hightail open on Daily instead of Endless. The frame now falls back to each game's own default.

**Checks run:**

- Damaged storage: every page, with every saved key for every game set to broken JSON, a number, null, or an array. No errors anywhere.
- Hightail with storage blocked entirely: plays and shows results, saving nothing, with no errors.
- Hightail with damaged settings: a non-number start point, a volume of 500, and Practice set to "yes". It falls back to defaults.
- Hightail drawing:
  - 3.8 ms a frame at 1636×990 in software rendering;
  - the heap sampler finds about 1 byte allocated a frame, all inside canvas path calls, none in the game's own objects;
  - particles are capped at 48.
- Lazy-loading Bearings' geo.js (240 KB) was measured and not done. With the CPU slowed 4×, page load was 1.6 to 1.9 s with or without it, a spread wider than the difference. Loading it later would put an async step into mode building for no gain anyone would notice.

---

# Stature (replaces Sizewise) and Ballpark modes

The plan is in `PLAN.md`. Each stage below ends with a self-audit; a stage is done only when a pass finds nothing new.

## Stage S-a: Stature schema, shape builder and checks

**Built:**

- `games/stature/stature-draw.js` builds shapes from primitives drawn with y up: rect, circle, ellipse, poly, blob (a smooth curve through points), open and curve lines, ring, and raw paths. It turns them into SVG path strings in a box with y down, and checks a drawing fills its declared box within 3 percent, so its proportions are what it claims.
- `stature-config.js` holds the scoring curve and its formula, the tiers, Daily weights, scale-control and camera numbers, Easy's frame, size bands, categories and the seven modes.
- `stature-core.js` covers object checks, scoring, tiers, "how far off" text, metric and imperial sizes (nm to light-years, with fractions of an inch for tiny things), spoken sizes, and a seeded starting guess.
- `stature-modes.js` holds mode pools and Easy's frame limits, which come from the drawing's shape and never from its size.
- `stature-shapes.js` starts with the person, 1.7 m in meters.
- `stature-objects.js` defines the format. Its objects come in stage S-d.
- Scripts: `scripts/stature-validate.js` (`npm run stature:check`) and `scripts/stature-histogram.js` (`npm run stature:histogram`).
- `tests/stature-draw.test.js`: 6 tests.

**Self-audit:**

1. `parsePath` had two branches for a path whose last point repeats its first, and the second could never run. I folded them into one and added a test that the repeated point is dropped.
2. A guess exactly 2× off read "100% too big", because the ratio went through log10 and came back as 1.9999999. The ratio is now worked out directly, which gives "2 times too big".
3. Spoken sizes said "1 kilometers". Singular unit names are now used for a value of 1.
4. A 1e300 ratio printed hundreds of digits. Past a quadrillion it's now written as a power of ten (10³⁰).
5. Easy's guess range was one fixed size range. A long object could then outgrow the fixed frame sideways while still inside that range. The range is now a frame in meters (`EASY_BOX`), with each object's limit worked out from its drawing's proportions. That limit doesn't depend on the true size, so it gives nothing away.
6. Re-checked by hand:
   - Bézier control points for rounded corners and ellipses.
   - Catmull-Rom tangents (1/6).
   - Subpath reversal, which takes the segments in reverse order with swapped control points.
   - The y flip.
   The tests cover winding, holes, the box check, raw paths and the duplicate-shape guard.

## Stage S-b: scale control and camera

**Built:** `games/stature/stature-scene.js` and the scene styles in `stature.css`.

- **The scene:**
  - an SVG with a gradient sky, a ground line and horizon, and a grid that steps in powers of ten with the camera;
  - the 1.7 m person with a height marker, which becomes a speck with a caret when it's smaller than 1.5 px;
  - the object, plus a magnified inset with a leader line for anything under 28 px.
- **The handle** is an HTML `role="slider"` over the SVG, so it takes focus, shows a focus ring and speaks.
  - Its `aria-valuetext` compares the guess with the person ("About 3.2 times the person's height"). That is the same thing the picture shows, so it gives sighted and screen reader players the same information and nothing about the answer.
- **Input:**
  - relative log drag from the handle or anywhere on the scene (200 px is a factor of 10; Shift is five times finer);
  - arrows, Shift + arrows, Page Up / Page Down and Enter;
  - the wheel (pixel, line and page deltas). Ctrl + wheel is left to the browser.
- **The camera** depends only on the guess and the drawing's proportions. It eases in log space, or snaps when reduce motion is on.
- **Easy's camera** never moves.
- **The reveal** animates the object from the guess to the true size, leaves the guess as a hatched ghost on top, fits both in view, and shows a scale bar in metric and imperial plus the person's height label.

**Self-audit (headless Chromium, scratch harness at 1020×490):**

1. **The answer snapped back to the guess.** After the reveal animation finished, the "ease toward the guess" step pulled the drawn size back to the guess. The drawn size now eases toward the true size once revealed, and `snap()` does the same.
2. **The hatching scaled with each shape.** A pattern lives in the space of the shape using it, so the stripes were 8 *shape units* apart: tens of pixels on a giraffe, invisible on a cell. Each ghost now has its own pattern, scaled by 1/k back to 8 px.
3. **The ghost hid under the answer** whenever the answer was bigger. The ghost now draws on top, hatched, so the answer shows through it.
4. **The handle covered flat objects in the inset.** It sat 4 px off the corner; it's now 14 px out along the diagonal.
5. **The person's speck caret touched the object's edge.** It moved 7 px further left.
6. **A big ghost covered the inset.** The inset now moves right of the ghost when there's room.
7. **The limit callback fired on every pointer move** past an edge. It now fires once per edge, or again after 0.9 s.
8. **Checks, all passing:**
   - drag up or left 200 px is exactly ±1 decade, and Shift-drag 0.2;
   - 10 × ArrowUp is +0.1, Shift + arrow ±0.1, Page Up / Page Down ±1;
   - a 100 px wheel step is +0.15;
   - the guess clamps at 10⁻¹⁰ and 10²⁷ m (setGuess(−100) included), with one limit event;
   - Enter confirms once;
   - 400 rapid alternating moves net to exactly 0;
   - resizing mid-round keeps the guess;
   - a frame takes 16.7 ms (median and 95th percentile) during a scripted drag;
   - no `<text>` is visible during play;
   - no console errors or warnings.

## Stage S-c: scoring and tests

**Built:** `tests/stature.test.js` (12 tests). The formula and all its numbers are documented at the top of `stature-config.js`.

The tests cover:

- **Boundaries** for Medium: exact 1000, 10% 991, 15% at least 980, 2× 824, 3× 667, 10× 196, 20× 30, and 30× and 100× both 0, either way.
- **Symmetry** (2× too big scores the same as 2× too small) across sizes from 10⁻⁷ m to 10²¹ m.
- **Monotonicity** in steps of 0.005 decade.
- **Bad input**: 0, −0, negatives, NaN, ±Infinity, null, undefined, strings, objects, 1e−300, 1e300, 5e−324 and 1.7e308.
- **Curves per mode**, from Easy (0 at 60×) to Expert (0 at 10×).
- **Daily weights** (×1 to ×2, 7,500 in all) and Expert's 40/60 blend.
- **Tier edges**: 1.15, 1.16, 1.5, 3, 3.01, 10, 10.01.
- **"How far off" wording**.
- **Units**: nm to light-years, fractions of an inch, no NaN anywhere from 10⁻¹⁰ to 10²⁷ m.
- **Starting guesses**: always 4× to 250× off, both directions about equally, repeatable, and inside Easy's range.
- **Object checks and bands**.

**Self-audit:**

1. **A string guess scored points.** `"5" > 0` is true in JavaScript, so `points("5", 1)` gave 455. `errorOf` now accepts only numbers.
2. Re-derived the documented example values from the formula by hand (2×: x = 0.301/1.477 = 0.2038, x^1.5 = 0.092, (0.908)² = 0.824) and they match the tests.
3. The full suite passes (258 tests).

## Stage S-d: the object pool

**Built:**

- **301 objects** in 15 categories in `games/stature/stature-objects.js`, every one with a source.
- **292 shapes** in `games/stature/stature-shapes.js`, each drawn to its real proportions.
- Added in batches of 20 to 45, and each batch was checked three ways:
  - `node scripts/stature-validate.js` for fields, ranges and the bounding box of every shape;
  - a contact sheet of the new shapes, read by eye;
  - a re-read of each fact against its source.

The validator reports no errors and no warnings:

```
shapes:  292 (292 used)
objects: 301 (301 usable)
modes:   easy 53, medium 223, hard 226, expert 301, giants 113, tiny 41, timed 223
```

**Spread** (`node scripts/stature-histogram.js`):

- **Sizes** run from a buckyball (about 1 nm) to the observable universe, with most objects between 1 cm and 1 km.
- **Bands:** tiny 33, small 86, human-size 48, large 99, huge 35, so every Daily can draw one object from each band.
- **The gap:** 10¹³ to 10¹⁹ m (between the Solar System and a galaxy) is nearly empty. Few everyday-famous things live there, and nebula sizes are too uncertain to use.

**Self-audit, problems found and fixed:**

1. **Shapes drawn off their box** (sperm, ladybird, cat, sauropod, Komodo dragon, sperm whale, Pisa, moai, canyon, island, sunflower, rafflesia, the two statues). Each was redrawn or given its real box. The check is what keeps every object's measured edge true.
2. **Curves that bulged past their points** (the hammer head and others). These are rebuilt from straight runs, since smoothing through points can overshoot.
3. **Two shapes shared one id** ("saturn" for the rocket and the planet; "venus" for the planet and the statue). The library now throws on a repeat.
4. **The wind turbine** was measured across its rotor, but the drawing was narrower. Its swept circle is now drawn.
5. **Detail drawn on detail.** The clock's hands were invisible, because details render above ink. The face is now ink, with pale hands.
6. **The Statue of Unity** included a plinth inside its 182 m, which is the statue alone. The plinth is removed.
7. **Facts corrected:**
   - Jupiter was "wider than all the other planets put together", which is false. It now says it could hold about 1,300 Earths.
   - The elephant trunk's "muscles" are now "muscle bundles".
   - The sunfish is "among the heaviest" bony fish.
   - A doubtful krill biomass claim was replaced.
   - A placeholder fact was replaced.
8. **Dropped as ambiguous:** the Great Wall, the Panama Canal, yeast, a basketball hoop and rim, rugby posts, a golf hole, duct tape, and Sputnik. See NEEDS_REVIEW.md.
9. **Category ranges:**
   - Small spacecraft (3 to 7 m) moved from Space to Vehicles, where the validator's range fits them.
   - Buildings and landmarks now starts at 0.5 m, so famous artworks (the Mona Lisa) belong there.
   - The smallest object (a buckyball) needed the play range to reach 0.01 nm.
10. **Uncertain values** are listed in NEEDS_REVIEW.md, under Stature.

The full suite passes (258 tests).

## Stage S-e: Daily and Unlimited

**What was built:**

- **`js/modes-core.js`:** a shared mode engine (tested in `tests/modes.test.js`), with:
  - stats and prefs cleaning;
  - Unlimited dealing that never repeats until the pool is used up;
  - the seeded Daily stream with a guaranteed gap between repeats;
  - timers that run on timestamps.
- **`css/modes.css`:** the mode screen, top bar, result card, summary and history styles, shared with Ballpark's modes in stage B-g.
- **The Stature page** (`games/stature/index.html` and `stature.js`), with:
  - seven modes, Daily and Unlimited (5, 10 or Endless, with a category filter);
  - per-mode stats and an overall record;
  - share text, and saves for every phase of a round.
- **Sizewise is retired.**
  - It's listed under `retired` in `js/games.js`, so its streak days still count.
  - Its page sends players on to Stature.
  - Its record carries over once, in percent, and the old key is left untouched.
- **`scripts/stature-days.js`** (`npm run stature:days`) prints each mode's Dailies and fails on an early repeat. The guaranteed gaps are: Easy 8 days, Medium 13, Hard 23, Expert 25, Giants 14, Tiny things 6, Against the clock 13.
- **`scripts/check-stature.js`** (`npm run stature:play`) plays the game in a browser (8 checks).
- **`tests/stature.test.js`** gained Daily-pick, gap, plan, guess-range, save-cleaning and migration tests.

**How it was checked:**

- `npm test`, the validator, `stature:days` over a year, and `check-accents`.
- `stature:play` at 1366×768.
- Screenshots read by eye at 1366×768 and 1920×1080: mode screen, play, result, summary, Expert, Easy, stats.
- axe (WCAG 2.1 AA) in dark, light and both colorblind themes, on the mode screen, a round, a result, help and stats.
- Every game page loaded for console errors and page scroll.

**Self-audit, problems found and fixed:**

1. **The page could hang or crash.** A fast drag (or Page Up held) grew the object faster than the camera followed. For a few frames, the browser was asked to draw a hatched, dash-edged shape 30 million px across. The camera now never trails a growing object by more than about three times (`CAMERA.maxLag`). A stress run with the same inputs now draws nothing wider than 9,000 px. Every object was also drawn at both ends of its range, in every mode, with no slow frames.
2. **A Timed round froze after a refresh.** Leaving the page pauses the clock (so a round can't run out unseen), but the page came back unpaused with a paused clock, so the timer never moved. A clock saved paused now brings the round back behind the Paused cover, with exactly the time it had.
3. **Scale-bar text stayed in the page during play.** After a reveal, the scale bar's text ("5 m (16.4 ft)") was hidden but still in the page in the next round. It's now cleared when hidden, so nothing with a size is in the page before Confirm.
4. **Confetti for a zero score.** An Endless run that ended at 0 points celebrated. `frame.finish` now takes `celebrate: false`. Stature celebrates at 55% or more, or 8 or more objects in Endless.
5. **Too many digits in imperial.** "4.3 m (14.11 ft)": the imperial side is a conversion, so it now shows at most three significant figures, in text and for screen readers.
6. **Docs:** the README, TESTING checklist and credits no longer describe Sizewise. They describe Stature, its data format and its scripts.

**Known and left as designed:** a Way off round (over 10 times off) can still score a few points in the gentler modes, because the score curve reaches 0 at each mode's own limit. The tiers and the curve are tested separately in stage S-c.

The full suite passes (265 tests).

## Stage S-f: difficulty modes and per-mode stats

**What was checked:** a browser pass played every mode's Daily to the end at 1366×768, 1280×720 and 1920×1080. In every round it checked:

- every object dealt fits its mode: Easy difficulty 1, Medium and Against the clock 1–2, Hard 2–3, Giants 50 m or more, Tiny things 2 cm or less;
- only Easy shows the category hint;
- the slider's spoken value has no digits;
- the page never scrolls, and the result card and summary stay on screen;
- in Easy, the person stays exactly the same size while the guess moves;
- each mode's stats view fills in after its run;
- there are no console errors.

With reduce motion on, the reveal lands in under 100 ms. Expert's blind guess, the timer, pause and reload were already covered in S-e (`npm run stature:play`).

**Problems found and fixed:**

1. **The slider spoke exact figures.** Stage S-b gave the slider an `aria-valuetext` like "About 270 times the person's height" or "About 1/65,000 of the person's height". That is far more exact than the picture once the person is a speck. A screen reader user could multiply by 1.7 m and dial in a size they knew, against "no numbers during play" (PLAN §3.3). It now uses words by order of magnitude: "A little taller than the person", "Several times taller than the person", "Hundreds of times taller than the person", "Tens of thousands of times smaller than the person". That is about as exact as a glance. `StatureCore.relationText` is tested across the whole range for stray digits, and `stature:play` checks the slider during play.
2. **Each round opened with a slight zoom.** A round was framed before the prompt and Confirm panel were measured, then eased to the right framing over about half a second. In Easy that looked like the person changing size. During play the camera now goes straight to the new framing; the eased move is kept for the reveal.

The full suite passes (266 tests).

## Stage B-g: Ballpark modes, questions, migration, validator and tests

**What changed:**

- **Questions.** The bank grows from 130 to 356. Every question now has a category and a difficulty (`b(id, question, answer, unit, explain, notes, { cat, diff })`). The 130 old ids are kept, word for word, with tags added. Money questions use only fixed facts (coin specifications, dates, counts), never prices. Figures that differ by source are listed under "Ballpark" in NEEDS_REVIEW.md.
- **Twelve modes** (`ballpark-config.js`): Easy, Medium, Hard, Expert, Sprint and seven themed packs. Each has a Daily (5 questions, 10 for Sprint) and Unlimited (5, 10 or Endless, with 3 strikes), and its own record.
  - Easy shows a range hint. The answer sits at a seeded spot that is never near the middle or the ends, and your typed number shows on the bar.
  - Expert gives 20 seconds a question. When time runs out, a valid typed number is locked in; otherwise the answer is blank and scores 0.
  - Sprint has one 3-minute clock for 10 questions, and it runs only while a question is open. Questions it doesn't reach score 0.
- **Rules split** into `ballpark-core.js` (parsing, scoring, tiers, hint), `ballpark-modes.js` (pools, Daily pick, saved runs, migration) and the shared `js/modes-core.js`. The page is `ballpark.js`, built like Stature's.
- **Migration** runs once (`ballpark:v`). The old keys are left as they were, and a copy of the old record is kept in `ballpark:stats-before-modes`.
  - The old Daily record becomes Medium's record.
  - The overall record is converted to percent: the best and total out of 500 are divided by 5. The old chart bands are the same as the new ones.
  - Recorded days move from `<day>:main` to `<day>:medium`, so today's finished run can't count twice.
  - Today's run carries on as Medium's Daily.
  - An unfinished practice round carries on as Medium's Unlimited run. The questions already practised are not dealt again soon.
- **Scripts:**
  - `npm run ballpark:check` validates every question, checks that every answer typed back scores full marks in every mode, and checks hints over 40 seeds. It fails under 300 questions.
  - `npm run ballpark:days` prints any mode's Dailies and checks for repeats.

**What was checked:**

- `npm test` (271 tests).
- `ballpark:check` reports the shortest gap before a Daily repeats a question:

  | Modes | Days |
  |---|---|
  | Medium and Expert | 30 |
  | Hard | 18 |
  | Sprint | 17 |
  | Easy | 11 |
  | Themed packs | 6 to 9 |

- `ballpark:days` over 120 days.
- The Easy hint checked over 534,000 question and seed pairs: the answer is always inside the range and never within 8% of the middle.
- A browser run of 9 checks:
  1. a Medium Daily played to the end;
  2. a refresh keeps the typed text;
  3. Expert running out of time, a blank answer, and pause;
  4. Sprint's clock and time running out;
  5. Easy's hint;
  6. Endless strikes;
  7. an old save migrated end to end (best 76%, total 200, no double count, the practice round resumes);
  8. the stats dialog;
  9. leaving a question pauses its clock.
- axe (WCAG 2.1 AA) in all four themes on the mode screen, a question, a result, the summary, help and stats.
- No page scroll at 1366×768, 1920×1080, 1280×800, iPad, iPhone, 320×568 and landscape phone. On phones, the mode list and the review list scroll inside their cards, by design.
- No console errors on any game page.

**Problems found and fixed:**

1. **Some Easy hints were centered.** For a small whole-number answer (5), the range was clamped to start at 1, which pulled the answer toward the middle. The top end is now set from the chosen spot instead.
2. **The hint repeated its unit:** "between 1 wives and 200 wives". The unit now comes only after the top number.
3. **The ruler's "You" label overlapped the "×10" label.** A tick label within 7% of "You" is now hidden.
4. **The summary card stretched to full height.** It is now sized to its content and centered.
5. **A gap beside the timer.** The timer's minimum width was too wide.
6. **A clock kept running when you left the question.** Opening the mode screen or switching between Daily and Unlimited left Expert's or Sprint's clock running. Both now pause it.
7. **Expert showed "20 s" on the result card.** The clock now shows only while a question is open (Sprint keeps its run clock on view).
8. **Two of my own tests were wrong, not the code.**
   - One expected points at 10^1.5 times off on Easy's curve, but that scores 0.
   - One assumed 99 out of 500 falls in the lowest band, but it shows as 20%. The test now checks that the displayed percent sets the band.
9. **Leftover lines** in the validator and the page code were removed.

**Noted for stage H:** Stature's timed modes have the same "leaving the question" gap as item 6.

## Stage H: integration and final audits

**Integration:**

- **Sidebar and home:** Ballpark and Stature sit under Intuition. A Ballpark Daily in any mode drives the home tile:
  - "New today", then "In progress, 40%" with Continue, then "Medium 440/500" with See result;
  - it counts toward the week tracker once per day, whichever mode was played.
- **Routing:** the old Sizewise address still forwards to Stature. Ballpark keeps its address.
- **Help:** Ballpark's help is 71 words and Stature's is 77, both under the 85-word limit. Ballpark's scoring line, "Twice too high is as wrong as half", was unclear. It now reads "Guessing double is as far off as guessing half."
- **Share text:** it names the mode and the Daily number, or Unlimited and the run length. It shows one emoji per question, then the score and the link. Questions a Sprint didn't reach show as ⬜.
- **Credits:** Ballpark's questions have their own panel (stage B-g).
- **README:**
  - It said "Twenty-one" games; there are 22.
  - It said only Bearings calls practice "Unlimited"; Ballpark and Stature do too.
  - The pause feature now lists the timed modes.
- **TESTING.md:** the opening now lists the Stature and Ballpark validators and the Stature browser check.
- **Stature:** leaving an Against the clock round for the mode screen, or switching between Daily and Unlimited, kept its clock running. It now pauses, as Ballpark's timed modes do, and the round comes back paused with the time it had. `npm run stature:play` has a new check for this: left at 12 s, away for 30 s, back at 12 s.

### Audit 1: correctness

**Found and fixed:** the Stature clock above. A line-by-line read of the Ballpark controller found nothing new. It covered:

- phases, saving and restoring;
- both clocks, pause and hidden tabs;
- Endless strikes and Sprint's time running out;
- Daily records for the right day;
- stats, share text and the mode cards.

**Checks run:**

- `npm test`: 271 pass.
- Validators: `validate:twine`, `validate:budge`, `validate:slipkey`, `validate:scurry`, `validate:snug`, `bearings:check`, `stature:check` and `ballpark:check` all pass.
- `stature:days` and `ballpark:days` over a year: no repeats within any mode's gap.
- The accent check passes.
- Browser checks: Ballpark's 9 and Stature's 9 all pass.
- Every CSS class Ballpark's code sets has a style. The one exception, `md-stats`, is a plain container that needs none.

### Audit 2: UX and accessibility

**Found and fixed:** the help line above. Nothing else.

**Checks run:**

- axe, WCAG 2.1 AA, in dark, light and both colorblind themes, each with help, stats and settings open. All clean on:
  - home, About, Credits, 404, Ballpark, Stature, and the old Sizewise address;
  - Ballpark mid-question in Easy, with the hint and a typed number;
  - Ballpark on a Sprint result.
- Every page and game at 1366×768 and 1920×1080 (52 page loads): no console errors or warnings, and no game page scrolls.
- Ballpark at 1280×800, iPad, iPhone, 320×568 and landscape phone, on the mode screen, a question, a result and the summary: no page scroll.
- Screenshots read by eye at 1366×768 and 1920×1080.
- Keyboard only: Tab to a mode, Enter, then type and Enter, Enter for each of five questions. Focus moves to the answer box, then Next, then back to the box. No answer is skipped or doubled.
- Reduce motion: nothing animates when a result appears.

### Audit 3: performance and robustness

**Found and fixed:** nothing new.

**Checks run:**

- **Damaged storage, every page:**
  - every saved key for every game, plus every Ballpark and Stature mode key, was set to broken JSON, a number, null or an array;
  - no errors anywhere.
- **Ballpark saves with the wrong contents**, in six cases:
  - a Sprint run with one question and a text day;
  - an Unlimited run with more questions than answers;
  - a Daily run with a repeated question;
  - a 200-character typed answer and a clock ending in the year 10^292;
  - stats with negative counts;
  - old saves with junk ids.

  Each one falls back to a fresh run or the mode screen. No errors, and no "NaN", "undefined" or "Infinity" on screen or in stats.
- **Storage blocked entirely:** a whole Medium Daily plays to the summary, saving nothing.
- **A Daily crossing midnight:**
  - started at 23:58:30, it stays on its run;
  - finished after midnight, it is recorded for its own day in both the overall and Medium records;
  - "Play today's questions" then opens the new day.
- **Speed, with the CPU slowed 4×:**
  - 0.7 to 0.8 s from load to the mode screen;
  - opening Easy, hint included, takes under 0.4 s;
  - Ballpark's files total about 180 KB, of which the questions are 79 KB.

---

# Final report: Stature and Ballpark modes

**Part A, Stature (replaces Sizewise):**

- 301 objects, each with its own silhouette.
- Seven modes, each with a Daily and Unlimited: Easy, Medium, Hard, Expert, Giants, Tiny things, and Against the clock.
- Sizewise players keep their record and streak. The old address forwards to Stature.

**Part B, Ballpark modes:**

- 356 questions, each tagged with one of seven categories and a difficulty.
- Twelve modes, each with a Daily and Unlimited, and its own record:
  - Easy, with a range hint;
  - Medium, the classic game, where old saves land;
  - Hard;
  - Expert, 20 seconds a question;
  - Sprint, 10 questions on one 3-minute clock;
  - seven themed packs.
- Old saves move once, and the old keys are kept as they were.

**Tests:** 271 unit tests, a validator and a days script for each game, and browser checks (`npm run stature:play`). The Ballpark browser checks were run from a scratch script; their results are in stages B-g and H above.

**For you to review:** NEEDS_REVIEW.md lists figures that vary by source, wording to check, and what was left out on purpose, for both games.

**Chromebook checklist** (Chrome, console open with Ctrl+Shift+J; it should stay empty):

At 1366×768, then at 1920×1080:

- [ ] Ballpark's mode screen shows all twelve modes with no page scrollbar.
- [ ] A Medium Daily plays to the summary. The home tile shows the score.
- [ ] Easy: a range shows above the box, and your number moves along it as you type.
- [ ] Expert: let the clock run out once with a number typed and once with the box empty. The first counts; the second scores 0.
- [ ] Sprint: the clock stops while an answer shows. When it runs out, the rest score 0 and the share text shows ⬜ for them.
- [ ] Pause covers the question in Expert and Sprint. Switching tabs pauses too.
- [ ] Refresh mid-question: the typed number and the question are still there.
- [ ] Unlimited: choose Endless and get three Way off answers; the run ends and appears in stats.
- [ ] Stats: "All modes" and each mode's own view.
- [ ] Stature: play an Against the clock round, open Modes and come back. The round is paused with the same time left.
- [ ] Stature's mode screen and a round both fit with no page scrollbar.
- [ ] No page on the site shows a console error.

# Installable app (PWA)

The plan is in `PWA_PLAN.md`. Steps 0 to 6 were each checked as they were
built; this records the two full audit passes after step 6. Everything
below marked as passing was run, and each new check was also run against
a broken copy of the code to make sure it fails.

`npm run pwa:check` (`scripts/check-pwa.js`) runs the browser checks.
`npm test` runs the file checks in `tests/pwa.test.js`.

## Audit 1: the step 7 checks

**Found and fixed:**

- **New page, old scripts after a deploy.** Pages come from the network
  first and scripts from the saved copy, so between a deploy and the
  player tapping Reload, a changed page could run with the previous
  version's scripts. The worker also saved that new page into the old
  version's cache, so offline it could mix versions too. Now:
  - a page whose HTML differs from the saved copy gets its scripts and
    styles from the network;
  - nothing from the new deploy is written into the old cache;
  - a page that didn't change keeps the saved files until Reload.

  The worker check covers each case, and it fails on the old `sw.js`.
- **The update bar in a second tab.** Tapping Reload in one tab updated
  every tab, but the bar stayed up in the others, and their Reload button
  then did nothing. The bar now goes away in the other tabs, and their
  next page comes from the new version. The worker check opens two tabs;
  without the fix it fails.
- **404 page: Lighthouse best practices 96.** The page had no
  `<link rel="icon">`, so Chrome asked for `/favicon.ico` and logged the
  404. It now links the favicon, and on GitHub Pages the link is moved
  into the site's folder with the others. Best practices is now 100.
- **The installability check proved nothing.** In this headless Chrome,
  DevTools `Page.getInstallabilityErrors` returned no errors even for a
  manifest with no 512 icon and `display: browser`. The check now relies
  on `Page.getAppManifest`, Chrome's own manifest parser. Fed a broken
  manifest, it reported:
  - a start_url on another site;
  - an unknown display value;
  - an icon src that isn't text;
  - an invalid color;
  - and a syntax error.
- **Problems in the check script itself, fixed before counting any
  result:**
  - the focus-mode runs used the wrong storage key, so focus mode was
    never on;
  - the theme runs expected the 404 page to switch themes, but it is
    always dark;
  - a failing assertion on a page element crashed the checker (out of
    memory) instead of reporting.

**Checks run:**

| # | Check | Result | How |
|---|---|---|---|
| 1 | Manifest valid; icons load | Pass | `npm test`: fields, short_name of 6 characters, sizes read from each PNG. Browser: Chrome's manifest parser reports no errors or warnings, and each icon and the apple-touch-icon is served as a PNG. |
| 2 | Head tags on every entry point | Pass | `npm test` and `npm run pwa:head -- --check`: all 27 pages have each tag exactly once, with relative paths that resolve (404.html uses "/" paths and moves them on github.io; checked). |
| 3 | Service worker | Pass | Registers and saves all 152 files. Every page opens offline, and Ballpark plays offline with progress kept. A deploy waits for Reload, then the old cache is deleted. "Not now" works. A slow server falls back to the saved page after 4 s (4058 ms). A folder address the host redirects works. All of this was run at the site root and again in a folder (`/cebear-site/`). |
| 4 | Nothing fixed under the insets | Pass | Real `env()` insets through DevTools `Emulation.setSafeAreaInsetsOverride`, on iPhone portrait (47/34), iPhone landscape (47 left and right, 21 bottom) and iPad (24/20). 78 runs, each with a toast and Settings open. Before this work's CSS, all of them failed. |
| 5 | Lighthouse | Pass, with a limit | Lighthouse 12.8.2, run from a scratch folder (not added to the project): best practices and accessibility are 100 on all 27 pages. Lighthouse 12 no longer has a PWA category, so installability is covered by check 1 instead. Performance was not a goal here; it is 52 to 89 on a throttled phone profile served by Python's dev server, without compression. |
| 6 | No console errors or warnings, dark and light | Pass | Every page in both themes at 390×844 and 1366×768 (108 loads). The title-bar color follows the theme. Also checked: opened as files (`file://`), and every page offline. The one allowed message is Chrome logging the 503 of the "You're offline" page, which is shown only for an address that was never saved. |
| 7 | Games, stats and settings still work | Pass | `npm test` (277), all eight validators, `stature:play` (9), `bearings:labels`, and the accent check. In the browser: a theme chosen in Settings stays after a reload, and Statistics opens on all 22 games. No game page scrolls at 390×844, 820×1180, 1366×768 or 1920×1080 (88 runs). Screenshots at desktop sizes before and after the layout step match, except Honeypot, whose letters shuffle on every load. |

Also checked:

- Every page has a way back to Home, and nothing links off-site (108 loads,
  with and without focus mode).
- The iPhone and iPad "Add to Home Screen" note, and Install app in
  Settings, behave as planned.

## Audit 2: how it looks and works on a device

**Found and fixed:**

- **The status bar in the light theme.** With `black-translucent`, iOS
  draws the clock and battery in white over the page. The setting is read
  once when the app is added, so it can't follow the theme. In the light
  theme that put white text on a near-white page. A dark strip now sits
  behind the status bar in the light theme. It is exactly as tall as the
  top inset, so it has no height in a browser tab, on a Chromebook or on
  Android. The insets check measures it on all 78 runs, and the theme
  check confirms it has no height without an inset. Screenshot read by
  eye.

**Accepted, with the reason:**

- **Focus mode:** with the sidebar hidden, the way home is the focus button
  in the game header, which brings the sidebar back (two taps). Focus mode
  is something the player turns on.
- **404.html on a host other than GitHub Pages, with the site in a
  folder:** its Home link goes to "/". That was already the case before
  this work, and inside the app the offline page and every saved page
  link correctly.
- **The "You're offline" page answers 503,** so a crawler or a cache never
  stores it as a real page; Chrome logs that status.
- **Older Safari and the new-page fix:** the mixed-version fix uses
  `FetchEvent.resultingClientId`. Where a browser doesn't provide it, the
  worker falls back to the step 5 behavior.
- **iPhone and iPad keep the Home Screen app's saved data separate from
  Safari's.** Progress made in Safari doesn't carry into the app. The
  README says so; there is no export, and adding one is outside this
  work.
- **No CI:** `sw.js` must be rebuilt (`npm run sw`) after any change to a
  served file, or players keep the old saved files. `npm test` fails
  until it is. The README says so.

**Checks run:** everything in audit 1 again after the fixes. That was
`npm run pwa:check` (9 of 9), `npm test` (277), the validators,
`stature:play`, `bearings:labels`, Lighthouse on the 404 page (100), and
`file://`.

Each new or changed check was confirmed to fail on purpose:

| Broken on purpose | Check that failed |
|---|---|
| `skipWaiting()` on install | worker |
| The title bar no longer following the theme | themes |
| iPhone Chrome no longer excluded from the note | app |
| An off-site link on the About page | home |
| The previous `sw.js` | worker: "a changed page gets the new files" |
| The previous update bar | worker: "the other tab's bar goes" |

## Can only be confirmed on a real device

- **iPhone and iPad:**
  - Share > Add to Home Screen, and whether iOS shows Open as Web App;
  - the app opening with no Safari bars;
  - the icon and the "cebear" name on the Home Screen;
  - the white status bar text, and the dark strip in the light theme;
  - the real notch and home indicator insets, including after rotating;
  - a long press on the board showing no callout menu;
  - opening in Airplane Mode;
  - iOS checking for an update when the app opens, and the Reload bar;
  - the app's saved data being separate from Safari's.
- **Chromebook:**
  - Chrome's install icon in the address bar, and Install app in Settings;
  - the app window and its title bar color in each theme;
  - the shelf and launcher icon (the maskable icon, cut to the system's
    shape);
  - opening from the launcher offline;
  - the Reload bar after a real deploy.
- **Both:** behavior on a real slow or flaky connection, and storage
  limits over months of use.
