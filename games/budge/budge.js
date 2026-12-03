/*
 * Budge: slide cars and trucks out of the way so your car can drive out.
 * Three jams a day on one clock. Rules, solving, and saving checks live
 * in budge-core.js and the jams in puzzles.js; this file draws the lot and
 * handles dragging, clicking, the keyboard, the clock, and results.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var B = window.BudgeCore;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "budge" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var layoutEl = $("[data-layout]");
  var clockEl = $("[data-clock]");
  var countEl = $("[data-count]");
  var lotEl = $("[data-lot]");
  var gridEl = $("[data-grid]");
  var gateEl = $("[data-gate]");
  var gateTitle = $("[data-gate-title]");
  var gateText = $("[data-gate-text]");
  var gateGo = $("[data-gate-go]");
  var undoBtn = $("[data-undo]");
  var resetBtn = $("[data-reset]");
  var hintBtn = $("[data-hint]");
  var sideTitle = $("[data-side-title]");
  var jamsEl = $("[data-jams]");
  var resultsEl = $("[data-results]");
  var resultsTime = $("[data-results-time]");
  var resultsTitle = $("[data-results-title]");
  var resultsSub = $("[data-results-sub]");
  var resultsJams = $("[data-results-jams]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");

  var bank = B.loadBank(window.CB_BUDGE);
  var BAND_NAMES = { easy: "Easy", medium: "Medium", hard: "Hard" };
  var PAINTS = 7;

  // ---------- State ----------

  var round = null;      // see budge-core.js, plus started
  var carEls = [];       // vehicle buttons for the jam on screen
  var builtFor = "";     // which jam carEls belong to
  var spotsEl = null;    // squares the picked vehicle can slide to
  var ghostEl = null;    // where the hint says to slide
  var focusCar = 0;      // the vehicle that holds keyboard focus
  var picked = -1;       // the vehicle picked up, or -1
  var drag = null;
  var resetStash = null; // moves before the last Reset, so Undo can bring them back
  var animating = false; // your car driving out
  var tapAt = 0;         // when a pointer last tapped or dragged a vehicle
  var lastTick = 0;
  var sinceSave = 0;

  var frame = CB.game.setup({
    id: "budge",
    scored: true,
    lowerBetter: true,
    formatScore: function (n) { return B.formatTime(n); },
    bestLabel: "Best time",
    helpBuild: buildHelp,
    distTitle: "Daily times",
    distLabels: ["Under 3:00", "3:00–4:59", "5:00–7:59", "8:00–11:59", "12:00+"],
    tools: [
      { id: "new", label: "New set", icon: "refresh", onClick: newPractice, title: "Start a new practice set" }
    ],
    canSwitch: function () {
      if (animating) return false;
      saveRound();
      return true;
    },
    onMode: function () { loadRound(); },
    onNewDay: function () { loadRound(); },
    onPractice: newPractice
  });

  if (!B.usable(bank)) {
    stage.innerHTML = "";
    stage.appendChild(el("div", { className: "stage-message" }, [
      el("h2", { text: "The jams didn't load" }),
      el("p", { text: "Try reloading the page." })
    ]));
    return;
  }

  function puzzle() {
    return B.current(round, bank);
  }

  function state() {
    return B.stateOf(round, bank);
  }

  function playing() {
    return !!round && round.started && !B.done(round);
  }

  // The lot is on screen and takes moves.
  function playable() {
    return playing() && !round.between && !animating && !frame.paused;
  }

  // ---------- Words for vehicles ----------

  function carName(i) {
    var car = puzzle().cars[i];
    return i === 0 ? "Your car" : (car.len === 3 ? "Truck " : "Car ") + car.id;
  }

  function where(i, pos) {
    var car = puzzle().cars[i];
    var a = pos + 1;
    var b = pos + car.len;
    return car.across ? "row " + (car.line + 1) + ", columns " + a + " to " + b : "column " + (car.line + 1) + ", rows " + a + " to " + b;
  }

  function lowerName(i) {
    var car = puzzle().cars[i];
    return i === 0 ? "your car" : (car.len === 3 ? "truck " : "car ") + car.id;
  }

  function plural(n, one, many) {
    return n + " " + (n === 1 ? one : many);
  }

  // ---------- Building the lot ----------

  function jamKey() {
    return round.ids[round.at] + ":" + round.at;
  }

  function buildCars() {
    carEls.forEach(function (c) { c.remove(); });
    if (spotsEl) spotsEl.remove();
    if (ghostEl) ghostEl.remove();
    carEls = [];
    builtFor = "";
    var p = puzzle();
    if (!p) return;
    builtFor = jamKey();
    spotsEl = el("div", { className: "bg-spots", "aria-hidden": "true" });
    ghostEl = el("div", { className: "bg-ghost", "aria-hidden": "true", hidden: "" });
    gridEl.appendChild(spotsEl);
    gridEl.appendChild(ghostEl);
    var paint = 0;
    carEls = p.cars.map(function (car, i) {
      var cls = "bg-car " + (car.across ? "bg-car--across" : "bg-car--down") + (car.len === 3 ? " bg-car--truck" : "");
      cls += i === 0 ? " bg-car--you" : " bg-car--p" + (paint++ % PAINTS);
      var body = el("span", { className: "bg-car__body" }, [
        el("span", { className: "bg-car__glass bg-car__glass--front" }),
        el("span", { className: "bg-car__roof" }),
        el("span", { className: "bg-car__glass bg-car__glass--back" })
      ]);
      if (i === 0) body.appendChild(el("span", { className: "bg-car__arrow" }));
      var btn = el("button", { type: "button", className: cls, "data-car": String(i), tabindex: "-1", "aria-pressed": "false" }, [body]);
      btn.style.setProperty("--w", String(car.across ? car.len : 1));
      btn.style.setProperty("--h", String(car.across ? 1 : car.len));
      return btn;
    });
    // Reading order, so screen readers and Tab meet them row by row.
    var s = state();
    carEls.map(function (btn, i) { return { btn: btn, at: B.cellsOf(p.cars[i], s[i])[0] }; })
      .sort(function (a, b) { return a.at - b.at; })
      .forEach(function (x) { gridEl.appendChild(x.btn); });
    focusCar = 0;
    picked = -1;
  }

  function placeCars() {
    var p = puzzle();
    if (!p || builtFor !== jamKey()) return;
    var s = state();
    carEls.forEach(function (btn, i) {
      var car = p.cars[i];
      btn.style.setProperty("--x", String(car.across ? s[i] : car.line));
      btn.style.setProperty("--y", String(car.across ? car.line : s[i]));
      btn.setAttribute("aria-label", carName(i) + ", " + where(i, s[i]) + (car.across ? ", slides left and right" : ", slides up and down"));
      btn.setAttribute("aria-pressed", picked === i ? "true" : "false");
      btn.classList.toggle("bg-car--picked", picked === i);
      btn.tabIndex = playable() && i === focusCar ? 0 : -1;
      btn.disabled = !playable();
    });
    renderSpots();
    renderHint();
  }

  // Squares the picked vehicle can slide to, as dots you can click.
  function renderSpots() {
    if (!spotsEl) return;
    spotsEl.innerHTML = "";
    if (picked < 0 || !playable()) return;
    var p = puzzle();
    var car = p.cars[picked];
    var s = state();
    var r = B.reach(p.cars, s, picked);
    for (var pos = r.min; pos <= r.max; pos++) {
      if (pos === s[picked]) continue;
      // The square the vehicle's leading end moves into.
      var sq = pos < s[picked] ? pos : pos + car.len - 1;
      var dot = el("span", { className: "bg-spot", "data-to": String(pos) });
      dot.style.setProperty("--x", String(car.across ? sq : car.line));
      dot.style.setProperty("--y", String(car.across ? car.line : sq));
      spotsEl.appendChild(dot);
    }
  }

  function renderHint() {
    if (!ghostEl) return;
    var h = round && round.hint && playable() ? round.hint : null;
    carEls.forEach(function (btn, i) { btn.classList.toggle("bg-car--hint", !!h && h[0] === i); });
    ghostEl.hidden = !h;
    if (!h) return;
    var car = puzzle().cars[h[0]];
    ghostEl.style.setProperty("--x", String(car.across ? h[1] : car.line));
    ghostEl.style.setProperty("--y", String(car.across ? car.line : h[1]));
    ghostEl.style.setProperty("--w", String(car.across ? car.len : 1));
    ghostEl.style.setProperty("--h", String(car.across ? 1 : car.len));
  }

  // Slides a vehicle from where it was drawn before to where it is now.
  function flip(btn, before) {
    if (!before || CB.settings.reducedMotion() || typeof btn.animate !== "function") return;
    var now = btn.getBoundingClientRect();
    var dx = before.left - now.left;
    var dy = before.top - now.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    btn.animate([{ transform: "translate(" + dx + "px, " + dy + "px)" }, { transform: "translate(0, 0)" }], { duration: 160, easing: "cubic-bezier(.2,.8,.2,1)" });
  }

  // ---------- Moving ----------

  function move(c, pos, before) {
    if (!playable()) return;
    var res = B.play(round, bank, [c, pos]);
    if (res === "illegal") {
      flip(carEls[c], before);
      return;
    }
    resetStash = null;
    CB.sound.play("tap");
    if (res === "cleared") {
      cleared(before);
      return;
    }
    saveRound();
    placeCars();
    flip(carEls[c], before);
    renderStatus();
    renderControls();
    CB.ui.announce(carName(c) + " to " + where(c, pos) + ". " + plural(round.history.length, "move", "moves") + ".");
    frame.markPlaying("Jam " + (round.at + 1) + " of 3");
  }

  // Your car is out: it drives off, then the next jam waits behind a
  // button, or the results show.
  function cleared(before) {
    var r = round.results[round.results.length - 1];
    var n = round.results.length;
    var par = bank.byId[round.ids[n - 1]].par;
    animating = true;
    picked = -1;
    saveRound();
    var you = carEls[0];
    you.style.setProperty("--x", String(B.GOAL));
    flip(you, before);
    carEls.forEach(function (btn) { btn.disabled = true; btn.tabIndex = -1; });
    if (spotsEl) spotsEl.innerHTML = "";
    if (ghostEl) ghostEl.hidden = true;
    var calm = CB.settings.reducedMotion() || typeof you.animate !== "function";
    if (!calm) {
      you.animate([
        { transform: "translateX(0)", opacity: 1 },
        { transform: "translateX(180%)", opacity: 0 }
      ], { duration: 420, delay: 140, easing: "cubic-bezier(.5,0,.8,.4)", fill: "forwards" });
    }
    CB.sound.play("good");
    var done = B.done(round);
    CB.ui.announce("Jam " + n + " cleared in " + plural(r.moves, "move", "moves") + ". Par " + par + "." + (done ? "" : " The clock waits until you open the next jam."));
    frame.setProgress(round.at, B.ROUND);
    window.setTimeout(function () {
      animating = false;
      render();
      if (done) {
        finish(false);
        resultsTitle.focus({ preventScroll: true });
      } else {
        frame.markPlaying("Jam " + (round.at + 1) + " of 3");
        gateGo.focus({ preventScroll: true });
      }
    }, calm ? 250 : 620);
  }

  function rectOf(c) {
    return carEls[c] ? carEls[c].getBoundingClientRect() : null;
  }

  undoBtn.addEventListener("click", function () {
    if (!playable()) return;
    if (!round.history.length && resetStash) {
      var rects = carEls.map(function (b) { return b.getBoundingClientRect(); });
      round.history = resetStash;
      resetStash = null;
      saveRound();
      placeCars();
      carEls.forEach(function (b, i) { flip(b, rects[i]); });
      CB.ui.announce("Reset undone. " + plural(round.history.length, "move", "moves") + ".");
    } else {
      var last = round.history[round.history.length - 1];
      if (!last) return;
      var before = rectOf(last[0]);
      B.undo(round);
      saveRound();
      placeCars();
      flip(carEls[last[0]], before);
      CB.ui.announce(carName(last[0]) + " back to " + where(last[0], state()[last[0]]) + ". " + plural(round.history.length, "move", "moves") + ".");
    }
    CB.sound.play("select");
    renderStatus();
    renderControls();
  });

  resetBtn.addEventListener("click", function () {
    if (!playable() || !round.history.length) return;
    var rects = carEls.map(function (b) { return b.getBoundingClientRect(); });
    resetStash = round.history.slice();
    round.history = [];
    round.hint = null;
    picked = -1;
    saveRound();
    placeCars();
    carEls.forEach(function (b, i) { flip(b, rects[i]); });
    CB.sound.play("select");
    CB.ui.announce("The lot is back to the start. Undo brings your moves back.");
    renderStatus();
    renderControls();
  });

  hintBtn.addEventListener("click", function () {
    if (!playable()) return;
    var before = B.totalHints(round);
    var h = B.takeHint(round, bank);
    if (!h) return;
    var charged = B.totalHints(round) > before;
    picked = -1;
    saveRound();
    placeCars();
    renderClock();
    renderControls();
    if (charged) CB.sound.play("select");
    CB.ui.announce("Hint: slide " + lowerName(h[0]) + " to " + where(h[0], h[1]) + "." + (charged ? " 15 seconds added." : ""));
    if (carEls[h[0]]) {
      focusCar = h[0];
      placeCars();
      carEls[h[0]].focus({ preventScroll: true });
    }
  });

  // ---------- Dragging and clicking ----------

  function cellSize() {
    return gridEl.getBoundingClientRect().width / B.SIZE;
  }

  gridEl.addEventListener("pointerdown", function (event) {
    if (!playable() || (event.pointerType === "mouse" && event.button !== 0)) return;
    var btn = event.target.closest(".bg-car");
    if (!btn || btn.disabled) return;
    event.preventDefault();
    var c = Number(btn.getAttribute("data-car"));
    var p = puzzle();
    var s = state();
    var r = B.reach(p.cars, s, c);
    drag = { id: event.pointerId, car: c, x: event.clientX, y: event.clientY, pos: s[c], min: r.min, max: r.max, cell: cellSize(), moved: false, delta: 0 };
    try { gridEl.setPointerCapture(event.pointerId); } catch (e) { /* not supported */ }
  });

  gridEl.addEventListener("pointermove", function (event) {
    if (!drag || drag.id !== event.pointerId) return;
    if (!playable()) {
      cancelDrag();
      return;
    }
    var car = puzzle().cars[drag.car];
    var raw = car.across ? event.clientX - drag.x : event.clientY - drag.y;
    if (!drag.moved && Math.abs(raw) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      carEls[drag.car].classList.add("bg-car--dragging");
      if (picked !== -1 && picked !== drag.car) {
        picked = -1;
        renderSpots();
      }
    }
    var lo = (drag.min - drag.pos) * drag.cell;
    var hi = (drag.max - drag.pos) * drag.cell;
    drag.delta = Math.max(lo, Math.min(hi, raw));
    carEls[drag.car].style.setProperty("--drag", drag.delta.toFixed(1) + "px");
  });

  function cancelDrag() {
    if (!drag) return;
    var btn = carEls[drag.car];
    var before = btn ? btn.getBoundingClientRect() : null;
    if (btn) {
      btn.classList.remove("bg-car--dragging");
      btn.style.setProperty("--drag", "0px");
      flip(btn, before);
    }
    drag = null;
  }

  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    var d = drag;
    drag = null;
    tapAt = performance.now();
    var btn = carEls[d.car];
    if (!btn) return;
    if (!d.moved) {
      if (event.type !== "pointerup" || !playable()) return;
      // A tap picks the vehicle up, or puts it down.
      focusCar = d.car;
      picked = picked === d.car ? -1 : d.car;
      placeCars();
      btn.focus({ preventScroll: true });
      if (picked === d.car) CB.sound.play("tap");
      return;
    }
    var before = btn.getBoundingClientRect();
    btn.classList.remove("bg-car--dragging");
    btn.style.setProperty("--drag", "0px");
    var to = Math.max(d.min, Math.min(d.max, Math.round(d.pos + d.delta / d.cell)));
    focusCar = d.car;
    picked = -1;
    if (event.type === "pointerup" && to !== d.pos && playable()) move(d.car, to, before);
    else {
      placeCars();
      flip(btn, before);
    }
  }

  gridEl.addEventListener("pointerup", endDrag);
  gridEl.addEventListener("pointercancel", endDrag);

  // Clicking a dot slides the picked vehicle there; clicking open ground
  // puts it down. Clicks from the keyboard (detail 0) pick up or put down
  // the focused vehicle.
  gridEl.addEventListener("click", function (event) {
    if (!playable()) return;
    var dot = event.target.closest(".bg-spot");
    if (dot && picked >= 0) {
      var c = picked;
      move(c, Number(dot.getAttribute("data-to")), rectOf(c));
      return;
    }
    // The click that ends a drag or tap on a vehicle was handled already.
    if (event.detail !== 0 && performance.now() - tapAt < 500) return;
    var btn = event.target.closest(".bg-car");
    if (btn && event.detail === 0) {
      var i = Number(btn.getAttribute("data-car"));
      focusCar = i;
      picked = picked === i ? -1 : i;
      placeCars();
      CB.ui.announce(picked === i ? carName(i) + " picked up. Use the arrow keys to slide it." : carName(i) + " put down.");
      return;
    }
    if (!btn && picked >= 0) {
      picked = -1;
      placeCars();
    }
  });

  // ---------- Keys ----------

  // Without a vehicle picked up, arrows move to the nearest vehicle that
  // way. With one picked up, arrows along its length slide it a square.
  lotEl.addEventListener("keydown", function (event) {
    if (!playable() || event.ctrlKey || event.metaKey || event.altKey) return;
    var dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (event.key === "Escape" && picked >= 0) {
      event.preventDefault();
      var was = picked;
      picked = -1;
      placeCars();
      CB.ui.announce(carName(was) + " put down.");
      return;
    }
    if (!dir) return;
    event.preventDefault();
    var p = puzzle();
    var s = state();
    if (picked >= 0) {
      var car = p.cars[picked];
      var step = car.across ? dir[0] : dir[1];
      if (!step) {
        CB.ui.announce(carName(picked) + (car.across ? " only slides left and right." : " only slides up and down."));
        return;
      }
      var r = B.reach(p.cars, s, picked);
      var to = s[picked] + step;
      if (to < r.min || to > r.max) {
        CB.fx.shake(carEls[picked]);
        CB.ui.announce("Blocked.");
        return;
      }
      var c = picked;
      move(c, to, rectOf(c));
      if (!animating && carEls[c]) {
        picked = c;
        placeCars();
        carEls[c].focus({ preventScroll: true });
      }
      return;
    }
    var next = nearest(focusCar, dir);
    if (next >= 0) {
      focusCar = next;
      placeCars();
      carEls[next].focus({ preventScroll: true });
    }
  });

  function centerOf(i) {
    var car = puzzle().cars[i];
    var pos = state()[i];
    var x = car.across ? pos + car.len / 2 : car.line + 0.5;
    var y = car.across ? car.line + 0.5 : pos + car.len / 2;
    return [x, y];
  }

  function nearest(from, dir) {
    var a = centerOf(from);
    var best = -1;
    var bestScore = Infinity;
    carEls.forEach(function (btn, i) {
      if (i === from) return;
      var b = centerOf(i);
      var along = (b[0] - a[0]) * dir[0] + (b[1] - a[1]) * dir[1];
      var across = Math.abs((b[0] - a[0]) * dir[1] + (b[1] - a[1]) * dir[0]);
      if (along <= 0.01) return;
      var score = along + across * 2;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    return best;
  }

  gridEl.addEventListener("focusin", function (event) {
    var btn = event.target.closest(".bg-car");
    if (!btn) return;
    var i = Number(btn.getAttribute("data-car"));
    if (i === focusCar) return;
    focusCar = i;
    if (picked >= 0 && picked !== i) picked = -1;
    placeCars();
  });

  // Backspace or U undoes, from anywhere on the page.
  document.addEventListener("keydown", function (event) {
    if (!playable() || CB.ui.shouldIgnoreKey(event)) return;
    if (event.key === "Backspace" || event.key === "u" || event.key === "U") {
      if (undoBtn.disabled) return;
      event.preventDefault();
      undoBtn.click();
    }
  });

  // ---------- The clock ----------

  // Time is measured from timestamps, and only counts while a jam is on
  // screen: not between jams, while paused, in another tab, or with a
  // dialog open. A gap of more than a second (a sleeping laptop) counts as
  // one second.
  function clockRuns() {
    return playing() && !round.between && !animating && !frame.paused && !document.hidden && !CB.ui.anyDialogOpen();
  }

  window.setInterval(function () {
    var now = performance.now();
    var gap = Math.min(1000, Math.max(0, now - lastTick));
    lastTick = now;
    if (!clockRuns()) return;
    round.usedMs = Math.min(B.MAX_MS, round.usedMs + gap);
    sinceSave += gap;
    renderClock();
    if (sinceSave >= 2000) saveRound();
  }, 200);

  document.addEventListener("visibilitychange", function () {
    lastTick = performance.now();
    if (document.hidden) saveRound();
  });
  window.addEventListener("pagehide", saveRound);

  frame.enablePause({
    onPause: function () {
      cancelDrag();
      saveRound();
    },
    onResume: function () {
      lastTick = performance.now();
      render();
      focusLot();
    }
  });

  // ---------- Starting, next jam, and the end ----------

  gateGo.addEventListener("click", function () {
    if (!round || B.done(round) || animating) return;
    if (!round.started) {
      round.started = true;
      frame.markPlaying("Jam 1 of 3");
    } else if (round.between) {
      round.between = false;
    } else {
      return;
    }
    lastTick = performance.now();
    resetStash = null;
    saveRound();
    render();
    focusLot();
  });

  function focusLot() {
    if (playable() && carEls[focusCar]) carEls[focusCar].focus({ preventScroll: true });
  }

  function finish(silent) {
    var sec = B.seconds(round);
    var hints = B.totalHints(round);
    var time = B.formatTime(sec);
    var share = [frame.shareTitle(), "⏱️ " + time].concat(B.shareLines(round, bank), [frame.shareUrl()]).filter(Boolean).join("\n");
    frame.finish({
      won: true,
      score: sec,
      bucket: B.bucket(sec),
      title: B.verdictTitle(sec),
      text: "You cleared all three jams in " + time + (hints ? ", counting " + plural(hints, "hint", "hints") + " at 15 seconds each." : "."),
      share: share,
      detail: "Cleared in " + time,
      silent: silent,
      delay: 700
    });
  }

  // ---------- Saving and loading ----------

  function saveRound() {
    if (!round) return;
    sinceSave = 0;
    var data = {
      ids: round.ids, at: round.at, history: round.history, hints: round.hints, hint: round.hint,
      results: round.results, usedMs: Math.round(round.usedMs), between: round.between, started: round.started
    };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("budge:daily", data);
    } else {
      CB.store.set("budge:practice", data);
    }
  }

  function readRound(raw, ids) {
    var clean = B.cleanRound(raw, bank, ids);
    if (!clean) return null;
    clean.started = raw.started === true || clean.usedMs > 0 || clean.at > 0 || clean.history.length > 0;
    return clean;
  }

  function newSeed() {
    return Math.floor(Math.random() * 2176782336).toString(36);
  }

  // Practice sets come from a deck that runs through every jam in each
  // band before any comes back.
  function dealPractice() {
    var deck = CB.store.get("budge:deck", null);
    var sets = B.practiceSets(bank);
    if (!deck || typeof deck !== "object" || typeof deck.seed !== "string" || !/^[0-9a-z]{1,8}$/.test(deck.seed) || typeof deck.n !== "number" || !(deck.n >= 0) || Math.floor(deck.n) !== deck.n) {
      deck = { seed: newSeed(), n: 0 };
    } else {
      deck = { seed: deck.seed, n: deck.n + 1 };
      if (deck.n >= sets) deck = { seed: newSeed(), n: 0 };
    }
    CB.store.set("budge:deck", deck);
    round = B.freshRound(B.practiceIds(bank, deck.seed, deck.n));
    round.started = false;
  }

  function loadRound() {
    cancelDrag();
    animating = false;
    resetStash = null;
    if (frame.mode === "daily") {
      var ids = B.dailyIds(bank, frame.today);
      var saved = CB.store.get("budge:daily", null);
      round = saved && typeof saved === "object" && saved.day === frame.today ? readRound(saved, ids) : null;
      if (!round) {
        round = B.freshRound(ids);
        round.started = false;
      }
      frame.setLabel(frame.dailyLabel());
    } else {
      var raw = CB.store.get("budge:practice", null);
      round = raw && typeof raw === "object" ? readRound(raw, null) : null;
      if (!round) dealPractice();
      frame.setLabel("Practice set");
    }
    lastTick = performance.now();
    frame.clearFinished();
    saveRound();
    builtFor = "";
    render();
    if (B.done(round)) finish(true);
  }

  function newPractice() {
    if (animating) return;
    if (frame.mode !== "practice") {
      var raw = CB.store.get("budge:practice", null);
      if (raw && typeof raw === "object" && raw.at >= B.ROUND) CB.store.set("budge:practice", null);
      frame.setMode("practice");
    } else {
      cancelDrag();
      dealPractice();
      resetStash = null;
      lastTick = performance.now();
      frame.clearFinished();
      saveRound();
      builtFor = "";
      render();
    }
    if (!B.done(round) && !gateEl.hidden) gateGo.focus({ preventScroll: true });
  }

  // ---------- Drawing ----------

  function renderClock() {
    clockEl.textContent = B.formatTime(B.seconds(round));
  }

  function renderStatus() {
    var p = puzzle();
    countEl.innerHTML = "";
    if (!p) return;
    countEl.appendChild(el("span", { className: "bg-count__item" }, [
      el("span", { className: "bg-count__label", text: "Moves " }),
      el("strong", { text: String(round.history.length) })
    ]));
    countEl.appendChild(el("span", { className: "bg-count__item" }, [
      el("span", { className: "bg-count__label", text: "Par " }),
      el("strong", { text: String(p.par) })
    ]));
  }

  function jamItems(list, final) {
    list.innerHTML = "";
    round.ids.forEach(function (id, i) {
      var p = bank.byId[id];
      var r = round.results[i];
      var status;
      var cls = "bg-jam";
      if (r) {
        status = plural(r.moves, "move", "moves") + (r.hints ? ", " + plural(r.hints, "hint", "hints") : "");
        cls += " bg-jam--done";
      } else if (i === round.at && round.started && !round.between) {
        status = "Now";
        cls += " bg-jam--now";
      } else {
        status = i === round.at && round.between ? "Up next" : "Waiting";
      }
      var mark = r ? el("span", { className: "bg-jam__mark bg-jam__mark--" + (r.moves <= p.par ? "par" : B.mark(r.moves, p.par) === "🟨" ? "near" : "over"), "aria-hidden": "true" }) : el("span", { className: "bg-jam__mark", "aria-hidden": "true" });
      list.appendChild(el("li", { className: cls }, [
        mark,
        el("span", { className: "bg-jam__name" }, [
          el("strong", { text: BAND_NAMES[p.band] }),
          el("span", { className: "bg-jam__par", text: "par " + p.par })
        ]),
        el("span", { className: "bg-jam__status", text: status + (final && r && r.moves <= p.par ? ", on par" : "") })
      ]));
    });
  }

  function renderSide() {
    sideTitle.textContent = frame.mode === "daily" ? "Today's jams" : "Practice set";
    jamItems(jamsEl, false);
  }

  function renderGate() {
    var gated = !round.started || round.between;
    gateEl.hidden = !gated || B.done(round);
    lotEl.classList.toggle("bg-lot--hidden", gated);
    if (gated) lotEl.setAttribute("aria-hidden", "true");
    else lotEl.removeAttribute("aria-hidden");
    if (!gated) return;
    if (!round.started) {
      gateTitle.textContent = "Three jams, one clock.";
      gateText.textContent = "Easy, medium, then hard. The lot shows when you start.";
      gateGo.textContent = "Start";
    } else {
      var n = round.results.length;
      var r = round.results[n - 1];
      var par = bank.byId[round.ids[n - 1]].par;
      gateTitle.textContent = "Jam " + n + " cleared";
      gateText.textContent = plural(r.moves, "move", "moves") + ", par " + par + ". The clock waits for you.";
      gateGo.textContent = "Next jam: " + BAND_NAMES[puzzle().band].toLowerCase();
    }
  }

  function renderControls() {
    var on = playable();
    undoBtn.disabled = !on || (!round.history.length && !resetStash);
    resetBtn.disabled = !on || !round.history.length;
    hintBtn.disabled = !on;
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
    frame.syncPause(playing());
  }

  function renderResults() {
    var sec = B.seconds(round);
    var moves = round.results.reduce(function (n, r) { return n + r.moves; }, 0);
    var par = round.ids.reduce(function (n, id) { return n + bank.byId[id].par; }, 0);
    var hints = B.totalHints(round);
    resultsTime.innerHTML = "";
    resultsTime.appendChild(el("strong", { text: B.formatTime(sec) }));
    resultsTime.appendChild(el("span", { text: "total" }));
    resultsTitle.textContent = B.verdictTitle(sec);
    resultsSub.textContent = plural(moves, "move", "moves") + " in all, against a par of " + par + (hints ? ". " + plural(hints, "hint", "hints") + " added " + B.formatTime(hints * B.HINT_MS / 1000) + "." : ".");
    jamItems(resultsJams, true);
    againBtn.textContent = frame.mode === "practice" ? "New set" : "Play a practice set";
  }

  function render() {
    var over = B.done(round);
    layoutEl.hidden = over;
    resultsEl.hidden = !over;
    frame.setProgress(round.at, B.ROUND);
    if (over) {
      buildCars();
      renderResults();
      renderControls();
      return;
    }
    if (builtFor !== jamKey()) buildCars();
    if (picked >= 0 && !playable()) picked = -1;
    placeCars();
    renderClock();
    renderStatus();
    renderSide();
    renderGate();
    renderControls();
  }

  againBtn.addEventListener("click", newPractice);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  CB.ui.setFocusFallback(gateGo);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Get your car, the one with the arrow, out through the gap on the right." }));
    var list = el("ul", { className: "bg-help-list" });
    [
      "Drag a vehicle along its length, or tap it and tap a dot. Nothing turns.",
      "From the keyboard, arrows choose a vehicle, Space picks it up, and arrows slide it.",
      "Three jams share one clock. Lowest total time wins.",
      "Par is the fewest moves possible. Each hint adds 15 seconds."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
  }

  // ---------- Start ----------

  if (typeof window.ResizeObserver === "function") {
    new window.ResizeObserver(function () { if (drag) cancelDrag(); }).observe(gridEl);
  }

  loadRound();
  if (!frame.firstVisit() && B.done(round)) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen()) {
    if (playable()) focusLot();
    else if (!B.done(round)) gateGo.focus({ preventScroll: true });
  }
})();
