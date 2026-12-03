/*
 * Slipkey: slide through a room until something stops you, pick up the
 * keys in order, then slide out the door. Three rooms a day. Rules,
 * solving, and level making live in slipkey-core.js and the daily rooms in
 * levels.js; this file draws the room and handles arrows, swipes, clicks,
 * the pad, saving, and results.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var S = window.SlipkeyCore;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "slipkey" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var layoutEl = $("[data-layout]");
  var levelEl = $("[data-level]");
  var countEl = $("[data-count]");
  var boardEl = $("[data-board]");
  var cellsEl = $("[data-cells]");
  var ghostEl = $("[data-ghost]");
  var puckEl = $("[data-puck]");
  var gateEl = $("[data-gate]");
  var gateTitle = $("[data-gate-title]");
  var gateText = $("[data-gate-text]");
  var gateGo = $("[data-gate-go]");
  var padBtns = Array.prototype.slice.call(document.querySelectorAll("[data-dir]"));
  var undoBtn = $("[data-undo]");
  var resetBtn = $("[data-reset]");
  var hintBtn = $("[data-hint]");
  var sideTitle = $("[data-side-title]");
  var roomsEl = $("[data-rooms]");
  var resultsEl = $("[data-results]");
  var resultsScore = $("[data-results-score]");
  var resultsTitle = $("[data-results-title]");
  var resultsSub = $("[data-results-sub]");
  var resultsRooms = $("[data-results-rooms]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");

  var bank = S.loadBank(window.CB_SLIPKEY);
  Array.prototype.forEach.call(document.querySelectorAll("[data-sk-icon]"), function (b) {
    b.insertAdjacentHTML("afterbegin", CB.ui.icon(b.getAttribute("data-sk-icon")));
  });
  var BAND_NAMES = { easy: "Easy", medium: "Medium", hard: "Hard" };

  // ---------- State ----------

  var levels = null;     // the three levels of the round
  var round = null;      // see slipkey-core.js, plus ids or seed
  var builtFor = "";     // which level the cells belong to
  var keyEls = [];       // key markers, by key number - 1
  var doorEl = null;
  var resetStash = null; // slides before the last Reset, so Undo can bring them back
  var leaving = false;   // the puck sliding out the door
  var swipe = null;

  var frame = CB.game.setup({
    id: "slipkey",
    scored: true,
    lowerBetter: true,
    formatScore: function (n) { return S.formatScore(n); },
    bestLabel: "Best over par",
    helpBuild: buildHelp,
    distTitle: "Daily slides over par",
    distLabels: ["Par", "+1–2", "+3–5", "+6–10", "+11 or more"],
    tools: [
      { id: "new", label: "New set", icon: "refresh", onClick: newPractice, title: "Make a new practice set" }
    ],
    canSwitch: function () {
      if (leaving) return false;
      saveRound();
      return true;
    },
    onMode: function () { loadRound(); },
    onNewDay: function () { loadRound(); },
    onPractice: newPractice
  });

  if (!S.usable(bank)) {
    stage.innerHTML = "";
    stage.appendChild(el("div", { className: "stage-message" }, [
      el("h2", { text: "The rooms didn't load" }),
      el("p", { text: "Try reloading the page." })
    ]));
    return;
  }

  function level() {
    return S.done(round) ? null : levels[round.at];
  }

  function state() {
    return S.stateOf(round, levels);
  }

  function playable() {
    return !!round && !S.done(round) && !round.between && !leaving;
  }

  function plural(n, one, many) {
    return n + " " + (n === 1 ? one : many);
  }

  function xy(cell, lv) {
    var w = (lv || level()).w;
    return [cell % w, Math.floor(cell / w)];
  }

  // ---------- Drawing the room ----------

  function levelKey() {
    return (levels[round.at] || {}).id + ":" + round.at;
  }

  function buildRoom() {
    cellsEl.innerHTML = "";
    keyEls = [];
    doorEl = null;
    builtFor = "";
    var lv = level();
    if (!lv) return;
    builtFor = levelKey();
    boardEl.style.setProperty("--w", String(lv.w));
    boardEl.style.setProperty("--h", String(lv.h));
    lv.cells.forEach(function (ch, i) {
      var cls = "sk-cell";
      if (i === lv.exit) cls += " sk-cell--door";
      else if (ch === "#") cls += " sk-cell--wall";
      var cell = el("div", { className: cls });
      if (i === lv.exit) {
        doorEl = el("span", { className: "sk-door" }, [el("span", { className: "sk-door__lock" })]);
        doorEl.classList.add("sk-door--" + doorSide(lv));
        cell.appendChild(doorEl);
      }
      cellsEl.appendChild(cell);
    });
    lv.keys.forEach(function (cell, k) {
      var p = [cell % lv.w, Math.floor(cell / lv.w)];
      var key = el("span", { className: "sk-key" }, [
        el("span", { className: "sk-key__ring" }),
        el("span", { className: "sk-key__num", text: String(k + 1) })
      ]);
      key.style.setProperty("--x", String(p[0]));
      key.style.setProperty("--y", String(p[1]));
      cellsEl.appendChild(key);
      keyEls.push(key);
    });
    puckEl.classList.remove("sk-puck--out");
    placePuck(state().pos, 0);
  }

  function doorSide(lv) {
    var p = [lv.exit % lv.w, Math.floor(lv.exit / lv.w)];
    return p[1] === 0 ? "U" : p[1] === lv.h - 1 ? "D" : p[0] === 0 ? "L" : "R";
  }

  // Puts the puck on a square; with a duration, it glides there. lv is
  // the level it's in, for the last slide out, when the round has moved on.
  function placePuck(cell, ms, lv) {
    var p = xy(cell, lv);
    var calm = CB.settings.reducedMotion();
    puckEl.style.setProperty("--slide", (calm ? 0 : ms) + "ms");
    puckEl.style.setProperty("--x", String(p[0]));
    puckEl.style.setProperty("--y", String(p[1]));
  }

  function renderRoom() {
    var lv = level();
    if (!lv) return;
    var s = state();
    keyEls.forEach(function (key, k) {
      key.classList.toggle("sk-key--got", k < s.got);
      key.classList.toggle("sk-key--next", k === s.got);
    });
    var open = s.got === lv.keys.length;
    if (doorEl) {
      doorEl.classList.toggle("sk-door--open", open);
      doorEl.parentNode.classList.toggle("sk-cell--open", open);
    }
    boardEl.setAttribute("aria-label", "Room, " + (lv.w - 2) + " by " + (lv.h - 2) + ". " + where(s.pos) + ". " + keysLine(s.got, lv) + ".");
    renderHint();
  }

  function where(cell) {
    var p = xy(cell);
    return "You're in row " + p[1] + ", column " + p[0];
  }

  function keysLine(got, lv) {
    var total = lv.keys.length;
    if (got === total) return "The door is open";
    return "Next key: " + (got + 1) + " of " + total;
  }

  function renderHint() {
    var d = round && round.hint && playable() ? round.hint : "";
    padBtns.forEach(function (b) { b.classList.toggle("sk-pad__btn--hint", b.getAttribute("data-dir") === d); });
    ghostEl.hidden = !d;
    if (!d) return;
    var s = state();
    var r = S.slide(level(), s.pos, s.got, d);
    var p = xy(r.pos);
    ghostEl.style.setProperty("--x", String(p[0]));
    ghostEl.style.setProperty("--y", String(p[1]));
    var from = xy(s.pos);
    ghostEl.style.setProperty("--dx", String(from[0] - p[0]));
    ghostEl.style.setProperty("--dy", String(from[1] - p[1]));
  }

  // ---------- Sliding ----------

  function go(d) {
    if (!playable()) return;
    var lv = level();
    var res = S.play(round, levels, d);
    if (!res) {
      CB.fx.shake(puckEl);
      CB.ui.announce("Can't slide " + S.NAMES[d] + ".");
      return;
    }
    resetStash = null;
    var ms = Math.min(380, 70 + res.path.length * 45);
    if (res.out) {
      leaving = true;
      saveRound();
      placePuck(res.path[res.path.length - 1], ms, lv);
      puckEl.classList.add("sk-puck--out");
      ghostEl.hidden = true;
      padBtns.forEach(function (b) { b.classList.remove("sk-pad__btn--hint"); });
      var r = round.results[round.results.length - 1];
      var n = round.results.length;
      CB.sound.play("good");
      CB.ui.announce("Out the door. Room " + n + " cleared in " + plural(r.moves, "slide", "slides") + ". Par " + lv.par + ".");
      frame.setProgress(round.at, S.ROUND);
      var calm = CB.settings.reducedMotion();
      window.setTimeout(function () {
        leaving = false;
        render();
        if (S.done(round)) {
          finish(false);
          resultsTitle.focus({ preventScroll: true });
        } else {
          frame.markPlaying("Room " + (round.at + 1) + " of 3");
          gateGo.focus({ preventScroll: true });
        }
      }, calm ? 250 : ms + 450);
      return;
    }
    saveRound();
    placePuck(state().pos, ms);
    CB.sound.play(res.picked ? "select" : "tap");
    if (res.picked) {
      var k = res.got - 1;
      if (keyEls[k] && !CB.settings.reducedMotion()) window.setTimeout(function () { CB.fx.pop(keyEls[k], 1.3); }, ms * 0.6);
    }
    renderRoom();
    renderStatus();
    renderControls();
    frame.markPlaying("Room " + (round.at + 1) + " of 3");
    var text = "Slid " + S.NAMES[d] + " " + plural(res.path.length, "square", "squares") + ".";
    if (res.picked) text += " Picked up key " + res.got + "." + (res.got === lv.keys.length ? " The door is open." : "");
    CB.ui.announce(text + " " + plural(round.history.length, "slide", "slides") + ". " + openWays() + ".");
  }

  // Which ways the puck can slide from here, for screen readers.
  function openWays() {
    var s = state();
    var ways = S.ORDER.filter(function (d) { return S.slide(level(), s.pos, s.got, d).moved; }).map(function (d) { return S.NAMES[d]; });
    return ways.length ? "You can slide " + ways.join(", ") : "You're stuck; undo or reset";
  }

  padBtns.forEach(function (b) {
    b.addEventListener("click", function () { go(b.getAttribute("data-dir")); });
  });

  var KEYS = { ArrowUp: "U", ArrowDown: "D", ArrowLeft: "L", ArrowRight: "R" };

  // Arrow keys slide from anywhere on the page, except inside groups that
  // use them for their own buttons.
  document.addEventListener("keydown", function (event) {
    if (!playable() || frame.paused || CB.ui.shouldIgnoreKey(event)) return;
    var d = KEYS[event.key];
    if (d) {
      if (event.target.closest && event.target.closest("[role=radiogroup], [role=tablist], .game-head__modes")) return;
      event.preventDefault();
      go(d);
    } else if ((event.key === "u" || event.key === "U" || event.key === "Backspace") && !undoBtn.disabled) {
      event.preventDefault();
      undoBtn.click();
    }
  });

  // Swipes on the board, or a click: a click slides toward the side of the
  // puck it lands on.
  boardEl.addEventListener("pointerdown", function (event) {
    if (!playable() || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    try { boardEl.setPointerCapture(event.pointerId); } catch (e) { /* not supported */ }
  });

  boardEl.addEventListener("pointerup", function (event) {
    if (!swipe || swipe.id !== event.pointerId) return;
    var dx = event.clientX - swipe.x;
    var dy = event.clientY - swipe.y;
    swipe = null;
    if (!playable()) return;
    var cell = boardEl.getBoundingClientRect().width / level().w;
    if (Math.hypot(dx, dy) < 18) {
      var r = puckEl.getBoundingClientRect();
      dx = event.clientX - (r.left + r.width / 2);
      dy = event.clientY - (r.top + r.height / 2);
      if (Math.max(Math.abs(dx), Math.abs(dy)) < cell * 0.5) return;
    }
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "R" : "L") : (dy > 0 ? "D" : "U"));
  });

  boardEl.addEventListener("pointercancel", function () { swipe = null; });

  // ---------- Undo, reset, hint ----------

  undoBtn.addEventListener("click", function () {
    if (!playable()) return;
    if (!round.history.length && resetStash) {
      round.history = resetStash;
      resetStash = null;
      CB.ui.announce("Reset undone. " + plural(round.history.length, "slide", "slides") + ".");
    } else if (S.undo(round)) {
      CB.ui.announce("Undone. " + plural(round.history.length, "slide", "slides") + ". " + openWays() + ".");
    } else {
      return;
    }
    saveRound();
    CB.sound.play("select");
    placePuck(state().pos, 160);
    renderRoom();
    renderStatus();
    renderControls();
  });

  resetBtn.addEventListener("click", function () {
    if (!playable() || !round.history.length) return;
    resetStash = round.history;
    round.history = "";
    round.hint = "";
    saveRound();
    CB.sound.play("select");
    placePuck(state().pos, 200);
    renderRoom();
    renderStatus();
    renderControls();
    CB.ui.announce("Back to the start. Undo brings your slides back.");
  });

  hintBtn.addEventListener("click", function () {
    if (!playable()) return;
    var before = S.totalHints(round);
    var d = S.takeHint(round, levels);
    if (!d) return;
    var charged = S.totalHints(round) > before;
    saveRound();
    renderRoom();
    renderStatus();
    renderControls();
    if (charged) CB.sound.play("select");
    CB.ui.announce("Hint: slide " + S.NAMES[d] + "." + (charged ? " That counts as one extra slide." : ""));
  });

  // ---------- Next room and the end ----------

  gateGo.addEventListener("click", function () {
    if (!round || !round.between || leaving) return;
    round.between = false;
    resetStash = null;
    saveRound();
    render();
    boardEl.focus({ preventScroll: true });
  });

  function finish(silent) {
    var over = S.overPar(round, levels);
    var hints = S.totalHints(round);
    var line = over <= 0 ? "Par on every room" : S.formatScore(over) + " over par";
    var share = [frame.shareTitle(), "🔑 " + line].concat(S.shareLines(round, levels), [frame.shareUrl()]).filter(Boolean).join("\n");
    frame.finish({
      won: true,
      score: over,
      bucket: S.bucket(over),
      title: S.verdictTitle(over),
      text: over <= 0 ? "You cleared all three rooms in par." : "You cleared all three rooms, " + over + (over === 1 ? " slide" : " slides") + " over par" + (hints ? ", counting " + plural(hints, "hint", "hints") : "") + ".",
      share: share,
      detail: over <= 0 ? "Cleared on par" : "Cleared, " + S.formatScore(over) + " over par",
      silent: silent,
      delay: 700
    });
  }

  // ---------- Saving and loading ----------

  function saveRound() {
    if (!round) return;
    var data = { at: round.at, history: round.history, hints: round.hints, hint: round.hint, results: round.results, between: round.between };
    if (frame.mode === "daily") {
      data.day = frame.today;
      data.ids = round.ids;
      CB.store.set("slipkey:daily", data);
    } else {
      data.seed = round.seed;
      CB.store.set("slipkey:practice", data);
    }
  }

  function newSeed() {
    return Math.floor(Math.random() * 2176782336).toString(36);
  }

  function dealPractice() {
    var seed = newSeed();
    levels = S.practiceLevels(seed);
    round = S.freshRound();
    round.seed = seed;
  }

  function loadRound() {
    leaving = false;
    resetStash = null;
    swipe = null;
    if (frame.mode === "daily") {
      var ids = S.dailyIds(bank, frame.today);
      levels = ids.map(function (id) { return bank.byId[id]; });
      var saved = CB.store.get("slipkey:daily", null);
      var same = saved && typeof saved === "object" && saved.day === frame.today && Array.isArray(saved.ids) && saved.ids.join() === ids.join();
      round = same ? S.cleanRound(saved, levels) : null;
      if (!round) round = S.freshRound();
      round.ids = ids;
      frame.setLabel(frame.dailyLabel());
    } else {
      var raw = CB.store.get("slipkey:practice", null);
      round = null;
      if (raw && typeof raw === "object" && typeof raw.seed === "string" && /^[0-9a-z]{1,8}$/.test(raw.seed)) {
        levels = S.practiceLevels(raw.seed);
        round = S.cleanRound(raw, levels);
        if (round) round.seed = raw.seed;
      }
      if (!round) dealPractice();
      frame.setLabel("Practice set");
    }
    frame.clearFinished();
    saveRound();
    builtFor = "";
    render();
    if (S.done(round)) finish(true);
  }

  function newPractice() {
    if (leaving) return;
    if (frame.mode !== "practice") {
      var raw = CB.store.get("slipkey:practice", null);
      if (raw && typeof raw === "object" && raw.at >= S.ROUND) CB.store.set("slipkey:practice", null);
      frame.setMode("practice");
    } else {
      dealPractice();
      resetStash = null;
      frame.clearFinished();
      saveRound();
      builtFor = "";
      render();
    }
    if (playable()) boardEl.focus({ preventScroll: true });
  }

  // ---------- Drawing ----------

  function renderStatus() {
    var lv = level();
    levelEl.textContent = lv ? "Room " + (round.at + 1) + " of 3" : "";
    countEl.innerHTML = "";
    if (!lv) return;
    var s = state();
    countEl.appendChild(el("span", { className: "sk-count__item" }, [
      el("span", { className: "sk-count__label", text: "Slides " }),
      el("strong", { text: String(s.moves) })
    ]));
    countEl.appendChild(el("span", { className: "sk-count__item" }, [
      el("span", { className: "sk-count__label", text: "Par " }),
      el("strong", { text: String(lv.par) })
    ]));
  }

  function roomItems(list) {
    list.innerHTML = "";
    levels.forEach(function (lv, i) {
      var r = round.results[i];
      var status;
      var cls = "sk-room";
      if (r) {
        status = plural(r.moves, "slide", "slides") + (r.hints ? ", " + plural(r.hints, "hint", "hints") : "") + (r.moves <= lv.par ? ", on par" : "");
        cls += " sk-room--done";
      } else if (i === round.at && !round.between) {
        status = "Now";
        cls += " sk-room--now";
      } else {
        status = i === round.at ? "Up next" : "Waiting";
      }
      var markCls = "sk-room__mark";
      if (r) markCls += " sk-room__mark--" + (r.moves <= lv.par ? "par" : r.moves <= lv.par + 2 ? "near" : "over");
      list.appendChild(el("li", { className: cls }, [
        el("span", { className: markCls, "aria-hidden": "true" }),
        el("span", { className: "sk-room__name" }, [
          el("strong", { text: BAND_NAMES[lv.band] }),
          el("span", { className: "sk-room__par", text: "par " + lv.par + ", " + plural(lv.keys.length, "key", "keys") })
        ]),
        el("span", { className: "sk-room__status", text: status })
      ]));
    });
  }

  function renderGate() {
    var gated = round.between;
    gateEl.hidden = !gated;
    boardEl.classList.toggle("sk-board--hidden", gated);
    if (gated) {
      boardEl.setAttribute("aria-hidden", "true");
      boardEl.tabIndex = -1;
      var n = round.results.length;
      var r = round.results[n - 1];
      gateTitle.textContent = "Room " + n + " cleared";
      gateText.textContent = plural(r.moves, "slide", "slides") + ", par " + levels[n - 1].par + ".";
      gateGo.textContent = "Next room: " + BAND_NAMES[levels[round.at].band].toLowerCase();
    } else {
      boardEl.removeAttribute("aria-hidden");
      boardEl.tabIndex = 0;
    }
  }

  function renderControls() {
    var on = playable();
    padBtns.forEach(function (b) { b.disabled = !on; });
    undoBtn.disabled = !on || (!round.history.length && !resetStash);
    resetBtn.disabled = !on || !round.history.length;
    hintBtn.disabled = !on;
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  function renderResults() {
    var over = S.overPar(round, levels);
    var slides = round.results.reduce(function (n, r) { return n + r.moves; }, 0);
    var par = levels.reduce(function (n, lv) { return n + lv.par; }, 0);
    var hints = S.totalHints(round);
    resultsScore.innerHTML = "";
    resultsScore.appendChild(el("strong", { text: S.formatScore(over) }));
    resultsScore.appendChild(el("span", { text: over <= 0 ? "every room" : "over par" }));
    resultsTitle.textContent = S.verdictTitle(over);
    resultsSub.textContent = plural(slides, "slide", "slides") + " in all, against a par of " + par + (hints ? ", plus " + plural(hints, "hint", "hints") : "") + ".";
    roomItems(resultsRooms);
    againBtn.textContent = frame.mode === "practice" ? "New set" : "Play a practice set";
  }

  function render() {
    var over = S.done(round);
    layoutEl.hidden = over;
    resultsEl.hidden = !over;
    frame.setProgress(round.at, S.ROUND);
    sideTitle.textContent = frame.mode === "daily" ? "Today's rooms" : "Practice set";
    if (over) {
      renderResults();
      renderControls();
      return;
    }
    if (builtFor !== levelKey()) buildRoom();
    else placePuck(state().pos, 0);
    renderRoom();
    renderStatus();
    roomItems(roomsEl);
    renderGate();
    renderControls();
  }

  againBtn.addEventListener("click", newPractice);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  CB.ui.setFocusFallback(boardEl);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Slide out of each room through its door." }));
    var list = el("ul", { className: "sk-help-list" });
    [
      "Arrow keys, swipes, or the arrow buttons send you sliding until something stops you.",
      "Slide over the keys in number order. The door opens once you have them all.",
      "Par is the fewest slides possible. A hint counts as one extra.",
      "Three rooms a day, easy to hard."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
  }

  // ---------- Start ----------

  loadRound();
  if (!frame.firstVisit() && S.done(round)) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen()) {
    if (playable()) boardEl.focus({ preventScroll: true });
    else if (round.between) gateGo.focus({ preventScroll: true });
  }
})();
