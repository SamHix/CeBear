# Testing checklist

Run `npm test` first, then the validators (`npm run validate:budge`,
`validate:slipkey`, `validate:scurry`, `validate:twine`, `validate:snug`,
`bearings:check`, `stature:check`, and `ballpark:check`); each should end
with a line saying everything checks out. `npm run stature:play` plays
Stature in a browser; start `python3 -m http.server 8123` first.
`npm run pwa:check` runs the installable-app checks in a browser (it starts
its own server).
Then go through this list by hand on a Chromebook at
its normal size (1366x768) and, if you can, on a 1920x1080 screen and a
phone. Open Chrome's console (Ctrl+Shift+J) and keep it open: it should stay
empty the whole time.

To start from a clean slate, use **Settings** > **Reset all data**.

## Every page

- [ ] The page fits the screen with no page scrollbar while playing. Long
      clue or guess lists may scroll inside their own box.
- [ ] Tab moves through every control in a sensible order, and the focus
      ring is always visible.
- [ ] Every button does something. Nothing is greyed out without a reason
      shown on hover.
- [ ] The footer says the site is independent and unaffiliated.
- [ ] At phone width the sidebar becomes a bar along the bottom.
- [ ] The button beside the logo collapses the sidebar to icons and back.
      The choice is kept on every page and after a reload. Under 1180px
      wide the sidebar starts as icons.

## Home

- [ ] First visit: the welcome popup asks for a name. **Skip** closes it and
      it doesn't come back.
- [ ] With a name, the greeting reads "Good morning, Name." (or afternoon,
      evening). From 9 pm to 5 am it reads "Still up, Name?". It changes
      on its own at 5 am, noon, 5 pm, and 9 pm.
- [ ] A name with `<b>`, emoji, or more than 20 characters is cleaned and
      cut to 20 characters.
- [ ] The cards sit in four sections: Words & Logic, Quick Facts,
      Intuition, and Classics, in the same order as the sidebar.
- [ ] Each of the twenty cards shows its state: "New today", "In progress"
      (with a percentage where the game has one), or the result. The
      button says Play, Continue, or See result.
- [ ] A streak flame with a number appears on a card once you've won that
      game on consecutive days.
- [ ] Start a game and come back: "Continue where you left off" shows the
      game you played most recently, with its progress bar. With nothing
      started it shows "Up next"; with everything done it says so.
- [ ] "This week" shows Monday to Sunday with today ringed. Finishing any
      daily puzzle fills today's circle with a count, and the run of days
      in a row goes up.

## Settings

- [ ] Settings are grouped: Appearance, Gameplay, Crosswords, Globe,
      Hightail, Profile, Data.
- [ ] Dark, light, and colorblind colors all apply straight away, on every
      page, and survive a reload. **System** follows the device's light or
      dark setting and changes when the device does.
- [ ] Hide timer hides the clock in Nibble, Feast, Ninefold, and Budge.
      Results still show the time. (Twine's countdown is part of the game
      and stays.)
- [ ] Sound on/off works (finish a puzzle to hear it).
- [ ] Reduce motion stops tile flips, shakes, and pops.
- [ ] Hard mode turns off hints in every game and Check in the crosswords.
- [ ] Changing the name updates the home greeting.
- [ ] **Reset all data** asks first. **Cancel** keeps everything; confirming
      clears stats, progress, name, and settings.

## Each game

Do these for all twenty-two games. Some don't apply to every game: the newer
games end with a score instead of a win or loss, and Snug has no hints.

- [ ] The how-to-play popup opens on the first visit and from the `?`
      button. Escape closes it.
- [ ] Daily: play partway, reload. Progress and the timer (where there is
      one) are kept.
- [ ] The thin bar under the header fills as you make progress (crosswords,
      Ninefold, Meander, Huddle, Ringside, Mosaic, and the five-question and
      three-level games).
- [ ] Give up (or End) sits apart from the other tools and asks before
      doing anything.
- [ ] Focus mode (the corners button) hides the sidebar and gives the board
      more room. It stays on for other games until you turn it off.
- [ ] Nibble, Feast, Ninefold, Twine, Budge: Pause hides the board and
      stops the clock; typing does nothing until you press Resume.
- [ ] A daily win shows your streak and, for timed games, your time under
      the result.
