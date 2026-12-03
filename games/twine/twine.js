/*
 * Twine: two minutes to find words on a 4 by 4 board of letters, by
 * dragging across touching tiles, tapping them, or typing. Rules and
 * board making live in twine-core.js and the words in data/; this file
 * handles input, the clock, the results, and saving.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var T = window.TwineCore;
  var el = CB.ui.el;
  var NS = "http://www.w3.org/2000/svg";

  CB.shell.init({ page: "game", gameId: "twine" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var layoutEl = $("[data-layout]");
  var timerFill = $("[data-timer-fill]");
  var clockEl = $("[data-clock]");
  var timerEl = $("[data-timer]");
  var scoreLine = $("[data-score-line]");
  var wordEl = $("[data-word]");
  var wordText = $("[data-word-text]");
  var boardEl = $("[data-board]");
  var threadEl = $("[data-thread]");
  var gateEl = $("[data-gate]");
  var startBtn = $("[data-start]");
  var shuffleBtn = $("[data-shuffle]");
  var clearBtn = $("[data-clear]");
  var enterBtn = $("[data-enter]");
  var feedbackEl = $("[data-feedback]");
  var foundTitle = $("[data-found-title]");
  var foundList = $("[data-found-list]");
  var emptyNote = $("[data-found-empty]");
  var resultsEl = $("[data-results]");
  var resultsScore = $("[data-results-score]");
  var resultsTitle = $("[data-results-title]");
  var resultsSub = $("[data-results-sub]");
  var miniEl = $("[data-mini]");
  var allEl = $("[data-all]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");

  var dict = T.buildDict(window.CB_DICT_COMMON, window.CB_DICT_EXTRA);

  // ---------- State ----------

  var board = null;    // { seed, letters, words }
  var round = null;    // { seed, found, usedMs, shuffles, done, started }
  var path = [];       // tile numbers in the word being built
  var typed = "";      // letters typed, when typing instead of tapping
  var typing = false;
  var tiles = [];      // tile buttons, by tile number
  var focusPos = 0;    // board spot that holds keyboard focus
  var lastTick = 0;
  var sinceSave = 0;
  var warned = {};
  var shownSec = -1;   // the last second passed to the home page
  var spaceAt = 0;     // when Space last added a tile

  var frame = CB.game.setup({
    id: "twine",
    scored: true,
    helpBuild: buildHelp,
    distTitle: "Daily points",
    distLabels: ["0–14", "15–29", "30–49", "50–79", "80+"],
    tools: [
      { id: "new", label: "New board", icon: "refresh", onClick: newPractice, title: "Start a new practice board" },
      { id: "end", label: "End round", icon: "flag", quiet: true, onClick: endEarly, title: "Stop the clock and see every word" }
    ],
    canSwitch: function () { saveRound(); return true; },
    onMode: function () { loadRound(); },
    onNewDay: function () { loadRound(); },
    onPractice: newPractice
  });

  if (dict.words.length < 1000) {
    stage.innerHTML = "";
    stage.appendChild(el("div", { className: "stage-message" }, [
      el("h2", { text: "The word list didn't load" }),
      el("p", { text: "Try reloading the page." })
    ]));
    return;
  }

  function playing() {
    return !!round && round.started && !round.done;
  }

  function way() {
    return T.wayAfter(board.seed, round.shuffles);
  }

  // ---------- The word being built ----------

  function currentWord() {
    if (typing) return typed;
    return path.map(function (i) { return board.letters[i]; }).join("");
  }

  function clearWord() {
    path = [];
    typed = "";
    typing = false;
  }

  function setTyped(text) {
    typing = true;
    typed = text;
    path = T.findPath(board.letters, typed) || [];
  }

  // Tapping a tile: a touching tile adds to the word, the last tile takes
  // itself back off, and any other tile starts a new word.
  function tapTile(i) {
    if (!playing()) return;
    if (typing) clearWord();
    var last = path[path.length - 1];
    if (path.length && i === last) path.pop();
    else if (path.length && T.touching(last, i) && path.indexOf(i) === -1) path.push(i);
    else path = [i];
    CB.sound.play("tap");
    renderWord();
  }

  // ---------- Dragging ----------

  var drag = null;

  // The tile under a point, or -1. While dragging, only the middle of a
  // tile counts, so cutting a corner on a diagonal doesn't catch the
  // tiles beside it.
  function tileAt(x, y, strict) {
    for (var i = 0; i < tiles.length; i++) {
      var r = tiles[i].getBoundingClientRect();
      var cx = r.left + r.width / 2;
      var cy = r.top + r.height / 2;
      var reach = strict ? r.width * 0.36 : r.width / 2;
      if (strict ? Math.hypot(x - cx, y - cy) <= reach : Math.abs(x - cx) <= reach && Math.abs(y - cy) <= reach) return i;
    }
    return -1;
  }

  boardEl.addEventListener("pointerdown", function (event) {
    if (!playing() || frame.paused || (event.pointerType === "mouse" && event.button !== 0)) return;
    var i = tileAt(event.clientX, event.clientY, false);
    if (i < 0) return;
    event.preventDefault();
    if (typing) clearWord();
    var last = path[path.length - 1];
    drag = { id: event.pointerId, moved: false, takeBack: false };
    if (path.length && i === last) drag.takeBack = true;
    else if (path.length && T.touching(last, i) && path.indexOf(i) === -1) path.push(i);
    else path = [i];
    try { boardEl.setPointerCapture(event.pointerId); } catch (e) { /* not supported */ }
    focusPos = T.spot(way(), i);
    syncFocus();
    CB.sound.play("tap");
    renderWord();
  });

  boardEl.addEventListener("pointermove", function (event) {
    if (!drag || drag.id !== event.pointerId || !playing()) return;
    var i = tileAt(event.clientX, event.clientY, true);
    if (i < 0 || !path.length) return;
    var last = path[path.length - 1];
    if (i === last) return;
    if (path.length >= 2 && i === path[path.length - 2]) {
      path.pop();
      drag.moved = true;
      drag.takeBack = false;
      renderWord();
    } else if (T.touching(last, i) && path.indexOf(i) === -1) {
      path.push(i);
      drag.moved = true;
      drag.takeBack = false;
      CB.sound.play("tap");
      renderWord();
    }
  });

  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    var d = drag;
    drag = null;
    if (!playing()) return;
    if (d.moved && event.type === "pointerup") submit();
    else if (d.takeBack) {
      path.pop();
      renderWord();
    }
  }

  boardEl.addEventListener("pointerup", endDrag);
  boardEl.addEventListener("pointercancel", endDrag);

  // ---------- Keys ----------

  // Arrow keys move between tiles, Space adds the focused tile, and Enter
  // sends the word.
  boardEl.addEventListener("keydown", function (event) {
    if (!playing() || event.ctrlKey || event.metaKey || event.altKey) return;
    var k = event.key;
    var r = Math.floor(focusPos / T.SIZE);
    var c = focusPos % T.SIZE;
    var to = -1;
    if (k === "ArrowLeft" && c > 0) to = focusPos - 1;
    else if (k === "ArrowRight" && c < T.SIZE - 1) to = focusPos + 1;
    else if (k === "ArrowUp" && r > 0) to = focusPos - T.SIZE;
    else if (k === "ArrowDown" && r < T.SIZE - 1) to = focusPos + T.SIZE;
    if (to >= 0) {
      event.preventDefault();
      focusPos = to;
      syncFocus();
      tileAtSpot(focusPos).focus({ preventScroll: true });
      return;
    }
    if (k === " ") {
      event.preventDefault();
      spaceAt = performance.now();
      tapTile(tiles.indexOf(tileAtSpot(focusPos)));
    } else if (k === "Enter") {
      event.preventDefault();
      submit();
    }
  });

  // Clicks from the keyboard arrive with no pointer; Space is handled
  // above, so this only catches clicks from assistive tech.
  boardEl.addEventListener("click", function (event) {
    if (event.detail !== 0 || performance.now() - spaceAt < 600) return;
    var tile = event.target.closest(".tw-tile");
    if (tile && playing()) tapTile(tiles.indexOf(tile));
  });

  // Typing works from anywhere on the page.
  document.addEventListener("keydown", function (event) {
    if (!playing() || frame.paused || CB.ui.shouldIgnoreKey(event)) return;
    var k = event.key;
    if (/^[a-zA-Z]$/.test(k)) {
      event.preventDefault();
      var base = typing ? typed : currentWord();
      if (base.length >= T.CELLS) return;
      setTyped(base + k.toLowerCase());
      renderWord();
    } else if (k === "Backspace") {
      event.preventDefault();
      if (typing) setTyped(typed.slice(0, -1));
      else path.pop();
      if (typing && !typed) clearWord();
      renderWord();
    } else if (k === "Escape") {
      if (!currentWord()) return;
      event.preventDefault();
      clearWord();
      renderWord();
    } else if (k === "Enter" && !CB.ui.onControl(event)) {
      event.preventDefault();
      submit();
    }
  });

  // ---------- Sending a word ----------

  var MESSAGES = {
    short: function () { return "Words need at least 3 letters."; },
    board: function (w) { return "“" + w.toUpperCase() + "” can't be traced on the board."; },
    unknown: function (w) { return "“" + w.toUpperCase() + "” isn't in the word list."; },
    found: function (w) { return "You already have “" + w.toUpperCase() + "”."; }
  };

  function submit() {
    if (!playing()) return;
    var word = currentWord();
    if (!word) return;
    var res = T.check(word, board, dict, round.found);
    clearWord();
    if (res.ok) {
      round.found.push(res.word);
      saveRound();
      setFeedback("+" + res.points + " for " + res.word.toUpperCase(), "good");
      CB.sound.play("good");
      CB.ui.announce(res.word + ", " + res.points + (res.points === 1 ? " point." : " points."));
      frame.markPlaying(round.found.length + (round.found.length === 1 ? " word" : " words") + " so far");
      render();
      var first = foundList.firstElementChild;
      if (first) CB.fx.pop(first, 1.06);
    } else {
      var text = MESSAGES[res.reason](res.word);
      setFeedback(text, "bad");
      CB.sound.play("bad");
      CB.ui.announce(text);
      CB.fx.shake(wordEl);
      renderWord();
    }
  }

  function setFeedback(text, kind) {
    feedbackEl.textContent = text;
    feedbackEl.className = "tw-word__note" + (kind ? " tw-word__note--" + kind : "");
  }

  enterBtn.addEventListener("click", submit);
  clearBtn.addEventListener("click", function () {
    clearWord();
    renderWord();
  });

  // ---------- Shuffling ----------

  shuffleBtn.addEventListener("click", function () {
    if (!playing() || round.shuffles >= T.SHUFFLES) return;
    var before = tiles.map(function (t) { return t.getBoundingClientRect(); });
    round.shuffles++;
    clearWord();
    saveRound();
    placeTiles();
    renderControls();
    renderWord();
    CB.sound.play("select");
    var left = T.SHUFFLES - round.shuffles;
    CB.ui.announce("The board has turned. " + (left ? left + (left === 1 ? " shuffle" : " shuffles") + " left." : "No shuffles left."));
    if (CB.settings.reducedMotion()) return;
    tiles.forEach(function (tile, i) {
      var now = tile.getBoundingClientRect();
      var dx = before[i].left - now.left;
      var dy = before[i].top - now.top;
      if ((dx || dy) && typeof tile.animate === "function") {
        tile.animate([{ transform: "translate(" + dx + "px, " + dy + "px)" }, { transform: "translate(0, 0)" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
      }
    });
  });

  // ---------- The clock ----------

  // Time is measured from timestamps, and only counts while the board is
  // on screen: not while paused, in another tab, or with a dialog open.
  // A gap of more than a second (a sleeping laptop) counts as one second.
  function clockRuns() {
    return playing() && !frame.paused && !document.hidden && !CB.ui.anyDialogOpen();
  }

  window.setInterval(function () {
    var now = performance.now();
    var gap = Math.min(1000, Math.max(0, now - lastTick));
    lastTick = now;
    if (!clockRuns()) return;
    round.usedMs = Math.min(T.ROUND_MS, round.usedMs + gap);
    sinceSave += gap;
    renderClock();
    var left = T.ROUND_MS - round.usedMs;
    [60, 30, 10].forEach(function (s) {
      if (left <= s * 1000 && !warned[s]) {
        warned[s] = true;
        if (left > (s - 1) * 1000) CB.ui.announce(s + " seconds left.");
      }
    });
    if (round.usedMs >= T.ROUND_MS) {
      endRound();
      return;
    }
    if (sinceSave >= 2000) saveRound();
  }, 200);

  document.addEventListener("visibilitychange", function () {
    lastTick = performance.now();
    if (document.hidden) saveRound();
  });
  window.addEventListener("pagehide", saveRound);

  frame.enablePause({
    onPause: function () { saveRound(); },
    onResume: function () {
      lastTick = performance.now();
      tileAtSpot(focusPos).focus({ preventScroll: true });
    }
  });

  function resetWarnings() {
    warned = {};
    var left = round ? T.ROUND_MS - round.usedMs : T.ROUND_MS;
    [60, 30, 10].forEach(function (s) { if (left <= s * 1000) warned[s] = true; });
  }

  // ---------- Starting and ending ----------

  startBtn.addEventListener("click", function () {
    if (!round || round.started || round.done) return;
    round.started = true;
    lastTick = performance.now();
    saveRound();
    frame.markPlaying("Started");
    render();
    tileAtSpot(focusPos).focus({ preventScroll: true });
  });

  function endEarly() {
    if (!playing()) return;
    CB.ui.confirm({
      title: "End the round now?",
      text: "The clock stops and you'll see every word on the board.",
      confirmLabel: "End round"
    }).then(function (yes) {
      if (yes && playing()) endRound();
    });
  }

  function endRound() {
    round.usedMs = Math.min(T.ROUND_MS, round.usedMs);
    round.done = true;
    clearWord();
    saveRound();
    CB.sound.play("select");
    render();
    finish(false);
    resultsTitle.focus({ preventScroll: true });
  }

  function finish(silent) {
    var sum = T.score(round.found);
    var n = round.found.length;
    var line = sum + (sum === 1 ? " point, " : " points, ") + n + (n === 1 ? " word" : " words");
    var share = [frame.shareTitle(), T.shareRow(round.found), line, frame.shareUrl()].filter(Boolean).join("\n");
    frame.finish({
      won: true,
      score: sum,
      bucket: T.bucket(sum),
      title: T.verdictTitle(sum),
      text: "You found " + n + (n === 1 ? " word" : " words") + " for " + sum + (sum === 1 ? " point." : " points."),
      share: share,
      detail: "Scored " + line,
      silent: silent,
      delay: 700
    });
  }

  // ---------- Saving and loading ----------

  function saveRound() {
    if (!round) return;
    sinceSave = 0;
    var data = { seed: round.seed, found: round.found, usedMs: Math.round(round.usedMs), shuffles: round.shuffles, done: round.done, started: round.started };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("twine:daily", data);
    } else {
      CB.store.set("twine:practice", data);
    }
  }

  function readRound(raw) {
    var clean = T.cleanRound(raw, board, dict);
    if (!clean) return null;
    clean.started = raw.started === true || clean.usedMs > 0 || clean.found.length > 0 || clean.done;
    return clean;
  }

  function practiceSeed() {
    return "p:" + Math.floor(Math.random() * 2176782336).toString(36);
  }

  function dealPractice() {
    board = T.makeBoard(practiceSeed(), dict);
    round = T.freshRound(board);
    round.started = false;
  }

  function loadRound() {
    clearWord();
    drag = null;
    if (frame.mode === "daily") {
      board = T.makeBoard(T.dailySeed(frame.today), dict);
      var saved = CB.store.get("twine:daily", null);
      round = saved && typeof saved === "object" && saved.day === frame.today && saved.seed === board.seed ? readRound(saved) : null;
      if (!round) {
        round = T.freshRound(board);
        round.started = false;
      }
      frame.setLabel(frame.dailyLabel());
    } else {
      var raw = CB.store.get("twine:practice", null);
      round = null;
      if (raw && typeof raw === "object" && typeof raw.seed === "string" && /^p:[0-9a-z]{1,8}$/.test(raw.seed)) {
        board = T.makeBoard(raw.seed, dict);
        round = readRound(raw);
      }
      if (!round) dealPractice();
      frame.setLabel("Practice board");
    }
    lastTick = performance.now();
    shownSec = -1;
    resetWarnings();
    focusPos = 0;
    setFeedback("", "");
    frame.clearFinished();
    saveRound();
    buildTiles();
    render();
    if (round.done) finish(true);
  }

  function newPractice() {
    if (frame.mode !== "practice") {
      var raw = CB.store.get("twine:practice", null);
      if (!raw || typeof raw !== "object" || raw.done === true) {
        CB.store.set("twine:practice", null);
      }
      frame.setMode("practice");
    } else {
      dealPractice();
      clearWord();
      lastTick = performance.now();
      resetWarnings();
      setFeedback("", "");
      frame.clearFinished();
      saveRound();
      buildTiles();
      render();
    }
    if (!round.done) startBtn.focus({ preventScroll: true });
  }

  // ---------- Drawing ----------

  function tileAtSpot(p) {
    var w = way();
    for (var i = 0; i < tiles.length; i++) if (T.spot(w, i) === p) return tiles[i];
    return tiles[0];
  }

  function buildTiles() {
    tiles.forEach(function (t) { t.remove(); });
    tiles = board.letters.map(function (ch, i) {
      return el("button", { type: "button", className: "tw-tile", "data-tile": String(i), tabindex: "-1" }, [
        el("span", { className: "tw-tile__letter", text: ch.toUpperCase() })
      ]);
    });
    placeTiles();
  }

  // Puts each tile where the board's current turn shows it, in reading
  // order, so Tab and screen readers meet them row by row.
  function placeTiles() {
    var w = way();
    var order = tiles.slice().sort(function (a, b) { return T.spot(w, tiles.indexOf(a)) - T.spot(w, tiles.indexOf(b)); });
    order.forEach(function (tile) {
      var i = tiles.indexOf(tile);
      var p = T.spot(w, i);
      tile.style.setProperty("--row", String(Math.floor(p / T.SIZE) + 1));
      tile.style.setProperty("--col", String(p % T.SIZE + 1));
      tile.setAttribute("aria-label", board.letters[i].toUpperCase() + ", row " + (Math.floor(p / T.SIZE) + 1) + ", column " + (p % T.SIZE + 1));
      boardEl.appendChild(tile);
    });
    syncFocus();
  }

  function syncFocus() {
    tiles.forEach(function (t) { t.tabIndex = -1; });
    if (playing()) tileAtSpot(focusPos).tabIndex = 0;
  }

  function renderClock() {
    var left = Math.max(0, T.ROUND_MS - round.usedMs);
    clockEl.textContent = T.formatTime(left);
    timerFill.style.setProperty("--left", (left / T.ROUND_MS * 100).toFixed(2) + "%");
    timerEl.classList.toggle("tw-timer--low", playing() && left <= 15000);
    var sec = Math.floor(round.usedMs / 1000);
    if (sec !== shownSec) {
      shownSec = sec;
      frame.setProgress(sec, T.ROUND_MS / 1000);
    }
  }

  function renderWord() {
    var word = currentWord();
    var traced = !typing || path.length === typed.length;
    wordText.textContent = word ? word.toUpperCase() : "";
    wordEl.classList.toggle("tw-word--off", !!word && !traced);
    wordEl.classList.toggle("tw-word--empty", !word);
    tiles.forEach(function (tile, i) {
      var k = path.indexOf(i);
      var on = traced && k !== -1;
      tile.classList.toggle("tw-tile--on", on);
      tile.classList.toggle("tw-tile--last", on && k === path.length - 1);
      tile.setAttribute("aria-pressed", on ? "true" : "false");
    });
    drawThread(traced ? path : []);
  }

  // The thread through the middles of the tiles in the word.
  function drawThread(list) {
    threadEl.innerHTML = "";
    var box = boardEl.getBoundingClientRect();
    if (!box.width) return;
    threadEl.setAttribute("viewBox", "0 0 " + box.width.toFixed(1) + " " + box.height.toFixed(1));
    if (!list.length) return;
    var pts = list.map(function (i) {
      var r = tiles[i].getBoundingClientRect();
      return [(r.left + r.width / 2 - box.left).toFixed(1), (r.top + r.height / 2 - box.top).toFixed(1)];
    });
    var d = pts.map(function (p, k) { return (k ? "L" : "M") + p[0] + " " + p[1]; }).join("");
    threadEl.appendChild(document.createElementNS(NS, "path"));
    threadEl.lastChild.setAttribute("d", d);
    threadEl.lastChild.setAttribute("class", "tw-thread__line");
    var twist = document.createElementNS(NS, "path");
    twist.setAttribute("d", d);
    twist.setAttribute("class", "tw-thread__twist");
    threadEl.appendChild(twist);
    var knot = document.createElementNS(NS, "circle");
    knot.setAttribute("cx", pts[0][0]);
    knot.setAttribute("cy", pts[0][1]);
    knot.setAttribute("r", "7");
    knot.setAttribute("class", "tw-thread__knot");
    threadEl.appendChild(knot);
  }

  if (typeof window.ResizeObserver === "function") new window.ResizeObserver(function () { renderWord(); }).observe(boardEl);
  else window.addEventListener("resize", renderWord);

  function plural(n, one, many) {
    return n + " " + (n === 1 ? one : many);
  }

  function renderFound() {
    var sum = T.score(round.found);
    scoreLine.innerHTML = "";
    scoreLine.appendChild(el("strong", { text: String(sum) }));
    scoreLine.appendChild(el("span", { text: sum === 1 ? " point" : " points" }));
    foundTitle.textContent = plural(round.found.length, "word", "words") + " found";
    foundList.innerHTML = "";
    emptyNote.hidden = round.found.length > 0;
    round.found.slice().reverse().forEach(function (w) {
      foundList.appendChild(el("li", { className: "tw-found__item" }, [
        el("span", { className: "tw-found__word", text: w }),
        el("span", { className: "tw-found__points", text: "+" + T.points(w), "aria-label": T.points(w) + (T.points(w) === 1 ? " point" : " points") })
      ]));
    });
  }

  function renderControls() {
    var left = T.SHUFFLES - round.shuffles;
    // Reads as "Shuffle 3 left"; the word "left" is for screen readers.
    shuffleBtn.innerHTML = "";
    shuffleBtn.appendChild(el("span", { text: "Shuffle" }));
    shuffleBtn.appendChild(document.createTextNode(" "));
    shuffleBtn.appendChild(el("span", { className: "tw-shuffle__count", text: String(left) }));
    shuffleBtn.appendChild(el("span", { className: "visually-hidden", text: " left" }));
    shuffleBtn.disabled = !playing() || left <= 0;
    clearBtn.disabled = !playing();
    enterBtn.disabled = !playing();
    var gated = !round.started && !round.done;
    gateEl.hidden = !gated;
    boardEl.classList.toggle("tw-board--hidden", gated);
    boardEl.setAttribute("aria-hidden", gated ? "true" : "false");
    tiles.forEach(function (t) { t.disabled = !playing(); });
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
    frame.toolButtons.end.hidden = !playing();
    frame.syncPause(playing());
  }

  function renderResults() {
    var sum = T.score(round.found);
    var common = board.words.common;
    var rare = round.found.filter(function (w) { return !dict.common[w]; });
    var foundCommon = round.found.filter(function (w) { return dict.common[w]; }).length;
    resultsScore.innerHTML = "";
    resultsScore.appendChild(el("strong", { text: String(sum) }));
    resultsScore.appendChild(el("span", { text: sum === 1 ? "point" : "points" }));
    resultsTitle.textContent = T.verdictTitle(sum);
    var sub = "You found " + foundCommon + " of " + common.length + " common words";
    if (rare.length) sub += ", plus " + plural(rare.length, "rarer one", "rarer ones");
    resultsSub.textContent = sub + ".";

    miniEl.innerHTML = "";
    var w = way();
    var cells = [];
    board.letters.forEach(function (ch, i) { cells[T.spot(w, i)] = ch; });
    cells.forEach(function (ch) { miniEl.appendChild(el("span", { className: "tw-mini__tile", text: ch.toUpperCase() })); });

    // Every common word, plus any rarer ones the player found, by length.
    var groups = {};
    common.concat(rare).forEach(function (word) {
      var n = Math.min(word.length, 8);
      (groups[n] = groups[n] || []).push(word);
    });
    allEl.innerHTML = "";
    Object.keys(groups).map(Number).sort(function (a, b) { return b - a; }).forEach(function (n) {
      var list = groups[n].sort();
      var got = list.filter(function (x) { return round.found.indexOf(x) !== -1; }).length;
      var ul = el("ul", { className: "tw-all__list" });
      list.forEach(function (word) {
        var has = round.found.indexOf(word) !== -1;
        ul.appendChild(el("li", { className: "tw-all__word" + (has ? " tw-all__word--found" : "") }, [
          el("span", { text: word }),
          el("span", { className: "visually-hidden", text: has ? ", found" : ", missed" })
        ]));
      });
      allEl.appendChild(el("section", { className: "tw-all__group" }, [
        el("h4", { className: "tw-all__len", text: (n === 8 ? "8 or more letters" : n + " letters") + ": " + got + " of " + list.length }),
        ul
      ]));
    });
    againBtn.textContent = frame.mode === "practice" ? "New board" : "Play a practice board";
  }

  function render() {
    var over = round.done;
    layoutEl.hidden = over;
    resultsEl.hidden = !over;
    if (over) {
      renderResults();
      renderControls();
      return;
    }
    renderClock();
    renderFound();
    renderControls();
    renderWord();
  }

  againBtn.addEventListener("click", newPractice);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  CB.ui.setFocusFallback(startBtn);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Find as many words as you can in two minutes." }));
    var list = el("ul", { className: "tw-help-list" });
    [
      "Drag across touching tiles, diagonals included, tap them one at a time, or type. Each tile counts once per word.",
      "Words need 3 or more letters. Longer words score far more.",
      "Shuffle turns the board around. The same words are still there.",
      "When time runs out, you'll see every word you missed."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "There's a new board every day." }));
  }

  // ---------- Start ----------

  loadRound();
  if (!frame.firstVisit() && round.done) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen()) {
    if (playing()) tileAtSpot(focusPos).focus({ preventScroll: true });
    else if (!round.done) startBtn.focus({ preventScroll: true });
  }
})();
