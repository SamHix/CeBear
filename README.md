# cebear

Twenty-two daily and unlimited word, fact, geography, and logic games. No accounts, no ads,
and no tracking. Progress, stats, and settings stay in the player's browser.

The site is plain HTML, CSS, and JavaScript. There is no build step and no
framework. Open `index.html` straight from a folder or host the folder as it
is.

## Games

The home page and sidebar list the games in four sections, set by `group` in
`js/games.js`.

**Words & Logic**

| Game     | What you do                                                        | Daily content            |
| -------- | ------------------------------------------------------------------ | ------------------------ |
| Hunch    | Guess the five-letter word in six tries                            | 1,881 answer words       |
| Huddle   | Sort sixteen words into four hidden groups                         | 34 puzzles               |
| Meander  | Trace theme words on a letter board; one word spans the whole board | 35 themes                |
| Honeypot | Make words from seven letters, always using the center one         | 40 letter sets           |
| Nibble   | Solve a 5x5 crossword against the clock                            | 35 grids                 |
| Feast    | Solve a full 11x11 crossword                                       | 34 grids                 |
| Ringside | Chain words around a ring of twelve letters                        | 40 boards                |
| Mosaic   | Match layered tiles to peel them away                              | 40 boards                |
| Ninefold | Place 1 to 9 in every row, column, and box                         | 40 each of easy, medium, hard |
| Kindred  | Find the secret word by how close in meaning your guesses are     | 70 answer words          |

**Quick Facts**

| Game     | What you do                                                        | Daily content            |
| -------- | ------------------------------------------------------------------ | ------------------------ |
| Hearsay  | Five claims a day, one from each of five topics: fact or myth?     | 100 daily claims, 311 in all for practice |
| Yearmark | Read five events and name the year each one happened               | 220 events               |
| Bearings | Spin a globe and drop a pin on five places; closer scores more. Fourteen modes, from countries and flags to antipodes | 223 countries and territories, 339 cities, 184 landmarks, 105 bodies of water, 98 islands, 160 peaks, ranges and rivers, 75 flags, and three clues each for 104 countries |

**Intuition**

| Game     | What you do                                                        | Daily content            |
| -------- | ------------------------------------------------------------------ | ------------------------ |
| Ballpark | Estimate numbers nobody knows offhand; closer scores more. Twelve modes: Easy to Expert, a three-minute Sprint, and seven themed packs | 356 questions, each with a category and difficulty |
| Stature  | Drag an object bigger or smaller until it's the right size beside a 1.7 m person. Seven modes, from Easy to Against the clock | 301 objects, each with its own silhouette |
| Fulcrum  | Find the point where each of five objects balances, then let go    | 75 objects               |

**Classics**

| Game     | What you do                                                        | Daily content            |
| -------- | ------------------------------------------------------------------ | ------------------------ |
| Twine    | Find words in a 4x4 letter grid in two minutes                     | A board made from the date, checked for at least 40 common words |
| Budge    | Slide cars and trucks aside to drive yours out; three jams a day   | 150 jams                 |
| Slipkey  | Slide until you stop, pick up keys in order, and leave; three rooms a day | 75 rooms          |
| Scurry   | Pick up every coin before the chaser catches you; three mazes a day | 75 mazes                |
| Snug     | Fit pieces on a 9x9 board, clear lines, and last as long as you can | Pieces dealt from the date, the same for everyone |
| Hightail | Run as far as you can: jump the logs, duck the birds              | A Daily Run course made from the date, the same for everyone |

Every game has a daily puzzle, which changes at midnight in the player's own
time zone, and a practice mode with unlimited puzzles (Bearings, Ballpark
and Stature call it Unlimited, and each of their modes has its own Daily). Hightail works the other way round: it opens on Endless, a new
course every run, and its Daily Run can be tried as often as you like, with
the day's best kept. Daily puzzle No. 1 is
on 2 December 2026, set as `launch` in `js/games.js`. When a game runs past
the end of its list, the daily puzzles start again from the top.

