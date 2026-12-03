/*
 * The crossword page shared by Nibble and Feast. Rules live in
 * crossword-core.js; this file draws the grid, the clue bar, the clue
 * lists, and the on-screen keyboard, handles typing, runs the clock, and
 * saves progress.
 *
 *   CB.crossword.start({
 *     id: "nibble",            game id (from js/games.js)
 *     puzzles: [...],          the game's puzzle list
 *     distLabels: [...],       five labels for the solve-time chart
 *     bucket: function (s),    solve seconds -> chart bar 0-4
 *     shareGrid: true,         share an emoji picture of the grid
 *     help: [...]              lines for the how-to-play popup
 *   })
 */
(function () {
  "use strict";

  var CB = window.CB;
  var X = window.CrosswordCore;
  var el = CB.ui.el;

  var KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
  var DIRS = ["across", "down"];
  var DIR_LETTER = { across: "A", down: "D" };
  var DIR_NAME = { across: "Across", down: "Down" };

  function start(cfg) {
    CB.shell.init({ page: "game", gameId: cfg.id });

    var CLUES = window.CB_CLUES || {};
    var BANK = (cfg.puzzles || []).filter(function (p) { return X.isPuzzle(p, CLUES); });

    var stage = document.querySelector("[data-stage]");
    var gridEl = document.querySelector("[data-grid]");
    var barEl = document.querySelector("[data-bar]");
    var barNum = document.querySelector("[data-bar-num]");
    var barText = document.querySelector("[data-bar-text]");
    var barClue = document.querySelector("[data-bar-clue]");
    var barLive = document.querySelector("[data-bar-live]");
    var prevBtn = document.querySelector('[data-action="prev"]');
    var nextBtn = document.querySelector('[data-action="next"]');
    var timerEl = document.querySelector("[data-timer]");
    var listEls = { across: document.querySelector('[data-list="across"]'), down: document.querySelector('[data-list="down"]') };
    var keyboardEl = document.querySelector("[data-keyboard]");

    // ---------- State ----------

    var index = -1;        // puzzle index in BANK
    var puzzle = null;
    var p = null;          // parsed puzzle
    var letters = [];      // the player's letters, "" for empty
    var revealed = [];     // squares filled by hints
    var hints = 0;
    var checks = 0;
    var seconds = 0;
    var gaveUp = false;
    var wrong = {};        // squares marked wrong by Check, until changed
    var selected = -1;
    var dir = "across";
    var dirtyTicks = 0;
    var warnedFull = false;

    var frame = CB.game.setup({
      id: cfg.id,
      helpBuild: buildHelp,
      distTitle: "Solve times in wins",
      distLabels: cfg.distLabels,
      tools: [
        { id: "new", label: "New puzzle", icon: "refresh", onClick: newPractice, title: "Start a new practice puzzle" },
        { id: "check", label: "Check", icon: "check", onClick: checkGrid, title: "Mark any wrong letters" },
        { id: "hint", label: "Hint", icon: "hint", onClick: useHint, title: "Fill in one square" },
        { id: "end", label: "Give up", icon: "flag", quiet: true, onClick: giveUp, title: "Give up and see the answers" }
      ],
      canSwitch: function () { saveProgress(); return true; },
      onMode: function () { loadPuzzle(); },
      onNewDay: function () { loadPuzzle(); },
      onPractice: newPractice
    });

    if (!BANK.length) {
      stage.innerHTML = "";
      stage.appendChild(el("div", { className: "stage-message" }, [
        el("h2", { text: "No puzzles to show" }),
        el("p", { text: "The puzzle list didn't load. Try reloading the page." })
      ]));
      return;
    }

    function solved() {
      return !!p && X.isSolved(letters, p);
    }

    function locked() {
      return solved() || gaveUp;
    }

    function entry() {
      if (selected < 0) return null;
      var k = p.cellEntries[selected][dir === "across" ? 0 : 1];
      return k >= 0 ? k : null;
    }

    function shownLetter(i) {
      return gaveUp ? p.solution[i] : letters[i];
    }

    // ---------- Grid ----------

    var cells = [];
    var cellLetter = [];
    var cellName = [];
    var builtFor = "";

    function buildGrid() {
      var key = puzzle.grid.join("/");
      if (key === builtFor) return;
      builtFor = key;
      var n = p.size;
      gridEl.innerHTML = "";
      gridEl.style.setProperty("--n", String(n));
      gridEl.setAttribute("aria-label", "Crossword, " + n + " by " + n);
      cells = [];
      cellLetter = [];
      cellName = [];
      for (var r = 0; r < n; r++) {
        var row = el("div", { className: "xw-row", role: "row" });
        for (var c = 0; c < n; c++) {
          var i = r * n + c;
          var cell;
          if (!p.solution[i]) {
            cell = el("div", { className: "xw-cell xw-cell--block", role: "gridcell" }, [
              el("span", { className: "visually-hidden", text: "Black square" })
            ]);
            cellLetter.push(null);
            cellName.push(null);
          } else {
            var letter = el("span", { className: "xw-cell__letter", "aria-hidden": "true" });
            var name = el("span", { className: "visually-hidden" });
            var parts = [];
            if (p.numbers[i]) parts.push(el("span", { className: "xw-cell__num", "aria-hidden": "true", text: String(p.numbers[i]) }));
            parts.push(letter, name);
            cell = el("div", { className: "xw-cell", role: "gridcell", tabindex: "-1", "data-i": String(i) }, parts);
            cellLetter.push(letter);
            cellName.push(name);
          }
          cells.push(cell);
          row.appendChild(cell);
        }
        gridEl.appendChild(row);
      }
    }

    // Focus moves (and selects) on press, before the click arrives, so
    // remember what was selected when the press began.
    var pressFrom = -1;
    gridEl.addEventListener("pointerdown", function () { pressFrom = selected; });
    gridEl.addEventListener("click", function (event) {
      var cell = event.target.closest(".xw-cell[data-i]");
      if (!cell || locked()) return;
      var i = Number(cell.getAttribute("data-i"));
      if (i === pressFrom) toggleDir();
      else if (i !== selected) select(i);
      pressFrom = selected;
      focusSelected();
    });

    // Keep the selection in step when focus moves by Tab or a screen reader.
    gridEl.addEventListener("focusin", function (event) {
      var cell = event.target.closest(".xw-cell[data-i]");
      if (!cell || locked()) return;
      var i = Number(cell.getAttribute("data-i"));
      if (i !== selected) select(i);
    });

    function cellLabel(i) {
      var n = p.size;
      var bits = [];
      var ents = p.cellEntries[i];
      DIRS.forEach(function (d, k) {
        var e = p.entries[ents[k]];
        if (e && e.cells[0] === i) bits.push(e.num + " " + DIR_NAME[d]);
      });
      bits.push("row " + (Math.floor(i / n) + 1) + ", column " + (i % n + 1));
      var ch = shownLetter(i);
      bits.push(ch ? ch.toUpperCase() : "blank");
      if (revealed.indexOf(i) !== -1) bits.push("filled by a hint");
      if (wrong[i]) bits.push("marked wrong");
      return bits.join(", ");
    }

    function renderGrid() {
      var cur = entry();
      var wordCells = cur !== null && !locked() ? p.entries[cur].cells : [];
      for (var i = 0; i < cells.length; i++) {
        if (!cellLetter[i]) continue;
        var ch = shownLetter(i);
        cellLetter[i].textContent = ch ? ch.toUpperCase() : "";
        var cls = "xw-cell";
        if (wordCells.indexOf(i) !== -1) cls += " xw-cell--word";
        if (i === selected && !locked()) cls += " xw-cell--sel";
        if (revealed.indexOf(i) !== -1) cls += " xw-cell--revealed";
        if (wrong[i]) cls += " xw-cell--wrong";
        if (gaveUp && letters[i] !== p.solution[i]) cls += " xw-cell--given";
        if (solved()) cls += " xw-cell--done";
        cells[i].className = cls;
        cells[i].setAttribute("tabindex", i === selected || (selected < 0 && i === firstWhite()) ? "0" : "-1");
        cellName[i].textContent = cellLabel(i);
      }
    }

    function firstWhite() {
      for (var i = 0; i < p.solution.length; i++) if (p.solution[i]) return i;
      return 0;
    }

    function focusSelected() {
      var i = selected >= 0 ? selected : firstWhite();
      if (cells[i] && !CB.ui.anyDialogOpen()) cells[i].focus({ preventScroll: true });
    }

    // ---------- Clue bar and lists ----------

    var clueButtons = [];

    function clueText(e) {
      return X.clueFor(puzzle, e.answer, CLUES);
    }

    function buildLists() {
      clueButtons = [];
      DIRS.forEach(function (d) { listEls[d].innerHTML = ""; });
      p.entries.forEach(function (e, k) {
        var b = el("button", { type: "button", className: "xw-clue", "data-entry": String(k) }, [
          el("span", { className: "xw-clue__num", text: String(e.num) }),
          el("span", { className: "xw-clue__text", text: clueText(e) }),
          el("span", { className: "visually-hidden", "data-state": "" })
        ]);
        b.addEventListener("mousedown", function (event) { event.preventDefault(); });
        b.addEventListener("click", function () {
          if (locked()) return;
          goEntry(k);
          focusSelected();
        });
        clueButtons.push(b);
        listEls[e.dir].appendChild(el("li", null, [b]));
      });
    }

    function entryFull(e) {
      return e.cells.every(function (x) { return !!letters[x]; });
    }

    var lastBar = "";

    function renderClues() {
      var cur = entry();
      var cross = -1;
      if (cur !== null) cross = p.cellEntries[selected][dir === "across" ? 1 : 0];
      clueButtons.forEach(function (b, k) {
        var active = k === cur && !locked();
        b.classList.toggle("xw-clue--active", active);
        b.classList.toggle("xw-clue--cross", k === cross && !locked());
        b.classList.toggle("xw-clue--filled", entryFull(p.entries[k]) || locked());
        if (active) b.setAttribute("aria-current", "true");
        else b.removeAttribute("aria-current");
        b.lastChild.textContent = entryFull(p.entries[k]) ? ", filled" : "";
      });
      if (cur !== null && !locked()) {
        var e = p.entries[cur];
        barNum.textContent = e.num + DIR_LETTER[e.dir];
        barText.textContent = clueText(e);
        var spoken = e.num + " " + DIR_NAME[e.dir] + ", " + e.cells.length + " letters: " + clueText(e);
        if (spoken !== lastBar) {
          lastBar = spoken;
          barLive.textContent = spoken;
        }
        scrollClueIntoView(clueButtons[cur]);
        if (cross >= 0) scrollClueIntoView(clueButtons[cross]);
      } else {
        barNum.textContent = "";
        barText.textContent = solved() ? "Solved. Nicely done." : gaveUp ? "Here are the answers." : "Pick a square to start.";
        lastBar = "";
      }
      barEl.classList.toggle("xw-bar--done", locked());
      updateFades();
    }

    // The fade at the foot of a list shows only while clues are hidden below.
    function updateFades() {
      DIRS.forEach(function (d) {
        var list = listEls[d];
        list.parentNode.classList.toggle("xw-list--more", list.scrollTop + list.clientHeight < list.scrollHeight - 2);
      });
    }
    DIRS.forEach(function (d) { listEls[d].addEventListener("scroll", updateFades, { passive: true }); });
    window.addEventListener("resize", updateFades);

    // Scrolls only the clue list itself, never the page.
    function scrollClueIntoView(b) {
      var list = b.closest(".xw-list__items");
      if (!list || list.scrollHeight <= list.clientHeight) return;
      var top = b.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
      var bottom = top + b.offsetHeight;
      if (top < list.scrollTop) list.scrollTop = top - 8;
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 8;
    }

    prevBtn.innerHTML = CB.ui.icon("chevron");
    nextBtn.innerHTML = CB.ui.icon("chevron");
    barClue.addEventListener("click", function () {
      if (locked()) return;
      toggleDir();
      focusSelected();
    });
    prevBtn.addEventListener("click", function () { stepEntry(-1); focusSelected(); });
    nextBtn.addEventListener("click", function () { stepEntry(1); focusSelected(); });
    [prevBtn, nextBtn, barClue].forEach(function (b) {
      b.addEventListener("mousedown", function (event) { event.preventDefault(); });
    });

    // ---------- Moving around ----------

    function select(i, keepDir) {
      if (i < 0 || !p.solution[i]) return;
      selected = i;
      if (!keepDir) {
        var has = p.cellEntries[i];
        if (has[dir === "across" ? 0 : 1] < 0) dir = dir === "across" ? "down" : "across";
      }
      render();
    }

    function toggleDir() {
      if (selected < 0) return;
      var other = dir === "across" ? "down" : "across";
      if (p.cellEntries[selected][other === "across" ? 0 : 1] < 0) return;
      dir = other;
      render();
    }

    function goEntry(k) {
      var e = p.entries[k];
      var from = entry();
      dir = e.dir;
      select(X.firstOpen(letters, e), true);
      if (from !== k) flashWord();
    }

    // A quick glow on the answer the cursor just jumped to.
    function flashWord() {
      gridEl.classList.remove("xw-grid--jump");
      void gridEl.offsetWidth; // restart the animation
      gridEl.classList.add("xw-grid--jump");
    }
    gridEl.addEventListener("animationend", function () { gridEl.classList.remove("xw-grid--jump"); });

    function cursorOptions() {
      var s = CB.settings.get();
      return { skipFilled: s.skipFilled, autoAdvance: s.autoAdvance };
    }

    function isRevealed(i) {
      return revealed.indexOf(i) !== -1;
    }

    function stepEntry(delta) {
      if (locked()) return;
      var cur = entry();
      goEntry(X.nextEntry(letters, p, cur === null ? 0 : cur, delta));
    }

    function arrow(key) {
      if (selected < 0) {
        select(firstWhite());
        return;
      }
      var wantDir = key === "ArrowLeft" || key === "ArrowRight" ? "across" : "down";
      if (wantDir !== dir && p.cellEntries[selected][wantDir === "across" ? 0 : 1] >= 0) {
        dir = wantDir;
        render();
        return;
      }
      var d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
      var j = X.moveFrom(p, selected, d[0], d[1]);
      if (j >= 0) select(j);
    }

    // ---------- Typing ----------

    function type(ch) {
      if (locked()) return;
      if (selected < 0) select(firstWhite());
      var cur = entry();
      if (cur === null) return;
      var i = selected;
      if (!isRevealed(i) && letters[i] !== ch) {
        letters[i] = ch;
        delete wrong[i];
      }
      CB.sound.play("tap");
      var next = X.afterTyping(letters, p, cur, i, cursorOptions());
      dir = p.entries[next.entry].dir;
      selected = next.cell;
      afterChange();
      if (!locked()) {
        CB.fx.pop(cells[i], 1.08);
        if (next.entry !== cur) flashWord();
      }
    }

    function backspace() {
      if (locked()) return;
      if (selected < 0) return;
      var i = selected;
      if (letters[i] && !isRevealed(i)) {
        letters[i] = "";
        delete wrong[i];
      } else {
        // An empty (or hint-filled) square: step back one and erase there.
        var cur = entry();
        if (cur === null) return;
        var back = X.stepBack(p, cur, i);
        dir = p.entries[back.entry].dir;
        selected = back.cell;
        if (!isRevealed(selected)) {
          letters[selected] = "";
          delete wrong[selected];
        }
      }
      afterChange();
    }

    function erase() {
      if (locked() || selected < 0 || revealed.indexOf(selected) !== -1) return;
      letters[selected] = "";
      delete wrong[selected];
      afterChange();
    }

    function afterChange() {
      saveProgress();
      if (solved()) {
        render();
        finish(false);
        return;
      }
      if (X.isFull(letters, p)) {
        if (!warnedFull) {
          warnedFull = true;
          CB.ui.toast("Every square is filled, but something isn't right yet", 2600);
        }
      } else {
        warnedFull = false;
      }
      frame.markPlaying(progressDetail());
      render();
      focusSelected();
    }

    function progressDetail() {
      var total = 0, filled = 0;
      p.solution.forEach(function (ch, i) {
        if (!ch) return;
        total++;
        if (letters[i]) filled++;
      });
      return Math.round((100 * filled) / total) + "% filled";
    }

    // ---------- Check, hints, and giving up ----------

    function checkGrid() {
      if (locked()) return;
      if (frame.hardMode()) {
        CB.ui.toast("Checking is off in hard mode");
        return;
      }
      var bad = X.wrongCells(letters, p);
      checks++;
      wrong = {};
      bad.forEach(function (i) { wrong[i] = true; });
      saveProgress();
      render();
      if (bad.length) {
        CB.ui.toast(bad.length === 1 ? "1 letter is wrong" : bad.length + " letters are wrong");
        bad.forEach(function (i) { CB.fx.shake(cells[i]); });
      } else {
        CB.ui.toast("Everything so far is right");
      }
    }

    function useHint() {
      if (locked()) return;
      if (frame.hardMode()) {
        CB.ui.toast("Hints are off in hard mode");
        return;
      }
      var i = X.hintCell(letters, p, entry() === null ? -1 : entry());
      if (i < 0) return;
      letters[i] = p.solution[i];
      delete wrong[i];
      if (revealed.indexOf(i) === -1) revealed.push(i);
      hints++;
      selected = i;
      var e = p.cellEntries[i][dir === "across" ? 0 : 1];
      if (e < 0) dir = dir === "across" ? "down" : "across";
      CB.sound.play("select");
      afterChange();
      if (!locked()) CB.fx.pop(cells[i], 1.15);
    }

    function giveUp() {
      if (locked()) return;
      CB.ui.confirm({
        title: "Give up on this puzzle?",
        text: "The answers will be filled in, and the puzzle will count as unsolved.",
        confirmLabel: "Give up"
      }).then(function (yes) {
        if (!yes || locked()) return;
        gaveUp = true;
        wrong = {};
        saveProgress();
        render();
        finish(false);
      });
    }

    // ---------- Clock ----------

    window.setInterval(function () {
      if (!p || locked() || frame.paused || document.hidden || CB.ui.anyDialogOpen()) return;
      seconds = Math.min(seconds + 1, X.MAX_SECONDS);
      renderTimer();
      dirtyTicks++;
      if (dirtyTicks >= 5) saveProgress();
    }, 1000);

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) saveProgress();
    });
    window.addEventListener("pagehide", saveProgress);

    function renderTimer() {
      timerEl.lastChild.textContent = CB.time.formatClock(seconds);
    }

    timerEl.innerHTML = CB.ui.icon("clock");
    timerEl.appendChild(el("span", { className: "visually-hidden", text: "Time " }));
    timerEl.appendChild(el("span", { className: "xw-timer__value" }));

    // ---------- Results ----------

    function plural(n, word) {
      return n + " " + word + (n === 1 ? "" : "s");
    }

    function shareArt() {
      var own = function (i) { return letters[i] === p.solution[i] && revealed.indexOf(i) === -1; };
      if (cfg.shareGrid) {
        var rows = [];
        for (var r = 0; r < p.size; r++) {
          var line = "";
          for (var c = 0; c < p.size; c++) {
            var i = r * p.size + c;
            line += !p.solution[i] ? "⬛" : revealed.indexOf(i) !== -1 ? "🟨" : own(i) ? "🟩" : "⬜";
          }
          rows.push(line);
        }
        return rows.join("\n");
      }
      var total = 0, mine = 0;
      p.solution.forEach(function (ch, i) {
        if (!ch) return;
        total++;
        if (own(i)) mine++;
      });
      var tens = Math.round((10 * mine) / total);
      if (mine < total && tens === 10) tens = 9;
      var bar = "";
      for (var k = 0; k < 10; k++) bar += k < tens ? "🟩" : "⬜";
      return bar + " " + Math.floor((100 * mine) / total) + "% on my own";
    }

    function finish(silent) {
      var won = solved() && !gaveUp;
      var help = [];
      if (hints) help.push(plural(hints, "hint"));
      if (checks) help.push(plural(checks, "check"));
      var helped = help.length > 0;
      var extras = help.slice();
      if (frame.hardMode()) extras.push("hard mode");
      var time = CB.time.formatClock(seconds);
      var share = [
        frame.shareTitle() + (extras.length ? " (" + extras.join(", ") + ")" : ""),
        won ? "Solved in " + time : "Not solved",
        shareArt(),
        frame.shareUrl()
      ].filter(Boolean).join("\n");
      frame.finish({
        won: won,
        bucket: won ? cfg.bucket(seconds) : undefined,
        title: won ? (helped ? "Solved!" : "Clean solve!") : "Puzzle ended",
        text: won
          ? "Finished in " + time + (helped ? " with " + help.join(" and ") : " with no help") + "."
          : "The answers are filled in on the grid.",
        share: share,
        detail: won ? "Solved in " + time : "Not solved",
        seconds: won ? seconds : undefined,
        silent: silent,
        delay: won ? 900 : 600
      });
      selected = -1;
      render();
    }

    // ---------- Saving and loading ----------

    function progressData() {
      return {
        index: index,
        letters: letters.slice(),
        revealed: revealed.slice(),
        hints: hints,
        checks: checks,
        seconds: seconds,
        gaveUp: gaveUp
      };
    }

    function dailyIndex() {
      return frame.today % BANK.length;
    }

    function saveProgress() {
      if (!p) return;
      dirtyTicks = 0;
      var data = progressData();
      if (frame.mode === "daily") {
        data.day = frame.today;
        CB.store.set(cfg.id + ":daily", data);
      } else {
        CB.store.set(cfg.id + ":practice", data);
      }
    }

    function validIndex(v) {
      return typeof v === "number" && v % 1 === 0 && v >= 0 && v < BANK.length;
    }

    function loadPuzzle() {
      var raw = null;
      if (frame.mode === "daily") {
        index = dailyIndex();
        var saved = CB.store.get(cfg.id + ":daily", null);
        if (saved && typeof saved === "object" && saved.day === frame.today && saved.index === index) raw = saved;
        frame.setLabel(frame.dailyLabel());
      } else {
        var practice = CB.store.get(cfg.id + ":practice", null);
        if (practice && typeof practice === "object" && validIndex(practice.index)) {
          index = practice.index;
          raw = practice;
        } else {
          index = pickPractice();
        }
        frame.setLabel("Practice puzzle");
      }
      puzzle = BANK[index];
      p = X.parse(puzzle.grid);
      var prog = X.cleanProgress(raw, p);
      letters = prog.letters;
      revealed = prog.revealed;
      hints = Math.max(prog.hints, revealed.length);
      checks = prog.checks;
      seconds = prog.seconds;
      gaveUp = prog.gaveUp && !X.isSolved(letters, p);
      wrong = {};
      warnedFull = X.isFull(letters, p);
      lastBar = "";
      frame.clearFinished();
      buildGrid();
      buildLists();
      if (locked()) {
        selected = -1;
      } else {
        dir = "across";
        selected = -1;
        goEntry(X.nextEntry(letters, p, p.entries.length - 1, 1));
      }
      saveProgress();
      render();
      if (locked()) finish(true);
    }

    function pickPractice() {
      if (BANK.length === 1) return 0;
      var avoid = [dailyIndex(), index];
      var k;
      do { k = CB.rng.randInt(BANK.length); } while (avoid.indexOf(k) !== -1 && BANK.length > 2);
      return k;
    }

    function newPractice() {
      var k = pickPractice();
      CB.store.set(cfg.id + ":practice", { index: k });
      if (frame.mode !== "practice") frame.setMode("practice");
      else loadPuzzle();
      focusSelected();
    }

    // ---------- Keyboard ----------

    document.addEventListener("keydown", function (event) {
      if (frame.paused || CB.ui.shouldIgnoreKey(event) || event.ctrlKey || event.metaKey || event.altKey) return;
      var onControl = CB.ui.onControl(event);
      var key = event.key;
      if (/^Arrow/.test(key)) {
        if (onControl) return;
        event.preventDefault();
        if (!locked()) arrow(key);
        focusSelected();
        return;
      }
      if (/^[a-zA-Z]$/.test(key)) {
        event.preventDefault();
        type(key.toLowerCase());
        return;
      }
      if (key === "Backspace") {
        event.preventDefault();
        backspace();
        return;
      }
      if (key === "Delete") {
        event.preventDefault();
        erase();
        return;
      }
      // Inside the grid, Tab moves between clues and Escape hands focus
      // back to the page, so keyboard users can always leave the grid.
      var inGrid = !!(event.target && event.target.closest && event.target.closest("[data-grid]"));
      if (key === "Tab" && inGrid && !locked()) {
        event.preventDefault();
        stepEntry(event.shiftKey ? -1 : 1);
        focusSelected();
        return;
      }
      if (key === "Escape" && inGrid) {
        event.preventDefault();
        barClue.focus();
        return;
      }
      if (onControl) return;
      if (key === " ") {
        event.preventDefault();
        if (!locked()) toggleDir();
        focusSelected();
      } else if (key === "Enter") {
        event.preventDefault();
        stepEntry(event.shiftKey ? -1 : 1);
        focusSelected();
      } else if (key === "Home" || key === "End") {
        var cur = entry();
        if (cur === null || locked()) return;
        event.preventDefault();
        var cs = p.entries[cur].cells;
        select(key === "Home" ? cs[0] : cs[cs.length - 1], true);
        focusSelected();
      }
    });

    // On-screen keyboard (shown on touch screens and small windows)
    KEY_ROWS.forEach(function (row, r) {
      var rowEl = el("div", { className: "kbd__row" });
      if (r === 1) rowEl.appendChild(el("div", { className: "kbd__spacer", "aria-hidden": "true" }));
      row.split("").forEach(function (ch) {
        rowEl.appendChild(el("button", { type: "button", className: "kbd__key", "data-key": ch, text: ch, "aria-label": ch.toUpperCase() }));
      });
      if (r === 1) rowEl.appendChild(el("div", { className: "kbd__spacer", "aria-hidden": "true" }));
      if (r === 2) {
        var back = el("button", { type: "button", className: "kbd__key kbd__key--wide", "data-key": "backspace", "aria-label": "Backspace", html: CB.ui.icon("backspace") });
        rowEl.appendChild(back);
      }
      keyboardEl.appendChild(rowEl);
    });
    keyboardEl.addEventListener("mousedown", function (event) {
      if (event.target.closest(".kbd__key")) event.preventDefault();
    });
    keyboardEl.addEventListener("click", function (event) {
      var b = event.target.closest(".kbd__key");
      if (!b) return;
      var k = b.getAttribute("data-key");
      if (k === "backspace") backspace();
      else type(k);
    });

    // ---------- Render ----------

    function updateControls() {
      var off = locked();
      var hard = frame.hardMode();
      frame.toolButtons.check.disabled = off || hard;
      frame.toolButtons.check.title = hard ? "Checking is off in hard mode" : "Mark any wrong letters";
      frame.toolButtons.hint.disabled = off || hard;
      frame.toolButtons.hint.title = hard ? "Hints are off in hard mode" : "Fill in one square";
      frame.toolButtons.end.disabled = off;
      frame.toolButtons["new"].hidden = frame.mode !== "practice";
      prevBtn.disabled = off;
      nextBtn.disabled = off;
      keyboardEl.classList.toggle("xw-kbd--off", off);
      Array.prototype.forEach.call(keyboardEl.querySelectorAll(".kbd__key"), function (k) { k.disabled = off; });
    }

    function render() {
      renderGrid();
      renderClues();
      renderTimer();
      updateControls();
      renderProgress();
    }

    function renderProgress() {
      if (!p) return;
      var total = 0, filled = 0;
      p.solution.forEach(function (ch, i) {
        if (!ch) return;
        total++;
        if (letters[i]) filled++;
      });
      frame.setProgress(filled, total);
      frame.syncPause(!locked());
    }

    frame.enablePause({
      onPause: saveProgress,
      onResume: focusSelected
    });

    document.addEventListener("cb:settings", updateControls);
    CB.ui.setFocusFallback(gridEl);

    // ---------- Help ----------

    function buildHelp(body) {
      body.appendChild(el("p", { text: cfg.help[0] }));
      var list = el("ul", { className: "xw-help-list" });
      cfg.help.slice(1, -1).forEach(function (t) { list.appendChild(el("li", { text: t })); });
      body.appendChild(list);
      // What the marks on the squares mean.
      var legend = el("ul", { className: "xw-legend" });
      [
        ["xw-cell--wrong", "Wrong letter, shown after Check"],
        ["xw-cell--revealed", "Filled in by Hint"]
      ].forEach(function (m) {
        legend.appendChild(el("li", null, [
          el("span", { className: "xw-cell " + m[0], "aria-hidden": "true" }, [el("span", { className: "xw-cell__letter", text: "A" })]),
          el("span", { text: m[1] })
        ]));
      });
      body.appendChild(legend);
      body.appendChild(el("p", { text: cfg.help[cfg.help.length - 1] }));
    }

    // ---------- Start ----------

    loadPuzzle();
    if (!frame.firstVisit() && locked()) {
      window.setTimeout(function () {
        if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
      }, 500);
    }
    focusSelected();
  }

  CB.crossword = { start: start };
})();
