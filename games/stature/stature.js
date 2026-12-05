/*
 * Stature: stretch or shrink an object until it stands true beside a
 * 1.7 m person. Each mode has a Daily run (five objects, the same for
 * everyone) and Unlimited runs.
 *
 * Where things live:
 *   stature-config.js   scoring, tiers, modes, the control's numbers
 *   stature-core.js     scoring, sizes in words, starting guesses
 *   stature-modes.js    mode pools, the Daily pick, save cleaning, and
 *                       the move from Sizewise
 *   stature-scene.js    the picture, the camera, the handle, the reveal
 *   js/modes-core.js    stats, dealing, and timers shared with Ballpark
 * This file runs the screens and the rounds, and saves.
 *
 * Nothing on the page gives a size away during a round: no numbers,
 * units, or scale until Confirm. The answer is only in the data.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var S = window.StatureCore;
  var M = window.StatureModes;
  var MC = window.CB_MODES;
  var D = window.StatureDraw;
  var SHAPES = window.StatureShapes;
  var C = S.config;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "stature" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var sceneHost = $("[data-scene]");
  var topEl = $("[data-top]");
  var pipsEl = $("[data-pips]");
  var chipBtn = $("[data-mode-chip]");
  var promptEl = $("[data-prompt]");
  var askEl = $("[data-ask]");
  var nameEl = $("[data-name]");
  var measureEl = $("[data-measure]");
  var timerEl = $("[data-timer]");
  var totalEl = $("[data-total]");
  var strikesEl = $("[data-strikes]");
  var dockEl = $("[data-dock]");
  var panelEl = $("[data-panel]");
  var confirmBtn = $("[data-confirm]");
  var tipEl = $("[data-tip]");
  var resultEl = $("[data-result]");
  var tierEl = $("[data-tier]");
  var pointsEl = $("[data-points]");
  var resultName = $("[data-result-name]");
  var truthEl = $("[data-truth]");
  var guessEl = $("[data-guess]");
  var howFarEl = $("[data-howfar]");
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
  var modesTitle = $("#st-modes-title");
  var modesLead = $("[data-modes-lead]");
  var optsEl = $("[data-unlimited-opts]");
  var lengthsEl = $("[data-lengths]");
  var filterEl = $("[data-filter]");
  var gridEl = $("[data-mode-grid]");
  var errorEl = $("[data-error]");

  var KEYS = {
    version: "stature:v",
    prefs: "stature:prefs",
    stats: "stature:modes",
    overall: "stature:stats",
    fromSizewise: "stature:from-sizewise"
  };
  var VERSION = 1;
  var LENGTH_NAMES = { 5: "5 rounds", 10: "10 rounds", 0: "Endless" };
  var ASK = { height: "How tall is it?", length: "How long is it?", width: "How wide is it?", diameter: "How wide across is it?" };
  var CAT_NAMES = {};
  C.CATEGORIES.forEach(function (c) { CAT_NAMES[c.id] = c.name; });
  var LAST_TIER = C.TIERS.length - 1;

  function dailyKey(id) {
    return "stature:d:" + id;
  }

  function unlimitedKey(id) {
    return "stature:u:" + id;
  }

  // Line icons for the modes, in the site's icon style.
  var MODE_ICONS = {
    easy: '<circle cx="8" cy="5.5" r="2"/><path d="M8 8.5v7M8 15.5l-2 5M8 15.5l2 5M5 11h6"/><rect x="14" y="12" width="6" height="8.5" rx="1"/>',
    medium: '<circle cx="6.5" cy="5.5" r="2"/><path d="M6.5 8.5v7M6.5 15.5l-2 5M6.5 15.5l2 5M3.5 11h6"/><path d="M13 20.5V9l4-5 4 5v11.5z"/>',
    hard: '<path d="M3.5 20.5h17"/><path d="M6 20.5V8h5v12.5M11 20.5V3.5h7v17"/><path d="M14.5 7v2M14.5 12v2"/>',
    expert: '<rect x="5" y="4" width="14" height="16.5" rx="2" stroke-dasharray="3 2.4"/><path d="M10 10a2 2 0 1 1 2.7 1.9c-.5.2-.7.6-.7 1.1M12 16v.1"/>',
    giants: '<path d="M2.5 20.5 9 6l3.5 7 2-3 7 10.5z"/><circle cx="17.5" cy="5" r="1.8"/>',
    tiny: '<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 6 6"/><circle cx="10" cy="10" r="1.6"/>',
    timed: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>'
  };

  function modeIcon(id) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (MODE_ICONS[id] || "") + "</svg>";
  }

  // ---------- State ----------

  var bank = null;           // the objects (StatureCore.load)
  var modes = null;          // StatureModes.build
  var scene = null;
  var prefs = null;          // the mode screen's choices
  var mode = null;           // the mode being played
  var run = null;            // its run (StatureModes.cleanRun)
  var seen = [];             // Unlimited: objects of this mode already dealt
  var screen = "modes";      // "modes" (choosing) or "run"
  var confirming = false;    // between Confirm and the result card
  var saveTimer = 0;
  var clockTimer = 0;
  var warned = false;        // the clock's last-seconds warning was spoken
  var marked = false;        // the home page knows today's run has started
  var built = {};            // shapes, built once

  var frame = CB.game.setup({
    id: "stature",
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

  // ---------- Loading ----------

  function fail(title, lines) {
    errorEl.innerHTML = "";
    errorEl.appendChild(el("h2", { text: title }));
    lines.forEach(function (line) { errorEl.appendChild(el("p", { text: line })); });
    errorEl.hidden = false;
    modesEl.hidden = true;
    topEl.hidden = true;
    dockEl.hidden = true;
    frame.toolButtons.modes.hidden = true;
    frame.toolButtons["new"].hidden = true;
  }

  function shapeOf(id) {
    if (!built[id]) built[id] = D.build(SHAPES.get(id));
    return built[id];
  }

  try {
    bank = S.load(window.STATURE_OBJECTS, SHAPES);
    modes = M.build(bank, SHAPES);
    scene = window.StatureScene.create(sceneHost, {
      human: shapeOf("human"),
      onInput: onInput,
      onConfirm: confirm,
      onLimit: onLimit,
      reduceMotion: CB.settings.reducedMotion
    });
  } catch (e) {
    scene = null;
  }

  if (!scene || !bank || !bank.all.length) {
    fail("Stature didn't load", ["Try reloading the page. If it keeps happening, your browser may be blocking scripts or SVG drawing."]);
    return;
  }

  scene.handle.setAttribute("aria-describedby", "st-keys");

  // ---------- Saved data ----------

  var STATS_OPTS = { cleanStats: CB.stats.clean, buckets: C.PERCENT_LABELS.length, lengths: C.RUN_LENGTHS, history: C.HISTORY, tiers: C.TIERS.length };
  var MODE_IDS = C.MODES.map(function (m) { return m.id; });
  var FILTERS = ["all"].concat(C.CATEGORIES.map(function (c) { return c.id; }));

  /*
   * The first time Stature opens, Sizewise's Daily record (it replaced
   * Sizewise) becomes Stature's overall record, in percent. Sizewise's
   * own keys stay as they were.
   */
  function migrateOnce() {
    if (CB.store.get(KEYS.version, 0) === VERSION) return;
    var mine = CB.stats.clean(CB.store.get(KEYS.overall, null), C.PERCENT_LABELS.length);
    if (!mine.played) {
      var moved = M.migrateSizewise(CB.store.get("sizewise:stats", null), CB.stats.clean);
      if (moved) {
        CB.store.set(KEYS.overall, moved);
        CB.store.set(KEYS.fromSizewise, moved.played);
      }
    }
    CB.store.set(KEYS.version, VERSION);
  }

  function loadPrefs() {
    prefs = MC.cleanPrefs(CB.store.get(KEYS.prefs, null), { ids: MODE_IDS, lengths: C.RUN_LENGTHS, filters: FILTERS });
  }

  function savePrefs() {
    CB.store.set(KEYS.prefs, prefs);
  }

  function loadAllStats() {
    return MC.cleanAllStats(CB.store.get(KEYS.stats, null), MODE_IDS, STATS_OPTS);
  }

  function updateStats(fn) {
    var all = loadAllStats();
    fn(all);
    CB.store.set(KEYS.stats, all);
  }

  function loadOverall() {
    return CB.stats.load("stature", C.PERCENT_LABELS.length);
  }

  function has(id) {
    return !!bank.byId[id];
  }

  // ---------- Run helpers ----------

  function isDaily() {
    return frame.mode === "daily";
  }

  function obj(i) {
    return run && bank.byId[run.ids[i]];
  }

  function weight(r, i) {
    return r.day !== undefined ? C.DAILY_WEIGHTS[i] : 1;
  }

  function roundMax(r, i) {
    return Math.round(C.MAX * weight(r, i));
  }

  function roundPoints(r, m, i) {
    var o = bank.byId[r.ids[i]];
    return S.roundPoints(r.guesses[i], o.meters, m.cfg, weight(r, i));
  }

  function tierOf(r, i) {
    return S.tier(r.guesses[i].guess, bank.byId[r.ids[i]].meters);
  }

  function runLength(r) {
    r = r || run;
    if (!r) return 0;
    if (r.day !== undefined) return r.ids.length;
    return r.length || Infinity;
  }

  function runMax(r) {
    r = r || run;
    var len = runLength(r);
    if (len === Infinity) return null;
    var sum = 0;
    for (var i = 0; i < len; i++) sum += roundMax(r, i);
    return sum;
  }

  function endless(r) {
    r = r || run;
    return !!r && r.day === undefined && r.length === 0;
  }

  function strikes(r, upTo) {
    var n = 0;
    for (var i = 0; i < Math.min(upTo, r.guesses.length); i++) if (tierOf(r, i).index === LAST_TIER) n++;
    return n;
  }

  function runOver(r) {
    r = r || run;
    if (!r) return false;
    if (endless(r)) return strikes(r, r.guesses.length) >= C.ENDLESS_STRIKES;
    return r.guesses.length >= runLength(r);
  }

  function total(r, m, count) {
    var sum = 0;
    for (var i = 0; i < Math.min(count, r.guesses.length); i++) sum += roundPoints(r, m, i);
    return sum;
  }

  // The objects Unlimited deals in a mode: its pool, narrowed by the
  // category filter.
  function poolFor(m, filter) {
    if (!filter || filter === "all") return m.pool;
    return m.pool.filter(function (id) { return bank.byId[id].category === filter; });
  }

  /*
   * Where a run is:
   *   modes   choosing a mode
   *   result  a round's result card is showing
   *   over    the run is finished
   *   blind   Expert: the first guess, before the name shows
   *   play    sizing the object
   */
  function phase() {
    if (screen === "modes" || !run || !mode) return "modes";
    if (run.acked < run.guesses.length) return "result";
    if (runOver()) return "over";
    if (mode.cfg.blindFirst && !run.pending.first) return "blind";
    return "play";
  }

  function playing() {
    var ph = phase();
    return ph === "play" || ph === "blind";
  }

  // The seed for a round's starting guess, so a refresh starts it in the
  // same place.
  function startSeed(i) {
    return run.day !== undefined ? "d:" + mode.id + ":" + run.day + ":" + i : "u:" + mode.id + ":" + run.seed + ":" + i;
  }

  function rangeFor(o) {
    return M.guessRange(o, SHAPES.get(o.shape), mode.cfg);
  }

  // ---------- Saving ----------

  function saveNow() {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    if (!run || !mode) return;
    if (run.day !== undefined) CB.store.set(dailyKey(mode.id), run);
    else CB.store.set(unlimitedKey(mode.id), { run: run, seen: seen });
  }

  // Dragging saves a moment after it stops.
  function saveSoon() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveNow, 300);
  }

  window.addEventListener("pagehide", function () { if (saveTimer) saveNow(); });

  function savedDaily(m, day) {
    var saved = M.cleanRun(CB.store.get(dailyKey(m.id), null), m, has, Date.now());
    return saved && saved.day === day ? saved : null;
  }

  function savedUnlimited(m) {
    var raw = CB.store.get(unlimitedKey(m.id), null);
    raw = raw && typeof raw === "object" ? raw : {};
    var r = M.cleanRun(raw.run, m, has, Date.now());
    return {
      run: r && r.day === undefined ? r : null,
      seen: Array.isArray(raw.seen) ? raw.seen.filter(function (id) { return typeof id === "string" && has(id); }) : []
    };
  }

  // ---------- Runs ----------

  function freshPending(m) {
    var p = { l: null };
    if (m.cfg.blindFirst) p.first = null;
    if (m.cfg.timed) p.timer = null;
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

  // Unlimited deals one object as each round starts.
  function ensureDealt() {
    if (!run || run.day !== undefined || run.ids.length > run.guesses.length || runOver()) return;
    var pool = poolFor(mode, run.filter);
    if (!pool.length) pool = mode.pool;
    var dealt = MC.deal(pool, seen, run.ids[run.ids.length - 1] || null, Math.random);
    if (!dealt) return;
    seen = dealt.seen;
    run.ids.push(dealt.id);
  }

  function startUnlimited() {
    // A run left unfinished still goes into the history if it had rounds.
    if (run && run.day === undefined && !run.recorded && run.acked > 0) recordUnlimited(run);
    var filter = prefs.filter;
    if (!poolFor(mode, filter).length) filter = "all";
    run = { mode: mode.id, ids: [], guesses: [], acked: 0, pending: freshPending(mode), length: prefs.length, filter: filter, seed: Math.floor(Math.random() * 1e9) };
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
    if (!m || !m.pool.length || confirming) return false;
    saveNow();
    mode = m;
    if (isDaily()) loadDaily(m);
    else {
      loadUnlimited(m);
      if (!run && restoring) return false;
      if (!run || (!restoring && runOver(run))) startUnlimited();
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
    marked = false;
    frame.clearFinished();
    ensureDealt();
    saveNow();
    showRun();
    var ph = phase();
    if (ph === "over") {
      finishRun(true);
      summaryTitle.focus({ preventScroll: true });
    } else if (ph === "result") {
      nextBtn.focus({ preventScroll: true });
    } else {
      scene.handle.focus({ preventScroll: true });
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

  // The header's Daily / Unlimited switch: the same mode in the other
  // variant if there's something to show; otherwise the mode screen.
  function onVariant() {
    leaveRound();
    saveNow();
    stopClock();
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
    if (u.run && !runOver(u.run)) openMode(mode.id, true);
    else showModes(false);
  }

  function onNewDay() {
    if (screen === "modes") {
      renderModes();
      setLabel();
      return;
    }
    // A Daily run under way finishes first; the new day's objects wait.
    if (run && run.day !== undefined && run.day !== frame.today && run.guesses.length && phase() !== "over") return;
    openMode(mode.id, true);
  }

  // ---------- The mode screen ----------

  function showModes(userAsked) {
    if (confirming) return;
    leaveRound();
    saveNow();
    stopClock();
    screen = "modes";
    prefs.screen = "modes";
    savePrefs();
    frame.clearFinished();
    scene.clear();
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

  function fmt(n) {
    return S.withCommas(n);
  }

  // What a mode's card says about the player's runs in this variant.
  function cardState(m) {
    var st = loadAllStats()[m.id];
    if (isDaily()) {
      var d = savedDaily(m, frame.today);
      var max = runMax(d || { day: frame.today, ids: m.daily(frame.today) });
      if (d && runOver(d)) return { action: "See result", status: "Today: " + fmt(total(d, m, d.guesses.length)) + "/" + fmt(max), done: true };
      if (d && (d.guesses.length || d.pending.l !== null)) return { action: "Continue", status: "Round " + Math.min(d.guesses.length + 1, d.ids.length) + " of " + d.ids.length };
      return { action: "Play", status: st.daily.best === null ? "No score yet" : "Best: " + fmt(st.daily.best) + "/" + fmt(max) };
    }
    var u = savedUnlimited(m);
    if (u.run && !runOver(u.run)) {
      var what = LENGTH_NAMES[u.run.length].toLowerCase() + (u.run.filter !== "all" ? ", " + CAT_NAMES[u.run.filter].toLowerCase() : "");
      return { action: "Continue", status: what + ", round " + (u.run.guesses.length + 1) };
    }
    if (!poolFor(m, prefs.filter).length) return { action: "Play", status: "None in " + CAT_NAMES[prefs.filter].toLowerCase(), empty: true };
    var b = st.best[prefs.length];
    return { action: "Play", status: b === undefined ? "No score yet" : "Best, " + LENGTH_NAMES[prefs.length].toLowerCase() + ": " + fmt(b) };
  }

  function renderFilter() {
    if (!filterEl.options.length) {
      filterEl.appendChild(el("option", { value: "all", text: "All categories" }));
      C.CATEGORIES.forEach(function (c) { filterEl.appendChild(el("option", { value: c.id, text: c.name })); });
    }
    filterEl.value = prefs.filter;
  }

  filterEl.addEventListener("change", function () {
    prefs.filter = FILTERS.indexOf(filterEl.value) !== -1 ? filterEl.value : "all";
    savePrefs();
    renderModes();
  });

  function renderModes() {
    var daily = isDaily();
    modesLead.textContent = daily ?
      "Five objects in each mode, the same for everyone today. Later rounds count for more." :
      "As many objects as you like. Nothing repeats until you've seen them all.";
    optsEl.hidden = daily;
    if (!daily) {
      segmented(lengthsEl, C.RUN_LENGTHS.map(function (len) { return { value: len, label: LENGTH_NAMES[len] }; }), prefs.length, function (v) {
        prefs.length = v;
        savePrefs();
        renderModes();
        lengthsEl.querySelector("[aria-pressed='true']").focus();
      });
      renderFilter();
    }
    var rec = MC.recommended(modes.list.map(function (m) { return { id: m.id, available: m.pool.length > 0 }; }), prefs);
    gridEl.innerHTML = "";
    modes.list.forEach(function (m) {
      if (!m.pool.length) return;
      var cfg = m.cfg;
      var state = cardState(m);
      var last = prefs.lastMode === m.id;
      var tag = last ? "Last played" : rec === m.id ? "Recommended for you" : "";
      var play = el("button", {
        type: "button",
        className: "btn btn--sm md-mode__play " + (last || state.action === "Continue" ? "btn--accent" : "btn--ghost"),
        text: state.action,
        "data-play": m.id,
        "aria-describedby": "st-mode-" + m.id
      });
      if (state.empty) play.disabled = true;
      play.addEventListener("click", function () { openMode(m.id, false); });
      var level = ["Easy", "Medium", "Hard", "Expert"].indexOf(cfg.level) + 1;
      var meter = el("span", { className: "md-mode__meter", "aria-hidden": "true" });
      for (var k = 1; k <= 4; k++) meter.appendChild(el("span", { className: k <= level ? "is-on" : "" }));
      var card = el("li", { className: "md-mode" + (last ? " md-mode--last" : "") + (state.done ? " md-mode--done" : "") }, [
        el("div", { className: "md-mode__head" }, [
          el("span", { className: "md-mode__icon", html: modeIcon(cfg.icon) }),
          el("h3", { className: "md-mode__name", id: "st-mode-" + m.id, text: cfg.name }),
          el("span", { className: "md-mode__level" }, [meter, el("span", { text: cfg.level })])
        ]),
        el("p", { className: "md-mode__blurb", text: cfg.blurb }),
        tag ? el("p", { className: "md-mode__tag", text: tag }) : null,
        el("div", { className: "md-mode__foot" }, [
          el("p", { className: "md-mode__status", text: state.status }),
          play
        ])
      ]);
      card.style.setProperty("--mode-accent", cfg.accent);
      gridEl.appendChild(card);
    });
  }

  chipBtn.addEventListener("click", function () { showModes(true); });

  // Home-page status, for today's Daily runs only.
  function markPlaying(detail) {
    if (run && run.day === frame.today) frame.markPlaying(mode.cfg.name + ": " + detail);
  }

  // ---------- Playing a round ----------

  // Sets up the scene for the round in play (after a refresh too: the
  // guess picks up where it was).
  function showPlay() {
    var i = run.guesses.length;
    var o = obj(i);
    var range = rangeFor(o);
    if (run.pending.l === null) run.pending.l = S.startLog(o.meters, startSeed(i), range);
    scene.setRound({ shape: shapeOf(o.shape), axis: S.axisOf(o.measure), logS: run.pending.l, range: range, fixedCamera: !!mode.cfg.fixedCamera });
    clearAnswerText();
    startClock();
  }

  function onInput(l) {
    if (!playing() || confirming) return;
    if (!marked) {
      marked = true;
      markPlaying("round " + (run.guesses.length + 1) + " of " + run.ids.length);
    }
    run.pending.l = l;
    saveSoon();
  }

  function onLimit(edge) {
    CB.ui.announce(edge === "max" ? "That's as big as it goes." : "That's as small as it goes.");
  }

  /*
   * Confirm. In Expert the first press locks in the blind guess and shows
   * the name; the second is the final guess. late: the clock ran out.
   */
  function confirm(late) {
    var ph = phase();
    if ((ph !== "play" && ph !== "blind") || confirming) return;
    if (frame.paused) return;
    var l = scene.guess();
    if (ph === "blind") {
      run.pending.first = Math.pow(10, l);
      run.pending.l = l;
      saveNow();
      render();
      CB.sound.play("tap");
      var o0 = obj(run.guesses.length);
      CB.ui.announce("First guess locked in. It's " + o0.name + ", measured: " + o0.measureNote + ". Adjust your guess if you like, then Confirm.");
      return;
    }
    confirming = true;
    stopClock();
    var i = run.guesses.length;
    var o = obj(i);
    var g = { guess: Math.pow(10, l) };
    if (mode.cfg.blindFirst && run.pending.first) g.first = run.pending.first;
    if (late === true) g.late = true;
    run.guesses.push(g);
    run.pending = freshPending(mode);
    saveNow();
    var t = tierOf(run, i);
    updateStats(function (all) { all[mode.id].tiers[t.index] += 1; });
    markPlaying(run.guesses.length + " of " + runLength() + " sized");
    render();
    var shown = false;
    var landed = function () {
      if (shown) return;
      shown = true;
      confirming = false;
      render();
      CB.sound.play(t.index <= 1 ? "good" : t.index <= 2 ? "select" : "bad");
      CB.ui.announce(resultSentence(i));
      CB.fx.pop(pointsEl, 1.1);
      nextBtn.focus({ preventScroll: true });
    };
    // The camera frames both sizes clear of the result card, so the card
    // is laid out (unseen) to measure it before the reveal starts.
    renderResult();
    resultEl.hidden = false;
    resultEl.classList.add("is-measuring");
    fitInsets();
    resultEl.classList.remove("is-measuring");
    resultEl.hidden = true;
    scene.reveal(S.log10(o.meters)).then(landed);
    window.setTimeout(landed, C.CAMERA.revealMs + 1500);
  }

  confirmBtn.addEventListener("click", function () { confirm(false); });

  function resultSentence(i) {
    var o = obj(i), g = run.guesses[i];
    var pts = roundPoints(run, mode, i);
    var bits = [
      (g.late ? "Time's up. " : "") + C.TIERS[tierOf(run, i).index].name + ".",
      o.name + " is " + S.spoken(o.meters, 4) + ".",
      "You guessed " + S.spoken(g.guess, 3) + ", " + S.howFar(g.guess, o.meters) + ".",
      pts + (pts === 1 ? " point." : " points.")
    ];
    if (endless() && tierOf(run, i).index === LAST_TIER) bits.push("Strike " + strikes(run, i + 1) + " of " + C.ENDLESS_STRIKES + ".");
    return bits.join(" ");
  }

  // Nothing on the page names an answer while a round is played.
  function clearAnswerText() {
    [tierEl, pointsEl, resultName, truthEl, guessEl, howFarEl, factEl, scoreEl, summaryTitle, summaryMode, reviewEl].forEach(function (n) { n.textContent = ""; });
    pointsEl.removeAttribute("aria-label");
    scoreEl.removeAttribute("aria-label");
  }

  function announceRound() {
    var i = run.guesses.length;
    var o = obj(i);
    if (!o) return;
    var len = runLength();
    var head = "Round " + (i + 1) + (len === Infinity ? "" : " of " + len) + ". ";
    if (phase() === "blind") CB.ui.announce(head + ASK[o.measure] + " Guess from the outline; the name shows after your first guess.");
    else CB.ui.announce(head + o.name + ". " + ASK[o.measure] + " Measured: " + o.measureNote + ".");
  }

  function next() {
    if (phase() !== "result" || confirming) return;
    run.acked = run.guesses.length;
    if (runOver()) {
      saveNow();
      render();
      finishRun(false);
      summaryTitle.focus({ preventScroll: true });
      return;
    }
    ensureDealt();
    saveNow();
    showPlay();
    render();
    scene.handle.focus({ preventScroll: true });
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

  // ---------- The clock (Against the clock) ----------

  function timedMs() {
    return mode && mode.cfg.timed ? mode.cfg.timed * 1000 : 0;
  }

  function startClock() {
    stopClock();
    if (!timedMs() || !playing()) return;
    warned = false;
    if (!run.pending.timer) {
      run.pending.timer = MC.timerStart(Date.now(), timedMs());
      saveNow();
    }
    if (frame.paused) run.pending.timer = MC.timerPause(run.pending.timer, Date.now());
    // A clock saved paused (the tab was hidden or the page closed) comes
    // back paused: the round stays covered until the player resumes.
    else if (run.pending.timer.left !== undefined) frame.setPaused(true);
    tickClock();
  }

  // Leaving a round for the mode screen or the other variant pauses its
  // clock, as closing the tab does; the round comes back paused.
  function leaveRound() {
    var t = run && run.pending.timer;
    if (timedMs() && t && playing() && !confirming && t.left === undefined) run.pending.timer = MC.timerPause(t, Date.now());
  }

  function stopClock() {
    window.clearTimeout(clockTimer);
    clockTimer = 0;
  }

  function tickClock() {
    clockTimer = 0;
    if (!timedMs() || !playing() || confirming || !run.pending.timer) return;
    var left = MC.timerLeft(run.pending.timer, Date.now());
    renderClock(left);
    if (left <= 0) {
      CB.ui.announce("Time's up.");
      confirm(true);
      return;
    }
    if (!warned && left <= 5000 && !frame.paused) {
      warned = true;
      CB.ui.announce("5 seconds left.");
    }
    if (!frame.paused) clockTimer = window.setTimeout(tickClock, Math.min(250, left));
  }

  function renderClock(left) {
    var on = !!timedMs() && playing();
    timerEl.hidden = !on;
    if (!on) return;
    var secs = Math.ceil(left / 1000);
    timerEl.textContent = secs + " s";
    timerEl.setAttribute("aria-label", secs + (secs === 1 ? " second" : " seconds") + " left");
    timerEl.classList.toggle("is-low", secs <= 5);
  }

  frame.enablePause({
    onPause: function () {
      if (run && run.pending.timer) {
        run.pending.timer = MC.timerPause(run.pending.timer, Date.now());
        saveNow();
      }
      stopClock();
    },
    onResume: function () {
      if (run && run.pending.timer) {
        run.pending.timer = MC.timerResume(run.pending.timer, Date.now());
        saveNow();
      }
      tickClock();
    }
  });

  // A hidden tab pauses the clock, so it doesn't run out unseen.
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && timedMs() && playing() && !confirming && !frame.paused) frame.setPaused(true);
  });

  function syncPause() {
    frame.syncPause(!!timedMs() && playing() && !confirming);
  }

  // ---------- The end of a run ----------

  function recordUnlimited(r) {
    var m = modes.byId[r.mode] || mode;
    var count = r.acked;
    var entry = { length: r.length, score: total(r, m, count), rounds: count, date: Date.now() };
    if (r.length) entry.max = runMax(r);
    if (r.filter && r.filter !== "all") entry.filter = r.filter;
    var finished = runOver(r);
    updateStats(function (all) { MC.addRun(all[m.id], entry, finished, C.HISTORY); });
    r.recorded = true;
  }

  function shareHead() {
    var site = CB.registry.site.name + " Stature " + mode.cfg.name;
    if (run.day !== undefined) return site + " No. " + (run.day + 1);
    return site + " Unlimited, " + LENGTH_NAMES[run.length].toLowerCase() + (run.filter !== "all" ? ", " + CAT_NAMES[run.filter].toLowerCase() : "");
  }

  function shareRow() {
    return run.guesses.map(function (g, i) { return tierOf(run, i).emoji; }).join("");
  }

  function verdict(sum, max) {
    var pct = MC.percent(sum, max);
    return pct >= 90 ? "A true eye for size" : pct >= 75 ? "Sharp sizing" : pct >= 55 ? "Good sense of scale" : pct >= 35 ? "In the right world" : "Size is slippery";
  }

  function endlessTitle(n) {
    return n >= 25 ? "A scale master" : n >= 15 ? "Long, steady run" : n >= 8 ? "Good run" : "Short run";
  }

  function finishRun(silent) {
    var n = run.guesses.length;
    var sum = total(run, mode, n);
    var max = runMax();
    var scoreText = max ? fmt(sum) + "/" + fmt(max) : fmt(sum) + " points, " + n + (n === 1 ? " round" : " rounds");
    var share = [shareHead(), shareRow() + " " + scoreText, frame.shareUrl()].filter(Boolean).join("\n");
    if (run.day === undefined && !run.recorded) {
      recordUnlimited(run);
      saveNow();
    }
    var pct = max ? MC.percent(sum, max) : 0;
    var bucket = MC.bucket(pct, C.PERCENT_LIMITS);
    // A Daily run finished after midnight counts for its own day.
    var today = frame.today;
    if (run.day !== undefined) {
      var day = run.day, slot = mode.id;
      updateStats(function (all) {
        all[mode.id].daily = CB.stats.apply(all[mode.id].daily, { day: day, won: true, bucket: bucket, slot: slot, score: sum });
      });
      frame.today = day;
    }
    frame.finish({
      won: true,
      score: pct,
      bucket: bucket,
      slot: mode.id,
      title: max ? verdict(sum, max) : endlessTitle(n),
      text: (max ? "You scored " + fmt(sum) + " out of " + fmt(max) : "You sized " + n + (n === 1 ? " object" : " objects") + " for " + fmt(sum) + " points") + " in " + mode.cfg.name + ".",
      share: share,
      detail: mode.cfg.name + " " + fmt(sum) + (max ? "/" + fmt(max) : " points"),
      silent: silent,
      celebrate: max ? pct >= 55 : n >= 8,
      delay: 900
    });
    frame.today = today;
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
    pipsEl.innerHTML = "";
    var len = runLength();
    if (len === Infinity) {
      pipsEl.appendChild(el("li", { className: "md-pip md-pip--more", text: "Round " + (ph === "over" ? run.guesses.length : run.guesses.length + (ph === "result" ? 0 : 1)) }));
    } else {
      var now = ph === "result" ? run.guesses.length - 1 : ph === "over" ? -1 : run.guesses.length;
      for (var i = 0; i < len; i++) {
        var done = i < shown;
        var li = el("li", {
          className: "md-pip" + (done ? " md-pip--done" : "") + (i === now ? " md-pip--current" : ""),
          "aria-label": "Round " + (i + 1) + ": " + (done ? roundPoints(run, mode, i) + " points" : i === now ? "now" : "to come") + (run.day !== undefined && weight(run, i) !== 1 ? ", worth " + weight(run, i) + " times" : ""),
          "aria-current": i === now ? "step" : null
        }, [el("span", { text: String(i + 1), "aria-hidden": "true" })]);
        if (done) li.style.setProperty("--tier", "var(--tier-" + tierOf(run, i).index + ")");
        pipsEl.appendChild(li);
      }
    }
    var sum = total(run, mode, shown);
    var max = runMax();
    totalEl.innerHTML = "";
    totalEl.appendChild(el("strong", { text: fmt(sum) }));
    if (max) totalEl.appendChild(el("span", { text: " / " + fmt(max) }));
    totalEl.setAttribute("aria-label", "Score " + sum + (max ? " of " + max : " points"));
    strikesEl.hidden = !endless();
    strikesEl.innerHTML = "";
    if (endless()) {
      var used = strikes(run, shown);
      strikesEl.setAttribute("aria-label", "Strikes: " + used + " of " + C.ENDLESS_STRIKES);
      for (var k = 0; k < C.ENDLESS_STRIKES; k++) {
        strikesEl.appendChild(el("li", { className: "md-strike" + (k < used ? " md-strike--on" : ""), "aria-hidden": "true" }));
      }
    }
  }

  function renderPrompt() {
    var ph = phase();
    var i = ph === "result" ? run.guesses.length - 1 : run.guesses.length;
    var o = obj(i);
    if (!o || ph === "over") return;
    var blind = ph === "blind";
    askEl.textContent = "";
    askEl.appendChild(document.createTextNode(ASK[o.measure]));
    if (mode.cfg.hint && !blind) askEl.appendChild(el("span", { className: "st-hint", text: CAT_NAMES[o.category] }));
    nameEl.textContent = blind ? "What is it?" : o.name;
    measureEl.textContent = blind ? "Size it from the outline. The name shows after your first guess." : "Measured: " + o.measureNote + ".";
    promptEl.classList.toggle("st-prompt--blind", blind);
  }

  function renderControls() {
    var ph = phase();
    var live = (ph === "play" || ph === "blind") && !confirming;
    panelEl.hidden = !(ph === "play" || ph === "blind");
    confirmBtn.disabled = !live;
    confirmBtn.textContent = ph === "blind" ? "Lock in first guess" : "Confirm";
    if (!live) tipEl.textContent = "";
    else if (ph === "blind") tipEl.textContent = "Drag the handle to size the outline, then lock in your first guess.";
    else tipEl.textContent = (touchFirst() ? "Drag" : "Drag, scroll, or use the arrow keys") + " to size it beside the person, then Confirm.";
    syncPause();
    if (live && timedMs() && run.pending.timer) renderClock(MC.timerLeft(run.pending.timer, Date.now()));
    else renderClock(0);
  }

  function touchFirst() {
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  function renderResult() {
    var i = run.guesses.length - 1;
    var o = obj(i), g = run.guesses[i];
    var t = tierOf(run, i);
    var pts = roundPoints(run, mode, i);
    tierEl.textContent = "";
    tierEl.appendChild(el("span", { text: t.emoji, "aria-hidden": "true" }));
    tierEl.appendChild(document.createTextNode(t.name));
    resultEl.style.setProperty("--tier", "var(--tier-" + t.index + ")");
    pointsEl.textContent = "+" + fmt(pts);
    pointsEl.setAttribute("aria-label", pts + (pts === 1 ? " point" : " points"));
    resultName.textContent = o.name;
    truthEl.textContent = S.bothUnits(o.meters, 4);
    guessEl.textContent = S.bothUnits(g.guess, 3);
    var bits = [S.howFar(g.guess, o.meters) + "."];
    if (g.late) bits.unshift("Time ran out, so your guess stood.");
    if (g.first) bits.push("Blind guess: " + S.howFar(g.first, o.meters).toLowerCase() + ".");
    var w = weight(run, i);
    if (w !== 1) bits.push("This round counts " + w + " times.");
    if (endless() && t.index === LAST_TIER) bits.push("Strike " + strikes(run, i + 1) + " of " + C.ENDLESS_STRIKES + ".");
    howFarEl.textContent = bits.join(" ");
    factEl.textContent = "Measured: " + o.measureNote + ". " + o.fact;
    nextBtn.textContent = runOver() ? "See results" : "Next object";
  }

  function renderSummary() {
    var n = run.guesses.length;
    var sum = total(run, mode, n);
    var max = runMax();
    scoreEl.innerHTML = "";
    scoreEl.appendChild(el("strong", { text: fmt(sum) }));
    if (max) scoreEl.appendChild(el("span", { text: "/" + fmt(max) }));
    scoreEl.setAttribute("aria-label", max ? sum + " out of " + max : sum + " points");
    summaryMode.textContent = mode.cfg.name + (run.day !== undefined ? ", Daily No. " + (run.day + 1) : ", Unlimited" + (run.filter !== "all" ? ", " + CAT_NAMES[run.filter] : ""));
    summaryTitle.textContent = max ? verdict(sum, max) : endlessTitle(n);
    reviewEl.innerHTML = "";
    run.guesses.forEach(function (g, i) {
      var o = obj(i), t = tierOf(run, i), pts = roundPoints(run, mode, i);
      var num = el("span", { className: "md-review__num", text: String(i + 1), "aria-hidden": "true" });
      num.style.setProperty("--tier", "var(--tier-" + t.index + ")");
      reviewEl.appendChild(el("li", { className: "md-review__item" }, [
        num,
        el("span", { className: "md-review__name" }, [
          o.name,
          el("span", { className: "md-review__kind", text: S.metric(o.meters, 3).text + (g.late ? ", time ran out" : "") })
        ]),
        el("span", { className: "md-review__points" }, [
          el("span", { className: "visually-hidden", text: t.name + ", " }),
          fmt(pts) + (pts === 1 ? " pt" : " pts"),
          el("span", { className: "md-review__dist", text: S.howFar(g.guess, o.meters) })
        ])
      ]));
    });
    if (isDaily()) againBtn.textContent = run.day !== frame.today ? "Play today's objects" : "Play another mode";
    else againBtn.textContent = "New run";
  }

  /*
   * Space the cards cover, so the camera keeps the person and the object
   * clear of them: the prompt on top, the controls at the bottom, and the
   * result card at the right on wide screens (at the bottom on narrow).
   */
  function fitInsets() {
    var box = stage.getBoundingClientRect();
    if (!box.width) return;
    var ins = { top: 0, right: 0, bottom: 0 };
    var ph = phase();
    if (ph !== "modes") {
      var p = promptEl.getBoundingClientRect();
      if (p.height) ins.top = Math.max(0, p.bottom - box.top + 10);
      var pan = panelEl.getBoundingClientRect();
      if (pan.height) ins.bottom = Math.max(0, box.bottom - pan.top + 6);
      var cardEl = ph === "over" ? summaryEl : resultEl;
      var r = cardEl.hidden ? null : cardEl.getBoundingClientRect();
      if (r && r.height) {
        if (r.left > box.left + box.width * 0.45) ins.right = Math.max(0, box.right - r.left + 12);
        else ins.bottom = Math.max(ins.bottom, box.bottom - r.top + 8);
      }
    }
    scene.setInsets(ins);
  }

  function render() {
    var ph = phase();
    stage.classList.toggle("md-stage--modes", ph === "modes");
    stage.classList.toggle("md-stage--over", ph === "over");
    modesEl.hidden = ph !== "modes";
    summaryEl.hidden = ph !== "over";
    resultEl.hidden = ph !== "result" || confirming;
    sceneHost.setAttribute("aria-hidden", ph === "modes" ? "true" : "false");
    scene.handle.tabIndex = ph === "play" || ph === "blind" ? 0 : -1;
    frame.toolButtons.modes.hidden = ph === "modes";
    frame.toolButtons["new"].hidden = isDaily() || ph === "modes";
    setLabel();
    if (ph === "modes") {
      renderModes();
      frame.setProgress(0, 0);
      syncPause();
      fitInsets();
      return;
    }
    renderTop();
    renderPrompt();
    renderControls();
    if (ph === "result" && !confirming) renderResult();
    if (ph === "over") renderSummary();
    if (runLength() === Infinity) frame.setProgress(0, 0);
    else frame.setProgress(run.acked, runLength());
    if (!confirming) fitInsets();
  }

  // Draws the run as it stands, as after a refresh: no animation.
  function showRun() {
    var ph = phase();
    if (ph === "play" || ph === "blind") showPlay();
    else if (ph === "result") {
      var i = run.guesses.length - 1, o = obj(i);
      scene.setRound({ shape: shapeOf(o.shape), axis: S.axisOf(o.measure), logS: S.log10(run.guesses[i].guess), range: rangeFor(o), fixedCamera: !!mode.cfg.fixedCamera });
      render();
      scene.showResult(S.log10(o.meters), S.log10(run.guesses[i].guess));
      return;
    } else {
      scene.clear();
    }
    render();
    // A round whose clock ran out while the page was closed ends now.
    if (timedMs() && playing() && run.pending.timer && MC.timerLeft(run.pending.timer, Date.now()) <= 0) confirm(true);
  }

  window.addEventListener("resize", function () {
    window.clearTimeout(resizeWait);
    resizeWait = window.setTimeout(function () { if (!confirming) fitInsets(); }, 80);
  });
  var resizeWait = 0;

  document.addEventListener("cb:settings", function () { render(); });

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

  function tierRows(counts) {
    return C.TIERS.map(function (t, i) { return { label: t.name, count: counts[i] }; });
  }

  function buildStatsBody(body, result) {
    var all = loadAllStats();
    var shown = modes.list.filter(function (m) { return m.pool.length > 0; });
    var view = mode && screen === "run" ? mode.id : "all";

    var select = el("select", { className: "field md-stats__pick", id: "st-stats-mode" });
    select.appendChild(el("option", { value: "all", text: "All modes" }));
    shown.forEach(function (m) { select.appendChild(el("option", { value: m.id, text: m.cfg.name })); });
    select.value = view;
    var section = el("div", { className: "md-stats", "aria-live": "polite" });
    select.addEventListener("change", function () {
      view = select.value;
      fill();
    });
    body.appendChild(el("div", { className: "md-stats__head" }, [
      el("label", { className: "md-stats__label", "for": "st-stats-mode", text: "Show" }),
      select
    ]));
    body.appendChild(section);

    function fill() {
      section.innerHTML = "";
      var today = frame.today;
      if (view === "all") {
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
        var tiers = C.TIERS.map(function () { return 0; });
        shown.forEach(function (m) { all[m.id].tiers.forEach(function (n, i) { tiers[i] += n; }); });
        section.appendChild(el("h3", { className: "section-title", text: "How close, every round" }));
        if (!tiers.some(Boolean)) section.appendChild(el("p", { className: "empty-note", text: "Your rounds will show here." }));
        else section.appendChild(chart(tierRows(tiers), -1));
        var rows = el("ul", { className: "md-modestats", "aria-label": "Each mode" });
        shown.forEach(function (m) {
          var st = all[m.id];
          if (!st.daily.played && !st.history.length) return;
          rows.appendChild(el("li", { className: "md-modestats__row" }, [
            el("span", { className: "md-modestats__name", text: m.cfg.name }),
            el("span", { text: st.daily.played + " daily" }),
            el("span", { text: st.history.length + " unlimited" }),
            el("span", { className: "md-modestats__best", text: st.daily.best === null ? "–" : "Best " + fmt(st.daily.best) })
          ]));
        });
        if (rows.childNodes.length) {
          section.appendChild(el("h3", { className: "section-title", text: "By mode" }));
          section.appendChild(rows);
        }
        var carried = CB.store.get(KEYS.fromSizewise, 0);
        if (typeof carried === "number" && carried > 0) {
          section.appendChild(el("p", { className: "setting__hint", text: carried + (carried === 1 ? " day" : " days") + " here came from Sizewise, the size game Stature replaced." }));
        }
      } else {
        var m = modes.byId[view];
        var st2 = all[m.id];
        var d = st2.daily;
        var max = C.DAILY_WEIGHTS.reduce(function (a, b) { return a + b; }, 0) * C.MAX;
        section.appendChild(el("div", { className: "stat-row" }, [
          statBox(d.played, "Played"),
          statBox(d.best === null ? "–" : fmt(d.best), "Best of " + fmt(max)),
          statBox(d.played ? fmt(Math.round(d.total / d.played)) : "–", "Average"),
          statBox(CB.stats.visibleStreak(d, today), "Day streak")
        ]));
        section.appendChild(el("h3", { className: "section-title", text: m.cfg.name + " daily results" }));
        if (!d.played) section.appendChild(el("p", { className: "empty-note", text: "Finish a " + m.cfg.name + " Daily run to start your chart." }));
        else section.appendChild(chart(C.PERCENT_LABELS.map(function (label, i) { return { label: label, count: d.dist[i] }; }), result && result.mode === "daily" && mode === m ? result.bucket : -1));
        section.appendChild(el("h3", { className: "section-title", text: "How close, every round" }));
        if (!st2.tiers.some(Boolean)) section.appendChild(el("p", { className: "empty-note", text: "Your " + m.cfg.name + " rounds will show here." }));
        else section.appendChild(chart(tierRows(st2.tiers), -1));
        section.appendChild(el("h3", { className: "section-title", text: "Unlimited" }));
        section.appendChild(el("div", { className: "stat-row" }, C.RUN_LENGTHS.map(function (len) {
          return statBox(st2.best[len] === undefined ? "–" : fmt(st2.best[len]), "Best, " + LENGTH_NAMES[len].toLowerCase());
        })));
        if (!st2.history.length) {
          section.appendChild(el("p", { className: "empty-note", text: "Finish an Unlimited run to see it here." }));
        } else {
          var list = el("ol", { className: "md-history", "aria-label": "Last " + st2.history.length + " Unlimited runs" });
          st2.history.forEach(function (h) {
            var what = LENGTH_NAMES[h.length] + (h.filter ? ", " + (CAT_NAMES[h.filter] || h.filter) : "") + (h.length && h.rounds < h.length ? " (left early)" : "");
            list.appendChild(el("li", { className: "md-history__item" }, [
              el("span", { className: "md-history__what", text: what }),
              el("span", { className: "md-history__when", text: CB.time.dateLabel(new Date(h.date)) }),
              el("span", { className: "md-history__score", text: fmt(h.score) + (h.max ? "/" + fmt(h.max) : " in " + h.rounds) })
            ]));
          });
          section.appendChild(list);
        }
      }
      section.appendChild(el("p", { className: "setting__hint", text: "Daily runs count toward streaks, one day for any mode. Unlimited bests count whole runs over every category." }));
    }
    fill();
  }

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Pick a mode. Each round names an object. Drag its corner handle, or anywhere on the scene, until it's the right size beside the 1.7 m person, then Confirm." }));
    var list = el("ul", { className: "md-help-list" });
    [
      "Closer scores more: twice too big is as wrong as twice too small.",
      "Keys: arrows nudge, Shift and arrows move further, Enter confirms.",
      "No numbers show until you confirm."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "Daily: five objects per mode, the same for everyone. Unlimited: as many as you like." }));
  }

  // ---------- Start ----------

  migrateOnce();
  loadPrefs();
  CB.ui.setFocusFallback(scene.handle);

  var restored = prefs.screen === "run" && prefs.lastMode && openMode(prefs.lastMode, true);
  if (!restored) showModes(false);
  if (!frame.firstVisit() && phase() === "over" && isDaily()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
})();
