# Testing checklist

Run `npm test` first. Then go through this list by hand on a Chromebook at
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

## Home

- [ ] First visit: the welcome popup asks for a name. **Skip** closes it and
      it doesn't come back.
- [ ] With a name, the greeting reads "Good morning, Name." (or afternoon,
      evening, night). It changes on its own at 5 am, noon, 5 pm, and 9 pm.
- [ ] A name with `<b>`, emoji, or more than 20 characters is cleaned and
      cut to 20 characters.
- [ ] The today row shows each game's state: not started, in progress, or
      the result.
- [ ] Game tiles show the played count and streak once a game has been
      played.

## Settings

- [ ] Dark, light, and colorblind colors all apply straight away, on every
      page, and survive a reload.
- [ ] Sound on/off works (finish a puzzle to hear it).
- [ ] Reduce motion stops tile flips, shakes, and pops.
- [ ] Hard mode turns off hints in every game and Check in the crosswords.
- [ ] Changing the name updates the home greeting.
- [ ] **Reset all data** asks first. **Cancel** keeps everything; confirming
      clears stats, progress, name, and settings.

## Each game

Do these for all ten games.

- [ ] The how-to-play popup opens on the first visit and from the `?`
      button. Escape closes it.
- [ ] Daily: play partway, reload. Progress and the timer (where there is
      one) are kept.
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

## Edge cases

- [ ] **Midnight:** leave a daily game open across midnight (or change the
      Chromebook's time). It switches to the new day's puzzle and shows "A new
      daily puzzle is ready". Yesterday's result stays in the stats.
- [ ] **Corrupted storage:** in the console, run
      `localStorage.setItem("cebear:v1:settings", "{broken")` on the About
      page, then open any game. It loads with default settings and no error.
- [ ] **Empty storage:** in a guest or incognito window everything works,
      starting from zero.
- [ ] **Opened from a folder:** double-click `index.html` from the Files
      app. Fonts load, every game works, and the console stays empty.
- [ ] **Unknown address:** a hosted copy shows the "This page wandered off"
      page with a working link home.
- [ ] **Zoom:** at 125% and 150% zoom (Ctrl+Plus), games still fit without
      page scrolling or adjust cleanly.
