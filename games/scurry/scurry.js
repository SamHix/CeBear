/*
 * Scurry: pick up every coin in a maze while a chaser closes in, one step
 * for every two of yours. Three mazes a day. Rules, solving, and maze
 * making live in scurry-core.js and the daily mazes in levels.js; this
 * file draws the maze and handles arrows, swipes, clicks, the pad, saving,
 * and results.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var S = window.ScurryCore;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "scurry" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var layoutEl = $("[data-layout]");
  var levelEl = $("[data-level]");
  var countEl = $("[data-count]");
  var boardEl = $("[data-board]");
  var cellsEl = $("[data-cells]");
  var ghostEl = $("[data-ghost]");
  var runnerEl = $("[data-runner]");
  var chaserEl = $("[data-chaser]");
  var gateEl = $("[data-gate]");
  var gateTitle = $("[data-gate-title]");
  var gateText = $("[data-gate-text]");
  var gateGo = $("[data-gate-go]");
  var padBtns = Array.prototype.slice.call(document.querySelectorAll("[data-dir]"));
  var undoBtn = $("[data-undo]");
  var resetBtn = $("[data-reset]");
  var hintBtn = $("[data-hint]");
  var sideTitle = $("[data-side-title]");
  var mazesEl = $("[data-mazes]");
  var resultsEl = $("[data-results]");
  var resultsScore = $("[data-results-score]");
  var resultsTitle = $("[data-results-title]");
  var resultsSub = $("[data-results-sub]");
  var resultsMazes = $("[data-results-mazes]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");

  var bank = S.loadBank(window.CB_SCURRY);
  Array.prototype.forEach.call(document.querySelectorAll("[data-sc-icon]"), function (b) {
    b.insertAdjacentHTML("afterbegin", CB.ui.icon(b.getAttribute("data-sc-icon")));
  });
  var BAND_NAMES = { easy: "Easy", medium: "Medium", hard: "Hard" };
  var STEP_MS = 130;

  // ---------- State ----------

  var levels = null;     // the three mazes of the round
  var round = null;      // see scurry-core.js, plus ids or seed
  var builtFor = "";     // which maze the cells belong to
  var coinEls = [];      // coin markers, by coin number
  var resetStash = null; // steps before the last Reset, so Undo can bring them back
  var clearing = false;  // the last coin just picked up; the next maze is on its way
  var swipe = null;

  var frame = CB.game.setup({
    id: "scurry",
    scored: true,
    lowerBetter: true,
    formatScore: function (n) { return S.formatScore(n); },
    bestLabel: "Best over par",
    helpBuild: buildHelp,
    distTitle: "Daily steps over par",
    distLabels: ["Par", "+1–4", "+5–10", "+11–20", "+21 or more"],
    tools: [
      { id: "new", label: "New set", icon: "refresh", onClick: newPractice, title: "Make a new practice set" }
    ],
    canSwitch: function () {
      if (clearing) return false;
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
      el("h2", { text: "The mazes didn't load" }),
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
    return !!round && !S.done(round) && !round.between && !clearing;
  }

  function plural(n, one, many) {
    return n + " " + (n === 1 ? one : many);
  }

  // A floor number to [column, row] inside the outer wall, which the
  // board's border draws.
  function xy(f, lv) {
    lv = lv || level();
    var cell = lv.nav.floor[f];
    return [cell % lv.w - 1, Math.floor(cell / lv.w) - 1];
  }

  function coinsLeft(s, lv) {
    var n = 0;
    for (var i = 0; i < lv.coins.length; i++) if (s.left & (1 << i)) n++;
    return n;
  }

  // ---------- Drawing the maze ----------

  function levelKey() {
    return (levels[round.at] || {}).id + ":" + round.at;
  }

  function buildMaze() {
    cellsEl.innerHTML = "";
    coinEls = [];
    builtFor = "";
    var lv = level();
    if (!lv) return;
    builtFor = levelKey();
    boardEl.style.setProperty("--w", String(lv.w - 2));
    boardEl.style.setProperty("--h", String(lv.h - 2));
    lv.cells.forEach(function (ch, i) {
      var x = i % lv.w;
      var y = Math.floor(i / lv.w);
      if (x === 0 || y === 0 || x === lv.w - 1 || y === lv.h - 1) return;
      var cls = "sc-cell";
      if (ch === "#") {
        cls += " sc-cell--wall";
        // Round off the corners where the wall doesn't continue, so the
        // walls read as one shape.
        var wall = function (dx, dy) {
          return lv.cells[(y + dy) * lv.w + x + dx] === "#";
        };
        var up = wall(0, -1);
        var down = wall(0, 1);
        var left = wall(-1, 0);
        var right = wall(1, 0);
        if (!up && !left) cls += " sc-cell--tl";
        if (!up && !right) cls += " sc-cell--tr";
        if (!down && !left) cls += " sc-cell--bl";
        if (!down && !right) cls += " sc-cell--br";
      }
      cellsEl.appendChild(el("div", { className: cls }));
    });
    lv.coins.forEach(function (cell) {
      var coin = el("span", { className: "sc-coin" });
      coin.style.setProperty("--x", String(cell % lv.w - 1));
      coin.style.setProperty("--y", String(Math.floor(cell / lv.w) - 1));
      cellsEl.appendChild(coin);
      coinEls.push(coin);
    });
    runnerEl.classList.remove("sc-runner--home");
    var s = state();
    place(runnerEl, s.p, 0, 0);
    place(chaserEl, s.c, 0, 0);
  }

  // Puts a piece on a square; with a duration, it glides there after lag ms.
  function place(piece, f, ms, lag, lv) {
    var p = xy(f, lv);
    var calm = CB.settings.reducedMotion();
    piece.style.setProperty("--step", (calm ? 0 : ms) + "ms");
    piece.style.setProperty("--lag", (calm ? 0 : lag) + "ms");
    piece.style.setProperty("--x", String(p[0]));
    piece.style.setProperty("--y", String(p[1]));
  }

  function renderMaze() {
    var lv = level();
    if (!lv) return;
    var s = state();
    coinEls.forEach(function (coin, i) { coin.classList.toggle("sc-coin--got", !(s.left & (1 << i))); });
    var ready = S.chaserNext(s) && !s.caught;
    chaserEl.classList.toggle("sc-chaser--ready", ready);
    boardEl.classList.toggle("sc-board--caught", s.caught);
    boardEl.setAttribute("aria-label", "Maze, " + (lv.w - 2) + " by " + (lv.h - 2) + ". " + where(s) + ". " + plural(coinsLeft(s, lv), "coin", "coins") + " left." + (s.caught ? " You've been caught." : ""));
    renderHint();
  }

  function rowCol(f) {
    var p = xy(f);
    return "row " + (p[1] + 1) + ", column " + (p[0] + 1);
  }

  function where(s) {
    return "You're in " + rowCol(s.p) + "; the chaser is in " + rowCol(s.c) + ", " + plural(level().nav.dist[s.p][s.c], "step", "steps") + " away";
  }

  function turnLine(s) {
    return S.chaserNext(s) ? "The chaser moves after your next step" : "The chaser waits after your next step";
  }

  function renderHint() {
    var d = round && round.hint && playable() ? round.hint : "";
    padBtns.forEach(function (b) { b.classList.toggle("sc-pad__btn--hint", b.getAttribute("data-dir") === d); });
    ghostEl.hidden = !d;
    if (!d) return;
    var s = state();
    var r = S.step(level(), s, d);
    var p = xy(r.p);
    ghostEl.style.setProperty("--x", String(p[0]));
    ghostEl.style.setProperty("--y", String(p[1]));
  }

  // ---------- Stepping ----------

  function go(d) {
    if (!playable()) return;
    var lv = level();
    var before = state();
    if (before.caught) {
      CB.fx.shake(boardEl);
      CB.ui.announce("You've been caught. Undo to step back.");
      return;
    }
    var res = S.play(round, levels, d);
    if (!res) {
      CB.fx.shake(runnerEl);
      CB.ui.announce("Wall to the " + S.NAMES[d] + ".");
      return;
    }
    resetStash = null;
    place(runnerEl, res.p, STEP_MS, 0, lv);
    if (res.chased) place(chaserEl, res.c, STEP_MS, STEP_MS * 0.6, lv);
    if (res.picked >= 0 && coinEls[res.picked]) {
      var coin = coinEls[res.picked];
      window.setTimeout(function () {
        coin.classList.add("sc-coin--got");
        if (!CB.settings.reducedMotion()) CB.fx.pop(runnerEl, 1.2);
      }, CB.settings.reducedMotion() ? 0 : STEP_MS * 0.7);
    }
    if (res.won) {
      clearing = true;
      saveRound();
      ghostEl.hidden = true;
      padBtns.forEach(function (b) { b.classList.remove("sc-pad__btn--hint"); });
      runnerEl.classList.add("sc-runner--home");
      var r = round.results[round.results.length - 1];
      var n = round.results.length;
      CB.sound.play("good");
      CB.ui.announce("Every coin picked up. Maze " + n + " cleared in " + plural(r.moves, "step", "steps") + ". Par " + lv.par + ".");
      frame.setProgress(round.at, S.ROUND);
      var calm = CB.settings.reducedMotion();
      window.setTimeout(function () {
        clearing = false;
        render();
        if (S.done(round)) {
          finish(false);
          resultsTitle.focus({ preventScroll: true });
        } else {
          frame.markPlaying("Maze " + (round.at + 1) + " of 3");
          gateGo.focus({ preventScroll: true });
        }
      }, calm ? 250 : 800);
      return;
    }
    saveRound();
    renderMaze();
    renderStatus();
    renderControls();
    frame.markPlaying("Maze " + (round.at + 1) + " of 3");
    if (res.caught) {
      CB.sound.play("bad");
      window.setTimeout(function () { CB.fx.shake(boardEl); }, CB.settings.reducedMotion() ? 0 : STEP_MS * 1.6);
      CB.ui.announce("Stepped " + S.NAMES[d] + ". Caught! Undo to step back, or reset the maze.");
      undoBtn.focus({ preventScroll: true });
      return;
    }
    CB.sound.play(res.picked >= 0 ? "select" : "tap");
    var s = state();
    var text = "Stepped " + S.NAMES[d] + ".";
    if (res.picked >= 0) text += " Picked up a coin, " + coinsLeft(s, lv) + " left.";
    text += res.chased ? " The chaser moved to " + rowCol(s.c) + ", " : " The chaser is ";
    text += plural(lv.nav.dist[s.p][s.c], "step", "steps") + " away.";
    CB.ui.announce(text + " " + openWays() + ".");
  }

  // Which ways you can step from here, for screen readers.
  function openWays() {
    var s = state();
    var ways = S.ORDER.filter(function (d) { return S.step(level(), s, d).moved; }).map(function (d) { return S.NAMES[d]; });
    return "You can step " + ways.join(", ");
  }

  padBtns.forEach(function (b) {
    b.addEventListener("click", function () { go(b.getAttribute("data-dir")); });
  });

  var KEYS = { ArrowUp: "U", ArrowDown: "D", ArrowLeft: "L", ArrowRight: "R" };

  // Arrow keys step from anywhere on the page, except inside groups that
  // use them for their own buttons. Holding a key down takes one step, so
  // you never run into the chaser by accident.
  document.addEventListener("keydown", function (event) {
    if (!playable() || frame.paused || CB.ui.shouldIgnoreKey(event)) return;
    var d = KEYS[event.key];
    if (d) {
      if (event.target.closest && event.target.closest("[role=radiogroup], [role=tablist], .game-head__modes")) return;
      event.preventDefault();
      if (!event.repeat) go(d);
    } else if ((event.key === "u" || event.key === "U" || event.key === "Backspace") && !undoBtn.disabled) {
      event.preventDefault();
      undoBtn.click();
    }
  });

  // Swipes on the board, or a click: a click steps toward the side of you
  // it lands on.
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
      var r = runnerEl.getBoundingClientRect();
      dx = event.clientX - (r.left + r.width / 2);
      dy = event.clientY - (r.top + r.height / 2);
      if (Math.max(Math.abs(dx), Math.abs(dy)) < cell * 0.5) return;
    }
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "R" : "L") : (dy > 0 ? "D" : "U"));
  });

  boardEl.addEventListener("pointercancel", function () { swipe = null; });

  // ---------- Undo, reset, hint ----------

  function settle(ms) {
    var s = state();
    place(runnerEl, s.p, ms, 0);
    place(chaserEl, s.c, ms, 0);
  }

  undoBtn.addEventListener("click", function () {
    if (!playable()) return;
    if (!round.history.length && resetStash) {
      round.history = resetStash;
      resetStash = null;
      CB.ui.announce("Reset undone. " + plural(round.history.length, "step", "steps") + ".");
    } else if (S.undo(round)) {
      CB.ui.announce("Undone. " + plural(round.history.length, "step", "steps") + ". " + where(state()) + ". " + openWays() + ".");
    } else {
      return;
    }
    saveRound();
    CB.sound.play("select");
    settle(160);
    renderMaze();
    renderStatus();
    renderControls();
    if (document.activeElement === undoBtn && undoBtn.disabled) boardEl.focus({ preventScroll: true });
  });

  resetBtn.addEventListener("click", function () {
    if (!playable() || !round.history.length) return;
    resetStash = round.history;
    round.history = "";
    round.hint = "";
    saveRound();
    CB.sound.play("select");
    settle(200);
    renderMaze();
    renderStatus();
    renderControls();
    CB.ui.announce("Back to the start. Undo brings your steps back.");
  });

  hintBtn.addEventListener("click", function () {
    if (!playable()) return;
    var before = S.totalHints(round);
    var d = S.takeHint(round, levels);
    if (!d) return;
    var charged = S.totalHints(round) > before;
    saveRound();
    renderMaze();
    renderStatus();
    renderControls();
    if (charged) CB.sound.play("select");
    CB.ui.announce("Hint: step " + S.NAMES[d] + "." + (charged ? " That counts as one extra step." : ""));
  });

  // ---------- Next maze and the end ----------

  gateGo.addEventListener("click", function () {
    if (!round || !round.between || clearing) return;
    round.between = false;
    resetStash = null;
    saveRound();
    render();
    boardEl.focus({ preventScroll: true });
  });

  function finish(silent) {
    var over = S.overPar(round, levels);
    var hints = S.totalHints(round);
    var line = over <= 0 ? "Par on every maze" : S.formatScore(over) + " over par";
    var share = [frame.shareTitle(), "🪙 " + line].concat(S.shareLines(round, levels), [frame.shareUrl()]).filter(Boolean).join("\n");
    frame.finish({
      won: true,
      score: over,
      bucket: S.bucket(over),
      title: S.verdictTitle(over),
      text: over <= 0 ? "You cleared all three mazes in par." : "You cleared all three mazes, " + over + (over === 1 ? " step" : " steps") + " over par" + (hints ? ", counting " + plural(hints, "hint", "hints") : "") + ".",
      share: share,
      detail: over <= 0 ? "Cleared on par" : "Cleared, " + S.formatScore(over) + " over par",
      silent: silent,
      delay: 700
    });
  }

  // ---------- Saving and loading ----------

  function saveRound() {
    if (!round) return;
    var data = { at: round.at, history: round.history, hints: round.hints, hint: round.hint, catches: round.catches, results: round.results, between: round.between };
    if (frame.mode === "daily") {
      data.day = frame.today;
      data.ids = round.ids;
      CB.store.set("scurry:daily", data);
    } else {
      data.seed = round.seed;
      CB.store.set("scurry:practice", data);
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
    clearing = false;
    resetStash = null;
    swipe = null;
    if (frame.mode === "daily") {
      var ids = S.dailyIds(bank, frame.today);
      levels = ids.map(function (id) { return bank.byId[id]; });
      var saved = CB.store.get("scurry:daily", null);
      var same = saved && typeof saved === "object" && saved.day === frame.today && Array.isArray(saved.ids) && saved.ids.join() === ids.join();
      round = same ? S.cleanRound(saved, levels) : null;
      if (!round) round = S.freshRound();
      round.ids = ids;
      frame.setLabel(frame.dailyLabel());
    } else {
      var raw = CB.store.get("scurry:practice", null);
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
    if (clearing) return;
    if (frame.mode !== "practice") {
      var raw = CB.store.get("scurry:practice", null);
      if (raw && typeof raw === "object" && raw.at >= S.ROUND) CB.store.set("scurry:practice", null);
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

  function chip(label, value, extra) {
    return el("span", { className: "sc-count__item" + (extra ? " " + extra : "") }, [
      el("span", { className: "sc-count__label", text: label }),
      el("strong", { text: value })
    ]);
  }

  function renderStatus() {
    var lv = level();
    levelEl.textContent = lv ? "Maze " + (round.at + 1) + " of 3" : "";
    countEl.innerHTML = "";
    if (!lv) return;
    var s = state();
    countEl.appendChild(chip("Steps ", String(s.n)));
    countEl.appendChild(chip("Par ", String(lv.par)));
    // Whose turn: two pips, one filled for each of your steps since the
    // chaser last moved. Both filled means it moves after your next step.
    var turn = el("span", { className: "sc-turn" + (s.caught ? " sc-turn--caught" : S.chaserNext(s) ? " sc-turn--ready" : "") }, [
      el("span", { className: "sc-turn__face", "aria-hidden": "true" }),
      el("span", { className: "sc-turn__pips", "aria-hidden": "true" }, [
        el("span", { className: "sc-turn__pip sc-turn__pip--on" }),
        el("span", { className: "sc-turn__pip" + (S.chaserNext(s) ? " sc-turn__pip--on" : "") })
      ]),
      el("span", { className: "sc-turn__text", text: s.caught ? "Caught" : S.chaserNext(s) ? "Moves next" : "Waits" }),
      el("span", { className: "visually-hidden", text: s.caught ? ". Undo to step back." : ". " + turnLine(s) + "." })
    ]);
    countEl.appendChild(turn);
  }

  function mazeItems(list) {
    list.innerHTML = "";
    levels.forEach(function (lv, i) {
      var r = round.results[i];
      var status;
      var cls = "sc-maze";
      if (r) {
        status = plural(r.moves, "step", "steps") + (r.hints ? ", " + plural(r.hints, "hint", "hints") : "") + (r.moves <= lv.par ? ", on par" : "");
        cls += " sc-maze--done";
      } else if (i === round.at && !round.between) {
        status = "Now";
        cls += " sc-maze--now";
      } else {
        status = i === round.at ? "Up next" : "Waiting";
      }
      var markCls = "sc-maze__mark";
      if (r) markCls += " sc-maze__mark--" + (r.moves <= lv.par ? "par" : r.moves <= lv.par + 4 ? "near" : "over");
      list.appendChild(el("li", { className: cls }, [
        el("span", { className: markCls, "aria-hidden": "true" }),
        el("span", { className: "sc-maze__name" }, [
          el("strong", { text: BAND_NAMES[lv.band] }),
          el("span", { className: "sc-maze__par", text: "par " + lv.par + ", " + plural(lv.coins.length, "coin", "coins") })
        ]),
        el("span", { className: "sc-maze__status", text: status })
      ]));
    });
  }

  function renderGate() {
    var gated = round.between;
    gateEl.hidden = !gated;
    boardEl.classList.toggle("sc-board--hidden", gated);
    if (gated) {
      boardEl.setAttribute("aria-hidden", "true");
      boardEl.tabIndex = -1;
      var n = round.results.length;
      var r = round.results[n - 1];
      gateTitle.textContent = "Maze " + n + " cleared";
      gateText.textContent = plural(r.moves, "step", "steps") + ", par " + levels[n - 1].par + ".";
      gateGo.textContent = "Next maze: " + BAND_NAMES[levels[round.at].band].toLowerCase();
    } else {
      boardEl.removeAttribute("aria-hidden");
      boardEl.tabIndex = 0;
    }
  }

  function renderControls() {
    var on = playable();
    var caught = on && state().caught;
    padBtns.forEach(function (b) { b.disabled = !on || caught; });
    undoBtn.disabled = !on || (!round.history.length && !resetStash);
    undoBtn.classList.toggle("sc-tool--urge", caught);
    resetBtn.disabled = !on || !round.history.length;
    hintBtn.disabled = !on || caught;
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  function renderResults() {
    var over = S.overPar(round, levels);
    var steps = round.results.reduce(function (n, r) { return n + r.moves; }, 0);
    var par = levels.reduce(function (n, lv) { return n + lv.par; }, 0);
    var hints = S.totalHints(round);
    var catches = S.totalCatches(round);
    resultsScore.innerHTML = "";
    resultsScore.appendChild(el("strong", { text: S.formatScore(over) }));
    resultsScore.appendChild(el("span", { text: over <= 0 ? "every maze" : "over par" }));
    resultsTitle.textContent = S.verdictTitle(over);
    resultsSub.textContent = plural(steps, "step", "steps") + " in all, against a par of " + par + (hints ? ", plus " + plural(hints, "hint", "hints") : "") +
      (catches ? ". Caught " + (catches === 1 ? "once" : catches + " times") + " along the way" : "") + ".";
    mazeItems(resultsMazes);
    againBtn.textContent = frame.mode === "practice" ? "New set" : "Play a practice set";
  }

  function render() {
    var over = S.done(round);
    layoutEl.hidden = over;
    resultsEl.hidden = !over;
    frame.setProgress(round.at, S.ROUND);
    sideTitle.textContent = frame.mode === "daily" ? "Today's mazes" : "Practice set";
    if (over) {
      renderResults();
      renderControls();
      return;
    }
    if (builtFor !== levelKey()) buildMaze();
    else settle(0);
    renderMaze();
    renderStatus();
    mazeItems(mazesEl);
    renderGate();
    renderControls();
  }

  againBtn.addEventListener("click", newPractice);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  CB.ui.setFocusFallback(boardEl);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Pick up every coin in the maze without getting caught." }));
    var list = el("ul", { className: "sc-help-list" });
    [
      "Arrow keys, swipes, or the arrow buttons move you one square.",
      "After every second step of yours, the chaser takes one step toward you by the shortest way.",
      "Caught? Undo and try another way. Par is the fewest steps possible; a hint counts as one extra.",
      "Three mazes a day, easy to hard."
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