- [ ] Daily: win. The result popup opens with a share button. The share text
      has no answers in it. Stats update.
- [ ] Daily: lose or give up (in a second browser profile, or after a
      reset). The answer is shown and the streak resets.
- [ ] After finishing, reloading shows the finished puzzle, not a new one.
- [ ] Practice: **New puzzle** gives a different puzzle from today's daily.
      Practice results don't change daily stats.
- [ ] Hints work and are counted. They stop at the limit and are off in hard
      mode.
- [ ] Invalid input gets a short friendly message and doesn't count:
      unknown words, too short, repeated guesses.
- [ ] The whole game can be played with the keyboard alone, and with the
      mouse or trackpad alone.
- [ ] Scored games: the stats popup shows the best and average score and a
      chart of daily scores. Budge, Slipkey, and Scurry keep the lowest
      score as the best; the others keep the highest.

### Game-specific checks

- [ ] **Hunch:** repeated letters color correctly (only as many orange tiles
      as the answer has). In hard mode, found letters must be reused.
- [ ] **Huddle:** "One away…" appears when three of four are right (not in
      hard mode). Shuffle and Deselect work. Four mistakes end the game.
- [ ] **Meander:** drag, tap-by-tap, and typing all select words. The span
      word is marked differently. Extra words earn hints.
- [ ] **Honeypot:** words without the center letter, or under four letters,
      are refused. Space shuffles. Using all seven letters gives a bonus.
- [ ] **Nibble / Feast:** clicking the selected square switches direction.
      Arrows, Space, Enter, and Shift+Enter move as expected. Check marks wrong
      squares. A full but wrong grid says so.
- [ ] **Ringside:** a letter from the same side as the previous one is
      refused. The next word starts with the last letter. Backspace steps
      back into the previous word.
- [ ] **Mosaic:** matching peels shared layers. A tile pair with nothing in
      common costs a heart. Three lost hearts end the puzzle.
- [ ] **Ninefold:** Easy, Medium, and Hard each have their own daily
      puzzle and saved progress. N toggles notes. U undoes. Three mistakes end the puzzle.
- [ ] **Kindred:** bars are green, yellow, or red by rank. Unknown words are
      turned away kindly. Hint shows a closer word. Give up shows the word
      and its top 50. "How Kindred measures closeness" explains the method.
- [ ] **Hearsay:** five claims, one each on science, history, nature, food,
      and space. True and False work by button and by the T and F keys. Each
      answer shows what's really going on. Practice doesn't repeat a claim
      until you've seen them all.
- [ ] **Yearmark:** type a year or drag the slider; the + and − buttons and
      arrow keys move one year. The exact year scores 100, and each answer
      shows both years on a timeline. The total is out of 500.
- [ ] **Ballpark:** typed answers like 1.5k, 2 million, and 3 billion work. The mode screen shows twelve modes without scrolling at 1366×768. Easy shows a range with your number on it; Expert's 20-second clock locks in what's typed (or scores 0 when blank); Sprint's three-minute clock waits while an answer shows and ends the run when it runs out. Pause covers the question. A refresh keeps the typed number. Someone who played before modes sees their record under Medium.
      Twice or half the answer scores about 60 either way. Letters or an
      empty box get a short message and don't count.
- [ ] **Stature:** dragging the handle, or anywhere on the scene, sizes the
      object beside the person; arrows nudge, Shift and arrows move further,
      Page Up and Page Down by ten times, and Enter confirms. No size shows
      anywhere until Confirm. Each answer shows the true size and the guess
      in metric and imperial, with the guess left as a hatched outline. Easy
      keeps the person still and shows a category hint; Expert asks for a
      guess from the outline before showing the name; Against the clock
      gives 15 seconds, pauses when the tab is hidden, and comes back paused
      after a refresh. Unlimited runs 5, 10, or Endless (three Way off
      rounds end it), with a category filter. Reloading mid-round keeps the
      guess. The old Sizewise page sends you to Stature.
- [ ] **Fulcrum:** the support moves by dragging, the arrow buttons, or the
      arrow keys (Shift moves faster). Within 2% it stays level for 200
      points; otherwise it tips and a faint copy shows the balance point.
- [ ] **Twine:** words trace by dragging (diagonals too), tapping tiles one
      at a time, or typing. Repeats and words not in the list are refused
      with a short message. Shuffle turns the board; the same words are
      still there. When time runs out, every missed word is listed.