Every puzzle, word group, theme, clue, claim, question, and level was written
or generated for this site. Facts were checked against published references,
noted beside each entry (not shown in the game). Word lists are filtered from
SCOWL. Kindred's word vectors come from GloVe. Bearings' country shapes and
city locations come from Natural Earth, and its globe is drawn with d3-geo.
See `credits.html` for every source and license.

Slipkey and Scurry practice levels, Twine boards, and Snug deals are made in
the browser from a random seed, so practice never runs out. Budge practice
deals sets from its 150 jams. The level games' daily levels come from the
same generators, and a solver checks every one.

## Features

- A how-to-play popup for each game, shown the first time and from the `?`
  button.
- Hints in every game except Snug and Hightail, plus give-up, win, and lose
  states.
- Stats per game: played, win %, current and max streak, and a
  distribution chart. The Quick Facts, Intuition, and Classics games end
  with a score, so their stats show the best and average score instead of
  win %. For Budge (time) and Slipkey and Scurry (moves over par), lower is
  better. Hightail's stats also show total distance and the last 20 runs.
- Share buttons that copy a spoiler-free emoji summary.
- A home page with a card for each of today's puzzles (status, streak, and
  a Play or Continue button), a "Continue where you left off" card, and a
  week tracker that counts the days in a row you've finished a puzzle.
- Game headers with the puzzle number and date, Daily/Practice, grouped
  tools (Give up is set apart and always asks first), a progress bar, help,
  stats, and focus mode (hides the sidebar).
- Pause and resume for the timed games (Nibble, Feast, Ninefold, Twine,
  Budge) and timed modes (Ballpark's Expert and Sprint, Stature's Against
  the clock). Pausing hides the board and stops the clock.
- Results show your streak and time, with a share button.
- Settings, grouped: Appearance (dark, light, or follow the device;
  colorblind colors; reduce motion), Gameplay (sound, hard mode, hide
  timer), Crosswords (auto-advance, skip filled squares), Globe (distance
  units, latitude and longitude lines), Hightail (Practice runs and where
  they start, high contrast, volume), Profile (your name), and Data (reset
  everything).
- An optional welcome popup that asks for a name for the greeting. The
  greeting changes with the time of day, and asks "Still up?" late at night.
- A collapsible sidebar on desktop (icons only), a bottom bar on phones, and
  a notice if the browser won't let the site save anything.
- Full keyboard play, with mouse and touch as well. Screen reader labels and
  live announcements, aiming for WCAG 2.1 AA.
- Each game fits on one screen while playing, from phones up to 1920x1080
  desktops.
- Installable as an app on iPhone, iPad, Chromebook and other Chrome
  devices. It opens full screen, works offline, and asks before updating
  (see "Install it as an app").

## Install it as an app

Hosted over HTTPS (see Option 2 below), the site can be added to a Home
Screen or installed like an app. It opens in its own window with no
browser bars, and every game works offline after the first visit.

**iPhone or iPad:**

1. Open the HTTPS site in Safari.
2. Tap **Share** (the square with an arrow).
3. Scroll down and tap **Add to Home Screen**.
4. If iOS shows **Open as Web App**, leave it on.
5. Tap **Add**.

Open cebear from its Home Screen icon. The first time you open the site
in Safari, the home page shows these steps in a note you can close.

iOS keeps the app's saved data separate from Safari's. Progress made in
Safari doesn't carry over to the app, so play in the app once it's
added.

**Chromebook (or Chrome on Windows, Mac or Linux):**

1. Open the HTTPS site in Chrome.
2. Install it either way:
   - click the install icon at the right end of the address bar, then
     **Install**;
   - or open **Settings** in cebear (bottom of the sidebar) and choose
     **Install app**.
   If neither shows, cebear is already installed, or Chrome isn't
   offering it yet (it needs one visit to finish saving the site first).
3. cebear opens in its own window and appears in the launcher and on
   the shelf (right-click it there and choose **Pin**).

To remove it on a Chromebook, right-click the icon in the launcher and
choose **Uninstall**. On an iPhone or iPad, press and hold the icon and
choose **Remove App**.

**Updates:** when a new version is published, the app downloads it in the
background. A bar at the top says **Update available**; **Reload** switches
to it. **Not now** keeps the current version until next time. Your progress
is kept either way.

