/*
 * Bearings: find places on a globe, in one of several modes. Each mode has
 * a Daily run (five places, the same for everyone) and Unlimited runs.
 * Distances and scoring live in bearings-core.js, the modes (what they
 * ask, how they score, saving and stats) in bearings-modes.js and
 * bearings-config.js, the globe in bearings-globe.js, and the places in
 * places.js; this file runs the screens, the rounds, and saving.
 *
 * No place names show on the globe during a round, in any mode: only the
 * prompt names what to find (and some modes don't even do that). The
 * answer's name shows after Confirm. Study mode, in Unlimited, labels
 * countries and doesn't count.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var B = window.BearingsCore;
  var M = window.BearingsModes;
  var C = B.config;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "bearings" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var canvas = $("[data-globe]");
  var pipsEl = $("[data-pips]");
  var chipBtn = $("[data-mode-chip]");
  var studyBadge = $("[data-study-badge]");
  var kindEl = $("[data-kind]");
  var nameEl = $("[data-name]");
  var clueEl = $("[data-clue]");
  var promptEl = $("[data-prompt]");
  var flagEl = $("[data-flag]");
  var totalEl = $("[data-total]");
  var strikesEl = $("[data-strikes]");
  var panelEl = $("[data-panel]");
  var hintBtn = $("[data-hint]");
  var hintCostEl = $("[data-hint-cost]");
  var hintSr = $("[data-hint-sr]");
  var clueBtn = $("[data-next-clue]");
  var clueCostEl = $("[data-clue-cost]");
  var clueSr = $("[data-clue-sr]");
  var cluesEl = $("[data-clues]");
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
  var summaryMode = $("[data-summary-mode]");
  var reviewEl = $("[data-review]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");
  var modesEl = $("[data-modes]");
  var modesTitle = $("#br-modes-title");
  var modesLead = $("[data-modes-lead]");
  var optsEl = $("[data-unlimited-opts]");
  var lengthsEl = $("[data-lengths]");
  var studySwitch = $("[data-study]");
  var gridEl = $("[data-mode-grid]");
  var errorEl = $("[data-error]");
  var zoomBtns = document.querySelectorAll("[data-zoom]");

  var KEYS = {
    version: "bearings:v",
    prefs: "bearings:prefs",
    stats: "bearings:modes",
    overall: "bearings:stats"
  };
  var VERSION = 2;
  var LENGTH_NAMES = { 5: "5 places", 10: "10 places", 0: "Endless" };

  function dailyKey(id) {
    return "bearings:d:" + id;
  }

  function unlimitedKey(id) {
    return "bearings:u:" + id;
  }

  // Small line icons for the modes, drawn like the site's own icon set.
  var MODE_ICONS = {
    country: '<path d="M5 7.5 9 5l3 2 4-1.5 3 3-1 4 1.5 3.5-4 2.5-3-1-3 1.5L6 16l1-3.5L4.5 10z"/>',
    city: '<path d="M3.5 20.5h17"/><path d="M5.5 20.5V10h4v10.5"/><path d="M9.5 20.5V5h5v15.5"/><path d="M14.5 20.5V12h4v8.5"/>',
    landmark: '<path d="M4 20.5h16"/><path d="M6.5 20.5 10.6 4h2.8l4.1 16.5"/><path d="M8.4 13h7.2"/>',
    variety: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><circle cx="16.5" cy="7.5" r="3.5"/><path d="M7.5 13.5 11 20H4z"/><path d="M13 16.5h7M16.5 13v7"/>',
    capital: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l1.4 2.9 3.1.4-2.3 2.1.6 3.1L12 14.5 9.2 16l.6-3.1-2.3-2.1 3.1-.4z"/>',
    flag: '<path d="M5.5 20.5V4"/><path d="M5.5 5h13v9h-13"/><path d="M12 5v9"/>',
    water: '<path d="M3 8c2 0 2-1.5 4.5-1.5S9.5 8 12 8s2-1.5 4.5-1.5S18.5 8 21 8"/><path d="M3 13c2 0 2-1.5 4.5-1.5S9.5 13 12 13s2-1.5 4.5-1.5S18.5 13 21 13"/><path d="M3 18c2 0 2-1.5 4.5-1.5S9.5 18 12 18s2-1.5 4.5-1.5S18.5 18 21 18"/>',
    island: '<path d="M3 19.5c3-2.5 15-2.5 18 0"/><path d="M12 17V9"/><path d="M12 9c-1.5-2.5-4.5-3-6.5-1.5M12 9c1.5-2.5 4.5-3 6.5-1.5M12 9c-.5-2.5 0-4.5 2-5.5"/>',
    relief: '<path d="M2.5 19.5 9 8l4 6.5 2.5-3.5 6 8.5z"/><path d="M7.4 10.7l1.6 1.4 1.5-1.3"/>',
    blind: '<path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="2.8"/><path d="M4 20 20 4"/>',
    clue: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5"/><path d="M8.6 8.8a2 2 0 1 1 2.7 1.9c-.6.3-.8.7-.8 1.3"/><path d="M10.5 14.2v.1"/>',
    halfway: '<circle cx="4.5" cy="16.5" r="2"/><circle cx="19.5" cy="7.5" r="2"/><path d="M6.3 15.4 17.7 8.6"/><path d="M12 8.5v6M9 11.5h6"/>',
    antipode: '<circle cx="12" cy="12" r="8.5"/><circle cx="8.2" cy="8.2" r="1.7"/><circle cx="15.8" cy="15.8" r="1.7"/><path d="M9.6 9.6l4.8 4.8"/>',
    coords: '<path d="M4 8h16M4 16h16M8 4v16M16 4v16"/><circle cx="16" cy="8" r="2.2"/>'
  };

  function modeIcon(id) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (MODE_ICONS[id] || "") + "</svg>";
  }

  // ---------- State ----------

  var world = null;
  var places = null;
  var modes = null;
  var globe = null;
  var prefs = null;        // the mode screen's choices (BearingsModes.cleanPrefs)
  var mode = null;         // the mode being played
  var run = null;          // its run (see BearingsModes.cleanRun)
  var seen = [];           // Unlimited: items of this mode already dealt
  var results = [];        // scored guesses of the run, cached
  var screen = "modes";    // "modes" (choosing) or "run"
  var confirming = false;  // between Confirm and the result card
  var recentPicks = [];    // for undoing the clicks of a double-click
  var saveTimer = 0;

  var frame = CB.game.setup({
    id: "bearings",
    scored: true,
    practiceName: "Unlimited",
    practiceAgain: "New run",
    helpBuild: buildHelp,
    distTitle: "Daily results",
    distLabels: C.PERCENT_LABELS,
    tools: [
      { id: "modes", label: "Modes", icon: "games", onClick: function () { showModes(true); }, title: "Choose a mode" },
      { id: "new", label: "New run", icon: "refresh", onClick: function () { newRun(); }, title: "Start a new Unlimited run" }
    ],
    onMode: onVariant,
    onNewDay: onNewDay,
    onPractice: function () { newRun(); },
    canSwitch: function () { return !confirming; },
    statsBody: buildStatsBody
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
    modesEl.hidden = true;
    frame.toolButtons.modes.hidden = true;
    frame.toolButtons["new"].hidden = true;
  }

  try {
    world = B.loadBorders(window.CB_BEARINGS_BORDERS);
    places = B.loadPlaces(window.CB_BEARINGS_PLACES, world);
    modes = M.buildModes({ places: places, geo: window.CB_BEARINGS_GEO || null, flags: window.CB_BEARINGS_FLAGS || null, clues: window.CB_BEARINGS_CLUES || null }, world);
  } catch (e) {
    world = null;
  }

  if (!world || !modes || !modes.list.some(function (m) { return m.available; })) {
    fail("The places didn't load", ["Try reloading the page."]);
    return;
  }

  try {
    globe = window.BearingsGlobe.create(canvas, world, {
      onPick: onPick,
      onPinMove: onPinMove,
      onDoublePick: onDoublePick,
      reducedMotion: CB.settings.reducedMotion,
      fillPolygons: B.fillPolygons,
      labelZoom: C.LABEL_ZOOM,
      minZoom: C.ZOOM.min,
      maxZoom: C.ZOOM.max,
      zoomStep: C.ZOOM.step,
      pinLocked: function () { return phase() !== "play" || confirming; }
    });
  } catch (e) {
    globe = null;
  }

  // Study mode's country labels use the places' own names, and only
  // countries that are in the game get one. Labels are off otherwise.
  if (globe) {
    globe.setLabels(world.features.filter(function (f) { return !!places.names[f.id]; }).map(function (f) {
      return { id: f.id, name: places.names[f.id], at: f.label, area: f.area };
    }));
  }

  // ---------- Saved data ----------

  /*
   * Saves from before modes move over once (see BearingsModes.migrate):
   * the daily record becomes Variety's and, in percent, the overall one;
   * today's run carries on as Variety's; Unlimited runs, history, and
   * bests go to their modes.
   */
  function migrateOnce() {
    if (CB.store.get(KEYS.version, 0) === VERSION) return;
    var out = M.migrate({
      stats: CB.store.get(KEYS.overall, null),
      daily: CB.store.get("bearings:daily", null),
      unlimited: CB.store.get("bearings:unlimited", null)
    }, modes, CB.stats.clean);
    if (out.overall) CB.store.set(KEYS.overall, out.overall);
    CB.store.set(KEYS.stats, out.stats);
    Object.keys(out.daily).forEach(function (id) { CB.store.set(dailyKey(id), out.daily[id]); });
    Object.keys(out.unlimited).forEach(function (id) { CB.store.set(unlimitedKey(id), out.unlimited[id]); });
    CB.store.set(KEYS.prefs, out.prefs);
    CB.store.set(KEYS.version, VERSION);
  }

  function loadPrefs() {
    prefs = M.cleanPrefs(CB.store.get(KEYS.prefs, null));
  }

  function savePrefs() {
    CB.store.set(KEYS.prefs, prefs);
  }

  function loadAllStats() {
    return M.cleanAllStats(CB.store.get(KEYS.stats, null), CB.stats.clean);
  }

  function updateStats(fn) {
    var all = loadAllStats();
    fn(all);
    CB.store.set(KEYS.stats, all);
  }

  function loadOverall() {
    return CB.stats.load("bearings", C.PERCENT_LABELS.length);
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

  function isDaily() {
    return frame.mode === "daily";
  }

  function item(i) {
    return mode.get(run.ids[i]);
  }

  function scoreConfig(it) {
    return M.scoreConfig(mode.cfg, it.kind);
  }

  // Most points one round of a mode can score (every kind in a mode has
  // the same maximum; the tests check).
  function roundMax(m) {
    return M.scoreConfig(m.cfg, m.cfg.kinds[0]).max;
  }

  // Rounds in the run: 5 for Daily, the chosen length for Unlimited, or
  // Infinity for Endless.
  function runLength() {
    if (!run) return 0;
    if (run.day !== undefined) return run.ids.length;
    return run.length || Infinity;
  }

  function runMax() {
    var len = runLength();
    return len === Infinity ? null : len * roundMax(mode);
  }

  function endless() {
    return !!run && run.day === undefined && run.length === 0;
  }

  function strike(i) {
    return M.isStrike(results[i], M.strikeKm(mode.cfg, item(i).kind));
  }

  function strikes(upTo) {
    var n = 0;
    for (var i = 0; i < Math.min(upTo, results.length); i++) if (strike(i)) n++;
    return n;
  }

  function runOver(r) {
    r = r || run;
    if (!r) return false;
    if (r.day === undefined && r.length === 0) return r === run && strikes(r.guesses.length) >= C.ENDLESS.strikes;
    return r.guesses.length >= (r.day !== undefined ? r.ids.length : r.length);
  }

  /*
   * Where things are:
   *   modes   choosing a mode
   *   result  a round's result card is showing
   *   over    the run is finished
   *   play    placing a pin
   */
  function phase() {
    if (screen === "modes" || !run || !mode) return "modes";
    if (run.acked < run.guesses.length) return "result";
    if (runOver()) return "over";
    return "play";
  }

  function scoreAll() {
    results = run ? run.guesses.map(function (g, i) {
      return M.scoreGuess(world, mode.cfg, item(i), g);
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

  function hintKey(i) {
    return run.ids[i] + ":" + (run.day !== undefined ? "d" + run.day : "u" + run.seed);
  }

  // Variety's daily results are kept under the old daily's slot, so a
  // day finished before modes isn't counted twice.
  function slotFor(m) {
    return m.id === "variety" ? "main" : m.id;
  }

  function studying() {
    return !!run && run.study === true;
  }

  // ---------- Saving ----------

  function saveNow() {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    if (!run || !mode) return;
    if (run.day !== undefined) CB.store.set(dailyKey(mode.id), run);
    else CB.store.set(unlimitedKey(mode.id), { run: run, seen: seen });
  }

  // Pin drags save a moment after they stop.
  function saveSoon() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveNow, 250);
  }

  window.addEventListener("pagehide", function () { if (saveTimer) saveNow(); });

  // A mode's saved Daily run for today, or null.
  function savedDaily(m, day) {
    var saved = M.cleanRun(CB.store.get(dailyKey(m.id), null), m);
    return saved && saved.day === day ? saved : null;
  }

  function savedUnlimited(m) {
    var raw = CB.store.get(unlimitedKey(m.id), null);
    raw = raw && typeof raw === "object" ? raw : {};
    var r = M.cleanRun(raw.run, m);
    return {
      run: r && r.day === undefined ? r : null,
      seen: Array.isArray(raw.seen) ? raw.seen.filter(function (id) { return !!m.get(id); }) : []
    };
  }

  // ---------- Runs ----------

  // A round not yet played: no pin, no hint, and in Clue one clue showing.
  function freshPending(m) {
    var p = { pin: null, hint: false };
    if (m.cfg.clues) p.clues = 1;
    return p;
  }

  function loadDaily(m) {
    run = savedDaily(m, frame.today) || { mode: m.id, day: frame.today, ids: m.daily(frame.today), guesses: [], acked: 0, pending: freshPending(m) };
    seen = [];
  }

  function loadUnlimited(m) {
    var u = savedUnlimited(m);
    run = u.run;
    seen = u.seen;
  }

  // Unlimited deals one place at a time, as each round starts.
  function ensureDealt() {
    if (!run || run.day !== undefined || run.ids.length > run.guesses.length || runOver()) return;
    var dealt = mode.deal(seen, run.ids[run.ids.length - 1] || null, Math.random);
    seen = dealt.seen;
    run.ids.push(dealt.id);
  }

  function startUnlimited() {
    // A run left unfinished is dropped, but still counts toward history if
    // it had any rounds.
    if (run && run.day === undefined && !run.recorded && run.acked > 0) recordUnlimited();
    run = { mode: mode.id, ids: [], guesses: [], acked: 0, pending: freshPending(mode), length: prefs.length, seed: Math.floor(Math.random() * 1e9) };
    if (prefs.study) run.study = true;
    results = [];
  }

  function setLabel() {
    if (screen === "modes" || !mode) frame.setLabel(isDaily() ? frame.dailyLabel() : "Unlimited");
    else frame.setLabel(mode.cfg.name + ", " + (run && run.day !== undefined ? "No. " + (run.day + 1) : "Unlimited"));
  }

  /*
   * Opens a mode in the current variant. Daily picks up today's run (or
   * shows it finished). Unlimited carries on a run under way, or starts a
   * new one unless restoring after a refresh.
   */
  function openMode(id, restoring) {
    var m = modes.byId[id];
    if (!m || !m.available || confirming) return false;
    saveNow();
    mode = m;
    if (isDaily()) loadDaily(m);
    else {
      loadUnlimited(m);
      // After a refresh, a finished run shows its summary; from the mode
      // screen, a finished run (or none) means a new one.
      if (!run && restoring) return false;
      if (!run || (!restoring && runOverStored(run))) startUnlimited();
    }
    prefs.lastMode = m.id;
    if (prefs.tried.indexOf(m.id) === -1) prefs.tried.push(m.id);
    prefs.screen = "run";
    savePrefs();
    enterRun();
    return true;
  }

  function enterRun() {
    screen = "run";
    confirming = false;
    recentPicks = [];
    frame.clearFinished();
    scoreAll();
    ensureDealt();
    saveNow();
    showRun();
    if (phase() === "over") finishRun(true);
    if (phase() === "over") summaryTitle.focus({ preventScroll: true });
    else if (phase() === "result") nextBtn.focus({ preventScroll: true });
    else {
      focusGlobe();
      announceRound();
    }
  }

  function newRun() {
    if (confirming) return;
    if (isDaily()) {
      frame.setMode("practice");
      return;
    }
    if (!mode) {
      showModes(true);
      return;
    }
    startUnlimited();
    prefs.screen = "run";
    savePrefs();
    enterRun();
  }

  // The header's Daily / Unlimited switch: the same mode, in the other
  // variant, if there's something to show; otherwise the mode screen.
  function onVariant() {
    window.clearTimeout(saveTimer);
    confirming = false;
    frame.clearFinished();
    if (screen === "modes" || !mode) {
      showModes(false);
      return;
    }
    if (isDaily()) {
      openMode(mode.id, true);
      return;
    }
    var u = savedUnlimited(mode);
    if (u.run && !runOverStored(u.run)) openMode(mode.id, true);
    else showModes(false);
  }

  // runOver for a saved run that isn't on screen (Endless needs scoring).
  function runOverStored(r) {
    if (r.day !== undefined || r.length !== 0) return runOver(r);
    var m = modes.byId[r.mode] || mode;
    var n = 0;
    r.guesses.forEach(function (g, i) {
      var it = m.get(r.ids[i]);
      var res = M.scoreGuess(world, m.cfg, it, g);
      if (M.isStrike(res, M.strikeKm(m.cfg, it.kind))) n++;
    });
    return n >= C.ENDLESS.strikes;
  }

  function onNewDay() {
    if (screen === "modes") {
      renderModes();
      setLabel();
      return;
    }
    // A daily run that's under way finishes first; the new places wait.
    if (run && run.day !== undefined && run.day !== frame.today && run.guesses.length && phase() !== "over") return;
    openMode(mode.id, true);
  }

  // ---------- The mode screen ----------

  function showModes(userAsked) {
    if (confirming) return;
    saveNow();
    screen = "modes";
    prefs.screen = "modes";
    savePrefs();
    frame.clearFinished();
    if (globe) {
      globe.setMarks(null);
      clearRoundMarks();
      applyGlobeOptions();
    }
    clearAnswerText();
    render();
    var last = userAsked && prefs.lastMode && gridEl.querySelector("[data-play='" + prefs.lastMode + "']");
    if (last) last.focus({ preventScroll: true });
    else modesTitle.focus({ preventScroll: true });
  }

  function segmented(container, options, current, onPick) {
    container.innerHTML = "";
    options.forEach(function (o) {
      var b = el("button", { type: "button", text: o.label, "aria-pressed": String(o.value === current) });
      b.addEventListener("click", function () { onPick(o.value); });
      container.appendChild(b);
    });
  }

  // What a mode's card says about the player's runs in this variant.
  function cardState(m) {
    var max = C.ROUNDS * roundMax(m);
    var st = loadAllStats()[m.id];
    if (isDaily()) {
      var d = savedDaily(m, frame.today);
      var best = st.daily.best === null ? null : B.withCommas(st.daily.best) + "/" + B.withCommas(max);
      if (d && runOver(d)) {
        var sum = 0;
        d.guesses.forEach(function (g, i) {
          var it = m.get(d.ids[i]);
          sum += M.scoreGuess(world, m.cfg, it, g).points;
        });
        return { action: "See result", status: "Today: " + B.withCommas(sum) + "/" + B.withCommas(max), done: true };
      }
      if (d && (d.guesses.length || d.pending.pin)) return { action: "Continue", status: "Round " + Math.min(d.guesses.length + 1, d.ids.length) + " of " + d.ids.length };
      return { action: "Play", status: best ? "Best: " + best : "No score yet" };
    }
    var u = savedUnlimited(m);
    if (u.run && !runOverStored(u.run)) {
      return { action: "Continue", status: (u.run.study ? "Study, " : "") + LENGTH_NAMES[u.run.length].toLowerCase() + ", round " + (u.run.guesses.length + 1) };
    }
    var b = st.best[prefs.length];
    return { action: "Play", status: b === undefined ? "No score yet" : "Best, " + LENGTH_NAMES[prefs.length].toLowerCase() + ": " + B.withCommas(b) };
  }

  function renderModes() {
    var daily = isDaily();
    modesLead.textContent = daily ?
      "Five places in each mode, the same for everyone today." :
      "As many places as you like. Nothing repeats until you've seen them all.";
    optsEl.hidden = daily;
    if (!daily) {
      segmented(lengthsEl, C.RUN_LENGTHS.map(function (len) { return { value: len, label: LENGTH_NAMES[len] }; }), prefs.length, function (v) {
        prefs.length = v;
        savePrefs();
        renderModes();
        lengthsEl.querySelector("[aria-pressed='true']").focus();
      });
      studySwitch.setAttribute("aria-checked", String(prefs.study));
    }
    var rec = M.recommended(modes, prefs);
    gridEl.innerHTML = "";
    modes.list.forEach(function (m) {
      if (!m.available) return;
      var cfg = m.cfg;
      var state = cardState(m);
      var last = prefs.lastMode === m.id;
      var tag = last ? "Last played" : rec === m.id ? "Recommended for you" : "";
      var play = el("button", {
        type: "button",
        className: "btn btn--sm br-mode__play " + (last || state.action === "Continue" ? "btn--accent" : "btn--ghost"),
        text: state.action,
        "data-play": m.id,
        "aria-describedby": "br-mode-" + m.id
      });
      play.addEventListener("click", function () { openMode(m.id, false); });
      var level = ["Easy", "Medium", "Hard", "Expert"].indexOf(cfg.level) + 1;
      var meter = el("span", { className: "br-mode__meter", "aria-hidden": "true" });
      for (var k = 1; k <= 4; k++) meter.appendChild(el("span", { className: k <= level ? "is-on" : "" }));
      var card = el("li", { className: "br-mode" + (last ? " br-mode--last" : "") + (state.done ? " br-mode--done" : "") }, [
        el("div", { className: "br-mode__head" }, [
          el("span", { className: "br-mode__icon", html: modeIcon(cfg.icon) }),
          el("h3", { className: "br-mode__name", id: "br-mode-" + m.id, text: cfg.name }),
          el("span", { className: "br-mode__level" }, [meter, el("span", { text: cfg.level })])
        ]),
        el("p", { className: "br-mode__blurb", text: cfg.blurb }),
        tag ? el("p", { className: "br-mode__tag", text: tag }) : null,
        el("div", { className: "br-mode__foot" }, [
          el("p", { className: "br-mode__status", text: state.status }),
          play
        ])
      ]);
      card.style.setProperty("--mode-accent", cfg.accent);
      gridEl.appendChild(card);
    });
  }

  studySwitch.addEventListener("click", function () {
    prefs.study = !prefs.study;
    savePrefs();
    studySwitch.setAttribute("aria-checked", String(prefs.study));
    CB.ui.announce(prefs.study ? "Study mode on. New runs show country names and don't count." : "Study mode off.");
  });

  // ---------- Focus ----------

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

  chipBtn.addEventListener("click", function () { showModes(true); });

  // Home-page status, for today's daily runs only.
  function markPlaying(detail) {
    if (run && run.day === frame.today) frame.markPlaying(mode.cfg.name + ": " + detail);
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
    markPlaying("round " + (run.guesses.length + 1) + " of " + run.ids.length);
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

  function hintCost() {
    var i = run.guesses.length;
    return item(i) ? scoreConfig(item(i)).hint || 0 : 0;
  }

  function useHint() {
    if (phase() !== "play" || confirming || run.pending.hint || hardMode() || !hintCost()) return;
    run.pending.hint = true;
    saveNow();
    var i = run.guesses.length;
    var circle = B.hintCircle(item(i).center, hintKey(i));
    globe.setHint(circle);
    var fit = globe.fitView([], [{ center: circle.center, radius: circle.radiusDeg * Math.PI / 180 }], 4, cardInsets(false));
    globe.flyTo(fit.center, fit.zoom);
    renderControls();
    var sc = scoreConfig(item(i));
    CB.ui.announce("Hint: it's somewhere inside the circle, about " + dist(circle.radiusKm) + " across from the middle. This round now scores up to " + (sc.max - sc.hint) + ".");
  }

  hintBtn.addEventListener("click", useHint);

  // Clue: how many clues the round in play shows, and what the next costs.
  function cluesShown() {
    return mode && mode.cfg.clues ? M.clueCount(mode.cfg, run.pending.clues) : 0;
  }

  function nextClueCost() {
    var n = cluesShown(), max = mode.cfg.clues ? mode.cfg.clues.max : [];
    return n && n < max.length ? max[n - 1] - max[n] : 0;
  }

  function nextClue() {
    if (phase() !== "play" || confirming || !nextClueCost()) return;
    run.pending.clues = cluesShown() + 1;
    saveNow();
    renderPrompt();
    renderControls();
    var it = item(run.guesses.length);
    CB.ui.announce("Clue " + run.pending.clues + ": " + it.prompt.clues[run.pending.clues - 1] + " This round now scores up to " + mode.cfg.clues.max[run.pending.clues - 1] + ".");
  }

  clueBtn.addEventListener("click", nextClue);

  // ---------- Confirming and the result ----------

  function confirm() {
    if (phase() !== "play" || confirming || !run.pending.pin) return;
    confirming = true;
    var i = run.guesses.length;
    var guess = { pin: run.pending.pin.slice(), hint: run.pending.hint };
    if (mode.cfg.clues) guess.clues = M.clueCount(mode.cfg, run.pending.clues);
    run.guesses.push(guess);
    run.pending = freshPending(mode);
    results[i] = M.scoreGuess(world, mode.cfg, item(i), guess);
    saveNow();
    if (!studying()) {
      updateStats(function (all) { all[mode.id].bands[results[i].band] += 1; });
    }
    markPlaying(run.guesses.length + " of " + run.ids.length + " placed");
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

  // Where the pin landed, in words, for the result card and the screen
  // reader.
  function whereLine(i, short) {
    var it = item(i), r = results[i], sc = scoreConfig(it);
    if (r.how === "inside" || r.how === "zone") return "Your pin is inside " + (it.inName || B.inName(it.name)) + ".";
    if (r.how === "near") return "Within " + dist(sc.reachKm) + " of " + B.inName(it.name) + "'s coast, so it counts as inside.";
    if (r.how === "close") return "Within " + dist(sc.fullKm) + ", so full marks.";
    if (it.target.type === "country") return (short ? "" : "You were ") + dist(r.km) + " from the border of " + B.inName(it.name) + ".";
    return (short ? "" : "You were ") + dist(r.km) + " away.";
  }

  function resultSentence(i) {
    var r = results[i];
    var pts = r.points + (r.points === 1 ? " point" : " points");
    var extra = endless() && strike(i) ? " That's a strike." : "";
    return whereLine(i, false) + " " + pts + "." + extra;
  }

  // Shows round i's answer on the globe: the pin, the true spot, the arc
  // between them, and the country tinted for country rounds.
  function reveal(i, animated) {
    var it = item(i), g = run.guesses[i], r = results[i];
    globe.setMarks(null);
    globe.setHint(null);
    globe.setHidden([]);
    globe.setShape(null);
    globe.setPin(g.pin, { drop: false });
    var points = [g.pin];
    var caps = [];
    if (it.target.type === "country") {
      globe.setHighlight(it.target.features.map(function (id) { return world.byId[id].index; }));
      var f = world.byId[it.country];
      // Frame the main part of the country, not far-off islands.
      caps.push({ center: f.label, radius: Math.min(f.cap.radius, Math.sqrt(f.area / Math.PI) / C.EARTH_KM * 1.4) });
      var mark = r.target || (f.small ? f.label : null);
      globe.setTruth(mark, { pulse: animated && !!mark });
      if (r.target) points.push(r.target);
      // The name sits on the country, or above it when it's small.
      globe.setAnswer({ at: f.label, name: it.name, centered: !f.small });
    } else if (it.target.type === "area" || it.target.type === "line") {
      // A sea, island, or range is tinted and outlined; a river is drawn
      // over. The name sits on the shape, or above it when the shape is as
      // small as a small country (which also gets a marker, so a pin
      // inside it doesn't hide the answer).
      var smallShape = it.target.type === "area" && it.km2 < C.SMALL.areaKm2;
      globe.setHighlight([]);
      globe.setShape(it.target.shape);
      caps.push({ center: it.center, radius: Math.min(it.extent, Math.PI / 2) });
      var spot = r.target || (smallShape ? it.center : null);
      globe.setTruth(spot, { pulse: animated && !!spot });
      if (r.target) points.push(r.target);
      globe.setAnswer({ at: it.center, name: it.name, centered: it.target.type === "area" && !smallShape });
    } else {
      globe.setHighlight([]);
      globe.setTruth(it.target.at, { pulse: animated });
      globe.setAnswer({ at: it.target.at, name: it.name });
      points.push(it.target.at);
    }
    // Generated rounds show where they came from: Halfway's two cities and
    // the route between them, or the city an Antipode round started at.
    if (it.guides) {
      globe.setGuides(it.guides);
      if (it.guides.frame) it.guides.points.forEach(function (p) { points.push(p); });
    } else {
      globe.setGuides(null);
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
    var prompt = promptEl.getBoundingClientRect();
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
    globe.setAnswer(null);
    globe.setGuides(null);
    globe.setShape(null);
    globe.setPin(null);
    globe.setTruth(null);
    globe.setArc(null, null);
    globe.setHint(null);
    globe.setHighlight([]);
    globe.setHidden([]);
  }

  // Shows the round being played: its pin and hint, if any. In Study mode
  // the target country's own label stays hidden.
  function showPlay(fresh) {
    var i = run.guesses.length;
    var it = item(i);
    globe.setMarks(null);
    clearRoundMarks();
    clearAnswerText();
    globe.setHidden(it.target.type === "country" ? it.target.features : []);
    if (run.pending.hint) globe.setHint(B.hintCircle(it.center, hintKey(i)));
    if (run.pending.pin) {
      globe.setPin(run.pending.pin, { drop: false });
      globe.flyTo(run.pending.pin, Math.max(globe.getView().zoom, 1.4), { instant: true });
    } else if (fresh) {
      // Each round starts zoomed out, without moving east or west.
      globe.flyTo([globe.getView().center[0], 20], 1, { instant: !!fresh.instant });
    }
  }

  /*
   * During a round nothing on the page names an answer, not even hidden:
   * the last result card and summary are emptied, and the screen reader
   * hears the new prompt in place of the last result.
   */
  function clearAnswerText() {
    [bandEl, pointsEl, resultName, distEl, factEl, scoreEl, summaryTitle, summaryMode, reviewEl].forEach(function (n) { n.textContent = ""; });
    pointsEl.removeAttribute("aria-label");
    scoreEl.removeAttribute("aria-label");
  }

  function announceRound() {
    var it = item(run.guesses.length);
    var len = runLength();
    var p = it.prompt;
    CB.ui.announce("Round " + (run.guesses.length + 1) + (len === Infinity ? "" : " of " + len) + ". " + p.label + ": " + p.text + (p.sub ? ", " + p.sub : "") + ".");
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
    announceRound();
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
    if (run.study) {
      run.recorded = true;
      return;
    }
    var count = run.acked;
    var entry = { length: run.length, score: total(count), rounds: count, date: Date.now() };
    if (run.length) entry.max = run.length * roundMax(mode);
    var finished = runOver();
    updateStats(function (all) {
      var st = all[mode.id];
      st.history.unshift(entry);
      st.history = st.history.slice(0, C.HISTORY);
      if (finished && (st.best[run.length] === undefined || entry.score > st.best[run.length])) st.best[run.length] = entry.score;
    });
    run.recorded = true;
  }

  function shareHead() {
    var site = CB.registry.site.name + " Bearings " + mode.cfg.name;
    if (run.day !== undefined) return site + " No. " + (run.day + 1);
    return site + " Unlimited, " + LENGTH_NAMES[run.length].toLowerCase();
  }

  function finishRun(silent) {
    var sum = total(results.length);
    var max = runMax();
    var row = B.shareRow(results);
    var scoreText = max ? B.withCommas(sum) + "/" + B.withCommas(max) : B.withCommas(sum) + " points, " + results.length + (results.length === 1 ? " place" : " places");
    var share = studying() ? "" : [shareHead(), row + " " + scoreText, frame.shareUrl()].filter(Boolean).join("\n");
    if (run.day === undefined && !run.recorded) {
      recordUnlimited();
      saveNow();
    }
    var pct = max ? M.percent(sum, max) : 0;
    // A daily run finished after midnight still counts for its own day.
    var today = frame.today;
    if (run.day !== undefined) {
      var day = run.day;
      var slot = slotFor(mode);
      updateStats(function (all) {
        all[mode.id].daily = CB.stats.apply(all[mode.id].daily, { day: day, won: true, bucket: M.percentBucket(pct), slot: slot, score: sum });
      });
      frame.today = day;
    }
    frame.finish({
      won: true,
      score: pct,
      bucket: M.percentBucket(pct),
      slot: slotFor(mode),
      title: max ? B.verdictTitle(sum, max) : endlessTitle(results.length),
      text: (max ? "You scored " + B.withCommas(sum) + " out of " + B.withCommas(max) : "You found " + results.length + (results.length === 1 ? " place" : " places") + " for " + B.withCommas(sum) + " points") +
        " in " + mode.cfg.name + (studying() ? " (Study mode, not counted)." : "."),
      share: share,
      detail: mode.cfg.name + " " + B.withCommas(sum) + (max ? "/" + B.withCommas(max) : " points"),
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
    var marks = run.guesses.map(function (g, i) {
      return { pin: g.pin, truth: results[i].target || item(i).center };
    });
    globe.setMarks(marks);
    var pts = [];
    marks.forEach(function (m) { pts.push(m.pin, m.truth); });
    var fit = globe.fitView(pts, [], 4, summaryInsets());
    globe.flyTo(fit.center, fit.zoom, { instant: true });
  }

  againBtn.addEventListener("click", function () {
    if (isDaily() && run && run.day !== frame.today) openMode(mode.id, true);
    else if (isDaily()) showModes(true);
    else newRun();
  });
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  // ---------- Drawing the page ----------

  function renderTop() {
    var ph = phase();
    var shown = ph === "result" ? run.guesses.length : run.acked;
    chipBtn.innerHTML = "";
    chipBtn.insertAdjacentHTML("afterbegin", modeIcon(mode.cfg.icon));
    chipBtn.appendChild(el("span", { text: mode.cfg.name }));
    chipBtn.setAttribute("aria-label", mode.cfg.name + " mode. Choose another mode");
    chipBtn.style.setProperty("--mode-accent", mode.cfg.accent);
    studyBadge.hidden = !studying();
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
          "aria-label": "Round " + (i + 1) + ": " + (done ? results[i].points + " points" : i === now ? "now" : "to come"),
          "aria-current": i === now ? "step" : null
        }, [el("span", { text: String(i + 1), "aria-hidden": "true" })]);
        if (done) li.style.setProperty("--band", "var(--band-" + results[i].band + ")");
        pipsEl.appendChild(li);
      }
    }
    var sum = total(shown);
    var max = runMax();
    totalEl.innerHTML = "";
    totalEl.appendChild(el("strong", { text: B.withCommas(sum) }));
    if (max) totalEl.appendChild(el("span", { text: " / " + B.withCommas(max) }));
    totalEl.setAttribute("aria-label", "Score " + sum + (max ? " of " + max : " points"));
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
    var it = item(i);
    if (!it) return;
    kindEl.textContent = it.prompt.label;
    kindEl.setAttribute("data-kind-type", it.kind);
    nameEl.textContent = it.prompt.text;
    clueEl.textContent = it.prompt.sub || "";
    renderFlag(it.prompt.flag);
    renderClues(it, ph === "result" ? run.guesses[i].clues : cluesShown());
  }

  // Clue: the clues shown so far, newest last. Later clues aren't in the
  // page until they're asked for.
  function renderClues(it, n) {
    cluesEl.innerHTML = "";
    cluesEl.hidden = !it.prompt.clues;
    if (!it.prompt.clues) return;
    it.prompt.clues.slice(0, n).forEach(function (text) {
      cluesEl.appendChild(el("li", { text: text }));
    });
  }

  // Flag mode: the flag beside the question. Its description is the line
  // under the question, so screen readers get it from the picture and the
  // line is hidden from them.
  function renderFlag(code) {
    var spec = code && window.CB_BEARINGS_FLAGS ? window.CB_BEARINGS_FLAGS[code] : null;
    var shapes = spec ? B.flagShapes(spec) : null;
    promptEl.classList.toggle("br-prompt--flag", !!shapes);
    flagEl.hidden = !shapes;
    flagEl.textContent = "";
    if (shapes) clueEl.setAttribute("aria-hidden", "true");
    else clueEl.removeAttribute("aria-hidden");
    if (!shapes) return;
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + shapes.width + " " + shapes.height);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Flag: " + spec.desc);
    svg.setAttribute("focusable", "false");
    shapes.nodes.forEach(function (n) {
      var e = document.createElementNS(NS, n.tag);
      Object.keys(n.attrs).forEach(function (k) { e.setAttribute(k, n.attrs[k]); });
      svg.appendChild(e);
    });
    flagEl.appendChild(svg);
  }

  function renderControls() {
    var ph = phase();
    var playing = ph === "play" && !confirming;
    panelEl.hidden = ph !== "play";
    confirmBtn.disabled = !playing || !run.pending.pin;
    var cost = ph === "play" ? hintCost() : 0;
    hintBtn.hidden = hardMode() || !cost;
    hintBtn.disabled = !playing || run.pending.hint;
    hintBtn.setAttribute("aria-pressed", String(!!(run && run.pending.hint)));
    hintBtn.firstChild.nodeValue = run && run.pending.hint ? "Hint used " : "Hint ";
    hintCostEl.textContent = "−" + cost;
    hintSr.textContent = ", costs " + cost + " points";
    var clueCost = ph === "play" ? nextClueCost() : 0;
    clueBtn.hidden = !(ph === "play" && mode.cfg.clues);
    clueBtn.disabled = !playing || !clueCost;
    clueCostEl.textContent = clueCost ? "−" + clueCost : "";
    clueBtn.firstChild.nodeValue = clueCost || ph !== "play" ? "Next clue " : "No more clues ";
    clueSr.textContent = clueCost ? ", costs " + clueCost + " points" : "";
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
    var it = item(i), r = results[i];
    bandEl.textContent = "";
    bandEl.appendChild(el("span", { text: C.BANDS[r.band].emoji, "aria-hidden": "true" }));
    bandEl.appendChild(document.createTextNode(C.BANDS[r.band].name));
    resultEl.style.setProperty("--band", "var(--band-" + r.band + ")");
    pointsEl.textContent = "+" + r.points;
    pointsEl.setAttribute("aria-label", r.points + (r.points === 1 ? " point" : " points"));
    resultName.textContent = it.title;
    var line = whereLine(i, true);
    if (r.hinted) line += " Hint used: −" + scoreConfig(it).hint + ".";
    if (r.clues) line += " " + (r.clues === 1 ? "One clue" : r.clues + " clues") + ": this round was out of " + r.max + ".";
    if (endless() && strike(i)) line += " Strike " + strikes(i + 1) + " of " + C.ENDLESS.strikes + ".";
    distEl.textContent = line;
    factEl.textContent = it.fact;
    nextBtn.textContent = runOver() ? "See results" : "Next place";
  }

  function renderSummary() {
    var sum = total(results.length);
    var max = runMax();
    scoreEl.innerHTML = "";
    scoreEl.appendChild(el("strong", { text: B.withCommas(sum) }));
    if (max) scoreEl.appendChild(el("span", { text: "/" + B.withCommas(max) }));
    scoreEl.setAttribute("aria-label", max ? sum + " out of " + max : sum + " points");
    summaryMode.textContent = mode.cfg.name + (run.day !== undefined ? ", Daily No. " + (run.day + 1) : ", Unlimited" + (studying() ? ", Study mode (not counted)" : ""));
    summaryTitle.textContent = max ? B.verdictTitle(sum, max) : endlessTitle(results.length);
    reviewEl.innerHTML = "";
    run.guesses.forEach(function (g, i) {
      var it = item(i), r = results[i];
      var num = el("span", { className: "br-review__num", text: String(i + 1), "aria-hidden": "true" });
      num.style.setProperty("--band", "var(--band-" + r.band + ")");
      var howFar = r.inside ? (r.how === "close" ? "Spot on" : "Inside") : dist(r.km, true) + (it.target.type === "country" ? " from the border" : " away");
      reviewEl.appendChild(el("li", { className: "br-review__item" }, [
        num,
        el("span", { className: "br-review__name" }, [
          it.title,
          el("span", { className: "br-review__kind", text: it.prompt.label + (r.hinted ? ", hint used" : "") + (r.clues > 1 ? ", " + r.clues + " clues" : "") + (endless() && strike(i) ? ", strike" : "") })
        ]),
        el("span", { className: "br-review__points" }, [
          el("span", { className: "visually-hidden", text: C.BANDS[r.band].name + ", " }),
          r.points + (r.points === 1 ? " pt" : " pts"),
          el("span", { className: "br-review__dist", text: howFar })
        ])
      ]));
    });
    if (isDaily()) againBtn.textContent = run.day !== frame.today ? "Play today's places" : "Play another mode";
    else againBtn.textContent = "New run";
  }

  function render() {
    var ph = phase();
    stage.classList.toggle("br-stage--modes", ph === "modes");
    stage.classList.toggle("br-stage--over", ph === "over");
    modesEl.hidden = ph !== "modes";
    summaryEl.hidden = ph !== "over";
    resultEl.hidden = ph !== "result" || confirming;
    // The globe sits still behind the mode screen.
    canvas.tabIndex = ph === "modes" ? -1 : 0;
    canvas.setAttribute("aria-hidden", ph === "modes" ? "true" : "false");
    frame.toolButtons.modes.hidden = ph === "modes";
    frame.toolButtons["new"].hidden = isDaily() || ph === "modes";
    setLabel();
    applyGlobeOptions();
    if (ph === "modes") {
      renderModes();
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

  // Country names show only in Study mode, and never on the mode screen.
  function applyGlobeOptions() {
    if (!globe) return;
    var s = CB.settings.get();
    // Blind modes hide borders while a round is being played; they come
    // back with the result.
    var blind = screen === "run" && !!mode && mode.cfg.borders === false && phase() === "play";
    globe.setOptions({ labels: screen === "run" && studying(), grid: !!s.globeGrid || (screen === "run" && !!mode && mode.cfg.grid === true), borders: !blind });
  }

  document.addEventListener("cb:settings", function () {
    if (globe) {
      applyGlobeOptions();
      globe.refreshColors();
    }
    render();
  });

  // ---------- Stats ----------

  function statBox(value, label) {
    return el("div", { className: "stat" }, [
      el("span", { className: "stat__value", text: String(value) }),
      el("span", { className: "stat__label", text: label })
    ]);
  }

  function chart(rows, current) {
    var most = Math.max.apply(null, rows.map(function (r) { return r.count; })) || 1;
    var list = el("ol", { className: "dist" });
    rows.forEach(function (r, i) {
      var bar = el("span", { className: "dist__bar" });
      bar.style.width = "calc((100% - 3em) * " + (r.count / most) + ")";
      list.appendChild(el("li", { className: "dist__row" + (i === current ? " dist__row--current" : "") }, [
        el("span", { className: "dist__label", text: r.label }),
        el("span", { className: "dist__track" }, [bar, el("span", { className: "dist__count", text: String(r.count) })])
      ]));
    });
    return list;
  }

  // The distance bands, labeled in the player's units.
  function bandRows(counts) {
    return C.BANDS.map(function (b, i) {
      var prev = i ? C.BANDS[i - 1].upToKm : 0;
      var label = i === 0 ? "Under " + dist(b.upToKm, true) : b.upToKm === Infinity ? dist(prev, true) + " or more" : dist(prev, true) + "–" + dist(b.upToKm, true);
      return { label: label, count: counts[i] };
    });
  }

  var statsView = "all"; // the mode the stats panel shows, or "all"

  function buildStatsBody(body, result) {
    var all = loadAllStats();
    var shown = modes.list.filter(function (m) { return m.available; });
    // Opened during a run, the panel shows that run's mode.
    statsView = mode && screen === "run" ? mode.id : "all";

    var pickId = "br-stats-mode";
    var select = el("select", { className: "field br-stats__pick", id: pickId });
    select.appendChild(el("option", { value: "all", text: "All modes" }));
    shown.forEach(function (m) { select.appendChild(el("option", { value: m.id, text: m.cfg.name })); });
    select.value = statsView;
    var section = el("div", { className: "br-stats", "aria-live": "polite" });
    select.addEventListener("change", function () {
      statsView = select.value;
      fill();
    });
    body.appendChild(el("div", { className: "br-stats__head" }, [
      el("label", { className: "br-stats__label", "for": pickId, text: "Show" }),
      select
    ]));
    body.appendChild(section);

    function fill() {
      section.innerHTML = "";
      var today = frame.today;
      if (statsView === "all") {
        var overall = loadOverall();
        section.appendChild(el("div", { className: "stat-row" }, [
          statBox(overall.played, "Daily runs"),
          statBox(overall.best === null ? "–" : overall.best + "%", "Best"),
          statBox(overall.played ? Math.round(overall.total / overall.played) + "%" : "–", "Average"),
          statBox(CB.stats.visibleStreak(overall, today), "Day streak")
        ]));
        section.appendChild(el("h3", { className: "section-title", text: "Daily results, every mode" }));
        if (!overall.played) section.appendChild(el("p", { className: "empty-note", text: "Finish a Daily run in any mode to start your chart." }));
        else section.appendChild(chart(C.PERCENT_LABELS.map(function (label, i) { return { label: label, count: overall.dist[i] }; }), result && result.mode === "daily" ? result.bucket : -1));
        var bands = [0, 0, 0, 0, 0];
        shown.forEach(function (m) { all[m.id].bands.forEach(function (n, i) { bands[i] += n; }); });
        section.appendChild(el("h3", { className: "section-title", text: "How far off, every round" }));
        if (!bands.some(Boolean)) section.appendChild(el("p", { className: "empty-note", text: "Your rounds will show here." }));
        else section.appendChild(chart(bandRows(bands), -1));
        var rows = el("ul", { className: "br-modestats", "aria-label": "Each mode" });
        shown.forEach(function (m) {
          var st = all[m.id];
          var played = st.daily.played + st.history.length;
          if (!played) return;
          rows.appendChild(el("li", { className: "br-modestats__row" }, [
            el("span", { className: "br-modestats__name", text: m.cfg.name }),
            el("span", { text: st.daily.played + " daily" }),
            el("span", { text: st.history.length + " unlimited" }),
            el("span", { className: "br-modestats__best", text: st.daily.best === null ? "–" : "Best " + B.withCommas(st.daily.best) })
          ]));
        });
        if (rows.childNodes.length) {
          section.appendChild(el("h3", { className: "section-title", text: "By mode" }));
          section.appendChild(rows);
        }
      } else {
        var m = modes.byId[statsView];
        var st2 = all[m.id];
        var d = st2.daily;
        var max = C.ROUNDS * roundMax(m);
        section.appendChild(el("div", { className: "stat-row" }, [
          statBox(d.played, "Played"),
          statBox(d.best === null ? "–" : B.withCommas(d.best), "Best of " + B.withCommas(max)),
          statBox(d.played ? B.withCommas(Math.round(d.total / d.played)) : "–", "Average"),
          statBox(CB.stats.visibleStreak(d, today), "Day streak")
        ]));
        section.appendChild(el("h3", { className: "section-title", text: m.cfg.name + " daily results" }));
        if (!d.played) section.appendChild(el("p", { className: "empty-note", text: "Finish a " + m.cfg.name + " Daily run to start your chart." }));
        else section.appendChild(chart(C.PERCENT_LABELS.map(function (label, i) { return { label: label, count: d.dist[i] }; }), result && result.mode === "daily" && mode === m ? result.bucket : -1));
        section.appendChild(el("h3", { className: "section-title", text: "How far off, every round" }));
        if (!st2.bands.some(Boolean)) section.appendChild(el("p", { className: "empty-note", text: "Your " + m.cfg.name + " rounds will show here." }));
        else section.appendChild(chart(bandRows(st2.bands), -1));
        section.appendChild(el("h3", { className: "section-title", text: "Unlimited" }));
        section.appendChild(el("div", { className: "stat-row" }, C.RUN_LENGTHS.map(function (len) {
          return statBox(st2.best[len] === undefined ? "–" : B.withCommas(st2.best[len]), "Best, " + LENGTH_NAMES[len].toLowerCase());
        })));
        if (!st2.history.length) {
          section.appendChild(el("p", { className: "empty-note", text: "Finish an Unlimited run to see it here." }));
        } else {
          var list = el("ol", { className: "br-history", "aria-label": "Last " + st2.history.length + " Unlimited runs" });
          st2.history.forEach(function (h) {
            list.appendChild(el("li", { className: "br-history__item" }, [
              el("span", { className: "br-history__what", text: LENGTH_NAMES[h.length] + (h.length && h.rounds < h.length ? " (left early)" : "") }),
              el("span", { className: "br-history__when", text: CB.time.dateLabel(new Date(h.date)) }),
              el("span", { className: "br-history__score", text: B.withCommas(h.score) + (h.max ? "/" + B.withCommas(h.max) : " in " + h.rounds) })
            ]));
          });
          section.appendChild(list);
        }
      }
      section.appendChild(el("p", { className: "setting__hint", text: "Daily runs count toward streaks, one day for any mode. Study runs aren't counted." }));
    }
    fill();
  }

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Pick a mode, then find each place on the globe. The globe has no names on it. Drag to spin, scroll or pinch to zoom, and click or tap to drop your pin. Move it, then Confirm." }));
    var list = el("ul", { className: "br-help-list" });
    [
      "Closer pins score more. Inside the right country is full marks.",
      "One hint per round circles the area, for a few points.",
      "Keys: arrows spin, + and − zoom, Enter drops a pin in the middle."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "Daily: five places per mode, the same for everyone. Unlimited: as many as you like." }));
  }

  // ---------- Start ----------

  if (!globe) {
    fail("Your browser couldn't draw the globe", [
      "Bearings needs canvas drawing, which is turned off or not supported here. Try another browser, or turn off any setting that blocks canvas."
    ]);
    return;
  }

  migrateOnce();
  loadPrefs();
  applyGlobeOptions();
  CB.ui.setFocusFallback(canvas);

  // After a refresh, a run that was on screen comes back; otherwise the
  // mode screen.
  var restored = prefs.screen === "run" && prefs.lastMode && openMode(prefs.lastMode, true);
  if (!restored) showModes(false);
  if (!frame.firstVisit() && phase() === "over" && isDaily()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
})();
