/*
 * Huddle: sort sixteen words into four hidden groups of four.
 * Rules live in huddle-core.js and puzzles in puzzles.js; this file draws
 * the board, handles input, and saves progress.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var H = window.HuddleCore;
  var PUZZLES = window.CB_HUDDLE_PUZZLES;
  var el = CB.ui.el;

  var LEVELS = ["Easiest", "Medium", "Tricky", "Trickiest"];
  var WIN_TITLES = ["Flawless!", "Sharp sorting!", "Nicely sorted!", "Close call!"];
  var HOP_MS = 260;
  var REVEAL_GAP_MS = 650;

  CB.shell.init({ page: "game", gameId: "huddle" });

  var boardEl = document.querySelector("[data-board]");
  var promptEl = document.querySelector("[data-prompt]");
  var mistakesEl = document.querySelector("[data-mistakes]");
  var hintLine = document.querySelector("[data-hint-line]");
  var shuffleBtn = document.querySelector('[data-action="shuffle"]');
  var clearBtn = document.querySelector('[data-action="clear"]');
  var submitBtn = document.querySelector('[data-action="submit"]');

  // ---------- State ----------

  var puzzle = null;
  var puzzleIndex = -1;
  var guesses = [];     // every guess so far, each an array of 4 words
  var hints = [];       // group indexes named by hints
  var order = [];       // tile order of all 16 words
  var selected = [];    // words picked right now
  var solved = [];      // group indexes, in the order found
  var mistakes = 0;
  var status = "playing";
  var revealCount = 0;  // after a loss, how many missed groups are shown
  var busy = false;
  var pendingDay = false;
  var generation = 0;   // bumps whenever a different puzzle loads
  var tiles = [];       // tile buttons currently on the board
  var focusIndex = 0;

  var frame = CB.game.setup({
    id: "huddle",
    helpBuild: buildHelp,
    distTitle: "Mistakes in wins",
    distLabels: ["0", "1", "2", "3"],
    tools: [
      { id: "new", label: "New puzzle", icon: "refresh", onClick: newPractice, title: "Start a new practice puzzle" },
      { id: "hint", label: "Hint", icon: "hint", onClick: useHint, title: "Name one group" }
    ],
    canSwitch: function () { return !busy; },
    onMode: function () { loadPuzzle(); },
    onNewDay: function () {
      if (busy) pendingDay = true;
      else loadPuzzle();
    },
    onPractice: newPractice
  });

  // Control buttons get an icon and a label.
  function fillButton(btn, iconName, label) {
    btn.innerHTML = CB.ui.icon(iconName);
    btn.appendChild(el("span", { text: label }));
  }
  fillButton(shuffleBtn, "shuffle", "Shuffle");
  fillButton(clearBtn, "close", "Deselect all");
  fillButton(submitBtn, "check", "Submit");

  // ---------- Derived state ----------

  function applyState() {
    var s = H.replay(puzzle, guesses);
    solved = s.solved;
    mistakes = s.mistakes;
    status = s.status;
  }

  // Groups not found by the player, easiest first.
  function missedGroups() {
    var out = [];
    for (var i = 0; i < H.GROUPS; i++) if (solved.indexOf(i) === -1) out.push(i);
    return out;
  }

  // Groups drawn as bars at the top of the board.
  function shownGroups() {
    if (status === "lost") return solved.concat(missedGroups().slice(0, revealCount));
    return solved.slice();
  }

  function remainingWords() {
    var shown = shownGroups();
    return order.filter(function (w) { return shown.indexOf(H.groupOf(puzzle, w)) === -1; });
  }

  // ---------- Drawing ----------

  function groupBar(gi) {
    var g = puzzle.groups[gi];
    var pips = el("span", { className: "huddle-group__pips", "aria-hidden": "true" });
    for (var i = 0; i <= gi; i++) pips.appendChild(el("span", { className: "huddle-group__pip" }));
    return el("div", { className: "huddle-group", "data-level": String(gi + 1) }, [
      pips,
      el("p", { className: "huddle-group__name" }, [
        el("span", { className: "visually-hidden", text: LEVELS[gi] + " group: " }),
        g.name
      ]),
      el("p", { className: "huddle-group__words", text: g.words.join(", ") })
    ]);
  }

  function render() {
    // Keep keyboard focus on a tile if a tile had it.
    var hadFocus = tiles.indexOf(document.activeElement) !== -1;
    boardEl.innerHTML = "";
    var shown = shownGroups();
    shown.forEach(function (gi) { boardEl.appendChild(groupBar(gi)); });

    var words = remainingWords();
    var locked = status !== "playing";
    tiles = words.map(function (w) {
      var b = el("button", {
        type: "button",
        className: "huddle-tile",
        "aria-pressed": "false",
        dataset: { word: w }
      }, [el("span", { className: "huddle-tile__text", text: w })]);
      if (locked) b.disabled = true;
      boardEl.appendChild(b);
      return b;
    });
    if (focusIndex >= tiles.length) focusIndex = Math.max(0, tiles.length - 1);
    boardEl.setAttribute("aria-label", tiles.length ? "Words to sort, " + tiles.length + " left" : "All groups");

    paintSelection();
    renderStatus();
    renderHints();
    updateControls();
    fitTiles();
    if (hadFocus) focusBoard();
    frame.setProgress(solved.length, H.GROUPS);
  }

  function paintSelection() {
    tiles.forEach(function (t, i) {
      var on = selected.indexOf(t.dataset.word) !== -1;
      t.setAttribute("aria-pressed", String(on));
      t.classList.toggle("is-selected", on);
      t.tabIndex = i === focusIndex ? 0 : -1;
    });
  }

  function renderStatus() {
    var left = H.MAX_MISTAKES - mistakes;
    mistakesEl.innerHTML = "";
    mistakesEl.appendChild(el("span", { className: "huddle-mistakes__label", text: "Mistakes left" }));
    var dots = el("span", { className: "huddle-mistakes__dots", "aria-hidden": "true" });
    for (var i = 0; i < H.MAX_MISTAKES; i++) {
      dots.appendChild(el("span", { className: "huddle-dot" + (i < left ? "" : " is-used") }));
    }
    mistakesEl.appendChild(dots);
    mistakesEl.appendChild(el("span", { className: "visually-hidden", text: ": " + Math.max(0, left) + " of " + H.MAX_MISTAKES }));

    if (status === "won") promptEl.textContent = "All four groups found.";
    else if (status === "lost") promptEl.textContent = "Out of mistakes. Here are the groups.";
    else promptEl.textContent = "Make four groups of four.";
  }

  function renderHints() {
    var open = hints.filter(function (h) { return solved.indexOf(h) === -1; });
    if (!open.length || status !== "playing") {
      hintLine.textContent = "";
      return;
    }
    var names = open.map(function (h) { return "“" + puzzle.groups[h].name + "”"; });
    hintLine.textContent = open.length === 1
      ? "Hint: one group is " + names[0] + "."
      : "Hints: look for " + names.join(" and ") + ".";
  }

  // Shrinks a tile's text until the word fits on one line.
  function fitTiles() {
    tiles.forEach(function (t) {
      var text = t.firstChild;
      t.style.removeProperty("font-size");
      var size = parseFloat(window.getComputedStyle(t).fontSize) || 16;
      var guard = 0;
      while (text.scrollWidth > text.clientWidth && size > 9 && guard < 24) {
        size -= 0.5;
        t.style.setProperty("font-size", size + "px");
        guard += 1;
      }
    });
  }

  var fitQueued = false;
  if (typeof window.ResizeObserver === "function") {
    new window.ResizeObserver(function () {
      if (fitQueued) return;
      fitQueued = true;
      window.requestAnimationFrame(function () {
        fitQueued = false;
        fitTiles();
      });
    }).observe(boardEl);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTiles);

  // ---------- Controls ----------

  function updateControls() {
    var active = document.activeElement;
    var playing = status === "playing";
    shuffleBtn.disabled = busy || !playing;
    clearBtn.disabled = busy || !playing || !selected.length;
    submitBtn.disabled = busy || !playing || selected.length !== H.SIZE;
    // A button that just became disabled can't keep focus; move it to the board.
    if ((active === shuffleBtn || active === clearBtn || active === submitBtn) && active.disabled) focusBoard();
    updateTools();
  }

  function updateTools() {
    var hard = frame.hardMode();
    var hintBtn = frame.toolButtons.hint;
    var left = H.MAX_HINTS - hints.length;
    var possible = status === "playing" && left > 0 && H.nextHint(puzzle, solved, hints) !== -1;
    hintBtn.disabled = hard || !possible || busy;
    hintBtn.title = hard ? "Hints are off in hard mode" : left > 0 ? "Name one group (" + left + " left)" : "No hints left";
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  function toggle(word) {
    if (busy || status !== "playing") return;
    var i = selected.indexOf(word);
    if (i !== -1) {
      selected.splice(i, 1);
    } else {
      if (selected.length >= H.SIZE) {
        CB.ui.toast("Four words at a time. Deselect one first.", 1600);
        return;
      }
      selected.push(word);
    }
    CB.sound.play("tap");
    paintSelection();
    updateControls();
  }

  function clearSelection() {
    if (busy || !selected.length) return;
    selected = [];
    paintSelection();
    updateControls();
  }

  function shuffleTiles() {
    if (busy || status !== "playing") return;
    order = CB.rng.shuffle(order);
    saveProgress();
    CB.sound.play("select");
    render();
    tiles.forEach(function (t, i) {
      CB.fx.animate(t, [{ opacity: 0.2, transform: "scale(0.92)" }, { opacity: 1, transform: "scale(1)" }], { duration: 220, delay: i * 12, easing: "ease-out" });
    });
  }

  shuffleBtn.addEventListener("click", shuffleTiles);
  clearBtn.addEventListener("click", clearSelection);
  submitBtn.addEventListener("click", submit);

  boardEl.addEventListener("click", function (event) {
    var t = event.target.closest(".huddle-tile");
    if (!t || t.disabled) return;
    focusIndex = tiles.indexOf(t);
    toggle(t.dataset.word);
  });

  // ---------- Hints ----------

  function useHint() {
    if (busy || status !== "playing") return;
    if (frame.hardMode()) {
      CB.ui.toast("Hints are off in hard mode");
      return;
    }
    if (hints.length >= H.MAX_HINTS) {
      CB.ui.toast("No hints left for this puzzle");
      return;
    }
    var gi = H.nextHint(puzzle, solved, hints);
    if (gi === -1) return;
    hints.push(gi);
    saveProgress();
    frame.markPlaying(progressDetail());
    renderHints();
    updateTools();
    CB.sound.play("select");
  }

  // ---------- Saving and loading ----------

  function puzzleKey(p) {
    return CB.rng.hash("huddle:" + H.allWords(p).join("|"));
  }

  function progressDetail() {
    return solved.length + " of " + H.GROUPS + " groups found";
  }

  function saveProgress() {
    var data = { key: puzzleKey(puzzle), guesses: guesses, hints: hints, order: order };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("huddle:daily", data);
    } else {
      data.index = puzzleIndex;
      CB.store.set("huddle:practice", data);
    }
  }

  function randomPracticeIndex(avoid) {
    var n = PUZZLES.length;
    var dailyIndex = frame.today % n;
    var idx;
    do {
      idx = CB.rng.randInt(n);
    } while ((idx === dailyIndex || idx === avoid) && n > 2);
    return idx;
  }

  function loadPuzzle() {
    generation += 1;
    pendingDay = false;
    busy = false;
    selected = [];
    focusIndex = 0;
    var saved;
    var usable = false;

    if (frame.mode === "daily") {
      puzzleIndex = frame.today % PUZZLES.length;
      puzzle = PUZZLES[puzzleIndex];
      saved = CB.store.get("huddle:daily", null);
      usable = !!(saved && saved.day === frame.today && saved.key === puzzleKey(puzzle));
      frame.setLabel(frame.dailyLabel());
    } else {
      saved = CB.store.get("huddle:practice", null);
      var idx = saved && typeof saved.index === "number" ? saved.index : -1;
      if (!(idx >= 0 && idx < PUZZLES.length && Math.floor(idx) === idx)) idx = randomPracticeIndex(-1);
      puzzleIndex = idx;
      puzzle = PUZZLES[idx];
      usable = !!(saved && saved.index === idx && saved.key === puzzleKey(puzzle));
      frame.setLabel("Practice puzzle");
    }

    var progress = H.cleanProgress(usable ? saved : null, puzzle);
    guesses = progress.guesses;
    hints = progress.hints;
    if (progress.order) {
      order = progress.order;
    } else if (frame.mode === "daily") {
      order = CB.rng.shuffle(H.allWords(puzzle), CB.rng.mulberry32(CB.rng.hash("huddle-order:" + frame.today)));
    } else {
      order = CB.rng.shuffle(H.allWords(puzzle));
    }
    applyState();
    revealCount = H.GROUPS;
    saveProgress();
    frame.clearFinished();
    render();
    if (status !== "playing") finish(true);
  }

  function newPractice() {
    if (busy) return;
    var idx = randomPracticeIndex(frame.mode === "practice" ? puzzleIndex : -1);
    CB.store.set("huddle:practice", { index: idx, guesses: [], hints: [] });
    if (frame.mode !== "practice") frame.setMode("practice");
    else loadPuzzle();
    focusBoard();
  }

  // ---------- Playing a guess ----------

  function tileFor(word) {
    for (var i = 0; i < tiles.length; i++) if (tiles[i].dataset.word === word) return tiles[i];
    return null;
  }

  function hop(words) {
    return Promise.all(words.map(function (w, i) {
      return CB.fx.animate(tileFor(w), [
        { transform: "translateY(0)" },
        { transform: "translateY(-14%)", offset: 0.45 },
        { transform: "translateY(0)" }
      ], { duration: HOP_MS, delay: i * 90, easing: "ease-out" });
    }));
  }

  function submit() {
    if (busy || status !== "playing") return;
    if (selected.length !== H.SIZE) {
      CB.ui.toast("Pick four words first", 1400);
      return;
    }
    var guess = selected.slice();
    var key = H.guessKey(guess);
    var repeat = guesses.some(function (g) { return H.guessKey(g) === key; });
    if (repeat) {
      CB.ui.toast("You already tried those four", 1600);
      CB.sound.play("bad");
      return;
    }

    var result = H.checkGuess(puzzle, guess);
    var myGeneration = generation;
    guesses.push(guess);
    applyState();
    saveProgress(); // saved before any animation, so a refresh loses nothing
    frame.markPlaying(progressDetail());
    busy = true;
    updateControls();

    hop(guess).then(function () {
      if (myGeneration !== generation) return;
      if (result.group >= 0) foundGroup(result.group, myGeneration);
      else missedGuess(guess, result, myGeneration);
    });
  }

  function foundGroup(gi, myGeneration) {
    selected = [];
    focusIndex = 0;
    render();
    var bar = boardEl.querySelectorAll(".huddle-group")[solved.length - 1];
    CB.fx.animate(bar, [{ transform: "scale(0.92)", opacity: 0.4 }, { transform: "scale(1.03)", opacity: 1, offset: 0.6 }, { transform: "scale(1)", opacity: 1 }], { duration: 380, easing: "ease-out" });
    CB.sound.play("good");
    CB.ui.announce("Found " + puzzle.groups[gi].name + ": " + puzzle.groups[gi].words.join(", "));
    if (status === "won") {
      busy = false;
      finish(false);
      afterBusy();
    } else {
      busy = false;
      updateControls();
      afterBusy();
    }
    if (myGeneration === generation && status === "playing") focusBoard();
  }

  function missedGuess(guess, result, myGeneration) {
    CB.sound.play("bad");
    guess.forEach(function (w) { CB.fx.shake(tileFor(w)); });
    renderStatus();
    var used = mistakesEl.querySelectorAll(".huddle-dot.is-used");
    if (used.length) CB.fx.pop(used[0], 1.4);

    if (status === "lost") {
      selected = [];
      CB.ui.toast("Out of mistakes", 1800);
      revealCount = 0;
      paintSelection();
      updateControls();
      revealNext(myGeneration);
      return;
    }
    var left = H.MAX_MISTAKES - mistakes;
    var message = result.oneAway && !frame.hardMode() ? "One away…" : "Not a group";
    CB.ui.toast(message + " " + left + (left === 1 ? " mistake" : " mistakes") + " left.", 1800);
    window.setTimeout(function () {
      if (myGeneration !== generation) return;
      busy = false;
      updateControls();
      afterBusy();
    }, 380);
  }

  // After a loss, shows the missed groups one at a time.
  function revealNext(myGeneration) {
    window.setTimeout(function () {
      if (myGeneration !== generation) return;
      revealCount += 1;
      render();
      var bars = boardEl.querySelectorAll(".huddle-group");
      CB.fx.animate(bars[bars.length - 1], [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 300, easing: "ease-out" });
      if (revealCount < missedGroups().length) {
        revealNext(myGeneration);
      } else {
        busy = false;
        finish(false);
        afterBusy();
      }
    }, CB.settings.reducedMotion() ? 120 : REVEAL_GAP_MS);
  }

  function afterBusy() {
    updateControls();
    if (pendingDay && frame.mode === "daily") loadPuzzle();
  }

  // ---------- Results ----------

  function finish(silent) {
    var won = status === "won";
    var extras = [];
    if (hints.length) extras.push(hints.length === 1 ? "1 hint" : hints.length + " hints");
    if (frame.hardMode()) extras.push("hard mode");
    var share = [
      frame.shareTitle() + (extras.length ? " (" + extras.join(", ") + ")" : ""),
      H.shareRows(puzzle, guesses),
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    var mistakeText = mistakes === 1 ? "1 mistake" : mistakes + " mistakes";

    frame.finish({
      won: won,
      bucket: won ? mistakes : undefined,
      title: won ? WIN_TITLES[mistakes] : "Out of mistakes",
      text: won
        ? (mistakes ? "All four groups, with " + mistakeText + "." : "All four groups without a single mistake.")
        : "You found " + solved.length + " of " + H.GROUPS + " groups.",
      share: share,
      detail: won ? (mistakes ? "Solved with " + mistakeText : "Solved, no mistakes") : "Found " + solved.length + " of " + H.GROUPS,
      silent: silent,
      delay: won ? 1100 : 900
    });
  }

  // ---------- Keyboard ----------

  function focusBoard() {
    if (tiles.length) {
      if (focusIndex >= tiles.length) focusIndex = 0;
      paintSelection();
      tiles[focusIndex].focus({ preventScroll: true });
    } else {
      boardEl.focus({ preventScroll: true });
    }
  }

  boardEl.addEventListener("focusin", function (event) {
    var i = tiles.indexOf(event.target);
    if (i !== -1 && i !== focusIndex) {
      focusIndex = i;
      paintSelection();
    }
  });

  boardEl.addEventListener("keydown", function (event) {
    var i = tiles.indexOf(event.target);
    if (i === -1 || event.ctrlKey || event.metaKey || event.altKey) return;
    var cols = 4;
    var next = -1;
    switch (event.key) {
      case "ArrowLeft": next = i - 1; break;
      case "ArrowRight": next = i + 1; break;
      case "ArrowUp": next = i - cols; break;
      case "ArrowDown": next = i + cols; break;
      case "Home": next = 0; break;
      case "End": next = tiles.length - 1; break;
      case "Enter":
        // With four picked, Enter submits; otherwise it picks the tile.
        if (selected.length === H.SIZE) {
          event.preventDefault();
          if (!event.repeat) submit();
        }
        return;
      default: return;
    }
    event.preventDefault();
    if (next >= 0 && next < tiles.length) {
      focusIndex = next;
      paintSelection();
      tiles[next].focus({ preventScroll: true });
    }
  });

  document.addEventListener("keydown", function (event) {
    if (CB.ui.shouldIgnoreKey(event)) return;
    var onControl = CB.ui.onControl(event, boardEl);
    if (event.key === "Escape") {
      clearSelection();
    } else if (event.key === "Enter" && !onControl && selected.length === H.SIZE) {
      event.preventDefault();
      if (!event.repeat) submit();
    } else if (/^Arrow/.test(event.key) && !onControl && tiles.indexOf(event.target) === -1 && tiles.length && !tiles[0].disabled) {
      // Arrow keys from anywhere else (page or board) step into the tiles.
      event.preventDefault();
      focusBoard();
    }
  });

  document.addEventListener("cb:settings", updateTools);
  CB.ui.setFocusFallback(boardEl);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Find four groups of four words that share something." }));
    body.appendChild(el("p", { text: "Pick four words and press Submit. A right guess locks the group in. A wrong one costs one of your four mistakes." }));
    var list = el("ul", { className: "huddle-legend", "aria-label": "Group colors, easiest to trickiest" });
    LEVELS.forEach(function (name, i) {
      list.appendChild(el("li", { className: "huddle-legend__item", "data-level": String(i + 1), text: name }));
    });
    body.appendChild(list);
    body.appendChild(el("p", { text: "Watch for words that seem to fit two groups. Keys: arrows move, Space picks, Enter submits. Hint names a group, up to two per puzzle." }));
  }

  // ---------- Start ----------

  loadPuzzle();
  if (!frame.firstVisit() && status !== "playing") {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  // The board takes focus quietly; arrow keys or Tab move into the tiles.
  if (!CB.ui.anyDialogOpen()) boardEl.focus({ preventScroll: true });
})();