Opened from the files on disk (Option 1), the site works as before, but
can't be installed or used offline this way. Browsers only allow both for
HTTPS sites and `localhost`.

## Run it on a Chromebook

### Option 1: open the files (no internet needed after download)

1. On the GitHub page for this repository, switch to the branch you want,
   then choose **Code** > **Download ZIP**.
2. Open the **Files** app, go to **Downloads**, and double-click the ZIP. It
   opens like a folder.
3. Copy the folder inside it into **My files** (drag it, or press
   Ctrl+C and Ctrl+V). Games don't run reliably from inside the ZIP.
4. Open the copied folder and double-click `index.html`. It opens in Chrome.
5. Optional: bookmark the page (Ctrl+D) so you can get back to it.

Progress saved this way belongs to that copy in Chrome. It isn't shared with
a hosted copy of the site.

### Option 2: host it

Upload the whole folder to any static host, such as GitHub Pages, Netlify, or
Cloudflare Pages. Nothing runs on a server.

For GitHub Pages: in the repository, open **Settings** > **Pages**, set the
source to **Deploy from a branch**, and pick the branch and `/ (root)`. The
site appears at `https://<user>.github.io/<repo>/` after a minute or two.
GitHub Pages for a private repository needs a paid GitHub plan.

### Option 3: run a local server (for development)

This needs Linux turned on (**Settings** > **Advanced** > **Developers** >
**Linux development environment**). In the Terminal app, from the project
folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000 in Chrome.

### Chromebook keys

- Search+Left / Search+Right work as Home and End (used in the crosswords).
- Search+Backspace works as Delete.
- Ctrl+Shift+Plus and Ctrl+Minus zoom the page if you want things bigger or
  smaller. The layouts adjust to fit.

## Project layout

```
index.html            Home: greeting, continue card, week tracker, a card per game
about.html            About the site and how the games work
credits.html          Fonts, word lists, data, and their licenses
404.html              Self-contained "page not found" page
manifest.webmanifest  App name, colors, and icons for installing
sw.js                 Service worker: offline play and updates (its file
                      list and version are generated: npm run sw)
assets/icons/         App icons, made from assets/favicon.svg (npm run icons)
games/<id>/           One folder per game: index.html, its scripts and data
css/tokens.css        Design tokens: colors for each theme, spacing, radii,
                      shadows, type sizes, and animation timing
css/cebear.css        Shell: navigation, buttons, dialogs, settings, toasts
css/game.css          Shared game page layout
css/crossword.css     Shared crossword layout (Nibble and Feast)
css/home.css          Home page
css/fonts.css         Outfit and Inter, embedded so the site works offline
js/games.js           Site name, launch date, and the list of games
js/core.js            Dates, storage, stats, random numbers, share text (no DOM)
js/cebear.js          Shell: navigation, settings, dialogs, toasts, game frame
js/crossword-core.js  Crossword rules and grid checks (no DOM)
js/crossword.js       Crossword page used by Nibble and Feast
js/theme-boot.js      Applies the saved theme, sidebar width, and focus mode
                      before the page draws
js/vendor/            d3-geo and d3-array, bundled for Bearings' globe
data/                 Shared dictionary and crossword clues
scripts/              Word list, puzzle, level, font, and Kindred vector
                      builders, the level validators, the accent color
                      check, and the app builders and checks (pwa-head,
                      build-icons, build-sw, check-pwa)
tests/                Unit tests (node --test)
```

Each game keeps its rules in a `*-core.js` file with no DOM code, so the
tests can run them in Node.

## Add puzzles

Every data file has a comment at the top describing its format. Daily
puzzles go through each list in order, or in a shuffled order that is fixed
per cycle, so add new entries at the end and never reuse an id. This keeps
past days the same. Run `npm test` afterwards: it checks the format of every
puzzle.

### Words & Logic