- [ ] **Budge:** cars and trucks slide only along their own direction, by
      drag, by tap then tap a dot, or by keyboard. Undo, Reset (which Undo can
      bring back), and Hint (+15 seconds) work. Your car drives out at the
      gap.
- [ ] **Slipkey:** you slide until a wall stops you. Keys are picked up only
      in number order. The door stays locked until every key is collected.
- [ ] **Scurry:** the chaser moves after every second step (the chip with two
      dots shows when). Walking into it, or letting it reach you, is a catch:
      the arrows and Hint switch off until you Undo. The last coin wins before
      the chaser moves. Holding an arrow key takes one step.
- [ ] **Snug:** pieces place by dragging (mouse or finger), by clicking a
      piece and then the board, by tapping the board twice on a phone, or by
      1, 2, 3, arrows, and Enter. Full rows, columns, and boxes clear, and the
      lines that would clear light up first. A new set comes after all three
      are placed. When nothing fits, the game ends. Reloading mid-game resumes
      the same board and tray.

- [ ] **Bearings:** check each in light and dark, at 1366x768 and
      1920x1080, with nothing scrolling:
  - [ ] Drag spins the globe without dropping a pin. Wheel, trackpad pinch,
        touch pinch, double-click, and the − and + buttons zoom. The page
        never scrolls or zooms instead.
  - [ ] A click or tap drops a pin with a little drop. Clicking elsewhere
        moves it, and so does dragging it. Confirm stays off until there's
        a pin, and a quick double press scores only once.
  - [ ] On load the globe has focus but shows no ring or crosshair until
        a key is pressed. The tip says "Tap" on touch screens and "Click"
        elsewhere.
  - [ ] Keyboard only: Tab to the globe (a crosshair shows), arrows spin,
        + and − zoom, Enter drops the pin in the middle, Tab reaches
        Confirm, and Enter or Space goes on to the next place.
  - [ ] After Confirm, the globe flies to the answer (or jumps, with reduce
        motion on), draws the arc, and pulses the true spot. Country rounds
        tint the country. The card shows the place, distance, points, and a
        fact, and the screen reader hears "You were … away. … points."
  - [ ] Try each kind of place: a country (a pin inside scores 200), an
        island country (a pin in the sea within 100 km of Tuvalu or Nauru
        counts as inside), a city, and a landmark.
  - [ ] Hint circles an area with the answer inside, costs 40, and pins can
        still go anywhere. Hard mode hides it.
  - [ ] Reload with a pin down but not confirmed, and again on a result
        card: both come back as they were.
  - [ ] Settings: Distance units switches miles and kilometers everywhere.
        Expert hides country labels; the round's own country is never
        labeled anyway. Latitude and longitude lines show and hide.
  - [ ] The end screen shows every pin and answer numbered on the globe, the
        total, and each round. Share copies the score and a row of colored
        circles with no place names.
  - [ ] Unlimited: 5, 10, and Endless, with each place type. Endless shows
        three strike marks and ends on the third pin more than 1,243 miles
        (2,000 km) off. New run mid-run offers "Back to your run". Stats
        show the best for each length and the last 20 runs.
  - [ ] With colorblind mode on, the pin is orange and the true spot blue,
        and the distance bands run blue to orange.
  - [ ] Flag mode: the flag shows beside "Whose flag is this?" with a
        written description under it, and white flags have a thin edge in
        the light theme. After Confirm the country is named and tinted.
        To compare every flag with a reference set, see the top of
        `scripts/check-bearings-flags.js`.
