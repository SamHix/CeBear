# Audit log

Each stage of the work in `PLAN.md` ends with a self-audit. This file records what each pass checked, what it found and how each finding was fixed. A stage is done only when a pass finds nothing new.

## Stage 0: plan

- Read the shell (`js/cebear.js`, `js/core.js`, `js/games.js`, `js/home.js`), all of Bearings, its build and validation scripts, and the tests.
- Checked that every proposed Bearings mode has a public-domain data source in Natural Earth (marine polygons, lakes, river centerlines, elevation points, region polygons, populated places).
- Found these giveaways during rounds, to fix in stage (b):
  - country labels drawn on the globe from zoom 1.9;
  - the globe's accessible name includes the target ("Globe. Find …");
  - the pin announcement names the country under the pin.
