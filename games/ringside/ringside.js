/*
 * Ringside: chain words around a ring of twelve letters.
 * Rules live in ringside-core.js; this file draws the board and the path,
 * handles input, and saves progress.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var R = window.RingsideCore;
  var BANK = window.CB_RINGSIDE_PUZZLES;
  var COMMON = window.CB_DICT_COMMON;
  var DICT = new Set(COMMON.concat(window.CB_DICT_EXTRA));
  var el = CB.ui.el;
  var SVG = "http://www.w3.org/2000/svg";
  var MAX_WORD = 15;
  var SIDE_NAMES = ["top", "right", "bottom", "left"];

  CB.shell.init({ page: "game", gameId: "ringside" });

  var boardEl = document.querySelector("[data-board]");
  var entryEl = document.querySelector("[data-entry]");
  var chainEl = document.querySelector("[data-chain]");
  var statusEl = document.querySelector("[data-status]");
  var hintLine = document.querySelector("[data-hint-line]");
  var deleteBtn = document.querySelector('[data-action="delete"]');
  var restartBtn = document.querySelector('[data-action="restart"]');
  var enterBtn = document.querySelector('[data-action="enter"]');

  // ---------- State ----------

  var puzzle = null;
  var words = [];       // accepted words, in order
  var current = "";     // the word being built; starts with the last word's last letter
  var hints = [];       // words suggested by hints
  var ended = false;    // the player gave up
  var hintList = [];    // common words that fit this board
  var dailyIndex = -1;

  var frame = CB.game.setup({
    id: "ringside",
    helpBuild: buildHelp,
    distTitle: "Words used in wins",
    distLabels: ["≤2", "3", "4", "5", "6+"],
    tools: [
      { id: "new", label: "New puzzle", icon: "refresh", onClick: newPractice, title: "Start a new practice puzzle" },
      { id: "hint", label: "Hint", icon: "hint", onClick: useHint, title: "Suggest a next word" },
      { id: "end", label: "Give up", icon: "flag", quiet: true, onClick: giveUp, title: "Give up and see a solution" }
    ],
    onMode: function () { loadPuzzle(); },
    onNewDay: function () { loadPuzzle(); },
    onPractice: newPractice
  });

  function fillButton(btn, iconName, label) {
    btn.innerHTML = CB.ui.icon(iconName);
    btn.appendChild(el("span", { text: label }));
  }
  fillButton(deleteBtn, "backspace", "Delete");
  fillButton(restartBtn, "undo", "Restart");
  fillButton(enterBtn, "enter", "Enter");

  function solved() {
    return R.isSolved(puzzle, words);
  }

  function locked() {
    return ended || solved();
  }

  // ---------- Board geometry (a 100 x 100 box) ----------

  // Where each letter's dot sits on the square, and where its button sits.
  function spot(sideIndex, k) {
    var along = 30 + k * 20;
    switch (sideIndex) {
      case 0: return { dot: [along, 22], label: [along, 8] };
      case 1: return { dot: [78, along], label: [92, along] };
      case 2: return { dot: [along, 78], label: [along, 92] };
      default: return { dot: [22, along], label: [8, along] };
    }
  }

  var spots = {};      // letter -> spot
  var letterBtns = {}; // letter -> button
  var svg, donePath, currentPath, dotEls = {};

  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }

  function buildBoard() {
    boardEl.innerHTML = "";
    spots = {};
    letterBtns = {};
    dotEls = {};
    svg = svgEl("svg", { viewBox: "0 0 100 100", class: "rs-lines", "aria-hidden": "true", focusable: "false" });
    svg.appendChild(svgEl("rect", { x: 22, y: 22, width: 56, height: 56, rx: 4, class: "rs-square" }));
    donePath = svgEl("polyline", { class: "rs-path rs-path--done", points: "" });
    currentPath = svgEl("polyline", { class: "rs-path rs-path--current", points: "" });
    svg.appendChild(donePath);
    svg.appendChild(currentPath);
    puzzle.sides.forEach(function (side, si) {
      side.split("").forEach(function (ch, k) {
        var s = spot(si, k);
        spots[ch] = s;
        var dot = svgEl("circle", { cx: s.dot[0], cy: s.dot[1], r: 2.6, class: "rs-dot" });
        dotEls[ch] = dot;
        svg.appendChild(dot);
      });
    });
    boardEl.appendChild(svg);
    puzzle.sides.forEach(function (side, si) {
      side.split("").forEach(function (ch, k) {
        var s = spots[ch];
        var b = el("button", {
          type: "button",
          className: "rs-letter",
          dataset: { letter: ch },
          "aria-label": ch.toUpperCase() + ", " + SIDE_NAMES[si] + " side"
        }, [el("span", { text: ch.toUpperCase(), "aria-hidden": "true" })]);
        b.style.setProperty("--x", s.label[0] + "%");
        b.style.setProperty("--y", s.label[1] + "%");
        letterBtns[ch] = b;
        boardEl.appendChild(b);
      });
    });
  }

  function pointsFor(letters) {
    return letters.split("").map(function (ch) { return spots[ch].dot.join(","); }).join(" ");
  }

  // The whole chain so far as one line (each word starts where the last ended).
  function chainLetters() {
    return words.map(function (w, i) { return i ? w.slice(1) : w; }).join("");
  }

  function paintBoard() {
    donePath.setAttribute("points", words.length ? pointsFor(chainLetters()) : "");
    currentPath.setAttribute("points", current.length > 1 ? pointsFor(current) : "");
    var used = R.usedLetters(words);
    var inCurrent = {};
    for (var i = 0; i < current.length; i++) inCurrent[current[i]] = true;
    var last = current ? current[current.length - 1] : words.length ? words[words.length - 1].slice(-1) : "";
    Object.keys(letterBtns).forEach(function (ch) {
      var b = letterBtns[ch];
      var state = ch === last ? "last" : inCurrent[ch] ? "current" : used[ch] ? "used" : "open";
      b.setAttribute("data-state", state);
      b.disabled = locked();
      var desc = state === "last" ? ", current letter" : state === "current" ? ", in this word" : state === "used" ? ", used" : "";
      b.setAttribute("aria-label", ch.toUpperCase() + ", " + SIDE_NAMES[R.sideOf(puzzle, ch)] + " side" + desc);
      dotEls[ch].setAttribute("class", "rs-dot rs-dot--" + state);
    });
  }

  boardEl.addEventListener("mousedown", function (event) {
    if (event.target.closest(".rs-letter")) event.preventDefault();
  });

  boardEl.addEventListener("click", function (event) {
    var b = event.target.closest(".rs-letter");
    if (!b || b.disabled) return;
    addLetter(b.dataset.letter);
  });

  // ---------- Entry, chain, status ----------

  function renderEntry() {
    entryEl.innerHTML = "";
    if (!current) {
      var text = ended ? "Puzzle ended" : solved() ? "Every letter used" : "Type or tap letters";
      entryEl.appendChild(el("span", { className: "rs-entry__placeholder", text: text }));
    } else {
      current.split("").forEach(function (ch, i) {
        var locked0 = i === 0 && words.length > 0;
        entryEl.appendChild(el("span", { className: locked0 ? "rs-entry__fixed" : "", text: ch.toUpperCase() }));
      });
    }
    if (!locked()) entryEl.appendChild(el("span", { className: "rs-entry__caret", "aria-hidden": "true" }));
    entryEl.setAttribute("aria-label", current ? "Current word: " + current.toUpperCase().split("").join(" ") : "No letters typed");
  }

  function renderChain() {
    chainEl.innerHTML = "";
    var list = ended && !solved() ? puzzle.solution : words;
    if (!list.length) {
      chainEl.appendChild(el("li", { className: "rs-chain__empty", text: "Your words appear here." }));
      return;
    }
    if (ended && !solved()) {
      chainEl.appendChild(el("li", { className: "rs-chain__note", text: "One solution:" }));
    }
    list.forEach(function (w) {
      chainEl.appendChild(el("li", { className: "rs-chain__word" + (ended && !solved() ? " rs-chain__word--reveal" : ""), text: w }));
    });
  }

  function renderStatus() {
    var used = Object.keys(R.usedLetters(words)).length;
    statusEl.innerHTML = "";
    statusEl.appendChild(el("span", null, [el("strong", { text: used + " of 12" }), " letters used"]));
    statusEl.appendChild(el("span", null, [el("strong", { text: String(words.length) }), (words.length === 1 ? " word" : " words") + ", par " + R.PAR]));
  }

  function renderHints() {
    var open = hints.filter(function (w) { return words.indexOf(w) === -1; });
    hintLine.textContent = open.length && !locked() ? "Hint: try " + open[open.length - 1].toUpperCase() : "";
  }

  function updateControls() {
    var off = locked();
    var editable = current.length > (words.length ? 1 : 0) || words.length > 0;
    deleteBtn.disabled = off || !editable;
    restartBtn.disabled = off || (!words.length && !current);
    enterBtn.disabled = off || current.length < R.MIN_LEN;
    var hard = frame.hardMode();
    var hintBtn = frame.toolButtons.hint;
    var left = R.MAX_HINTS - hints.length;
    hintBtn.disabled = hard || off || left <= 0;
    hintBtn.title = hard ? "Hints are off in hard mode" : left > 0 ? "Suggest a next word (" + left + " left)" : "No hints left";
    frame.toolButtons.end.disabled = off;
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  function renderAll() {
    paintBoard();
    renderEntry();
    renderChain();
    renderStatus();
    renderHints();
    updateControls();
    frame.setProgress(Object.keys(R.usedLetters(words)).length, 12);
  }

  // ---------- Input ----------

  // Where the next word must start ("" for the very first word).
  function startLetter() {
    return words.length ? words[words.length - 1].slice(-1) : "";
  }

  function addLetter(ch) {
    if (locked()) return;
    if (!spots[ch]) {
      CB.fx.shake(entryEl);
      return;
    }
    if (current.length >= MAX_WORD) return;
    var prev = current ? current[current.length - 1] : startLetter();
    if (prev && !R.canFollow(puzzle, prev, ch)) {
      CB.ui.toast(prev === ch ? "Pick a different letter" : "Pick a letter from another side", 1300);
      CB.fx.shake(letterBtns[ch]);
      return;
    }
    if (!current && startLetter()) current = startLetter();
    current += ch;
    CB.sound.play("tap");
    renderAll();
  }

  // Backspace removes a letter; with only the fixed first letter left, it
  // steps back into the previous word so that word can be changed.
  function removeLetter() {
    if (locked()) return;
    var floor = words.length ? 1 : 0;
    if (current.length > floor) {
      current = current.slice(0, -1);
    } else if (words.length) {
      current = words.pop();
      saveProgress();
    }
    renderAll();
  }

  function restart() {
    if (locked() || (!words.length && !current)) return;
    if (!words.length) {
      current = "";
      renderAll();
      return;
    }
    CB.ui.confirm({
      title: "Restart this puzzle?",
      text: "Your words will be cleared so you can try a different route. Hints you've used still count.",
      confirmLabel: "Restart"
    }).then(function (yes) {
      if (!yes || locked()) return;
      words = [];
      current = "";
      saveProgress();
      renderAll();
      entryEl.focus({ preventScroll: true });
    });
  }

  function submit() {
    if (locked() || !current) return;
    var word = current;
    var problem = R.wordProblem(puzzle, words, word, DICT);
    if (!problem && words.indexOf(word) !== -1) problem = "You already played that word";
    if (problem) {
      CB.ui.toast(problem, 1600);
      CB.sound.play("bad");
      CB.fx.shake(entryEl);
      return;
    }
    words.push(word);
    current = word.slice(-1);
    saveProgress();
    CB.sound.play("good");
    if (solved()) {
      current = "";
      renderAll();
      finish(false);
      return;
    }
    frame.markPlaying(words.length + (words.length === 1 ? " word" : " words") + ", " + Object.keys(R.usedLetters(words)).length + " of 12 letters");
    renderAll();
    var last = chainEl.lastElementChild;
    if (last) CB.fx.pop(last, 1.08);
  }

  deleteBtn.addEventListener("click", removeLetter);
  restartBtn.addEventListener("click", restart);
  enterBtn.addEventListener("click", submit);

  // ---------- Hints and giving up ----------

  function useHint() {
    if (locked()) return;
    if (frame.hardMode()) {
      CB.ui.toast("Hints are off in hard mode");
      return;
    }
    if (hints.length >= R.MAX_HINTS) {
      CB.ui.toast("No hints left for this puzzle");
      return;
    }
    var w = R.bestHint(puzzle, hintList, words, hints);
    if (!w) {
      CB.ui.toast("No good next word from here. Try Delete to step back.", 2200);
      return;
    }
    hints.push(w);
    saveProgress();
    renderAll();
    CB.sound.play("select");
  }

  function giveUp() {
    if (locked()) return;
    CB.ui.confirm({
      title: "Give up on this puzzle?",
      text: "You'll see one way to solve it, and the puzzle will count as unsolved.",
      confirmLabel: "Give up"
    }).then(function (yes) {
      if (!yes || locked()) return;
      ended = true;
      current = "";
      saveProgress();
      renderAll();
      finish(false);
    });
  }

  // ---------- Results ----------

  function bucketFor(n) {
    return n <= 2 ? 0 : Math.min(n - 2, 4);
  }

  function finish(silent) {
    var won = solved();
    var n = words.length;
    var extras = [];
    if (hints.length) extras.push(hints.length === 1 ? "1 hint" : hints.length + " hints");
    if (frame.hardMode()) extras.push("hard mode");
    var squares = "";
    for (var i = 0; i < n; i++) squares += "🟪";
    var share = [
      frame.shareTitle() + (extras.length ? " (" + extras.join(", ") + ")" : ""),
      won ? "Solved in " + n + (n === 1 ? " word" : " words") + " (par " + R.PAR + ")" : "Not solved",
      won ? squares : "",
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    var title = !won ? "Puzzle ended" : n <= 2 ? "Perfect pair!" : n < R.PAR ? "Under par!" : n === R.PAR ? "Right on par!" : "Solved!";
    frame.finish({
      won: won,
      bucket: won ? bucketFor(n) : undefined,
      title: title,
      text: won
        ? "You used all twelve letters in " + n + (n === 1 ? " word." : " words.")
        : "One solution: " + puzzle.solution.map(function (w) { return w.toUpperCase(); }).join(", ") + ".",
      share: share,
      detail: won ? "Solved in " + n + (n === 1 ? " word" : " words") : "Gave up",
      silent: silent,
      delay: won ? 900 : 500
    });
  }

  // ---------- Saving and loading ----------

  function saveProgress() {
    var data = { sides: puzzle.sides, solution: puzzle.solution, words: words, hints: hints, ended: ended };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("ringside:daily", data);
    } else {
      CB.store.set("ringside:practice", data);
    }
  }

  function sameSides(a, b) {
    return Array.isArray(a) && a.length === 4 && a.every(function (s, i) { return s === b[i]; });
  }

  // A saved practice board is used only if it checks out completely.
  function validBoard(saved) {
    if (!saved || !R.isPuzzle(saved) || !Array.isArray(saved.solution) || saved.solution.length !== 2) return false;
    var p = { sides: saved.sides, solution: saved.solution };
    return saved.solution.every(function (w, i) {
      return typeof w === "string" && !R.wordProblem(p, saved.solution.slice(0, i), w, DICT);
    }) && R.isSolved(p, saved.solution);
  }

  function freshPractice() {
    return R.generate(COMMON, Math.random) || BANK[CB.rng.randInt(BANK.length)];
  }

  function loadPuzzle() {
    var saved;
    var usable = false;
    if (frame.mode === "daily") {
      dailyIndex = frame.today % BANK.length;
      puzzle = BANK[dailyIndex];
      saved = CB.store.get("ringside:daily", null);
      usable = !!(saved && saved.day === frame.today && sameSides(saved.sides, puzzle.sides));
      frame.setLabel(frame.dailyLabel());
    } else {
      saved = CB.store.get("ringside:practice", null);
      if (validBoard(saved)) {
        puzzle = { sides: saved.sides.slice(), solution: saved.solution.slice() };
        usable = true;
      } else {
        puzzle = freshPractice();
      }
      frame.setLabel("Practice puzzle");
    }
    var progress = R.cleanProgress(usable ? saved : null, puzzle, DICT);
    words = progress.words;
    hints = progress.hints;
    ended = progress.ended && !R.isSolved(puzzle, words);
    current = words.length && !locked() ? startLetter() : "";
    hintList = R.playable(puzzle, COMMON);
    buildBoard();
    saveProgress();
    frame.clearFinished();
    renderAll();
    if (locked()) finish(true);
  }

  function newPractice() {
    var p = freshPractice();
    CB.store.set("ringside:practice", { sides: p.sides, solution: p.solution, words: [], hints: [], ended: false });
    if (frame.mode !== "practice") frame.setMode("practice");
    else loadPuzzle();
    entryEl.focus({ preventScroll: true });
  }

  // ---------- Keyboard ----------

  document.addEventListener("keydown", function (event) {
    if (CB.ui.shouldIgnoreKey(event)) return;
    var onControl = CB.ui.onControl(event, entryEl);
    if (event.key === "Enter") {
      if (onControl) return;
      event.preventDefault();
      if (!event.repeat) submit();
    } else if (event.key === "Backspace") {
      event.preventDefault();
      if (onControl) entryEl.focus({ preventScroll: true });
      removeLetter();
    } else if (/^[a-zA-Z]$/.test(event.key)) {
      event.preventDefault();
      if (onControl) entryEl.focus({ preventScroll: true });
      addLetter(event.key.toLowerCase());
    }
  });

  document.addEventListener("cb:settings", updateControls);
  CB.ui.setFocusFallback(entryEl);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Use all twelve letters around the ring by chaining words together." }));
    var list = el("ul", { className: "rs-help-list" });
    [
      "Words need three or more letters.",
      "Letters next to each other in a word must come from different sides.",
      "Each word starts with the last letter of the word before.",
      "Letters can be used more than once."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "Try to finish in " + R.PAR + " words or fewer. Backspace steps back into your last word." }));
  }

  // ---------- Start ----------

  loadPuzzle();
  if (!frame.firstVisit() && locked()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen()) entryEl.focus({ preventScroll: true });
})();