- [ ] **Hightail**
  - [ ] It opens on Endless. Space, Up, or W starts a run; holding jumps
        higher than a tap; Down or S ducks, and drops faster in the air.
        Holding Space down doesn't keep jumping.
  - [ ] Click jumps. On a touch screen, a tap jumps and a swipe down ducks.
  - [ ] Every 100 points there's a chime and the score lights up (not with
        Reduce motion on). Score and best show five digits.
  - [ ] After a crash, the card names what the bear hit. Space, Enter, or R
        runs again, but not within a moment of the crash.
  - [ ] P pauses; switching tabs or windows pauses too. Resume counts 3, 2,
        1 before the bear moves.
  - [ ] Resizing the window mid-run carries on without restarting. No page
        scroll at 1366×768 or 1920×1080.
  - [ ] Daily Run: the course is the same each try, and the home card says
        "Best today" with the day's best. Endless gives a new course each run.
  - [ ] Settings, Hightail: Practice runs show the hitboxes, can start
        farther along, and save nothing; H shows or hides hitboxes any time.
        High contrast gives a plain sky and ground with strong outlines.
        Volume changes Hightail's sounds.
  - [ ] Stats show best, runs, average, distance, the Daily Run best and
        streak, the last 20 runs, and the coats (Honey at 1,000 points,
        Polar at 2,500, Midnight at 5,000).
  - [ ] Play long enough to see the four biomes (pine, snow, aurora,
        autumn; one every 600 points) and night (from about 600 points).

## Edge cases

- [ ] **Midnight:** leave a daily game open across midnight (or change the
      Chromebook's time). It switches to the new day's puzzle and shows "A new
      daily puzzle is ready". Yesterday's result stays in the stats. In
      Bearings, a daily run already started finishes first and counts for
      its own day; then **Play today's places** loads the new one.
- [ ] **Corrupted storage:** in the console, run
      `localStorage.setItem("cebear:v1:settings", "{broken")` on the About
      page, then open any game. It loads with default settings and no error.
- [ ] **Empty storage:** in a guest or incognito window everything works,
      starting from zero.
- [ ] **Storage blocked:** in Chrome settings, block site data for the
      site (or use a browser that refuses storage). A notice at the top
      says progress won't be saved. Games still play, and the sidebar
      button still works for that visit.
- [ ] **Older saved data:** progress, stats, and settings saved before this
      update load as they were. Nothing is reset.
- [ ] **Opened from a folder:** double-click `index.html` from the Files
      app. Fonts load, every game works, and the console stays empty.
- [ ] **Unknown address:** a hosted copy shows the "This page wandered off"
      page with a working link home.
- [ ] **Zoom:** at 125% and 150% zoom (Ctrl+Plus), games still fit without
      page scrolling or adjust cleanly.
- [ ] **Same day, same content:** two browsers (or a friend) on the same
      date get the same daily puzzles, levels, and Snug pieces.
- [ ] **Resize:** turn a tablet, or drag a desktop window narrow and back,
      mid-game. The board resizes and nothing is lost. A Snug drag in
      progress is cancelled cleanly if the window loses focus.

## Installed app

These need the site hosted over HTTPS and a real device. The emulated
versions are in `npm run pwa:check`.

**iPhone and iPad:**

- [ ] In Safari, the home page shows "Play cebear like an app" with the
      Share steps. Closing it keeps it closed after a reload. Game pages
      don't show it.
- [ ] Share > Add to Home Screen offers the name "cebear" and the bear
      icon, square with no white edge (iOS rounds the corners). Open as
      Web App is on if iOS asks.
- [ ] Opened from the Home Screen: no Safari bars. The clock and battery
      are readable in the dark theme and in the light theme (a dark strip
      sits behind them). Nothing is hidden by the notch, the Dynamic
      Island or the home indicator, upright or sideways.
- [ ] The bottom bar sits above the home indicator, and every tab works.
      Every page has a way back to Home.
- [ ] A long press on a game board shows no copy or look-up menu. Text
      boxes (your name, Ballpark's answer) still select and paste.
      Pinch zoom still works.
- [ ] Turn on Airplane Mode and open the app from the Home Screen: every
      game opens and plays, and progress is kept.
- [ ] The app's progress starts fresh (iOS keeps it apart from Safari's).

**Chromebook:**

- [ ] Chrome's address bar shows the install icon, and **Settings** in
      cebear shows **Install app**. Either one installs it. Install app
      goes away once it's installed.
- [ ] The app opens in its own window. Its title bar is dark in the dark
      theme and light in the light theme. The launcher and shelf icon is
      the bear, not cut off.
- [ ] With Wi-Fi off, the app opens from the launcher and every game plays.
- [ ] Using the site in a normal Chrome tab is unchanged.

**Updates (any device):**

- [ ] After a new version is published (and `npm run sw` was run before
      publishing), opening a page shows **Update available** at the top.
      **Not now** hides it until the next page. **Reload** switches to the
      new version once and keeps your progress, and the bar doesn't come
      back.

