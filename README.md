# Flashlight Fables

A clean, curated home for school-friendly games, made for teachers. Each game is
listed with its subject and grade band and opens on its creator's own site, so
teachers don't have to go searching.

The collection starts empty. Games are added to one file: `data/games.js`.

## What teachers can do

- Search by game name, subject, skill, or site
- Filter by subject (folder tabs) and grade band (K–2, 3–5, 6–8, 9–12)
- Sort A to Z or newest first
- Save favorites with the star (kept in their browser)
- Copy a game's link to share with students
- Share a filtered view: the address bar keeps the current search and filters
- Switch between the whiteboard (light) and chalkboard (dark) themes

## Adding games

Open `data/games.js` and add one entry per game inside the brackets. The fields
are described at the top of that file. Only `title`, `url`, and `subject` are
required. Then run:

```bash
npm run check
```

It reports missing links, unknown subjects or grade bands, duplicate games, and
anything else that would stop a game from showing correctly.

Set `embed: true` only for games whose creators allow them to be shown inside
another site. Those open in a full-screen player on this page. Every other game
opens in a new tab on the creator's site.

Subjects, their tab colors, grade bands, and the site name live in
`js/config.js`.

## Running it locally

It's a static site with no build step. Open `index.html` directly, or serve the
folder:

```bash
npm run serve
```

Then visit http://localhost:8000.

## Tests

```bash
npm test
```

## Hosting

Any static host works. On GitHub Pages: Settings → Pages → deploy from the
`main` branch, root folder. On Vercel: import the repository with the default
settings (no framework, no build command).

## Fonts

Atkinson Hyperlegible Next (body) and Andika (headings) are under the SIL Open
Font License. The font files live in `assets/fonts` and are embedded into
`css/fonts.css` so they load even when the page is opened from a folder. After
changing a font file, run `npm run fonts` to regenerate it.
