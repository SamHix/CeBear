/*
 * Bearings: find places on a globe. Five a day (Daily), or as many as you
 * like (Unlimited). Distances, scoring, and the daily pick live in
 * bearings-core.js, the globe in bearings-globe.js, and the places in
 * places.js; this file runs the rounds, the cards around the globe, and
 * saving.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var B = window.BearingsCore;
  var C = B.config;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "bearings" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var canvas = $("[data-globe]");
  var pipsEl = $("[data-pips]");
  var kindEl = $("[data-kind]");
  var nameEl = $("[data-name]");
  var clueEl = $("[data-clue]");
  var totalEl = $("[data-total]");
  var strikesEl = $("[data-strikes]");
  var panelEl = $("[data-panel]");
  var hintBtn = $("[data-hint]");
  var hintCostEl = $("[data-hint-cost]");
  var hintSr = $("[data-hint-sr]");
  var confirmBtn = $("[data-confirm]");
  var tipEl = $("[data-tip]");
  var resultEl = $("[data-result]");
  var bandEl = $("[data-band]");
  var pointsEl = $("[data-points]");
  var resultName = $("[data-result-name]");
  var distEl = $("[data-dist]");
  var factEl = $("[data-fact]");
  var nextBtn = $("[data-next]");
  var summaryEl = $("[data-summary]");
  var scoreEl = $("[data-score]");
  var summaryTitle = $("[data-summary-title]");
  var reviewEl = $("[data-review]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");
  var setupEl = $("[data-setup]");
  var setupTitle = $("#br-setup-title");
  var lengthsEl = $("[data-lengths]");
  var kindsEl = $("[data-kinds]");
  var setupNote = $("[data-setup-note]");
  var startBtn = $("[data-start]");
  var resumeBtn = $("[data-resume]");
  var errorEl = $("[data-error]");
  var zoomBtns = document.querySelectorAll("[data-zoom]");

  var DAILY_KEY = "bearings:daily";
  var UNLIMITED_KEY = "bearings:unlimited";
  var LENGTH_NAMES = { 5: "5 places", 10: "10 places", 0: "Endless" };
  var KIND_NAMES = { all: "All", countries: "Countries", cities: "Cities", landmarks: "Landmarks" };

  // ---------- State ----------

  var world = null;
  var places = null;
  var globe = null;
  var run = null;          // the run on screen (see BearingsCore.cleanRun)
  var unlimited = null;    // { run, seen, prefs, history, best }
  var results = [];        // scored guesses of the run, cached
  var confirming = false;  // between Confirm and the result card
  var setupOpen = false;   // Unlimited's run chooser is showing
  var recentPicks = [];    // for undoing the clicks of a double-click
  var saveTimer = 0;

  var frame = CB.game.setup({
    id: "bearings",
    scored: true,
    practiceName: "Unlimited",
    practiceAgain: "New run",
    helpBuild: buildHelp,
    distTitle: "Daily totals",
    distLabels: C.DIST_LABELS,
    tools: [
      { id: "new", label: "New run", icon: "refresh", onClick: function () { showSetup(); }, title: "Choose a new Unlimited run" }
    ],
    onMode: function () { load(); },
    onNewDay: onNewDay,
    onPractice: function () { showSetup(); },
    canSwitch: function () { return !confirming; },
    statsExtra: buildStatsExtra
  });

  // ---------- Loading the data and the globe ----------

  function fail(title, lines) {
    stage.classList.add("br-stage--failed");
    errorEl.innerHTML = "";
    errorEl.appendChild(el("h2", { text: title }));
    lines.forEach(function (line) {
      errorEl.appendChild(typeof line === "string" ? el("p", { text: line }) : line);
    });
    errorEl.hidden = false;
  }

  try {
    world = B.loadBorders(window.CB_BEARINGS_BORDERS);
    places = B.loadPlaces(window.CB_BEARINGS_PLACES, world);
  } catch (e) {
    world = null;
  }

  if (!world || !places || places.byType.country.length < 2 || places.byType.city.length < 2 || places.byType.landmark.length < 2) {
    fail("The places didn't load", ["Try reloading the page."]);
    frame.toolButtons["new"].hidden = true;
    return;
  }

  try {
    globe = window.BearingsGlobe.create(canvas, world, {
      onPick: onPick,
      onPinMove: onPinMove,
      onDoublePick: onDoublePick,
      reducedMotion: CB.settings.reducedMotion,
      labelZoom: C.LABEL_ZOOM,
      minZoom: C.ZOOM.min,
      maxZoom: C.ZOOM.max,
      zoomStep: C.ZOOM.step,
      pinLocked: function () { return phase() !== "play" || confirming; }
    });
  } catch (e) {
    globe = null;
  }

  // Country labels use the places' own names, and only countries that are
  // in the game get one.
  if (globe) {
    globe.setLabels(world.features.filter(function (f) { return !!places.names[f.id]; }).map(function (f) {
      return { id: f.id, name: places.names[f.id], at: f.label, area: f.area };
    }));
  }

  // ---------- Helpers ----------

  function units() {
    return CB.settings.get().units === "km" ? "km" : "mi";
  }

  function dist(km, short) {
    return B.formatDistance(km, units(), short);
  }

  function hardMode() {
    return frame.hardMode();
  }

  function place(i) {
    return places.byId[run.ids[i]];
  }

  function isDaily() {
    return frame.mode === "daily";
  }

  // Rounds in the run: 5 for Daily, the chosen length for Unlimited, or
  // Infinity for Endless.
  function runLength() {
    if (!run) return 0;
    if (run.length === undefined) return C.ROUNDS;
    return run.length || Infinity;
  }

  function endless() {
    return !!run && run.length === 0;
  }

  function strikes(upTo) {
    var n = 0;
    for (var i = 0; i < Math.min(upTo, results.length); i++) if (B.isStrike(results[i])) n++;
    return n;
  }

  function runOver() {
    if (!run) return false;
    if (endless()) return strikes(run.guesses.length) >= C.ENDLESS.strikes;
    return run.guesses.length >= runLength();
  }

  /*
   * Where the run is:
   *   setup   choosing an Unlimited run
   *   result  a round's result card is showing
   *   over    the run is finished
   *   play    placing a pin
   */
  function phase() {
    if (!run || setupOpen) return "setup";
    if (run.acked < run.guesses.length) return "result";
    if (runOver()) return "over";
    return "play";
  }

  function scoreAll() {
    results = run ? run.guesses.map(function (g, i) {
      return B.scoreGuess(world, place(i), g.pin, g.hint);
    }) : [];
  }

  function total(count) {
    var sum = 0;
    for (var i = 0; i < Math.min(count, results.length); i++) sum += results[i].points;
    return sum;
  }

  function roundPin(p) {
    return [Math.round(p[0] * 10000) / 10000, Math.round(p[1] * 10000) / 10000];
  }

  function placeTitle(p) {
    return p.type === "country" ? p.name : p.name + ", " + places.countryName(p.country);
  }

  function clueFor(p) {
    if (p.clue) return p.clue;
    return p.type === "country" ? "" : "in " + B.inName(places.countryName(p.country));
  }

  function hintKey(i) {
    return run.ids[i] + ":" + (run.day !== undefined ? "d" + run.day : "u" + run.seed);
  }

  // ---------- Saving ----------

  function saveNow() {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    if (!run) return;
    if (run.day !== undefined) CB.store.set(DAILY_KEY, run);
    else {
      unlimited.run = run;
      CB.store.set(UNLIMITED_KEY, unlimited);
    }
  }

  // Pin drags save a moment after they stop.
  function saveSoon() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveNow, 250);
  }

  window.addEventListener("pagehide", function () { if (saveTimer) saveNow(); });

  function cleanUnlimited(raw) {
    raw = raw && typeof raw === "object" ? raw : {};
    var prefs = raw.prefs && typeof raw.prefs === "object" ? raw.prefs : {};
    var out = {
      run: null,
      seen: Array.isArray(raw.seen) ? raw.seen.filter(function (id) { return typeof id === "string" && places.byId[id]; }) : [],
      prefs: {
        length: C.RUN_LENGTHS.indexOf(prefs.length) !== -1 ? prefs.length : C.RUN_LENGTHS[0],
        kinds: B.KINDS[prefs.kinds] ? prefs.kinds : "all"
      },
      history: [],
      best: {}
    };
    var r = B.cleanRun(raw.run, places);
    if (r && r.length !== undefined && r.day === undefined) {
      out.run = r;
      if (raw.run.recorded === true) out.run.recorded = true;
    }
    (Array.isArray(raw.history) ? raw.history : []).forEach(function (h) {
      if (h && typeof h === "object" && C.RUN_LENGTHS.indexOf(h.length) !== -1 && B.KINDS[h.kinds] &&
          typeof h.score === "number" && h.score >= 0 && typeof h.rounds === "number" && h.rounds >= 0 &&
          typeof h.date === "number" && out.history.length < C.HISTORY) {
        out.history.push({ length: h.length, kinds: h.kinds, score: Math.round(h.score), rounds: Math.round(h.rounds), date: h.date });
      }
    });
    var best = raw.best && typeof raw.best === "object" ? raw.best : {};
    C.RUN_LENGTHS.forEach(function (len) {
      if (typeof best[len] === "number" && best[len] >= 0) out.best[len] = Math.round(best[len]);
    });
    return out;
  }

  // ---------- Starting runs ----------

  function loadDaily() {
    var ids = B.dailyIds(places, frame.today);
    var saved = B.cleanRun(CB.store.get(DAILY_KEY, null), places);
    var same = saved && saved.day === frame.today && saved.ids.length === ids.length &&
      saved.ids.every(function (id, i) { return id === ids[i]; });
    run = same ? saved : { day: frame.today, ids: ids, guesses: [], acked: 0, pending: { pin: null, hint: false } };
    frame.setLabel(frame.dailyLabel());
  }

  function loadUnlimited() {
    unlimited = cleanUnlimited(CB.store.get(UNLIMITED_KEY, null));
    run = unlimited.run;
    frame.setLabel("Unlimited");
  }

  // Unlimited deals one place at a time, as each round starts.
  function ensureDealt() {
    if (!run || run.day !== undefined || run.ids.length > run.guesses.length || runOver()) return;
    var dealt = B.dealUnlimited(places, unlimited.seen, run.kinds, run.ids[run.ids.length - 1] || null, Math.random);
    unlimited.seen = dealt.seen;
    run.ids.push(dealt.id);
    saveNow();
  }

  function load() {
    window.clearTimeout(saveTimer);
    confirming = false;
    setupOpen = false;
    frame.clearFinished();
    if (isDaily()) loadDaily();
    else loadUnlimited();
    if (!run && !isDaily()) {
      showSetup();
      return;
    }
    scoreAll();
    ensureDealt();
    saveNow();
    showRun();
    if (phase() === "over") finishRun(true);
  }

  function onNewDay() {
    // A daily run that's under way finishes first; the new places wait.
    if (run && run.day !== undefined && run.day !== frame.today && run.guesses.length && phase() !== "over") return;
    load();
  }

  // ---------- Unlimited setup ----------

  function segmented(container, options, current, onPick) {
    container.innerHTML = "";
    options.forEach(function (o) {
      var b = el("button", { type: "button", text: o.label, "aria-pressed": String(o.value === current) });
      b.addEventListener("click", function () { onPick(o.value); });
      container.appendChild(b);
    });
  }

  function renderSetup() {
    var prefs = unlimited.prefs;
    segmented(lengthsEl, C.RUN_LENGTHS.map(function (len) { return { value: len, label: LENGTH_NAMES[len] }; }), prefs.length, function (v) {
      prefs.length = v;
      CB.store.set(UNLIMITED_KEY, unlimited);
      renderSetup();
      lengthsEl.querySelector("[aria-pressed='true']").focus();
    });
    segmented(kindsEl, Object.keys(KIND_NAMES).map(function (k) { return { value: k, label: KIND_NAMES[k] }; }), prefs.kinds, function (v) {
      prefs.kinds = v;
      CB.store.set(UNLIMITED_KEY, unlimited);
      renderSetup();
      kindsEl.querySelector("[aria-pressed='true']").focus();
    });
    var fresh = B.unseenCount(places, unlimited.seen, prefs.kinds);
    var notes = [];
    if (prefs.length === 0) notes.push("Endless ends after " + C.ENDLESS.strikes + " pins more than " + dist(C.ENDLESS.strikeKm) + " off.");
    notes.push(fresh === 0 ? "You've seen every place here, so they'll start over." : fresh === 1 ? "1 place you haven't seen yet." : B.withCommas(fresh) + " places you haven't seen yet.");
    setupNote.textContent = notes.join(" ");
  }

  function showSetup() {
    if (confirming) return;
    // From Daily, Unlimited picks up a run left going, or opens the chooser.
    if (isDaily()) {
      frame.setMode("practice");
      return;
    }
    if (!unlimited) loadUnlimited();
    setupOpen = true;
    resumeBtn.hidden = !run || runOver();
    frame.clearFinished();
    renderSetup();
    render();
    if (globe) {
      globe.setMarks(null);
      clearRoundMarks();
    }
    setupTitle.focus({ preventScroll: true });
  }

  function startRun() {
    var prefs = unlimited.prefs;
    // A run left unfinished is dropped, but still counts toward history if
    // it had any rounds.
    if (run && run.day === undefined && !run.recorded && run.acked > 0) recordUnlimited();
    run = { ids: [], guesses: [], acked: 0, pending: { pin: null, hint: false }, length: prefs.length, kinds: prefs.kinds, seed: Math.floor(Math.random() * 1e9) };
    unlimited.run = run;
    setupOpen = false;
    results = [];
    frame.clearFinished();
    ensureDealt();
    saveNow();
    showRun();
    focusGlobe();
  }

  // Focus moves to the globe so keys work at once. Its focus ring and
  // crosshair stay hidden until a key is pressed, unless the last input
  // was already the keyboard.
  var lastInput = "";
  document.addEventListener("keydown", function () { lastInput = "key"; }, true);
  document.addEventListener("pointerdown", function () { lastInput = "pointer"; }, true);
  canvas.addEventListener("keydown", function () { canvas.classList.remove("is-quiet"); });
  canvas.addEventListener("blur", function () { canvas.classList.remove("is-quiet"); });

  function focusGlobe() {
    canvas.classList.toggle("is-quiet", lastInput !== "key");
    canvas.focus({ preventScroll: true });
  }

  startBtn.addEventListener("click", startRun);
  resumeBtn.addEventListener("click", function () {
    if (!run || runOver()) return;
    setupOpen = false;
    showRun();
    focusGlobe();
  });

  // Home-page status, for today's daily run only.
  function markPlaying(detail) {
    if (run && run.day === frame.today) frame.markPlaying(detail);
  }

  // ---------- Pins ----------

  function onPick(p, how) {
    var ph = phase();
    if (ph === "result" && how === "key") {
      next();
      return;
    }
    if (ph !== "play" || confirming) return;
    var before = run.pending.pin;
    recentPicks.push({ before: before, at: Date.now() });
    if (recentPicks.length > 3) recentPicks.shift();
    run.pending.pin = roundPin(p);
    globe.setPin(run.pending.pin, { drop: true });
    saveNow();
    markPlaying("Round " + (run.guesses.length + 1) + " of " + C.ROUNDS);
    renderControls();
    if (how === "key") CB.ui.announce(before ? "Pin moved to the middle of the view." : "Pin dropped in the middle of the view. Tab to Confirm when you're ready.");
    else CB.ui.announce(before ? "Pin moved." : "Pin dropped.");
    CB.sound.play("tap");
  }

  function onPinMove(p) {
    if (phase() !== "play" || confirming) return;
    run.pending.pin = roundPin(p);
    saveSoon();
  }

  // The two clicks of a double-click each moved the pin; put it back where
  // it was before them, since a double-click means zoom.
  function onDoublePick() {
    if (phase() !== "play" || confirming) return;
    var now = Date.now();
    var first = null;
    for (var i = recentPicks.length - 1; i >= 0; i--) {
      if (now - recentPicks[i].at < 800) first = recentPicks[i];
    }
    recentPicks = [];
    if (!first) return;
    run.pending.pin = first.before;
    globe.setPin(first.before, { drop: false });
    saveNow();
    renderControls();
  }

  function useHint() {
    if (phase() !== "play" || confirming || run.pending.hint || hardMode()) return;
    run.pending.hint = true;
    saveNow();
    var i = run.guesses.length;
    var circle = B.hintCircle(place(i).at, hintKey(i));
    globe.setHint(circle);
    var fit = globe.fitView([], [{ center: circle.center, radius: circle.radiusDeg * Math.PI / 180 }], 4, cardInsets(false));
    globe.flyTo(fit.center, fit.zoom);
    renderControls();
    CB.ui.announce("Hint: it's somewhere inside the circle, about " + dist(circle.radiusKm) + " across from the middle. This round now scores up to " + (C.MAX - C.HINT.cost) + ".");
  }

  hintBtn.addEventListener("click", useHint);

  // ---------- Confirming and the result ----------

  function confirm() {
    if (phase() !== "play" || confirming || !run.pending.pin) return;
    confirming = true;
    var i = run.guesses.length;
    run.guesses.push({ pin: run.pending.pin.slice(), hint: run.pending.hint });
    run.pending = { pin: null, hint: false };
    results[i] = B.scoreGuess(world, place(i), run.guesses[i].pin, run.guesses[i].hint);
    saveNow();
    markPlaying(run.guesses.length + " of " + C.ROUNDS + " placed");
    renderControls();
    // The card shows when the flight ends, or after a moment regardless (a
    // hidden tab doesn't animate).
    var shown = false;
    var landed = function () {
      if (shown) return;
      shown = true;
      confirming = false;
      render();
      var r = results[i];
      CB.sound.play(r.band <= 1 ? "good" : r.band <= 2 ? "select" : "bad");
      CB.ui.announce(resultSentence(i));
      CB.fx.pop(pointsEl, 1.1);
      nextBtn.focus({ preventScroll: true });
    };
    reveal(i, true).then(landed);
    window.setTimeout(landed, 3000);
  }

  confirmBtn.addEventListener("click", confirm);

  function resultSentence(i) {
    var p = place(i), r = results[i];
    var where;
    if (r.how === "inside" || r.how === "zone") where = "Inside " + B.inName(p.name) + ".";
    else if (r.how === "near") where = "Close enough to " + B.inName(p.name) + " to count as inside.";
    else if (p.type === "country") where = "You were " + dist(r.km) + " from " + B.inName(p.name) + ".";
    else where = "You were " + dist(r.km) + " away.";
    var pts = r.points + (r.points === 1 ? " point" : " points");
    var extra = endless() && B.isStrike(r) ? " That's a strike." : "";
    return where + " " + pts + "." + extra;
  }

  // Shows round i's answer on the globe: the pin, the true spot, the arc
  // between them, and the country tinted for country rounds.
  function reveal(i, animated) {
    var p = place(i), g = run.guesses[i], r = results[i];
    globe.setMarks(null);
    globe.setHint(null);
    globe.setHidden([]);
    globe.setPin(g.pin, { drop: false });
    var points = [g.pin];
    var caps = [];
    if (p.type === "country") {
      globe.setHighlight(p.features.map(function (id) { return world.byId[id].index; }));
      var f = world.byId[p.country];
      // Frame the main part of the country, not far-off islands.
      caps.push({ center: f.label, radius: Math.min(f.cap.radius, Math.sqrt(f.area / Math.PI) / C.EARTH_KM * 1.4) });
      var mark = r.target || (f.small ? f.label : null);
      globe.setTruth(mark, { pulse: animated && !!mark });
      if (r.target) points.push(r.target);
    } else {
      globe.setHighlight([]);
      globe.setTruth(p.at, { pulse: animated });
      points.push(p.at);
    }
    var fit = globe.fitView(points, caps, 9, cardInsets(true));
    if (!animated) {
      globe.setArc(r.target ? g.pin : null, r.target, { animate: false });
      globe.flyTo(fit.center, fit.zoom, { instant: true });
      return Promise.resolve();
    }
    globe.setArc(null, null);
    return globe.flyTo(fit.center, fit.zoom, { duration: 900 }).then(function () {
      if (r.target) globe.setArc(g.pin, r.target, { animate: !CB.settings.reducedMotion(), duration: 650 });
    });
  }

  /*
   * Screen space (px from each edge of the globe) taken by the cards over
   * it, so fitted views keep pins out from under them. The result card
   * isn't laid out yet when the reveal starts, so its height is an
   * estimate.
   */
  function cardInsets(forResult) {
    var box = canvas.getBoundingClientRect();
    var inset = { top: 0, bottom: 0 };
    var prompt = $("[data-prompt]").getBoundingClientRect();
    if (prompt.height) inset.top = Math.max(0, prompt.bottom - box.top + 8);
    var dock = forResult ? Math.min(190, box.height * 0.3) : box.bottom - panelEl.getBoundingClientRect().top + 30;
    inset.bottom = Math.max(0, dock);
    return inset;
  }

  // Beside the summary panel on wide screens, above it on narrow ones.
  function summaryInsets() {
    var box = canvas.getBoundingClientRect();
    var panel = summaryEl.getBoundingClientRect();
    if (!panel.width) return {};
    if (panel.left > box.left + box.width / 2) return { right: box.right - panel.left + 12 };
    return { bottom: box.bottom - panel.top + 12 };
  }

  function clearRoundMarks() {
    globe.setPin(null);
    globe.setTruth(null);
    globe.setArc(null, null);
    globe.setHint(null);
    globe.setHighlight([]);
  }

  // Shows the round being played: its pin and hint, if any, and hides the
  // target country's label.
  function showPlay(fresh) {
    var i = run.guesses.length;
    var p = place(i);
    globe.setMarks(null);
    clearRoundMarks();
    globe.setHidden(p.type === "country" ? p.features : []);
    if (run.pending.hint) globe.setHint(B.hintCircle(p.at, hintKey(i)));
    if (run.pending.pin) {
      globe.setPin(run.pending.pin, { drop: false });
      globe.flyTo(run.pending.pin, Math.max(globe.getView().zoom, 1.4), { instant: true });
    } else if (fresh) {
      // Each round starts zoomed out, without moving east or west.
      globe.flyTo([globe.getView().center[0], 20], 1, { instant: !!fresh.instant });
    }
  }

  function next() {
    if (phase() !== "result" || confirming) return;
    run.acked = run.guesses.length;
    recentPicks = [];
    if (runOver()) {
      saveNow();
      render();
      finishRun(false);
      summaryTitle.focus({ preventScroll: true });
      return;
    }
    ensureDealt();
    saveNow();
    showPlay({ instant: false });
    render();
    focusGlobe();
  }

  nextBtn.addEventListener("click", next);

  document.addEventListener("keydown", function (event) {
    if (phase() !== "result" || confirming || CB.ui.shouldIgnoreKey(event) || CB.ui.onControl(event)) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      next();
    }
  });

  // ---------- The end of a run ----------

  function recordUnlimited() {
    var count = run.acked;
    var entry = { length: run.length, kinds: run.kinds, score: total(count), rounds: count, date: Date.now() };
    unlimited.history.unshift(entry);
    unlimited.history = unlimited.history.slice(0, C.HISTORY);
    var finished = runOver();
    if (finished && (unlimited.best[run.length] === undefined || entry.score > unlimited.best[run.length])) unlimited.best[run.length] = entry.score;
    run.recorded = true;
  }

  function finishRun(silent) {
    var sum = total(results.length);
    var max = runLength() === Infinity ? null : runLength() * C.MAX;
    var row = B.shareRow(results);
    var label;
    if (isDaily()) label = null;
    else label = endless() ? "Endless" : LENGTH_NAMES[run.length];
    var scoreText = max ? B.withCommas(sum) + "/" + B.withCommas(max) : B.withCommas(sum) + " points, " + results.length + (results.length === 1 ? " place" : " places");
    var share = [frame.shareTitle(label), row + " " + scoreText, frame.shareUrl()].filter(Boolean).join("\n");
    if (!isDaily() && !run.recorded) {
      recordUnlimited();
      saveNow();
    }
    // A daily run finished after midnight still counts for its own day.
    var today = frame.today;
    if (run.day !== undefined) frame.today = run.day;
    frame.finish({
      won: true,
      score: sum,
      bucket: B.bucket(sum),
      title: max ? B.verdictTitle(sum, max) : endlessTitle(results.length),
      text: max ? "You scored " + B.withCommas(sum) + " out of " + B.withCommas(max) + "." : "You found " + results.length + (results.length === 1 ? " place" : " places") + " for " + B.withCommas(sum) + " points.",
      share: share,
      detail: "Scored " + sum + "/" + (max || ""),
      silent: silent,
      delay: 900
    });
    frame.today = today;
    showSummaryMap();
  }

  function endlessTitle(n) {
    return n >= 25 ? "A seasoned navigator" : n >= 15 ? "Long voyage" : n >= 8 ? "Good run" : "Short trip";
  }

  // Every pin and true spot of the run, numbered, on one globe.
  function showSummaryMap() {
    if (!globe) return;
    clearRoundMarks();
    globe.setHidden([]);
    var marks = run.guesses.map(function (g, i) {
      return { pin: g.pin, truth: results[i].target || place(i).at };
    });
    globe.setMarks(marks);
    var pts = [];
    marks.forEach(function (m) { pts.push(m.pin, m.truth); });
    var fit = globe.fitView(pts, [], 4, summaryInsets());
    globe.flyTo(fit.center, fit.zoom, { instant: true });
  }

  function newRunOrDaily() {
    if (isDaily()) {
      if (run.day !== frame.today) {
        load();
        focusGlobe();
      } else showSetup();
    } else showSetup();
  }

  againBtn.addEventListener("click", newRunOrDaily);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  // ---------- Drawing the page ----------

  function bandName(r) {
    return C.BANDS[r.band].name;
  }

  function renderTop() {
    var ph = phase();
    var shown = ph === "result" ? run.guesses.length : run.acked;
    pipsEl.innerHTML = "";
    var len = runLength();
    if (len === Infinity) {
      pipsEl.appendChild(el("li", { className: "br-pip br-pip--more", text: "Place " + (ph === "over" ? run.guesses.length : run.guesses.length + (ph === "play" ? 1 : 0)) }));
    } else {
      var now = ph === "play" ? run.guesses.length : ph === "result" ? run.guesses.length - 1 : -1;
      for (var i = 0; i < len; i++) {
        var done = i < shown;
        var li = el("li", {
          className: "br-pip" + (done ? " br-pip--done" : "") + (i === now ? " br-pip--current" : ""),
          "aria-label": "Place " + (i + 1) + ": " + (done ? results[i].points + " points" : i === now ? "now" : "to come"),
          "aria-current": i === now ? "step" : null
        }, [el("span", { text: String(i + 1), "aria-hidden": "true" })]);
        if (done) li.style.setProperty("--band", "var(--band-" + results[i].band + ")");
        pipsEl.appendChild(li);
      }
    }
    var sum = total(shown);
    totalEl.innerHTML = "";
    totalEl.appendChild(el("strong", { text: B.withCommas(sum) }));
    if (len !== Infinity) totalEl.appendChild(el("span", { text: " / " + B.withCommas(len * C.MAX) }));
    totalEl.setAttribute("aria-label", "Total " + sum + (len !== Infinity ? " of " + len * C.MAX : " points"));
    strikesEl.hidden = !endless();
    strikesEl.innerHTML = "";
    if (endless()) {
      var used = strikes(shown);
      strikesEl.setAttribute("aria-label", "Strikes: " + used + " of " + C.ENDLESS.strikes);
      for (var k = 0; k < C.ENDLESS.strikes; k++) {
        strikesEl.appendChild(el("li", { className: "br-strike" + (k < used ? " br-strike--on" : ""), "aria-hidden": "true" }));
      }
    }
  }

  function renderPrompt() {
    var ph = phase();
    var i = ph === "result" ? run.guesses.length - 1 : run.guesses.length;
    var p = place(i);
    if (!p) return;
    kindEl.textContent = B.TYPE_NAMES[p.type];
    kindEl.setAttribute("data-kind-type", p.type);
    nameEl.textContent = p.name;
    clueEl.textContent = clueFor(p);
    canvas.setAttribute("aria-label", "Globe. Find " + p.name + (clueFor(p) ? ", " + clueFor(p) : "") + ".");
  }

  function renderControls() {
    var ph = phase();
    var playing = ph === "play" && !confirming;
    panelEl.hidden = ph !== "play";
    confirmBtn.disabled = !playing || !run.pending.pin;
    var hard = hardMode();
    hintBtn.hidden = hard;
    hintBtn.disabled = !playing || run.pending.hint;
    hintBtn.setAttribute("aria-pressed", String(!!(run && run.pending.hint)));
    hintBtn.firstChild.nodeValue = run && run.pending.hint ? "Hint used " : "Hint ";
    hintCostEl.textContent = "−" + C.HINT.cost;
    hintSr.textContent = ", costs " + C.HINT.cost + " points";
    Array.prototype.forEach.call(zoomBtns, function (b) { b.disabled = !!confirming; });
    if (ph !== "play") tipEl.textContent = "";
    else if (confirming) tipEl.textContent = "";
    else if (!run.pending.pin) tipEl.textContent = (touchFirst() ? "Tap" : "Click") + " the globe to drop your pin.";
    else tipEl.textContent = "Drag the pin or " + (touchFirst() ? "tap" : "click") + " elsewhere to move it, then Confirm.";
  }

  function touchFirst() {
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  function renderResult() {
    var i = run.guesses.length - 1;
    var p = place(i), r = results[i];
    bandEl.textContent = "";
    bandEl.appendChild(el("span", { text: C.BANDS[r.band].emoji, "aria-hidden": "true" }));
    bandEl.appendChild(document.createTextNode(bandName(r)));
    resultEl.style.setProperty("--band", "var(--band-" + r.band + ")");
    pointsEl.textContent = "+" + r.points;
    pointsEl.setAttribute("aria-label", r.points + (r.points === 1 ? " point" : " points"));
    resultName.textContent = placeTitle(p);
    var line;
    if (r.how === "inside" || r.how === "zone") line = "Your pin is inside " + B.inName(p.name) + ".";
    else if (r.how === "near") line = "Within " + dist(C.SMALL.reachKm) + " of a small island country, so it counts as inside.";
    else if (p.type === "country") line = dist(r.km) + " from the border.";
    else line = dist(r.km) + " away.";
    if (r.hinted) line += " Hint used: −" + C.HINT.cost + ".";
    if (endless() && B.isStrike(r)) line += " Strike " + strikes(i + 1) + " of " + C.ENDLESS.strikes + ".";
    distEl.textContent = line;
    factEl.textContent = p.fact;
    nextBtn.textContent = runOver() ? "See results" : "Next place";
  }

  function renderSummary() {
    var len = runLength();
    var sum = total(results.length);
    scoreEl.innerHTML = "";
    scoreEl.appendChild(el("strong", { text: B.withCommas(sum) }));
    if (len !== Infinity) scoreEl.appendChild(el("span", { text: "/" + B.withCommas(len * C.MAX) }));
    scoreEl.setAttribute("aria-label", len !== Infinity ? sum + " out of " + len * C.MAX : sum + " points");
    summaryTitle.textContent = len !== Infinity ? B.verdictTitle(sum, len * C.MAX) : endlessTitle(results.length);
    reviewEl.innerHTML = "";
    run.guesses.forEach(function (g, i) {
      var p = place(i), r = results[i];
      var num = el("span", { className: "br-review__num", text: String(i + 1), "aria-hidden": "true" });
      num.style.setProperty("--band", "var(--band-" + r.band + ")");
      var howFar = r.inside ? "Inside" : dist(r.km, true) + (p.type === "country" ? " from the border" : " away");
      reviewEl.appendChild(el("li", { className: "br-review__item" }, [
        num,
        el("span", { className: "br-review__name" }, [
          placeTitle(p),
          el("span", { className: "br-review__kind", text: B.TYPE_NAMES[p.type] + (r.hinted ? ", hint used" : "") + (endless() && B.isStrike(r) ? ", strike" : "") })
        ]),
        el("span", { className: "br-review__points" }, [
          el("span", { className: "visually-hidden", text: C.BANDS[r.band].name + ", " }),
          r.points + (r.points === 1 ? " pt" : " pts"),
          el("span", { className: "br-review__dist", text: howFar })
        ])
      ]));
    });
    if (isDaily()) againBtn.textContent = run.day !== frame.today ? "Play today's places" : "Play Unlimited";
    else againBtn.textContent = "New run";
  }

  function render() {
    var ph = phase();
    stage.classList.toggle("br-stage--setup", ph === "setup");
    stage.classList.toggle("br-stage--over", ph === "over");
    setupEl.hidden = ph !== "setup";
    summaryEl.hidden = ph !== "over";
    resultEl.hidden = ph !== "result" || confirming;
    frame.toolButtons["new"].hidden = isDaily();
    if (ph === "setup") {
      frame.setProgress(0, 0);
      return;
    }
    renderTop();
    renderPrompt();
    renderControls();
    if (ph === "result" && !confirming) renderResult();
    if (ph === "over") renderSummary();
    if (runLength() === Infinity) frame.setProgress(0, 0);
    else frame.setProgress(run.acked, runLength());
  }

  // Draws the run as it stands, as after a refresh: no animation.
  function showRun() {
    var ph = phase();
    if (globe) {
      if (ph === "result") reveal(run.guesses.length - 1, false);
      else if (ph === "play") showPlay({ instant: true });
    }
    render();
  }

  // ---------- Buttons, settings, and keys ----------

  Array.prototype.forEach.call(zoomBtns, function (b) {
    b.addEventListener("click", function () {
      if (globe) globe.zoomStep(Number(b.getAttribute("data-zoom")));
    });
  });

  function applySettings() {
    if (!globe) return;
    var s = CB.settings.get();
    globe.setOptions({ labels: !s.globeExpert, grid: !!s.globeGrid });
    globe.refreshColors();
  }

  document.addEventListener("cb:settings", function () {
    applySettings();
    if (setupOpen) renderSetup();
    if (run) render();
  });

  // ---------- Stats: Unlimited's own section ----------

  function buildStatsExtra(body) {
    var data = unlimited || cleanUnlimited(CB.store.get(UNLIMITED_KEY, null));
    if (!data.history.length && isDaily()) return;
    body.appendChild(el("h3", { className: "section-title", text: "Unlimited" }));
    body.appendChild(el("div", { className: "stat-row" }, C.RUN_LENGTHS.map(function (len) {
      return el("div", { className: "stat" }, [
        el("span", { className: "stat__value", text: data.best[len] === undefined ? "–" : B.withCommas(data.best[len]) }),
        el("span", { className: "stat__label", text: "Best, " + LENGTH_NAMES[len].toLowerCase() })
      ]);
    })));
    if (!data.history.length) {
      body.appendChild(el("p", { className: "empty-note", text: "Finish an Unlimited run to see it here." }));
      return;
    }
    var list = el("ol", { className: "br-history", "aria-label": "Last " + data.history.length + " Unlimited runs" });
    data.history.forEach(function (h) {
      var when = new Date(h.date);
      var max = h.length ? h.length * C.MAX : null;
      list.appendChild(el("li", { className: "br-history__item" }, [
        el("span", { className: "br-history__what", text: LENGTH_NAMES[h.length] + ", " + KIND_NAMES[h.kinds].toLowerCase() + (h.length && h.rounds < h.length ? " (left early)" : "") }),
        el("span", { className: "br-history__when", text: CB.time.dateLabel(when) }),
        el("span", { className: "br-history__score", text: B.withCommas(h.score) + (max ? "/" + B.withCommas(max) : " in " + h.rounds) })
      ]));
    });
    body.appendChild(list);
  }

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Find each place on the globe. Drag to spin, scroll or pinch to zoom, and click or tap to drop your pin. Move it all you like, then Confirm." }));
    var list = el("ul", { className: "br-help-list" });
    [
      "Closer pins score more, up to " + C.MAX + " a place. Anywhere inside the right country scores " + C.MAX + ".",
      "A hint circles the area for " + C.HINT.cost + " points.",
      "Keys: arrows spin, + and − zoom, Enter drops a pin in the middle."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "Five new places every day. Unlimited keeps going with no repeats." }));
  }

  // ---------- Start ----------

  if (!globe) {
    fail("Your browser couldn't draw the globe", [
      "Bearings needs canvas drawing, which is turned off or not supported here. Try another browser, or turn off any setting that blocks canvas."
    ]);
    frame.toolButtons["new"].hidden = true;
    return;
  }

  applySettings();
  CB.ui.setFocusFallback(canvas);
  load();
  if (!frame.firstVisit() && phase() === "over" && isDaily()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen() && phase() === "play") focusGlobe();
})();
