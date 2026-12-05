/*
 * Ninefold: fill a 9 x 9 grid so each row, column, and box holds 1 to 9.
 * Rules and the solver live in ninefold-core.js; this file draws the grid,
 * handles input, runs the timer, and saves progress for each level.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var N = window.NinefoldCore;
  var BANK = window.CB_NINEFOLD_PUZZLES;
  var el = CB.ui.el;
  var LEVEL_NAMES = { easy: "Easy", medium: "Medium", hard: "Hard" };

  CB.shell.init({ page: "game", gameId: "ninefold" });

  var gridEl = document.querySelector("[data-grid]");
  var levelsEl = document.querySelector("[data-levels]");
  var statusEl = document.querySelector("[data-status]");
  var padEl = document.querySelector("[data-pad]");
  var noteEl = document.querySelector("[data-note]");
  var undoBtn = document.querySelector('[data-action="undo"]');
  var eraseBtn = document.querySelector('[data-action="erase"]');
  var notesBtn = document.querySelector('[data-action="notes"]');

  // ---------- State ----------

  var level = CB.store.get("ninefold:level", "easy");
  if (N.LEVELS.indexOf(level) === -1) level = "easy";

  var puzzle = "";      // 81 digits, "0" for blanks
  var solution = "";
  var entries = [];     // 81 digits, 0 = empty (clues included)
  var notes = [];       // 81 bit masks (bits 1-9)
  var mistakes = 0;
  var hints = [];       // cells filled by hints
  var seconds = 0;
  var gaveUp = false;
  var selected = -1;
  var notesMode = false;
  var history = [];     // undo records: [{ i, entry, note }, ...]
  var dirtyTicks = 0;

  var frame = CB.game.setup({
    id: "ninefold",
    helpBuild: buildHelp,
    distTitle: "Solve times in wins",
    distLabels: ["<5m", "5–10m", "10–20m", "20–40m", "40m+"],
    tools: [
      { id: "new", label: "New puzzle", icon: "refresh", onClick: newPractice, title: "Start a new practice puzzle" },
      { id: "hint", label: "Hint", icon: "hint", onClick: useHint, title: "Fill in one cell" },
      { id: "end", label: "Give up", icon: "flag", quiet: true, onClick: giveUp, title: "Give up and see the solution" }
    ],
    // Save the timer before the mode changes, while it still points here.
    canSwitch: function () { saveProgress(); return true; },
    onMode: function () { loadPuzzle(); },
    onNewDay: function () { loadPuzzle(); },
    onPractice: newPractice
  });

  function fillButton(btn, iconName, label) {
    btn.innerHTML = CB.ui.icon(iconName);
    btn.appendChild(el("span", { text: label }));
  }
  fillButton(undoBtn, "undo", "Undo");
  fillButton(eraseBtn, "eraser", "Erase");
  fillButton(notesBtn, "pencil", "Notes");

  function solvedNow() {
    return !!solution && N.isComplete(entries, solution);
  }

  function lost() {
    return !solvedNow() && (gaveUp || mistakes >= N.MAX_MISTAKES);
  }

  function locked() {
    return solvedNow() || lost();
  }

  function isClue(i) {
    return puzzle[i] !== "0";
  }

  function isFixed(i) {
    return isClue(i) || hints.indexOf(i) !== -1;
  }

  function answer(i) {
    return solution.charCodeAt(i) - 48;
  }

  function isWrong(i) {
    return !!entries[i] && entries[i] !== answer(i);
  }

  // ---------- Level picker ----------

  var levelButtons = {};
  N.LEVELS.forEach(function (lv) {
    var b = el("button", { type: "button", "data-level": lv, text: LEVEL_NAMES[lv], "aria-pressed": "false" });
    b.addEventListener("click", function () { setLevel(lv); });
    levelButtons[lv] = b;
    levelsEl.appendChild(b);
  });

  function syncLevelButtons() {
    var daily = frame.mode === "daily" ? readDaily() : null;
    N.LEVELS.forEach(function (lv) {
      var b = levelButtons[lv];
      b.setAttribute("aria-pressed", String(lv === level));
      var done = daily && levelDone(daily.levels[lv], lv);
      b.classList.toggle("nf-level--done", !!done);
      b.setAttribute("aria-label", LEVEL_NAMES[lv] + (done ? ", finished today" : ""));
    });
  }

  function setLevel(lv) {
    if (lv === level) return;
    saveProgress();
    level = lv;
    CB.store.set("ninefold:level", lv);
    loadPuzzle();
    gridEl.focus({ preventScroll: true });
  }

  // ---------- Grid ----------

  var cells = [];
  var noteSpans = [];
  var cellNames = [];   // screen reader text for each cell

  (function buildGrid() {
    for (var r = 0; r < 9; r++) {
      var row = el("div", { className: "nf-row", role: "row" });
      for (var c = 0; c < 9; c++) {
        var i = r * 9 + c;
        var cls = "nf-cell";
        if (c === 2 || c === 5) cls += " nf-cell--edge-r";
        if (r === 2 || r === 5) cls += " nf-cell--edge-b";
        var value = el("span", { className: "nf-cell__value", "aria-hidden": "true" });
        var noteBox = el("span", { className: "nf-cell__notes", "aria-hidden": "true" });
        var spans = [];
        for (var d = 1; d <= 9; d++) {
          var s = el("span", { className: "nf-cell__note", text: String(d) });
          spans.push(s);
          noteBox.appendChild(s);
        }
        var name = el("span", { className: "visually-hidden" });
        var cell = el("div", { className: cls, role: "gridcell", tabindex: "-1", dataset: { i: String(i) } }, [value, name, noteBox]);
        cells.push(cell);
        cellNames.push(name);
        noteSpans.push(spans);
        row.appendChild(cell);
      }
      gridEl.appendChild(row);
    }
  })();

  gridEl.addEventListener("mousedown", function (event) {
    // Keep focus handling in our hands so a click doesn't scroll on phones.
    if (event.target.closest(".nf-cell")) event.preventDefault();
  });

  gridEl.addEventListener("click", function (event) {
    var cell = event.target.closest(".nf-cell");
    if (!cell) return;
    select(Number(cell.dataset.i), true);
  });

  function select(i, focus) {
    if (i < 0 || i > 80) return;
    selected = i;
    render();
    if (focus) cells[i].focus({ preventScroll: true });
  }

  function cellLabel(i, shown, revealed) {
    var r = Math.floor(i / 9) + 1;
    var c = (i % 9) + 1;
    var text = "Row " + r + ", column " + c + ", ";
    if (shown) {
      text += shown;
      if (isClue(i)) text += ", clue";
      else if (revealed) text += ", answer";
      else if (hints.indexOf(i) !== -1) text += ", from a hint";
      else if (isWrong(i)) text += ", wrong";
    } else if (notes[i]) {
      var list = [];
      for (var d = 1; d <= 9; d++) if (notes[i] & (1 << d)) list.push(d);
      text += "empty, notes " + list.join(" ");
    } else {
      text += "empty";
    }
    return text;
  }

  function renderGrid() {
    var over = lost();
    var selValue = selected >= 0 ? (over && !entries[selected] ? answer(selected) : entries[selected]) : 0;
    var selR = selected >= 0 ? N.ROW[selected] : -1;
    var selC = selected >= 0 ? N.COL[selected] : -1;
    var selB = selected >= 0 ? N.BOX[selected] : -1;
    for (var i = 0; i < 81; i++) {
      var cell = cells[i];
      var revealed = over && (!entries[i] || isWrong(i));
      var shown = revealed ? answer(i) : entries[i];
      var cls = "nf-cell";
      if (N.COL[i] === 2 || N.COL[i] === 5) cls += " nf-cell--edge-r";
      if (N.ROW[i] === 2 || N.ROW[i] === 5) cls += " nf-cell--edge-b";
      if (isClue(i)) cls += " nf-cell--clue";
      else if (revealed) cls += " nf-cell--revealed";
      else if (hints.indexOf(i) !== -1) cls += " nf-cell--hint";
      else if (isWrong(i)) cls += " nf-cell--wrong";
      else if (entries[i]) cls += " nf-cell--entry";
      if (i === selected) cls += " nf-cell--selected";
      else if (selected >= 0 && (N.ROW[i] === selR || N.COL[i] === selC || N.BOX[i] === selB)) cls += " nf-cell--peer";
      if (selValue && shown === selValue && i !== selected) cls += " nf-cell--same";
      if (cell.className !== cls) cell.className = cls;
      cell.firstChild.textContent = shown ? String(shown) : "";
      var showNotes = !shown && notes[i];
      cell.lastChild.hidden = !showNotes;
      for (var d = 1; d <= 9; d++) {
        var on = !!(showNotes && notes[i] & (1 << d));
        var span = noteSpans[i][d - 1];
        span.classList.toggle("nf-cell__note--on", on);
        span.classList.toggle("nf-cell__note--match", on && d === selValue);
      }
      cell.setAttribute("tabindex", i === (selected >= 0 ? selected : 0) ? "0" : "-1");
      cell.setAttribute("aria-selected", String(i === selected));
      var label = cellLabel(i, shown, revealed);
      if (cellNames[i].textContent !== label) cellNames[i].textContent = label;
      cell.setAttribute("aria-readonly", String(isFixed(i) || locked()));
    }
    gridEl.classList.toggle("nf-grid--locked", locked());
  }

  // ---------- Number pad ----------

  var padButtons = [];
  for (var d0 = 1; d0 <= 9; d0++) {
    (function (d) {
      var b = el("button", { type: "button", className: "nf-key", dataset: { digit: String(d) } }, [
        el("span", { className: "nf-key__digit", text: String(d) }),
        el("span", { className: "visually-hidden" }),
        el("span", { className: "nf-key__left", "aria-hidden": "true" })
      ]);
      b.addEventListener("mousedown", function (event) { event.preventDefault(); });
      b.addEventListener("click", function () { input(d, false); });
      padButtons.push(b);
      padEl.appendChild(b);
    })(d0);
  }

  function renderPad() {
    var finished = N.finishedDigits(entries, solution);
    var counts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (var i = 0; i < 81; i++) if (entries[i] && !isWrong(i)) counts[entries[i]]++;
    padButtons.forEach(function (b, k) {
      var d = k + 1;
      var left = 9 - counts[d];
      b.lastChild.textContent = finished[d] ? "" : String(left);
      b.disabled = locked() || (finished[d] && !notesMode);
      b.classList.toggle("nf-key--notes", notesMode);
      b.children[1].textContent = finished[d] ? ", all placed" : ", " + left + " left";
    });
  }

  // ---------- Status, tools ----------

  function renderStatus() {
    statusEl.innerHTML = "";
    var timer = el("span", { className: "timer nf-timer" }, [
      el("span", { html: CB.ui.icon("clock"), "aria-hidden": "true" }),
      el("span", { className: "visually-hidden", text: "Time " }),
      el("span", { "data-clock": "", text: CB.time.formatClock(seconds) })
    ]);
    var pips = el("span", { className: "nf-mistakes__pips", "aria-hidden": "true" });
    for (var k = 0; k < N.MAX_MISTAKES; k++) {
      pips.appendChild(el("span", { className: "nf-pip" + (k < mistakes ? " nf-pip--used" : "") }));
    }
    var mist = el("span", { className: "nf-mistakes" }, [
      el("span", { className: "nf-mistakes__label", text: "Mistakes" }),
      el("span", { className: "visually-hidden", text: ": " + mistakes + " of " + N.MAX_MISTAKES }),
      pips
    ]);
    statusEl.appendChild(timer);
    statusEl.appendChild(mist);
  }

  function updateClock() {
    var node = statusEl.querySelector("[data-clock]");
    if (!node) return;
    var text = CB.time.formatClock(seconds);
    node.textContent = text;
  }

  function renderNote() {
    var text = "";
    if (solvedNow()) text = "Solved in " + CB.time.formatClock(seconds) + ".";
    else if (gaveUp) text = "The solution is filled in.";
    else if (lost()) text = "Out of mistakes. The solution is filled in.";
    else if (notesMode) text = "Notes on: digits pencil in possible answers.";
    noteEl.textContent = text;
  }

  function updateControls() {
    var off = locked();
    undoBtn.disabled = off || !history.length;
    eraseBtn.disabled = off || selected < 0 || isFixed(selected) || (!entries[selected] && !notes[selected]);
    notesBtn.disabled = off;
    notesBtn.setAttribute("aria-pressed", String(notesMode && !off));
    var hard = frame.hardMode();
    var left = N.MAX_HINTS - hints.length;
    var hintBtn = frame.toolButtons.hint;
    hintBtn.disabled = hard || off || left <= 0;
    hintBtn.title = hard ? "Hints are off in hard mode" : left > 0 ? "Fill in one cell (" + left + " left)" : "No hints left";
    frame.toolButtons.end.disabled = off;
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  function render() {
    renderGrid();
    renderPad();
    renderStatus();
    renderNote();
    updateControls();
    syncLevelButtons();
    renderProgress();
  }

  function renderProgress() {
    if (!solution) return;
    var right = 0;
    for (var i = 0; i < 81; i++) if (isFixed(i) || (entries[i] && !isWrong(i))) right++;
    frame.setProgress(right, 81);
    frame.syncPause(!locked());
  }

  frame.enablePause({
    onPause: function () { saveProgress(); },
    onResume: function () { gridEl.focus({ preventScroll: true }); }
  });

  // ---------- Moves ----------

  function remember(list) {
    history.push(list.map(function (i) { return { i: i, entry: entries[i], note: notes[i] }; }));
    if (history.length > 300) history.shift();
  }

  function input(d, asNote) {
    if (locked()) return;
    if (selected < 0) {
      CB.ui.toast("Pick a cell first", 1200);
      return;
    }
    var i = selected;
    if (isFixed(i)) {
      CB.fx.shake(cells[i]);
      CB.ui.toast(isClue(i) ? "That's a clue, so it can't change" : "That cell came from a hint", 1400);
      return;
    }
    if (asNote || notesMode) toggleNote(i, d);
    else place(i, d);
  }

  function toggleNote(i, d) {
    if (entries[i]) {
      CB.ui.toast("Erase the digit first to add notes", 1400);
      return;
    }
    remember([i]);
    notes[i] ^= 1 << d;
    CB.sound.play("tap");
    afterMove();
  }

  function place(i, d) {
    if (entries[i] === d) return;
    var correct = d === answer(i);
    var touched = [i];
    if (correct) {
      N.PEERS[i].forEach(function (p) { if (notes[p] & (1 << d)) touched.push(p); });
    }
    remember(touched);
    entries[i] = d;
    notes[i] = 0;
    if (correct) {
      touched.forEach(function (p) { if (p !== i) notes[p] &= ~(1 << d); });
      CB.sound.play("tap");
    } else {
      mistakes += 1;
      CB.sound.play("bad");
      CB.fx.shake(cells[i]);
      var left = N.MAX_MISTAKES - mistakes;
      if (left > 0) CB.ui.toast(d + " doesn't go there. " + (left === 1 ? "1 mistake left" : left + " mistakes left"), 1600);
    }
    afterMove();
    if (correct) celebrateUnits(i);
  }

  function erase() {
    if (locked() || selected < 0 || isFixed(selected)) return;
    var i = selected;
    if (!entries[i] && !notes[i]) return;
    remember([i]);
    if (entries[i]) entries[i] = 0;
    else notes[i] = 0;
    CB.sound.play("tap");
    afterMove();
  }

  function undo() {
    if (locked()) return;
    var last = history.pop();
    if (!last) {
      CB.ui.toast("Nothing to undo", 1200);
      return;
    }
    last.forEach(function (rec) {
      if (isFixed(rec.i)) return;
      entries[rec.i] = rec.entry;
      notes[rec.i] = rec.note;
    });
    selected = last[0].i;
    CB.sound.play("tap");
    afterMove();
    cells[selected].focus({ preventScroll: true });
  }

  // A small pop on a row, column, or box the move just completed.
  function celebrateUnits(i) {
    if (solvedNow()) return;
    var groups = [
      [function (k) { return N.ROW[k] === N.ROW[i]; }],
      [function (k) { return N.COL[k] === N.COL[i]; }],
      [function (k) { return N.BOX[k] === N.BOX[i]; }]
    ];
    groups.forEach(function (g) {
      var members = [];
      for (var k = 0; k < 81; k++) if (g[0](k)) members.push(k);
      var full = members.every(function (k) { return entries[k] === answer(k); });
      if (full) members.forEach(function (k) { CB.fx.pop(cells[k], 1.06); });
    });
  }

  function afterMove() {
    saveProgress();
    updateHome();
    render();
    if (solvedNow()) {
      selected = -1;
      render();
      finish(false);
    } else if (lost()) {
      render();
      finish(false);
    }
  }

  undoBtn.addEventListener("click", undo);
  eraseBtn.addEventListener("click", erase);
  notesBtn.addEventListener("click", function () {
    notesMode = !notesMode;
    render();
  });
  [undoBtn, eraseBtn, notesBtn].forEach(function (b) {
    b.addEventListener("mousedown", function (event) { event.preventDefault(); });
  });

  // ---------- Hints and giving up ----------

  function useHint() {
    if (locked()) return;
    if (frame.hardMode()) {
      CB.ui.toast("Hints are off in hard mode");
      return;
    }
    if (hints.length >= N.MAX_HINTS) {
      CB.ui.toast("No hints left for this puzzle");
      return;
    }
    // Fill the selected cell if it still needs an answer; otherwise the
    // cell a person would most likely find next.
    var i = selected >= 0 && !isFixed(selected) && entries[selected] !== answer(selected) ? selected : N.hintCell(entries, solution);
    if (i < 0) return;
    var d = answer(i);
    var touched = [i];
    N.PEERS[i].forEach(function (p) { if (notes[p] & (1 << d)) touched.push(p); });
    touched.forEach(function (p) { if (p !== i) notes[p] &= ~(1 << d); });
    entries[i] = d;
    notes[i] = 0;
    hints.push(i);
    selected = i;
    CB.sound.play("select");
    afterMove();
    if (!locked()) {
      CB.fx.pop(cells[i], 1.12);
      cells[i].focus({ preventScroll: true });
    }
  }

  function giveUp() {
    if (locked()) return;
    CB.ui.confirm({
      title: "Give up on this puzzle?",
      text: "The solution will be filled in, and the puzzle will count as unsolved.",
      confirmLabel: "Give up"
    }).then(function (yes) {
      if (!yes || locked()) return;
      gaveUp = true;
      afterMove();
    });
  }

  // ---------- Timer ----------

  window.setInterval(function () {
    if (!solution || locked() || frame.paused || document.hidden || CB.ui.anyDialogOpen()) return;
    seconds = Math.min(seconds + 1, 359999);
    updateClock();
    dirtyTicks += 1;
    if (dirtyTicks >= 5) saveProgress();
  }, 1000);

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) saveProgress();
  });
  window.addEventListener("pagehide", saveProgress);

  // ---------- Results ----------

  function bucketFor(s) {
    var m = s / 60;
    return m < 5 ? 0 : m < 10 ? 1 : m < 20 ? 2 : m < 40 ? 3 : 4;
  }

  function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
  }

  function nextOpenLevel() {
    if (frame.mode !== "daily") return null;
    var daily = readDaily();
    var start = N.LEVELS.indexOf(level);
    for (var k = 1; k < N.LEVELS.length; k++) {
      var lv = N.LEVELS[(start + k) % N.LEVELS.length];
      if (!levelDone(daily.levels[lv], lv)) return lv;
    }
    return null;
  }

  function finish(silent) {
    var won = solvedNow();
    var name = LEVEL_NAMES[level];
    var extras = [];
    if (hints.length) extras.push(plural(hints.length, "hint"));
    if (frame.hardMode()) extras.push("hard mode");
    var time = CB.time.formatClock(seconds);
    var share = [
      frame.shareTitle(name) + (extras.length ? " (" + extras.join(", ") + ")" : ""),
      won ? "Solved in " + time : "Not solved",
      "Mistakes: " + mistakes + " of " + N.MAX_MISTAKES,
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    var title = won
      ? (!mistakes && !hints.length ? "Flawless " + name + "!" : name + " solved!")
      : gaveUp ? "Puzzle ended" : "Out of mistakes";
    var text = won
      ? "Finished in " + time + " with " + plural(mistakes, "mistake") + (hints.length ? " and " + plural(hints.length, "hint") : "") + "."
      : "The solution is filled in on the board.";
    var next = nextOpenLevel();
    var reveal = null;
    if (next) {
      var go = el("button", { type: "button", className: "btn nf-next", text: "Play " + LEVEL_NAMES[next] + " next" });
      go.addEventListener("click", function () {
        frame.statsDialog.close();
        setLevel(next);
      });
      reveal = el("div", { className: "nf-next-row" }, [go]);
    }
    frame.finish({
      won: won,
      bucket: won ? bucketFor(seconds) : undefined,
      title: title,
      text: text,
      share: share,
      reveal: reveal,
      slot: level,
      detail: false,
      seconds: won ? seconds : undefined,
      silent: silent,
      delay: won ? 1000 : 700
    });
    updateHome();
    syncLevelButtons();
  }

  // ---------- Saving and loading ----------

  function progressData() {
    return {
      puzzle: puzzle,
      entries: entries.slice(),
      notes: notes.slice(),
      mistakes: mistakes,
      hints: hints.slice(),
      seconds: seconds,
      gaveUp: gaveUp
    };
  }

  function emptyDaily() {
    return { day: frame.today, levels: {} };
  }

  function readDaily() {
    var saved = CB.store.get("ninefold:daily", null);
    if (!saved || typeof saved !== "object" || saved.day !== frame.today || !saved.levels || typeof saved.levels !== "object") {
      return emptyDaily();
    }
    return saved;
  }

  var solveCache = {};
  function solutionOf(grid) {
    if (!solveCache[grid]) solveCache[grid] = N.solve(grid);
    return solveCache[grid];
  }

  function dailyPuzzle(lv) {
    var list = BANK[lv];
    return list[frame.today % list.length];
  }

  // Finished (solved or lost) state of a saved level, checked against its grid.
  function levelDone(raw, lv) {
    if (!raw || typeof raw !== "object" || raw.puzzle !== dailyPuzzle(lv)) return false;
    var p = N.cleanProgress(raw, raw.puzzle);
    return N.isComplete(p.entries, solutionOf(raw.puzzle)) || raw.gaveUp === true || p.mistakes >= N.MAX_MISTAKES;
  }

  function levelStarted(raw, lv) {
    if (!raw || typeof raw !== "object" || raw.puzzle !== dailyPuzzle(lv)) return false;
    var p = N.cleanProgress(raw, raw.puzzle);
    var start = N.toCells(raw.puzzle);
    return p.mistakes > 0 || p.hints.length > 0 || p.entries.some(function (v, i) { return v !== start[i]; }) || p.notes.some(Boolean);
  }

  function readPractice() {
    var saved = CB.store.get("ninefold:practice", null);
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  }

  function saveProgress() {
    if (!solution) return;
    dirtyTicks = 0;
    if (frame.mode === "daily") {
      var daily = readDaily();
      daily.levels[level] = progressData();
      CB.store.set("ninefold:daily", daily);
    } else {
      var practice = readPractice();
      practice[level] = progressData();
      CB.store.set("ninefold:practice", practice);
    }
  }

  // The home page shows one status for all three daily levels.
  function updateHome() {
    if (frame.mode !== "daily") return;
    var daily = readDaily();
    var solved = 0, done = 0, started = false;
    N.LEVELS.forEach(function (lv) {
      var raw = daily.levels[lv];
      if (levelDone(raw, lv)) {
        done += 1;
        var p = N.cleanProgress(raw, raw.puzzle);
        if (N.isComplete(p.entries, solutionOf(raw.puzzle))) solved += 1;
      } else if (levelStarted(raw, lv)) {
        started = true;
      }
    });
    var status = done ? (solved ? "won" : "lost") : started ? "playing" : null;
    if (status) CB.daily.save("ninefold", frame.today, status, done ? solved + " of 3 solved" : "In progress");
  }

  function validPractice(raw) {
    return !!(raw && typeof raw === "object" && N.isGrid(raw.puzzle) && N.countSolutions(raw.puzzle, 2) === 1);
  }

  function makePractice(lv) {
    var made = N.generate(lv, Math.random);
    if (made) return made.puzzle;
    return BANK[lv][CB.rng.randInt(BANK[lv].length)];
  }

  function loadPuzzle() {
    var raw = null;
    if (frame.mode === "daily") {
      puzzle = dailyPuzzle(level);
      var saved = readDaily().levels[level];
      if (saved && saved.puzzle === puzzle) raw = saved;
      frame.setLabel(frame.dailyLabel());
    } else {
      var practice = readPractice()[level];
      if (validPractice(practice)) {
        puzzle = practice.puzzle;
        raw = practice;
      } else {
        puzzle = makePractice(level);
      }
      frame.setLabel("Practice puzzle");
    }
    solution = solutionOf(puzzle);
    var p = N.cleanProgress(raw, puzzle);
    entries = p.entries;
    notes = p.notes;
    mistakes = p.mistakes;
    hints = p.hints;
    seconds = p.seconds;
    gaveUp = !!(raw && raw.gaveUp === true);
    // Hinted cells always hold their answer.
    hints.forEach(function (i) { entries[i] = answer(i); notes[i] = 0; });
    history = [];
    notesMode = false;
    selected = locked() ? -1 : firstOpenCell();
    frame.clearFinished();
    saveProgress();
    render();
    if (locked()) finish(true);
  }

  function firstOpenCell() {
    for (var i = 0; i < 81; i++) if (!isFixed(i) && entries[i] !== answer(i)) return i;
    return 0;
  }

  function newPractice() {
    var practice = readPractice();
    practice[level] = { puzzle: makePractice(level) };
    CB.store.set("ninefold:practice", practice);
    if (frame.mode !== "practice") frame.setMode("practice");
    else loadPuzzle();
    gridEl.focus({ preventScroll: true });
  }

  // ---------- Keyboard ----------

  var MOVES = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };

  function move(key) {
    var from = selected >= 0 ? selected : 0;
    var r = N.ROW[from], c = N.COL[from];
    if (key === "ArrowUp") r = (r + 8) % 9;
    else if (key === "ArrowDown") r = (r + 1) % 9;
    else if (key === "ArrowLeft") c = (c + 8) % 9;
    else c = (c + 1) % 9;
    select(r * 9 + c, true);
  }

  // Digits come from event.code so Shift + digit works on every layout.
  function digitFrom(event) {
    var m = /^(?:Digit|Numpad)([0-9])$/.exec(event.code || "");
    if (m) return Number(m[1]);
    return /^[0-9]$/.test(event.key) ? Number(event.key) : -1;
  }

  document.addEventListener("keydown", function (event) {
    if (frame.paused || CB.ui.shouldIgnoreKey(event)) return;
    var onControl = CB.ui.onControl(event);
    if (MOVES[event.key]) {
      if (onControl) return;
      event.preventDefault();
      move(event.key);
      return;
    }
    var d = digitFrom(event);
    if (d >= 1) {
      event.preventDefault();
      input(d, event.shiftKey);
      return;
    }
    if (d === 0 || event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      erase();
      return;
    }
    var k = event.key.toLowerCase();
    if (k === "n" && !locked()) {
      event.preventDefault();
      notesMode = !notesMode;
      render();
      CB.ui.announce(notesMode ? "Notes on" : "Notes off");
    } else if (k === "u") {
      event.preventDefault();
      undo();
    }
  });

  document.addEventListener("cb:settings", updateControls);
  CB.ui.setFocusFallback(gridEl);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Fill the grid so every row, column, and 3×3 box holds the digits 1 to 9 once each." }));
    var list = el("ul", { className: "nf-help-list" });
    [
      "Pick a cell, then type a digit or tap one below the grid.",
      "Notes (N, or Shift + digit) pencil in digits you're considering.",
      "A wrong digit is a mistake. Three mistakes end the puzzle.",
      "Arrow keys move, Backspace erases, U undoes."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "There's a new Easy, Medium, and Hard puzzle every day." }));
  }

  // ---------- Start ----------

  loadPuzzle();
  if (!frame.firstVisit() && locked()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen()) gridEl.focus({ preventScroll: true });
})();