| Game     | File                         | How to add                                                                            |
| -------- | ---------------------------- | ------------------------------------------------------------------------------------- |
| Huddle   | `games/huddle/puzzles.js`    | Four groups of four words, easiest first                                              |
| Meander  | `games/meander/puzzles.js`   | A clue, a span word, and theme words that total exactly 48 letters                    |
| Nibble   | `games/nibble/puzzles.js`    | Five rows of letters with `#` for black squares; add any new answers to `data/clues.js` |
| Feast    | `games/feast/puzzles.js`     | Same as Nibble, with eleven rows                                                      |
| Kindred  | `games/kindred/answers.js`   | Add a word, then rebuild the vectors (below)                                          |
| Hunch    | `scripts/not-answers.txt`, `scripts/blocked-words.txt` | Edit, then `npm run words`                                    |
| Honeypot, Ringside, Mosaic, Ninefold | `scripts/build-puzzles.js` | Raise `COUNT`, then `npm run puzzles`; existing puzzles stay the same |

Crossword clues live in `data/clues.js` as `answer|clue` lines. A puzzle can
override a clue with its own `clues` object, for example when an answer needs
a different meaning in that grid.

### Quick Facts and Intuition

Each entry carries a `notes` field saying where to check it. Keep to
well-established facts that don't change from year to year, and leave out
anything sources disagree on. The file header lists the exact rules.

| Game     | File                          | Each entry                                                                 |
| -------- | ----------------------------- | -------------------------------------------------------------------------- |
| Hearsay  | `games/hearsay/claims.js`     | `c(id, answer, text, explain, notes)`, in a topic's `daily` or `practice` list |
| Ballpark | `games/ballpark/questions.js` | `b(id, question, answer, unit, explain, notes, { cat, diff })`             |
| Yearmark | `games/yearmark/events.js`    | `y(id, text, year, explain, notes)`, with one clear, agreed year           |
| Fulcrum  | `games/fulcrum/objects.js`    | `o(id, name, parts)`, built from rectangles, tapers, circles, ellipses, and rings of the listed materials |

### Ballpark

Questions live in `games/ballpark/questions.js` as `b(id, question, answer,
unit, explain, notes, { cat, diff })`; the file header explains each field.
`cat` is one of science, history, geography, food, sport, space, or money
and picks the themed pack; `diff` (1 to 3) picks the difficulty modes that
can deal it. Ids are never reused, since saved runs use them. Only numbers
that don't change belong here: no prices, populations, or records.

```bash
npm run ballpark:check
```

checks every question (fields, lengths, repeated ids and questions, that
the answer as shown reads back as full marks in every mode, Easy's range
hint) and prints counts by category, difficulty, and mode.

```bash
npm run ballpark:days
```

prints each mode's Daily questions for the next 30 days and fails if one
comes back sooner than its mode allows. The modes, scoring curves, clocks,
and tiers are in `games/ballpark/ballpark-config.js`;
`games/ballpark/ballpark-modes.js` builds each mode's pool and Daily pick,
cleans saved runs, and moves saves from before modes: the old Daily record
becomes Medium's (and, in percent, the overall one, with a copy of the old
record kept under `ballpark:stats-before-modes`), today's run carries on as
Medium's, and an unfinished practice round becomes a Medium Unlimited run.

### Stature

Objects live in `games/stature/stature-objects.js` as `o(id, name, category,
measure, meters, difficulty, shape, measureNote, fact, source)`; the file
header explains each field. Every object names a silhouette in
`games/stature/stature-shapes.js`, drawn with the primitives in
`games/stature/stature-draw.js` inside a box of its real proportions. A name
or measure note may not state a length close to the answer.

```bash
npm run stature:check
```

checks every object and shape: fields and ranges, repeated ids and names,
realistic sizes for each category, drawings that fill their boxes, names
and notes that would give the answer away, and enough objects for every
mode. `npm run stature:histogram` shows the spread of sizes, and

```bash
npm run stature:days
```

prints each mode's Daily objects for the next 30 days and fails if one
comes back sooner than its mode allows. `npm run stature:play` plays the
game in a browser (Daily, Expert, the timer, Endless, the Sizewise
carry-over) and checks that no size shows before Confirm; like
`bearings:labels`, it needs the site served on port 8123. The modes, scoring curves, and
Daily weights are in `games/stature/stature-config.js`;
`games/stature/stature-modes.js` builds each mode's pool and Daily pick.
Sizewise, the size game Stature replaced, is listed under `retired` in
`js/games.js`; its old page sends players on, and its saved record carries
over the first time Stature opens.

