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
