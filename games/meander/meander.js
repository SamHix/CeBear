/*
 * Meander: trace theme words through a board of letters.
 * Rules and the board builder live in meander-core.js; this file draws the
 * board and the traced lines, handles drag, click, touch, and keyboard
 * input, and saves progress.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var M = window.MeanderCore;
  var BANK = window.CB_MEANDER_PUZZLES;
  var DICT = new Set(window.CB_DICT_COMMON.concat(window.CB_DICT_EXTRA));
  var el = CB.ui.el;
  var SVG = "http://www.w3.org/2000/svg";

  CB.shell.init({ page: "game", gameId: "meander" });

  var boardEl = document.querySelector("[data-board]");
  var clueEl = document.querySelector("[data-clue]");
  var progressEl = document.querySelector("[data-progress]");
  var entryEl = document.querySelector("[data-entry]");
  var meterEl = document.querySelector("[data-meter]");
  var clearBtn = document.querySelector('[data-action="clear"]');
  var enterBtn = document.querySelector('[data-action="enter"]');

  // ---------- State ----------

  var theme = null;
  var words = [];       // span first, then theme words (lowercase)
  var board = null;     // { letters, paths }
  var found = [];       // indexes into words, in the order found
  var extras = [];      // other real words found
  var hinted = [];      // word indexes shown by hints
  var log = "";         // "s" span, "t" theme word, "h" hint, in order
  var gaveUp = false;
  var selection = [];   // cells being traced
  var focusIndex = 0;
  var practiceInfo = null; // { index, seed } in practice mode

  var frame = CB.game.setup({
    id: "meander",
    helpBuild: buildHelp,
    distTitle: "Hints used in wins",
    distLabels: ["0", "1", "2", "3", "4+"],
    tools: [
      { id: "new", label: "New puzzle", icon: "refresh", onClick: newPractice, title: "Start a new practice puzzle" },
      { id: "hint", label: "Hint", icon: "hint", onClick: useHint, title: "Show where a theme word is" },
      { id: "end", label: "Give up", icon: "flag", quiet: true, onClick: giveUp, title: "Give up and see every word" }
    ],
    onMode: function () { loadPuzzle(); },
    onNewDay: function () { loadPuzzle(); },
    onPractice: newPractice
  });

  function fillButton(btn, iconName, label) {
    btn.innerHTML = CB.ui.icon(iconName);
    btn.appendChild(el("span", { text: label }));
  }
  fillButton(clearBtn, "close", "Clear");
  fillButton(enterBtn, "enter", "Enter");

  function won() {
    return words.length > 0 && found.length === words.length;
  }

  function locked() {
    return won() || gaveUp;
  }

  // Which word owns each cell, for found (or revealed) words.
  function ownerMap() {
    var owner = [];
    for (var i = 0; i < M.CELLS; i++) owner.push(-1);
    board.paths.forEach(function (path, w) {
      if (found.indexOf(w) !== -1 || gaveUp) path.forEach(function (c) { owner[c] = w; });
    });
    return owner;
  }

  function available(c) {
    return ownerMap()[c] === -1;
  }

  function hintsReady() {
    return Math.max(0, M.hintsEarned(extras.length) - hinted.length);
  }

  // ---------- Board ----------

  var cellBtns = [];
  var lineSvg, foundLines, selLine;

  function center(c) {
    return [(c % M.COLS) * 10 + 5, Math.floor(c / M.COLS) * 10 + 5];
  }

  function points(path) {
    return path.map(function (c) { return center(c).join(","); }).join(" ");
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }

  function buildBoard() {
    boardEl.innerHTML = "";
    cellBtns = [];
    lineSvg = svgEl("svg", { viewBox: "0 0 " + M.COLS * 10 + " " + M.ROWS * 10, class: "md-lines", "aria-hidden": "true", focusable: "false" });
    foundLines = svgEl("g", {});
    selLine = svgEl("polyline", { class: "md-line md-line--sel", points: "" });
    lineSvg.appendChild(foundLines);
    lineSvg.appendChild(selLine);
    boardEl.appendChild(lineSvg);
    for (var i = 0; i < M.CELLS; i++) {
      var b = el("button", {
        type: "button",
        className: "md-cell",
        tabindex: "-1",
        dataset: { i: String(i) }
      }, [el("span", { className: "md-cell__letter", text: board.letters[i].toUpperCase(), "aria-hidden": "true" })]);
      cellBtns.push(b);
      boardEl.appendChild(b);
    }
  }

  function renderBoard() {
    var owner = ownerMap();
    var hintCells = {};
    hinted.forEach(function (w) {
      if (found.indexOf(w) === -1) board.paths[w].forEach(function (c) { hintCells[c] = true; });
    });
    foundLines.innerHTML = "";
    board.paths.forEach(function (path, w) {
      if (owner[path[0]] !== w) return;
      var kind = w === 0 ? "span" : "theme";
      if (gaveUp && found.indexOf(w) === -1) kind += " md-line--revealed";
      foundLines.appendChild(svgEl("polyline", { class: "md-line md-line--" + kind, points: points(path) }));
    });
    selLine.setAttribute("points", selection.length > 1 ? points(selection) : "");
    var off = locked();
    cellBtns.forEach(function (b, i) {
      var w = owner[i];
      var inSel = selection.indexOf(i);
      var cls = "md-cell";
      var state = "";
      if (w === 0) { cls += " md-cell--span"; state = ", span word " + words[0].toUpperCase(); }
      else if (w > 0) { cls += " md-cell--theme"; state = ", theme word " + words[w].toUpperCase(); }
      if (w !== -1 && gaveUp && found.indexOf(w) === -1) cls += " md-cell--revealed";
      if (inSel !== -1) cls += " md-cell--sel";
      if (inSel === selection.length - 1 && inSel !== -1) cls += " md-cell--last";
      if (hintCells[i]) { cls += " md-cell--hint"; state += ", hint"; }
      if (b.className !== cls) b.className = cls;
      var r = Math.floor(i / M.COLS) + 1, c = (i % M.COLS) + 1;
      b.setAttribute("aria-label", board.letters[i].toUpperCase() + ", row " + r + ", column " + c + state + (inSel !== -1 ? ", selected " + (inSel + 1) : ""));
      b.setAttribute("aria-disabled", String(off || w !== -1));
      b.setAttribute("tabindex", i === focusIndex ? "0" : "-1");
    });
  }

  function renderSide() {
    clueEl.textContent = theme.clue;
    var n = found.length;
    progressEl.innerHTML = "";
    progressEl.appendChild(el("strong", { text: n + " of " + words.length }));
    progressEl.appendChild(document.createTextNode(" theme words found"));

    entryEl.innerHTML = "";
    if (selection.length) {
      entryEl.textContent = M.wordAt(board.letters, selection).toUpperCase();
    } else {
      var text = won() ? "Every word found" : gaveUp ? "Puzzle ended" : "Drag, tap, or type letters";
      entryEl.appendChild(el("span", { className: "md-entry__placeholder", text: text }));
    }

    meterEl.innerHTML = "";
    var hard = frame.hardMode();
    var ready = hintsReady();
    var toward = extras.length % M.WORDS_PER_HINT;
    var pips = el("span", { className: "md-meter__pips", "aria-hidden": "true" });
    for (var k = 0; k < M.WORDS_PER_HINT; k++) {
      pips.appendChild(el("span", { className: "md-pip" + (k < toward || ready ? " md-pip--on" : "") }));
    }
    var note, brief;
    if (hard) { note = "Hints are off in hard mode"; brief = "Hints off"; }
    else if (ready) { note = ready === 1 ? "A hint is ready" : ready + " hints are ready"; brief = "Hint ready"; }
    else {
      note = toward + " of " + M.WORDS_PER_HINT + " other words toward a hint";
      brief = toward + " of " + M.WORDS_PER_HINT + " to a hint";
    }
    meterEl.appendChild(pips);
    // The short version shows on small phones; screen readers get the full one.
    meterEl.appendChild(el("span", { className: "md-meter__text", text: note }));
    meterEl.appendChild(el("span", { className: "md-meter__brief", text: brief, "aria-hidden": "true" }));
  }

  function updateControls() {
    var off = locked();
    clearBtn.disabled = off || !selection.length;
    enterBtn.disabled = off || selection.length < 2;
    var hard = frame.hardMode();
    var ready = hintsReady();
    var hintBtn = frame.toolButtons.hint;
    hintBtn.disabled = hard || off || !ready || M.nextHint(words, found, hinted) === -1;
    hintBtn.title = hard ? "Hints are off in hard mode" : ready ? "Show where a theme word is (" + ready + " ready)" : "Find " + (M.WORDS_PER_HINT - extras.length % M.WORDS_PER_HINT) + " more non-theme words to earn a hint";
    frame.toolButtons.end.disabled = off;
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  function render() {
    renderBoard();
    renderSide();
    updateControls();
    frame.setProgress(found.length, words.length);
  }

  // ---------- Selecting letters ----------

  // Adds a cell, steps back, or starts over, depending on where it is.
  // Returns true if the selection changed.
  function touch(c) {
    if (locked() || !available(c)) return false;
    var at = selection.indexOf(c);
    if (at !== -1) {
      if (at === selection.length - 1) return false;
      selection = selection.slice(0, at + 1);
    } else if (selection.length && M.adjacent(selection[selection.length - 1], c)) {
      selection.push(c);
    } else {
      selection = [c];
    }
    CB.sound.play("tap");
    return true;
  }

  function clearSelection() {
    if (!selection.length) return;
    selection = [];
    render();
  }

  function submit() {
    if (locked() || !selection.length) return;
    if (selection.length < 2) {
      clearSelection();
      return;
    }
    var cells = selection.slice();
    var res = M.judge(board, words, cells, DICT);
    selection = [];
    if (res.kind === "theme") {
      found.push(res.index);
      log += res.index === 0 ? "s" : "t";
      CB.sound.play("good");
      CB.ui.toast(res.index === 0 ? "Span found! " + words[0].toUpperCase() + " crosses the board" : "Theme word!", 1500);
      afterChange();
      cells.forEach(function (c) { CB.fx.pop(cellBtns[c], 1.1); });
      return;
    }
    var message;
    if (res.kind === "elsewhere") message = "That fits the theme, but it's hiding in other letters";
    else if (res.kind === "short") message = "Words need at least " + M.MIN_LEN + " letters";
    else if (res.kind === "unknown") message = "Not in our word list";
    else if (extras.indexOf(res.word) !== -1) message = "Already found";
    if (message) {
      CB.ui.toast(message, 1600);
      CB.sound.play("bad");
      CB.fx.shake(entryEl);
      render();
      return;
    }
    extras.push(res.word);
    var nowReady = extras.length % M.WORDS_PER_HINT === 0 && !frame.hardMode();
    CB.ui.toast(nowReady ? "Not a theme word, but you earned a hint!" : "Not a theme word, but it counts toward a hint", 1700);
    CB.sound.play("select");
    afterChange();
  }

  function afterChange() {
    saveProgress();
    render();
    if (won()) {
      finish(false);
    } else if (frame.mode === "daily") {
      frame.markPlaying(found.length + " of " + words.length + " words");
    }
  }

  clearBtn.addEventListener("click", clearSelection);
  enterBtn.addEventListener("click", submit);
  [clearBtn, enterBtn].forEach(function (b) {
    b.addEventListener("mousedown", function (event) { event.preventDefault(); });
  });

  // ---------- Pointer: drag across letters, or tap them one by one ----------

  var drag = null; // { start, moved, wasLast }

  // The cell under a point, only when the point is near the cell's middle,
  // so diagonal drags don't catch the neighbors they pass.
  function cellAt(x, y, loose) {
    var node = document.elementFromPoint(x, y);
    var b = node && node.closest ? node.closest(".md-cell") : null;
    if (!b || !boardEl.contains(b)) return -1;
    if (!loose) {
      var r = b.getBoundingClientRect();
      var dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
      if (Math.sqrt(dx * dx + dy * dy) > r.width * 0.42) return -1;
    }
    return Number(b.dataset.i);
  }

  boardEl.addEventListener("pointerdown", function (event) {
    if (event.button !== 0 || locked()) return;
    var c = cellAt(event.clientX, event.clientY, true);
    if (c < 0 || !available(c)) return;
    event.preventDefault();
    var wasLast = selection.length > 1 && selection[selection.length - 1] === c;
    drag = { start: c, moved: false, wasLast: wasLast, pointer: event.pointerId };
    if (!wasLast) touch(c);
    focusIndex = c;
    try { boardEl.setPointerCapture(event.pointerId); } catch (e) { /* not supported */ }
    render();
  });

  boardEl.addEventListener("pointermove", function (event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    var c = cellAt(event.clientX, event.clientY, false);
    if (c < 0 || c === selection[selection.length - 1] || !available(c)) return;
    var at = selection.indexOf(c);
    if (at !== -1 && at === selection.length - 2) {
      // dragging back over the previous letter undoes the last one
      selection.pop();
      drag.moved = true;
      render();
    } else if (at === -1 && selection.length && M.adjacent(selection[selection.length - 1], c)) {
      selection.push(c);
      drag.moved = true;
      CB.sound.play("tap");
      render();
    }
  });

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    var d = drag;
    drag = null;
    if (event.type === "pointercancel") return;
    // A drag submits on release; tapping the last letter again submits too.
    if (d.moved || d.wasLast) submit();
  }
  boardEl.addEventListener("pointerup", endDrag);
  boardEl.addEventListener("pointercancel", endDrag);

  // Keyboard "clicks" on a cell (Enter or Space while it has focus) are
  // handled by the key handler below, so plain click events are ignored.
  boardEl.addEventListener("click", function (event) {
    if (event.detail === 0) event.preventDefault();
  });

  // ---------- Hints and giving up ----------

  function useHint() {
    if (locked()) return;
    if (frame.hardMode()) {
      CB.ui.toast("Hints are off in hard mode");
      return;
    }
    if (!hintsReady()) {
      CB.ui.toast("Find " + (M.WORDS_PER_HINT - extras.length % M.WORDS_PER_HINT) + " more non-theme words to earn a hint", 1800);
      return;
    }
    var w = M.nextHint(words, found, hinted);
    if (w < 0) return;
    hinted.push(w);
    log += "h";
    CB.sound.play("select");
    CB.ui.announce("The letters of a theme word are outlined");
    saveProgress();
    render();
  }

  function giveUp() {
    if (locked()) return;
    CB.ui.confirm({
      title: "Give up on this puzzle?",
      text: "Every word will be shown, and the puzzle will count as unsolved.",
      confirmLabel: "Give up"
    }).then(function (yes) {
      if (!yes || locked()) return;
      gaveUp = true;
      selection = [];
      saveProgress();
      render();
      finish(false);
    });
  }

  // ---------- Results ----------

  function finish(silent) {
    var win = won();
    var used = hinted.length;
    var extrasText = [];
    if (used) extrasText.push(used === 1 ? "1 hint" : used + " hints");
    if (frame.hardMode()) extrasText.push("hard mode");
    var marks = log.split("").map(function (ch) { return ch === "s" ? "🟡" : ch === "h" ? "💡" : "🔵"; });
    var rows = [];
    for (var i = 0; i < marks.length; i += 8) rows.push(marks.slice(i, i + 8).join(""));
    var share = [
      frame.shareTitle() + (extrasText.length ? " (" + extrasText.join(", ") + ")" : ""),
      "“" + theme.clue + "”",
      win ? rows.join("\n") : "Not solved (" + found.length + " of " + words.length + " words)",
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    frame.finish({
      won: win,
      bucket: win ? Math.min(used, 4) : undefined,
      title: win ? (used ? "Theme complete!" : "Perfect path!") : "Puzzle ended",
      text: win
        ? "You found all " + words.length + " words. The span was " + words[0].toUpperCase() + "."
        : "You found " + found.length + " of " + words.length + " words. The span was " + words[0].toUpperCase() + ".",
      share: share,
      detail: win ? (used ? "Solved with " + (used === 1 ? "1 hint" : used + " hints") : "Solved, no hints") : "Gave up",
      silent: silent,
      delay: win ? 1000 : 600
    });
  }

  // ---------- Saving and loading ----------

  function saveProgress() {
    var data = { span: words[0], found: found.slice(), extras: extras.slice(), hinted: hinted.slice(), log: log, gaveUp: gaveUp };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("meander:daily", data);
    } else {
      data.index = practiceInfo.index;
      data.seed = practiceInfo.seed;
      CB.store.set("meander:practice", data);
    }
  }

  // Builds the board for a theme from a seed; tries a few nearby seeds if
  // one doesn't work out (every bundled theme is tested to build).
  function buildFor(t, seed) {
    for (var k = 0; k < 6; k++) {
      var b = M.build(t, CB.rng.mulberry32((seed + k * 7919) >>> 0));
      if (b) return b;
    }
    return null;
  }

  // The order of finds, kept short and limited to known letters.
  function cleanLog(raw, progress) {
    var s = typeof raw === "string" ? raw.replace(/[^sth]/g, "").slice(0, 40) : "";
    var needed = progress.found.length + progress.hinted.length;
    if (s.length !== needed) {
      s = "";
      for (var i = 0; i < progress.found.length; i++) s += progress.found[i] === 0 ? "s" : "t";
      for (var j = 0; j < progress.hinted.length; j++) s += "h";
    }
    return s;
  }

  function usableThemes() {
    var list = [];
    BANK.forEach(function (t, i) { if (M.isTheme(t)) list.push(i); });
    return list;
  }

  function loadPuzzle() {
    var themes = usableThemes();
    var saved = null;
    var index, seed;
    if (frame.mode === "daily") {
      index = themes[frame.today % themes.length];
      seed = CB.rng.hash("meander-" + frame.today);
      var s = CB.store.get("meander:daily", null);
      if (s && typeof s === "object" && s.day === frame.today && s.span === String(BANK[index].span).toLowerCase()) saved = s;
      frame.setLabel(frame.dailyLabel());
      practiceInfo = null;
    } else {
      var p = CB.store.get("meander:practice", null);
      if (p && typeof p === "object" && themes.indexOf(p.index) !== -1 && typeof p.seed === "number" && p.seed === p.seed >>> 0 &&
        p.span === String(BANK[p.index].span).toLowerCase()) {
        index = p.index;
        seed = p.seed;
        saved = p;
      } else {
        var fresh = pickPractice(themes);
        index = fresh.index;
        seed = fresh.seed;
      }
      practiceInfo = { index: index, seed: seed };
      frame.setLabel("Practice puzzle");
    }
    theme = BANK[index];
    words = [theme.span.toLowerCase()].concat(theme.words.map(function (w) { return w.toLowerCase(); }));
    board = buildFor(theme, seed);
    var progress = M.cleanProgress(saved, words, board, DICT);
    found = progress.found;
    extras = progress.extras;
    hinted = progress.hinted;
    gaveUp = progress.gaveUp && found.length < words.length;
    log = cleanLog(saved && saved.log, progress);
    selection = [];
    focusIndex = 0;
    buildBoard();
    frame.clearFinished();
    saveProgress();
    render();
    if (locked()) finish(true);
  }

  // A random theme for practice, avoiding today's daily theme when possible.
  function pickPractice(themes) {
    var daily = themes[frame.today % themes.length];
    var choices = themes.length > 1 ? themes.filter(function (i) { return i !== daily; }) : themes;
    return { index: choices[CB.rng.randInt(choices.length)], seed: CB.rng.newSeed() };
  }

  function newPractice() {
    var fresh = pickPractice(usableThemes());
    CB.store.set("meander:practice", { index: fresh.index, seed: fresh.seed, span: String(BANK[fresh.index].span).toLowerCase(), found: [], extras: [], hinted: [], log: "", gaveUp: false });
    if (frame.mode !== "practice") frame.setMode("practice");
    else loadPuzzle();
    boardEl.focus({ preventScroll: true });
  }

  // ---------- Keyboard ----------

  function focusCell(c) {
    focusIndex = c;
    renderBoard();
    cellBtns[c].focus({ preventScroll: true });
  }

  function moveFocus(key) {
    var r = Math.floor(focusIndex / M.COLS), c = focusIndex % M.COLS;
    if (key === "ArrowUp") r = (r + M.ROWS - 1) % M.ROWS;
    else if (key === "ArrowDown") r = (r + 1) % M.ROWS;
    else if (key === "ArrowLeft") c = (c + M.COLS - 1) % M.COLS;
    else c = (c + 1) % M.COLS;
    focusCell(r * M.COLS + c);
  }

  // Typing a letter adds the matching letter next to the last one picked
  // (or anywhere, to start). When several could fit, focus moves through
  // them so Space can pick the one you mean.
  function typeLetter(ch) {
    if (locked()) return;
    var last = selection.length ? selection[selection.length - 1] : -1;
    var options = [];
    for (var i = 0; i < M.CELLS; i++) {
      if (board.letters[i] !== ch || !available(i) || selection.indexOf(i) !== -1) continue;
      if (last === -1 || M.adjacent(last, i)) options.push(i);
    }
    if (!options.length) {
      CB.fx.shake(entryEl);
      CB.ui.toast(last === -1 ? "No " + ch.toUpperCase() + " left on the board" : "No " + ch.toUpperCase() + " touches that letter", 1300);
      return;
    }
    if (options.length === 1) {
      touch(options[0]);
      focusIndex = options[0];
      render();
      cellBtns[options[0]].focus({ preventScroll: true });
      return;
    }
    var at = options.indexOf(focusIndex);
    var next = options[(at + 1) % options.length];
    focusCell(next);
    CB.ui.announce(options.length + " letters match. Press Space to pick this one, or type " + ch.toUpperCase() + " again to move on.");
  }

  boardEl.addEventListener("focusin", function (event) {
    var b = event.target.closest(".md-cell");
    if (!b) return;
    var i = Number(b.dataset.i);
    if (i === focusIndex) return;
    cellBtns[focusIndex].setAttribute("tabindex", "-1");
    b.setAttribute("tabindex", "0");
    focusIndex = i;
  });

  document.addEventListener("keydown", function (event) {
    if (CB.ui.shouldIgnoreKey(event)) return;
    var inBoard = boardEl.contains(event.target);
    var onControl = !inBoard && CB.ui.onControl(event);
    var key = event.key;
    if (/^Arrow(Up|Down|Left|Right)$/.test(key)) {
      if (onControl) return;
      event.preventDefault();
      moveFocus(key);
    } else if (key === " " || key === "Spacebar") {
      if (onControl) return;
      event.preventDefault();
      var cell = inBoard ? focusIndex : -1;
      if (cell < 0) return;
      if (selection.length > 1 && selection[selection.length - 1] === cell) submit();
      else if (touch(cell)) render();
    } else if (key === "Enter") {
      if (onControl) return;
      event.preventDefault();
      if (!event.repeat) submit();
    } else if (key === "Backspace") {
      event.preventDefault();
      if (selection.length) {
        selection.pop();
        render();
      }
    } else if (key === "Escape") {
      if (selection.length) {
        event.preventDefault();
        clearSelection();
      }
    } else if (/^[a-zA-Z]$/.test(key)) {
      event.preventDefault();
      typeLetter(key.toLowerCase());
    }
  });

  document.addEventListener("cb:settings", function () {
    renderSide();
    updateControls();
  });
  CB.ui.setFocusFallback(boardEl);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Find the theme words hidden in the board. Every letter belongs to exactly one word." }));
    var list = el("ul", { className: "md-help-list" });
    [
      "Drag across touching letters, in any direction, or tap them one at a time and tap the last letter again.",
      "On a keyboard, type letters and press Enter.",
      "One word, the span, reaches from one side of the board to the other.",
      "Every three other words you find earns a hint."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
  }

  // ---------- Start ----------

  loadPuzzle();
  if (!frame.firstVisit() && locked()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen()) boardEl.focus({ preventScroll: true });
})();