### Bearings

Places live in `games/bearings/places.js`, one entry per line, in three
lists: `countries`, `cities`, and `landmarks`. Each entry has an `id`,
`name`, `type`, `lat`, `lon`, `country` (the three-letter id of its shape in
`games/bearings/borders.js`), `difficulty` (1 to 3), and a one-line `fact`.
Cities also have `pop`; countries can have `alt` names and `features`
(other shapes that count as inside them). The file header has the details.
Leave out disputed territories, and keep cities and landmarks out of
disputed areas.

```bash
npm run bearings:check
```

checks every field and range, finds repeated ids and names, and checks that
every city and landmark is inside the country it names. It flags problems
and never changes the file. Points within 25 km of their country (usually
coasts the simplified shapes miss) are listed as notes.

```bash
npm run bearings:days
```

prints the daily places for the next 30 days. Adding places changes which
days get which places, so add them before the days you care about.

Bearings has fourteen modes, listed with their scoring in `MODES` in
`games/bearings/bearings-config.js`: Country, Capital, City, Landmark, Flag,
Variety, Water, Island, Mountains and rivers, Blind, Clue, Halfway, Antipode,
and Coordinates. `games/bearings/bearings-modes.js` builds each mode's pool
of questions. The other data files:

| File                          | What it holds                                                    |
| ----------------------------- | ---------------------------------------------------------------- |
| `games/bearings/geo.js`       | Seas, lakes, islands, ranges, rivers, and peaks. Made by `scripts/build-bearings-geo.js` from Natural Earth; rerun it instead of editing |
| `games/bearings/flags.js`     | Each flag as a list of simple shapes, with a written description. Flags with coats of arms or fine detail are left out |
| `games/bearings/clues.js`     | Three clues per country, vague to nearly a giveaway              |

`npm run bearings:check` also checks the flags and clues: a clue may not
name its country, another name for it, or its people or language, and a
flag's description may not name the country.

```bash
npm run bearings:labels
```

plays every mode in a browser and checks that no place name shows on the
globe, in the page, or to a screen reader during a round. It needs the site
served on port 8123 (`python3 -m http.server 8123`) and takes about four
minutes. To compare the flags with a reference set by eye, see the top of
`scripts/check-bearings-flags.js`.

The scoring curve and its constants are in `games/bearings/bearings-config.js`,
with the formula in its header. `npm run bearings` rebuilds `borders.js` and
the bundled d3 from Natural Earth's downloads (it needs the internet).

### Classics

The level games are generated, then checked by a solver. Each has a build
script that writes its data file from a fixed seed (so a rebuild gives the
same file) and a validator that solves everything again. To add levels,
raise the count near the top of the build script (`PER_BAND` for Slipkey
and Scurry, `want` in each band of `BANDS` for Budge), rebuild, and validate.

| Game    | Data file                  | Build              | Check                      | The validator confirms |
| ------- | -------------------------- | ------------------ | -------------------------- | ---------------------- |
| Budge   | `games/budge/puzzles.js`   | `npm run budge` (about 9 minutes) | `npm run validate:budge`   | Each jam parses, is solvable, has the par the file says, and sits in its band |
| Slipkey | `games/slipkey/levels.js`  | `npm run slipkey`  | `npm run validate:slipkey` | Each room parses, has a way out in exactly par slides, and sits in its band; 600 practice rooms too |
| Scurry  | `games/scurry/levels.js`   | `npm run scurry`   | `npm run validate:scurry`  | Each maze is winnable in exactly par steps, the chaser starts far enough away and forces a detour; 600 practice mazes too |
| Twine   | none (boards come from the date) | none          | `npm run validate:twine`   | Two years of daily boards and as many practice boards each have at least 40 common words and a word of 6 letters or more |
| Snug    | none (pieces come from the date) | none          | `npm run validate:snug`    | Every piece is one connected shape, 2,730 first trays fit whole on the empty board, saves replay exactly, and a greedy player's games all end |

Every validator also checks two years of daily rounds and prints a summary.
Snug's pieces and their sizes are listed in `games/snug/snug-core.js`.

### Hightail

