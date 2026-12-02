/*
 * Hunch: guess the five-letter word in six tries.
 * Rules live in hunch-core.js; this file draws the board and keyboard,
 * handles input, and saves progress.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var H = window.HunchCore;
  var WORDS = window.CB_HUNCH_WORDS;
  var el = CB.ui.el;

  var N = H.LENGTH;
  var MAX = H.MAX_GUESSES;
  var FLIP_MS = 300;
  var STAGGER_MS = 180;
  var STATE_LABEL = { hit: "correct", near: "in the word, wrong spot", miss: "not in the word" };
  var PRAISE = ["Genius!", "Brilliant!", "Excellent!", "Nicely done!", "Good work!", "Phew, just made it!"];
  var ORDINAL = ["1st", "2nd", "3rd", "4th", "5th"];
  var KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

  CB.shell.init({ page: "game", gameId: "hunch" });

  var valid = new Set(WORDS.answers.concat(WORDS.guesses));
  function isWord(w) { return valid.has(w); }

  var boardEl = document.querySelector("[data-board]");
  var keyboardEl = document.querySelector("[data-keyboard]");
  var hintLine = document.querySelector("[data-hint-line]");

  // ---------- State ----------

  var answer = "";
  var practiceIndex = -1;
  var guesses = [];
  var hints = [];
  var current = "";
  var status = "playing";
  var keyStates = {};
  var busy = false;
  var pendingDay = false;
  var generation = 0; // bumps whenever a different puzzle loads

  var frame = CB.game.setup({
    id: "hunch",
    helpBuild: buildHelp,
    distTitle: "Guess distribution",
    distLabels: ["1", "2", "3", "4", "5", "6"],
    tools: [
      { id: "new", label: "New puzzle", icon: "refresh", onClick: newPractice, title: "Start a new practice puzzle" },
      { id: "hint", label: "Hint", icon: "hint", onClick: useHint, title: "Reveal one letter" }
    ],
    canSwitch: function () { return !busy; },
    onMode: function () { loadPuzzle(); },
    onNewDay: function () {
      if (busy) pendingDay = true;
      else loadPuzzle();
    },
    onPractice: newPractice
  });

  // ---------- Board ----------

  var rows = [];
  for (var r = 0; r < MAX; r++) {
    var rowEl = el("div", { className: "hunch-row", role: "img" });
    var tiles = [];
    for (var c = 0; c < N; c++) {
      var tile = el("div", { className: "hunch-tile", "data-state": "empty", "aria-hidden": "true" });
      rowEl.appendChild(tile);
      tiles.push(tile);
    }
    boardEl.appendChild(rowEl);
    rows.push({ el: rowEl, tiles: tiles });
  }

  function labelRow(index) {
    var label = "Guess " + (index + 1) + " of " + MAX + ": ";
    if (index < guesses.length) {
      var g = guesses[index];
      var result = H.evaluate(g, answer);
      label += g.split("").map(function (letter, i) {
        return letter.toUpperCase() + " " + STATE_LABEL[result[i]];
      }).join(", ");
    } else if (index === guesses.length && current) {
      label += current.toUpperCase().split("").join(" ") + ", not submitted";
    } else {
      label += "empty";
    }
    rows[index].el.setAttribute("aria-label", label);
  }

  function paintBoard() {
    rows.forEach(function (row, index) {
      var word = index < guesses.length ? guesses[index] : index === guesses.length ? current : "";
      var result = index < guesses.length ? H.evaluate(word, answer) : null;
      row.tiles.forEach(function (t, i) {
        t.textContent = word[i] || "";
        t.setAttribute("data-state", result ? result[i] : word[i] ? "typed" : "empty");
      });
      labelRow(index);
    });
  }

  // ---------- Keyboard ----------

  var keyButtons = {};

  function makeKey(key, label, wide) {
    var b = el("button", { type: "button", className: "kbd__key" + (wide ? " kbd__key--wide" : ""), "data-key": key });
    if (key === "backspace") {
      b.innerHTML = CB.ui.icon("backspace");
      b.setAttribute("aria-label", "Backspace");
    } else {
      b.textContent = label;
      b.setAttribute("aria-label", label.length === 1 ? label.toUpperCase() : label);
    }
    return b;
  }

  KEY_ROWS.forEach(function (letters, i) {
    var row = el("div", { className: "kbd__row" });
    if (i === 1) row.appendChild(el("div", { className: "kbd__spacer", "aria-hidden": "true" }));
    if (i === 2) row.appendChild(makeKey("enter", "Enter", true));
    letters.split("").forEach(function (letter) {
      var b = makeKey(letter, letter, false);
      keyButtons[letter] = b;
      row.appendChild(b);
    });
    if (i === 2) row.appendChild(makeKey("backspace", "", true));
    if (i === 1) row.appendChild(el("div", { className: "kbd__spacer", "aria-hidden": "true" }));
    keyboardEl.appendChild(row);
  });

  function paintKeyboard() {
    Object.keys(keyButtons).forEach(function (letter) {
      var b = keyButtons[letter];
      var state = keyStates[letter];
      if (state) {
        b.setAttribute("data-state", state);
        b.setAttribute("aria-label", letter.toUpperCase() + ", " + STATE_LABEL[state]);
      } else {
        b.removeAttribute("data-state");
        b.setAttribute("aria-label", letter.toUpperCase());
      }
    });
  }

  // A mouse click on a key shouldn't move focus to it; otherwise the next
  // physical Enter would press that key instead of submitting the guess.
  keyboardEl.addEventListener("mousedown", function (event) {
    if (event.target.closest(".kbd__key")) event.preventDefault();
  });

  keyboardEl.addEventListener("click", function (event) {
    var b = event.target.closest(".kbd__key");
    if (!b) return;
    var key = b.getAttribute("data-key");
    if (key === "enter") submit();
    else if (key === "backspace") removeLetter();
    else addLetter(key);
  });

  // ---------- Hints and tools ----------

  function renderHints() {
    if (!hints.length) {
      hintLine.textContent = "";
      return;
    }
    var parts = hints.slice().sort().map(function (p) {
      return ORDINAL[p] + " letter is " + answer[p].toUpperCase();
    });
    hintLine.textContent = (hints.length === 1 ? "Hint: " : "Hints: ") + parts.join(", ");
  }

  function updateTools() {
    var hard = frame.hardMode();
    var hintBtn = frame.toolButtons.hint;
    var left = H.MAX_HINTS - hints.length;
    var possible = status === "playing" && left > 0 && H.nextHint(guesses, answer, hints) !== -1;
    hintBtn.disabled = hard || !possible;
    hintBtn.title = hard ? "Hints are off in hard mode" : left > 0 ? "Reveal one letter (" + left + " left)" : "No hints left";
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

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
    var pos = H.nextHint(guesses, answer, hints);
    if (pos === -1) return;
    hints.push(pos);
    saveProgress();
    frame.markPlaying("Hint used, " + guesses.length + " of " + MAX + " guesses");
    renderHints();
    updateTools();
    CB.sound.play("select");
    CB.ui.toast("The " + ORDINAL[pos] + " letter is " + answer[pos].toUpperCase(), 2000);
  }

  // ---------- Saving and loading ----------

  function answerKey(word) {
    return CB.rng.hash("hunch:" + word);
  }

  function saveProgress() {
    if (frame.mode === "daily") {
      CB.store.set("hunch:daily", { day: frame.today, answer: answerKey(answer), guesses: guesses, hints: hints });
    } else {
      CB.store.set("hunch:practice", { index: practiceIndex, guesses: guesses, hints: hints });
    }
  }

  function randomPracticeIndex(avoid) {
    var n = WORDS.answers.length;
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
    current = "";
    var saved;
    var progress = { guesses: [], hints: [] };

    if (frame.mode === "daily") {
      answer = WORDS.answers[frame.today % WORDS.answers.length];
      saved = CB.store.get("hunch:daily", null);
      if (saved && saved.day === frame.today && saved.answer === answerKey(answer)) progress = H.cleanProgress(saved, isWord);
      frame.setLabel(frame.dailyLabel());
    } else {
      saved = CB.store.get("hunch:practice", null);
      var idx = saved && typeof saved.index === "number" ? saved.index : -1;
      if (!(idx >= 0 && idx < WORDS.answers.length && Math.floor(idx) === idx)) {
        idx = randomPracticeIndex(-1);
        saved = null;
      }
      practiceIndex = idx;
      answer = WORDS.answers[idx];
      if (saved) progress = H.cleanProgress(saved, isWord);
      frame.setLabel("Practice puzzle");
    }

    guesses = progress.guesses;
    hints = progress.hints;
    status = H.statusOf(guesses, answer);
    keyStates = {};
    guesses.forEach(function (g) { keyStates = H.mergeKeyStates(keyStates, g, H.evaluate(g, answer)); });
    saveProgress();
    frame.clearFinished();
    paintBoard();
    paintKeyboard();
    renderHints();
    updateTools();
    if (status !== "playing") finish(true);
  }

  function newPractice() {
    if (busy) return;
    var idx = randomPracticeIndex(practiceIndex);
    CB.store.set("hunch:practice", { index: idx, guesses: [], hints: [] });
    if (frame.mode !== "practice") frame.setMode("practice");
    else loadPuzzle();
    focusBoard();
  }

  // ---------- Results ----------

  function finish(silent) {
    var won = status === "won";
    var n = guesses.length;
    var score = (won ? n : "X") + "/" + MAX;
    var extras = [];
    if (hints.length) extras.push(hints.length === 1 ? "1 hint" : hints.length + " hints");
    if (frame.hardMode()) extras.push("hard mode");
    var settings = CB.settings.get();
    var share = [
      frame.shareTitle(score) + (extras.length ? " (" + extras.join(", ") + ")" : ""),
      H.shareGrid(guesses, answer, { colorblind: settings.colorblind, light: settings.theme === "light" }),
      frame.shareUrl()
    ].filter(Boolean).join("\n");

    frame.finish({
      won: won,
      bucket: won ? n - 1 : undefined,
      title: won ? PRAISE[n - 1] : "Out of guesses",
      text: won ? "You found " + answer.toUpperCase() + " in " + n + (n === 1 ? " guess." : " guesses.") : "The word was " + answer.toUpperCase() + ".",
      share: share,
      detail: won ? "Solved in " + n : "Missed it",
      silent: silent,
      delay: won ? 1500 : 1800
    });
  }

  // ---------- Animation ----------

  function reveal(index, result) {
    var tiles = rows[index].tiles;
    var reduced = CB.settings.reducedMotion();
    var done = tiles.map(function (t, i) {
      if (reduced || typeof t.animate !== "function") {
        t.setAttribute("data-state", result[i]);
        return Promise.resolve();
      }
      var half = FLIP_MS / 2;
      var first;
      try {
        first = t.animate([{ transform: "rotateX(0deg)" }, { transform: "rotateX(-90deg)" }], {
          duration: half, delay: i * STAGGER_MS, easing: "ease-in", fill: "forwards"
        });
      } catch (e) {
        t.setAttribute("data-state", result[i]);
        return Promise.resolve();
      }
      return first.finished.then(function () {
        t.setAttribute("data-state", result[i]);
        var second = t.animate([{ transform: "rotateX(-90deg)" }, { transform: "rotateX(0deg)" }], { duration: half, easing: "ease-out" });
        first.cancel();
        return second.finished;
      }).catch(function () {
        t.setAttribute("data-state", result[i]);
      });
    });
    return Promise.all(done).then(function () {
      tiles.forEach(function (t, i) { t.setAttribute("data-state", result[i]); });
    });
  }

  function celebrate(index) {
    return Promise.all(rows[index].tiles.map(function (t, i) {
      return CB.fx.animate(t, [
        { transform: "translateY(0)" },
        { transform: "translateY(-30%)", offset: 0.4 },
        { transform: "translateY(5%)", offset: 0.7 },
        { transform: "translateY(0)" }
      ], { duration: 500, delay: i * 90, easing: "ease-out" });
    }));
  }

  // ---------- Input ----------

  function canType() {
    return !busy && status === "playing";
  }

  function addLetter(letter) {
    if (!canType() || current.length >= N) return;
    current += letter;
    var row = guesses.length;
    var t = rows[row].tiles[current.length - 1];
    t.textContent = letter;
    t.setAttribute("data-state", "typed");
    CB.fx.pop(t, 1.08);
    CB.sound.play("tap");
    labelRow(row);
  }

  function removeLetter() {
    if (!canType() || !current.length) return;
    var row = guesses.length;
    var t = rows[row].tiles[current.length - 1];
    t.textContent = "";
    t.setAttribute("data-state", "empty");
    current = current.slice(0, -1);
    labelRow(row);
  }

  function reject(message) {
    CB.ui.toast(message, 1400);
    CB.sound.play("bad");
    CB.fx.shake(rows[guesses.length].el);
  }

  function submit() {
    if (!canType()) return;
    if (current.length < N) {
      reject("Not enough letters");
      return;
    }
    if (!valid.has(current)) {
      reject("Not in the word list");
      return;
    }
    if (frame.hardMode()) {
      var problem = H.hardModeProblem(current, guesses, answer, hints);
      if (problem) {
        reject(problem);
        return;
      }
    }

    var guess = current;
    var index = guesses.length;
    var result = H.evaluate(guess, answer);
    var myGeneration = generation;
    current = "";
    guesses.push(guess);
    status = H.statusOf(guesses, answer);
    saveProgress(); // saved before the animation, so a refresh loses nothing
    frame.markPlaying(guesses.length + " of " + MAX + " guesses");
    busy = true;
    updateTools();

    reveal(index, result).then(function () {
      if (myGeneration !== generation) return;
      keyStates = H.mergeKeyStates(keyStates, guess, result);
      paintKeyboard();
      labelRow(index);
      CB.ui.announce(rows[index].el.getAttribute("aria-label"));

      if (status === "won") {
        CB.ui.toast(PRAISE[guesses.length - 1], 1800);
        celebrate(index).then(function () {
          if (myGeneration !== generation) return;
          busy = false;
          finish(false);
          afterBusy();
        });
      } else if (status === "lost") {
        CB.ui.toast(answer.toUpperCase(), 2600);
        busy = false;
        finish(false);
        afterBusy();
      } else {
        busy = false;
        updateTools();
        afterBusy();
      }
    });
  }

  function afterBusy() {
    updateTools();
    if (pendingDay && frame.mode === "daily") loadPuzzle();
  }

  function focusBoard() {
    boardEl.focus({ preventScroll: true });
  }

  document.addEventListener("keydown", function (event) {
    if (CB.ui.shouldIgnoreKey(event)) return;
    var onControl = CB.ui.onControl(event, boardEl);
    if (event.key === "Enter") {
      if (onControl) return; // let the focused button do its job
      event.preventDefault();
      if (!event.repeat) submit();
    } else if (event.key === "Backspace") {
      event.preventDefault();
      if (onControl) focusBoard();
      removeLetter();
    } else if (/^[a-zA-Z]$/.test(event.key)) {
      event.preventDefault();
      if (onControl) focusBoard();
      addLetter(event.key.toLowerCase());
    }
  });

  document.addEventListener("cb:settings", updateTools);
  CB.ui.setFocusFallback(boardEl);

  // ---------- Help ----------

  function buildHelp(body) {
    var cb = CB.settings.get().colorblind;
    body.appendChild(el("p", { text: "Guess the hidden five-letter word in six tries. Type a real word and press Enter." }));
    body.appendChild(el("p", { text: "After each guess, the tiles show how close you are:" }));
    var list = el("ul", { className: "howto-list" });
    [
      ["hit", "H", (cb ? "Blue" : "Green") + ": right letter, right spot."],
      ["near", "U", "Orange: in the word, wrong spot."],
      ["miss", "N", "Gray: not in the word."]
    ].forEach(function (item) {
      list.appendChild(el("li", null, [
        el("span", { className: "swatch hunch-swatch", "data-state": item[0], "aria-hidden": "true", text: item[1] }),
        el("span", { text: item[2] })
      ]));
    });
    body.appendChild(list);
    body.appendChild(el("p", { text: "Stuck? Hint reveals one letter, up to two per puzzle. A new daily word arrives at midnight." }));
  }

  // ---------- Start ----------

  loadPuzzle();
  if (!frame.firstVisit() && status !== "playing") {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen()) focusBoard();
})();