Hightail's course is made from a seed (the date, for the Daily Run), so
there's no data file. Every number it plays by (speeds, the jump, hitboxes,
when each obstacle first appears, and the room left between them) is in
`games/hightail/hightail-config.js`, with notes. The rules are in
`hightail-core.js`, which has no drawing code; `hightail-art.js` draws,
`hightail-audio.js` makes the sounds, and `hightail.js` runs the page.

Courses are fair by construction: each gap leaves room for a full jump plus
a reaction time at that speed. Two tools check it:

- `games/hightail/hightail-solver.js` finds a way through a course, using the
  game's own physics. The tests solve 300 courses to 2,500 points.
- `npm run hightail:bot` plays thousands of runs the way a careful player
  would: it sees only what's on screen, reacts after a delay, and plays at
  30, 60, and 144 frames a second. It names any course it couldn't get
  through. After changing the config, run it:

```bash
npm run hightail:bot -- 2000 3000
```

(2,000 courses at each frame rate, to 3,000 points each.)

## Kindred's word vectors

`games/kindred/vectors.js` holds 3,000 words, each with a 100-number vector,
stored as signed bytes. It's about 410 KB. A guess's rank comes from cosine
similarity to the secret word. The game's "How Kindred measures closeness"
popup explains the method and its limits to players.

To rebuild it, for example after adding answers:

```bash
npm install --no-save wink-embeddings-sg-100d@1.1.0
```

```bash
npm run kindred
```

To use better embeddings, write a file with the same shape (`dims`, `scale`,
`words`, `data`; see the header `scripts/build-kindred.js` writes). Keep
every answer in `words`. Set `KINDRED_VOCAB` to change the vocabulary size.

## Tests

```bash
npm install
```

```bash
npm test
```

The unit tests cover scoring, daily numbering across daylight saving
changes, streaks, recovery from damaged saved data, share text, every puzzle
bank, the crossword grids and clues, Kindred's ranking, every fact entry's
format, the rules, solvers, and generators of the Classics games, and
Bearings' distances, point-in-country checks, scoring curve, daily pick,
modes, and saved games, and Hightail's physics, courses, solver, stats, and
color contrast.

The validators in the table above go further for the generated games:

```bash
npm run validate:budge
```

```bash
npm run validate:slipkey
```

```bash
npm run validate:scurry
```

```bash
npm run validate:twine
```

```bash
npm run validate:snug
```

The installable-app checks run in the browser (Playwright's Chromium).
They cover the manifest, the dark and light themes on every page, notch
and home-indicator insets, page scroll during play, the install offers,
and the service worker (offline play, updates, slow connections, and the
site in a folder, as on GitHub Pages):

```bash
npm run pwa:check
```

**After changing any file the site serves**, rebuild the service worker's
file list and version, or players keep the old saved files:

```bash
npm run sw
```

`npm test` fails until it's done. Changing the app tags in the pages or the
bear logo has its own builders, `npm run pwa:head` and `npm run icons`.

`TESTING.md` has the checklist for testing by hand.

## Saved data

Everything is stored in `localStorage` under keys starting with
`cebear:v1:`. Damaged or unreadable entries are ignored and replaced, so a
bad value never stops a game from loading. New fields added over time
(the "last played" time and progress on `<game>:today`, `nav` for the
sidebar, `focus` for focus mode, and the newer settings) all have defaults,
so saved stats and puzzles from older versions keep working. **Settings** > **Reset all data**
clears everything after a confirmation.

Installed or not, the service worker never touches saved data: it only
keeps copies of the site's files (in caches named `cebear-<version>`) and
deletes old versions after an update.

## Licenses

- Code and puzzle content: written for cebear.
- Word lists: SCOWL. See `data/WORDS-LICENSE.txt`.
- Fonts: Outfit and Inter, SIL Open Font License. See `assets/fonts/`.
- Kindred vectors: derived from GloVe (Public Domain Dedication and License)
  through wink-embeddings-sg-100d (MIT).
- Bearings maps: Natural Earth (public domain). Globe drawing: d3-geo and
  d3-array (ISC), with GeographicLib code (MIT). See `js/vendor/LICENSE-d3.txt`.
- Icons and sounds: drawn and synthesized in code for cebear.
