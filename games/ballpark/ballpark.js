/*
 * Ballpark: questions with a number for an answer. Estimate each one and
 * score by how many times off you are. Each mode has a Daily run (the
 * same for everyone) and Unlimited runs.
 *
 * Where things live:
 *   ballpark-config.js   scoring, tiers, clocks, and the modes
 *   ballpark-core.js     reading numbers, scoring, Easy's range hint
 *   ballpark-modes.js    mode pools, the Daily pick, save cleaning, and
 *                        the move from Ballpark before modes
 *   questions.js         the questions
 *   js/modes-core.js     stats, dealing, and timers shared with Stature
 * This file runs the screens and the questions, and saves.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var B = window.BallparkCore;
  var M = window.BallparkModes;
  var MC = window.CB_MODES;
  var C = B.config;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "ballpark" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var boardEl = $("[data-board]");
  var chipBtn = $("[data-mode-chip]");
  var pipsEl = $("[data-pips]");
  var timerEl = $("[data-timer]");
  var totalEl = $("[data-total]");
  var strikesEl = $("[data-strikes]");
  var countEl = $("[data-count]");
  var questionEl = $("[data-question]");
  var hintEl = $("[data-hint]");
  var hintText = $("[data-hint-text]");
  var hintLow = $("[data-hint-low]");
  var hintHigh = $("[data-hint-high]");
  var hintYou = $("[data-hint-you]");
  var form = $("[data-form]");
  var input = $("[data-input]");
  var unitEl = $("[data-unit]");
  var readsEl = $("[data-reads]");
  var revealEl = $("[data-reveal]");
  var pointsEl = $("[data-points]");
  var tierEl = $("[data-tier]");
  var answerEl = $("[data-answer]");
  var yoursEl = $("[data-yours]");
  var rulerEl = $("[data-ruler]");
  var markAnswer = $("[data-mark-answer]");
  var markYou = $("[data-mark-you]");
  var explainEl = $("[data-explain]");
  var ticks = Array.prototype.slice.call(document.querySelectorAll(".bp-ruler__tick"));
  var nextRow = $("[data-next-row]");
  var nextBtn = $("[data-next]");
  var summaryEl = $("[data-summary]");
  var summaryMode = $("[data-summary-mode]");
  var scoreEl = $("[data-score]");
  var summaryTitle = $("[data-summary-title]");
  var reviewEl = $("[data-review]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");
  var modesEl = $("[data-modes]");
  var modesTitle = $("#bp-modes-title");
  var modesLead = $("[data-modes-lead]");
  var optsEl = $("[data-unlimited-opts]");
  var lengthsEl = $("[data-lengths]");
  var gridEl = $("[data-mode-grid]");
  var errorEl = $("[data-error]");

  var KEYS = {
    version: "ballpark:v",
    prefs: "ballpark:prefs",
    stats: "ballpark:modes",
    overall: "ballpark:stats",
    backup: "ballpark:stats-before-modes",
    carried: "ballpark:from-classic"
  };
  var VERSION = 1;
  var LENGTH_NAMES = { 5: "5 questions", 10: "10 questions", 0: "Endless" };
  var LAST_TIER = C.TIERS.length - 1;

  function dailyKey(id) {
    return "ballpark:d:" + id;
  }

  function unlimitedKey(id) {
    return "ballpark:u:" + id;
  }

  // Line icons for the modes, in the site's icon style.
  var MODE_ICONS = {
    easy: '<path d="M4 15.5h16"/><path d="M8 12.5v6M16 12.5v6"/><circle cx="12" cy="15.5" r="1.6"/><path d="M12 4v5M9.5 6.5 12 9l2.5-2.5"/>',
    medium: '<path d="M3.5 15.5h17"/><path d="M5.5 13v5M9.75 14v3M14.25 14v3M18.5 13v5"/><path d="M12 4v8"/><circle cx="12" cy="4.5" r="1.3"/>',
    hard: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2"/>',
    expert: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>',
    sprint: '<path d="M13.5 3 6 13.5h5.5L10 21l8-11h-5.5z"/>',
    science: '<path d="M9.5 3.5h5M10.5 3.5v6L5 19a1.3 1.3 0 0 0 1.1 2h11.8A1.3 1.3 0 0 0 19 19l-5.5-9.5v-6"/><path d="M7.5 15h9"/>',
    history: '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 4.5 8 4.5 8 8.5s-8 4-8 8.5M16 3.5c0 4.5-8 4.5-8 8.5s8 4 8 8.5"/>',
    geography: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-3 3-3 14 0 17M12 3.5c3 3 3 14 0 17"/>',
    food: '<path d="M4 11.5h16a8 8 0 0 1-16 0z"/><path d="M9 8c0-1.5 1-2 1-3.5M14 8c0-1.5 1-2 1-3.5"/>',
    sport: '<circle cx="12" cy="12" r="8.5"/><path d="M5.5 6.5c3 2 3 9 0 11M18.5 6.5c-3 2-3 9 0 11"/>',
    space: '<circle cx="12" cy="12" r="4.5"/><path d="M4 16c-2-3 3-7 8-8.5s10.5-1 9 2.5c-1 2.5-6 5.5-11 6.5S4.5 17.5 4 16z"/>',
    money: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>'
  };

  function modeIcon(id) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (MODE_ICONS[id] || "") + "</svg>";
  }

  // ---------- State ----------

  var bank = null;           // the questions (BallparkCore.load)
  var modes = null;          // BallparkModes.build
  var prefs = null;          // the mode screen's choices
  var mode = null;           // the mode being played
  var run = null;            // its run (BallparkModes.cleanRun)
  var seen = [];             // Unlimited: questions of this mode already dealt
  var screen = "modes";      // "modes" (choosing) or "run"
  var saveTimer = 0;
  var clockTimer = 0;
  var warned = false;        // the clock's last-seconds warning was spoken
  var marked = false;        // the home page knows today's run has started

  var frame = CB.game.setup({
    id: "ballpark",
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
    statsBody: buildStatsBody
  });

  // ---------- Loading ----------

  function fail(title, lines) {
    errorEl.innerHTML = "";
    errorEl.appendChild(el("h2", { text: title }));
    lines.forEach(function (line) { errorEl.appendChild(el("p", { text: line })); });
    errorEl.hidden = false;
    modesEl.hidden = true;
    boardEl.hidden = true;
    frame.toolButtons.modes.hidden = true;
    frame.toolButtons["new"].hidden = true;
  }

  try {
    bank = B.load(window.CB_BALLPARK_QUESTIONS);
    modes = M.build(bank);
  } catch (e) {
    bank = null;
  }

  if (!bank || bank.all.length < C.ROUNDS * 2) {
    fail("The questions didn't load", ["Try reloading the page."]);
    return;
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-at]"), function (node) {
    node.style.setProperty("--at", node.getAttribute("data-at") + "%");
  });

  // ---------- Saved data ----------

  var STATS_OPTS = { cleanStats: CB.stats.clean, buckets: C.PERCENT_LABELS.length, lengths: C.RUN_LENGTHS, history: C.HISTORY, tiers: C.TIERS.length };
  var MODE_IDS = C.MODES.map(function (m) { return m.id; });

  /*
   * The first time Ballpark opens with modes, saves from before modes
   * move over once (see BallparkModes.migrate): the Daily record becomes
   * Medium's and, in percent, the overall one (a copy of the old record
   * is kept under KEYS.backup); today's run carries on as Medium's; an
   * unfinished practice round becomes a Medium Unlimited run. The old
   * daily and practice keys are left as they were.
   */
  function migrateOnce() {
    if (CB.store.get(KEYS.version, 0) === VERSION) return;
    var rawStats = CB.store.get(KEYS.overall, null);
    var out = M.migrate({
      stats: rawStats,
      daily: CB.store.get("ballpark:daily", null),
      practice: CB.store.get("ballpark:practice", null)
    }, frame.today, modes, bank, CB.stats.clean);
    if (out.overall) {
      if (CB.store.get(KEYS.backup, null) === null) CB.store.set(KEYS.backup, rawStats);
      CB.store.set(KEYS.overall, out.overall);
      CB.store.set(KEYS.carried, out.carried);
    }
    if (out.medium) {
      var all = loadAllStats();
      all.medium.daily = out.medium;
      CB.store.set(KEYS.stats, all);
    }
    if (out.daily && CB.store.get(dailyKey("medium"), null) === null) CB.store.set(dailyKey("medium"), out.daily);
    if (out.unlimited && CB.store.get(unlimitedKey("medium"), null) === null) CB.store.set(unlimitedKey("medium"), out.unlimited);
    if (CB.store.get(KEYS.prefs, null) === null) CB.store.set(KEYS.prefs, out.prefs);
    CB.store.set(KEYS.version, VERSION);
  }

  function loadPrefs() {
    prefs = MC.cleanPrefs(CB.store.get(KEYS.prefs, null), { ids: MODE_IDS, lengths: C.RUN_LENGTHS });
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
    return CB.stats.load("ballpark", C.PERCENT_LABELS.length);
  }

  function has(id) {
    return !!bank.byId[id];
  }

  // ---------- Run helpers ----------

  function isDaily() {
    return frame.mode === "daily";
  }

  function question(i) {
    return run && bank.byId[run.ids[i]];
  }

  function pointsAt(r, m, i) {
    return B.points(r.answers[i].g, bank.byId[r.ids[i]].answer, m.cfg.Z);
  }

  function tierAt(r, i) {
    return B.tier(r.answers[i].g, bank.byId[r.ids[i]].answer);
  }

  function runLength(r) {
    r = r || run;
    if (!r) return 0;
    if (r.day !== undefined) return r.ids.length;
    return r.length || Infinity;
  }

  function runMax(r) {
    var len = runLength(r);
    return len === Infinity ? null : len * C.POINTS;
  }

  function endless(r) {
    r = r || run;
    return !!r && r.day === undefined && r.length === 0;
  }

  function strikes(r, upTo) {
    var n = 0;
    for (var i = 0; i < Math.min(upTo, r.answers.length); i++) if (tierAt(r, i).index === LAST_TIER) n++;
    return n;
  }

  function runOver(r) {
    r = r || run;
    if (!r) return false;
    if (r.timeUp) return true;
    if (endless(r)) return strikes(r, r.answers.length) >= C.ENDLESS_STRIKES;
    return r.answers.length >= runLength(r);
  }

  function total(r, m, count) {
    var sum = 0;
    for (var i = 0; i < Math.min(count, r.answers.length); i++) sum += pointsAt(r, m, i);
    return sum;
  }

  /*
   * Where a run is:
   *   modes   choosing a mode
   *   result  an answer's result is showing
   *   over    the run is finished
   *   play    answering a question
   */
  function phase() {
    if (screen === "modes" || !run || !mode) return "modes";
    if (run.acked < run.answers.length) return "result";
    if (runOver()) return "over";
    return "play";
  }

  // The seed for a question's range hint, so a refresh shows the same one.
  function hintSeed(i) {
    return run.day !== undefined ? "d:" + mode.id + ":" + run.day + ":" + run.ids[i] : "u:" + mode.id + ":" + run.seed + ":" + run.ids[i];
  }

  function withUnit(n, q) {
    return B.formatNumber(n) + (q.unit ? " " + q.unit : "");
  }

  function fmt(n) {
    return B.formatNumber(n);
  }

  // ---------- Saving ----------

  function saveNow() {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    if (!run || !mode) return;
    if (run.day !== undefined) CB.store.set(dailyKey(mode.id), run);
    else CB.store.set(unlimitedKey(mode.id), { run: run, seen: seen });
  }

  // Typing saves a moment after it stops.
  function saveSoon() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveNow, 400);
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
    var p = { text: "" };
    if (m.cfg.timed) p.timer = null;
    return p;
  }

  function freshRun(m, extra) {
    var r = { mode: m.id, ids: [], answers: [], acked: 0, pending: freshPending(m) };
    if (m.cfg.clock) r.clock = null;
    Object.keys(extra).forEach(function (k) { r[k] = extra[k]; });
    return r;
  }

  function loadDaily(m) {
    run = savedDaily(m, frame.today) || freshRun(m, { day: frame.today, ids: m.daily(frame.today) });
    seen = [];
  }

  function loadUnlimited(m) {
    var u = savedUnlimited(m);
    run = u.run;
    seen = u.seen;
  }

  // Unlimited deals one question as each one starts.
  function ensureDealt() {
    if (!run || run.day !== undefined || run.ids.length > run.answers.length || runOver()) return;
    var dealt = MC.deal(mode.pool, seen, run.ids[run.ids.length - 1] || null, Math.random);
    if (!dealt) return;
    seen = dealt.seen;
    run.ids.push(dealt.id);
  }

  function startUnlimited() {
    // A run left unfinished still goes into the history if it had answers.
    if (run && run.day === undefined && !run.recorded && run.acked > 0) recordUnlimited(run);
    run = freshRun(mode, { length: mode.cfg.rounds || prefs.length, seed: Math.floor(Math.random() * 1e9) });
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
    if (!m || !m.pool.length) return false;
    saveNow();
    stopClock();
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
    } else if (!CB.ui.anyDialogOpen()) {
      input.focus({ preventScroll: true });
      announceQuestion();
    }
  }

  function newRun() {
    if (isDaily()) {
      frame.setMode("practice");
      return;
    }
    if (!mode) {
      showModes(true);
      return;
    }
    stopClock();
    startUnlimited();
    prefs.screen = "run";
    savePrefs();
    enterRun();
  }

  // The header's Daily / Unlimited switch: the same mode in the other
  // variant if there's something to show; otherwise the mode screen.
  function onVariant() {
    leaveQuestion();
    saveNow();
    stopClock();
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
    // A Daily run under way finishes first; the new day's questions wait.
    if (run && run.day !== undefined && run.day !== frame.today && run.answers.length && phase() !== "over") return;
    openMode(mode.id, true);
  }

  // ---------- The mode screen ----------

  function showModes(userAsked) {
    leaveQuestion();
    saveNow();
    stopClock();
    screen = "modes";
    prefs.screen = "modes";
    savePrefs();
    frame.clearFinished();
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
    var st = loadAllStats()[m.id];
    var max = m.rounds * C.POINTS;
    if (isDaily()) {
      var d = savedDaily(m, frame.today);
      if (d && runOver(d) && d.acked >= d.answers.length) return { action: "See result", status: "Today: " + fmt(total(d, m, d.answers.length)) + "/" + fmt(max), done: true };
      if (d && (d.answers.length || d.pending.text || (d.clock && d.clock.left !== undefined))) return { action: "Continue", status: "Question " + Math.min(d.answers.length + 1, d.ids.length) + " of " + d.ids.length };
      return { action: "Play", status: st.daily.best === null ? "No score yet" : "Best: " + fmt(st.daily.best) + "/" + fmt(max) };
    }
    var u = savedUnlimited(m);
    if (u.run && !runOver(u.run)) {
      return { action: "Continue", status: LENGTH_NAMES[u.run.length] + ", question " + (u.run.answers.length + 1) };
    }
    var len = m.cfg.rounds || prefs.length;
    var b = st.best[len];
    return { action: "Play", status: b === undefined ? (m.cfg.rounds ? "Always " + m.cfg.rounds + " questions" : "No score yet") : "Best, " + LENGTH_NAMES[len].toLowerCase() + ": " + fmt(b) };
  }

  function renderModes() {
    var daily = isDaily();
    modesLead.textContent = daily ?
      "Five questions in each mode (ten in Sprint), the same for everyone today." :
      "As many questions as you like. Nothing repeats until you've seen them all.";
    optsEl.hidden = daily;
    if (!daily) {
      segmented(lengthsEl, C.RUN_LENGTHS.map(function (len) { return { value: len, label: LENGTH_NAMES[len] }; }), prefs.length, function (v) {
        prefs.length = v;
        savePrefs();
        renderModes();
        lengthsEl.querySelector("[aria-pressed='true']").focus();
      });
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
        "aria-describedby": "bp-mode-" + m.id
      });
      play.addEventListener("click", function () { openMode(m.id, false); });
      var level = ["Easy", "Medium", "Hard", "Expert"].indexOf(cfg.level) + 1;
      var meter = el("span", { className: "md-mode__meter", "aria-hidden": "true" });
      for (var k = 1; k <= 4; k++) meter.appendChild(el("span", { className: k <= level ? "is-on" : "" }));
      var card = el("li", { className: "md-mode" + (last ? " md-mode--last" : "") + (state.done ? " md-mode--done" : "") }, [
        el("div", { className: "md-mode__head" }, [
          el("span", { className: "md-mode__icon", html: modeIcon(cfg.icon) }),
          el("h3", { className: "md-mode__name", id: "bp-mode-" + m.id, text: cfg.name }),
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

  // ---------- Answering ----------

  var ERRORS = {
    invalid: "Type a number, like 1200, 1.5k, or 3 million",
    zero: "Every answer is more than zero",
    huge: "That's far bigger than any answer here"
  };

  function readInput() {
    var r = B.parseGuess(input.value);
    if (r.error === "empty") {
      readsEl.textContent = "";
      readsEl.classList.remove("bp-reads--error");
    } else if (r.error) {
      readsEl.textContent = ERRORS[r.error];
      readsEl.classList.add("bp-reads--error");
    } else {
      readsEl.textContent = "Reads as " + B.formatNumber(r.value);
      readsEl.classList.remove("bp-reads--error");
    }
    placeHintMark(r.error ? null : r.value);
    return r;
  }

  input.addEventListener("input", function () {
    readInput();
    if (phase() !== "play") return;
    if (!marked) {
      marked = true;
      markPlaying("question " + (run.answers.length + 1) + " of " + run.ids.length);
    }
    run.pending.text = input.value.slice(0, 40);
    saveSoon();
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    lockIn(false);
  });

  /*
   * Locks in the typed number. late: a clock ran out, so whatever valid
   * number is typed counts, and a blank or unreadable one scores 0.
   */
  function lockIn(late) {
    if (phase() !== "play" || frame.paused) return;
    var r = readInput();
    if (!late && r.error) {
      if (r.error === "empty") readsEl.textContent = "Type your estimate first";
      readsEl.classList.add("bp-reads--error");
      CB.fx.shake(form);
      input.focus();
      return;
    }
    stopClock();
    var i = run.answers.length;
    var entry = { g: r.error ? null : r.value };
    if (late) entry.late = true;
    run.answers.push(entry);
    run.pending = freshPending(mode);
    if (mode.cfg.clock && run.clock) {
      run.clock = MC.timerPause(run.clock, Date.now());
      if (late) run.timeUp = true;
    }
    saveNow();
    var t = tierAt(run, i);
    updateStats(function (all) { all[mode.id].tiers[t.index] += 1; });
    markPlaying(run.answers.length + " of " + run.ids.length + " answered");
    render();
    var p = pointsAt(run, mode, i);
    CB.sound.play(t.index <= 1 ? "good" : t.index <= 2 ? "select" : "bad");
    CB.ui.announce(resultSentence(i));
    if (p > 0) CB.fx.pop(pointsEl, 1.1);
    nextBtn.focus({ preventScroll: true });
  }

  function resultSentence(i) {
    var q = question(i), a = run.answers[i];
    var p = pointsAt(run, mode, i);
    var bits = [];
    if (a.late) bits.push(a.g === null ? "Time's up, with no number typed." : "Time's up, so your number stood.");
    bits.push(p + (p === 1 ? " point." : " points."));
    bits.push("The answer is " + withUnit(q.answer, q) + ".");
    if (a.g !== null) bits.push("You said " + B.formatNumber(a.g) + ", " + B.howFar(a.g, q.answer).toLowerCase() + ".");
    if (endless() && tierAt(run, i).index === LAST_TIER) bits.push("Strike " + strikes(run, i + 1) + " of " + C.ENDLESS_STRIKES + ".");
    if (run.timeUp) bits.push("The Sprint is over.");
    bits.push(q.explain);
    return bits.join(" ");
  }

  function announceQuestion() {
    var i = run.answers.length;
    var q = question(i);
    if (!q) return;
    var len = runLength();
    var bits = ["Question " + (i + 1) + (len === Infinity ? "" : " of " + len) + ".", q.question];
    if (mode.cfg.hint) bits.push(hintSentence(i, q));
    CB.ui.announce(bits.join(" "));
  }

  function next() {
    if (phase() !== "result") return;
    run.acked = run.answers.length;
    input.value = "";
    readInput();
    if (runOver()) {
      saveNow();
      render();
      finishRun(false);
      summaryTitle.focus({ preventScroll: true });
      return;
    }
    ensureDealt();
    if (mode.cfg.clock && run.clock) run.clock = MC.timerResume(run.clock, Date.now());
    saveNow();
    render();
    startClock();
    input.focus({ preventScroll: true });
    announceQuestion();
  }

  nextBtn.addEventListener("click", next);

  document.addEventListener("keydown", function (event) {
    if (phase() !== "result" || CB.ui.shouldIgnoreKey(event) || CB.ui.onControl(event)) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      next();
    }
  });

  // ---------- Easy's range hint ----------

  function hintFor(i) {
    var q = question(i);
    return q ? B.hintRange(q.answer, hintSeed(i)) : null;
  }

  function hintSentence(i, q) {
    var h = hintFor(i);
    return "The answer is between " + fmt(h.low) + " and " + withUnit(h.high, q) + ".";
  }

  function placeHintMark(value) {
    if (hintEl.hidden || !run || phase() !== "play") return;
    var h = hintFor(run.answers.length);
    if (!h || value === null) {
      hintYou.hidden = true;
      return;
    }
    var spot = B.hintSpot(value, h);
    hintYou.hidden = false;
    hintYou.style.setProperty("--at", (spot.at * 100).toFixed(2) + "%");
    hintYou.classList.toggle("bp-hint__you--low", spot.clipped && spot.at === 0);
    hintYou.classList.toggle("bp-hint__you--high", spot.clipped && spot.at === 1);
  }

  // ---------- Clocks (Expert per question, Sprint per run) ----------

  function clockMs() {
    if (!mode) return 0;
    return (mode.cfg.timed || mode.cfg.clock || 0) * 1000;
  }

  function getTimer() {
    if (!run || !mode) return null;
    return mode.cfg.timed ? run.pending.timer : mode.cfg.clock ? run.clock : null;
  }

  function setTimer(t) {
    if (mode.cfg.timed) run.pending.timer = t;
    else if (mode.cfg.clock) run.clock = t;
  }

  function startClock() {
    stopClock();
    if (!clockMs() || phase() !== "play") return;
    warned = false;
    if (!getTimer()) {
      setTimer(MC.timerStart(Date.now(), clockMs()));
      saveNow();
    }
    if (frame.paused) setTimer(MC.timerPause(getTimer(), Date.now()));
    // A clock saved paused (the tab was hidden or the page closed) comes
    // back paused: the question stays covered until the player resumes.
    else if (getTimer().left !== undefined) frame.setPaused(true);
    tickClock();
  }

  // Leaving a question for the mode screen or the other variant pauses
  // its clock, as closing the tab does; it comes back paused.
  function leaveQuestion() {
    var t = getTimer();
    if (t && phase() === "play" && t.left === undefined) setTimer(MC.timerPause(t, Date.now()));
  }

  function stopClock() {
    window.clearTimeout(clockTimer);
    clockTimer = 0;
  }

  function lowAt() {
    return mode.cfg.clock ? 15000 : 5000;
  }

  function tickClock() {
    clockTimer = 0;
    var t = getTimer();
    if (!clockMs() || phase() !== "play" || !t) return;
    var left = MC.timerLeft(t, Date.now());
    renderClock(left);
    if (left <= 0) {
      CB.ui.announce("Time's up.");
      lockIn(true);
      return;
    }
    if (!warned && left <= lowAt() && !frame.paused) {
      warned = true;
      CB.ui.announce(Math.round(lowAt() / 1000) + " seconds left.");
    }
    if (!frame.paused) clockTimer = window.setTimeout(tickClock, Math.min(250, left));
  }

  function clockText(ms) {
    var secs = Math.ceil(ms / 1000);
    if (!mode.cfg.clock) return { text: secs + " s", label: secs + (secs === 1 ? " second" : " seconds") + " left" };
    var m = Math.floor(secs / 60), s = secs % 60;
    return {
      text: m + ":" + (s < 10 ? "0" : "") + s,
      label: (m ? m + (m === 1 ? " minute " : " minutes ") : "") + s + (s === 1 ? " second" : " seconds") + " left"
    };
  }

  function renderClock(left) {
    // Expert's clock is per question, so it hides while an answer shows;
    // Sprint's shows the time left for the run.
    var ph = phase();
    var on = !!clockMs() && (ph === "play" || (ph === "result" && !!mode.cfg.clock));
    timerEl.hidden = !on;
    if (!on) return;
    var c = clockText(left);
    timerEl.textContent = c.text;
    timerEl.setAttribute("aria-label", c.label);
    timerEl.classList.toggle("is-low", left <= lowAt() && ph === "play");
  }

  frame.enablePause({
    onPause: function () {
      var t = getTimer();
      if (t && phase() === "play") {
        setTimer(MC.timerPause(t, Date.now()));
        saveNow();
      }
      stopClock();
    },
    onResume: function () {
      var t = getTimer();
      if (t && phase() === "play") {
        setTimer(MC.timerResume(t, Date.now()));
        saveNow();
      }
      tickClock();
      if (phase() === "play") input.focus({ preventScroll: true });
    }
  });

  // A hidden tab pauses the clock, so it doesn't run out unseen.
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && clockMs() && phase() === "play" && !frame.paused) frame.setPaused(true);
  });

  function syncPause() {
    frame.syncPause(!!clockMs() && phase() === "play");
  }

  // ---------- The end of a run ----------

  function recordUnlimited(r) {
    var m = modes.byId[r.mode] || mode;
    var count = r.acked;
    var entry = { length: r.length, score: total(r, m, count), rounds: count, date: Date.now() };
    if (r.length) entry.max = runMax(r);
    var finished = runOver(r);
    updateStats(function (all) { MC.addRun(all[m.id], entry, finished, C.HISTORY); });
    r.recorded = true;
  }

  function shareHead() {
    var site = CB.registry.site.name + " Ballpark " + mode.cfg.name;
    if (run.day !== undefined) return site + " No. " + (run.day + 1);
    return site + " Unlimited, " + LENGTH_NAMES[run.length].toLowerCase();
  }

  // One emoji per question; questions a Sprint never reached are blank.
  function shareRow() {
    var row = run.answers.map(function (a, i) { return tierAt(run, i).emoji; });
    var len = runLength();
    if (run.timeUp && len !== Infinity) for (var i = row.length; i < len; i++) row.push(C.BLANK_EMOJI);
    return row.join("");
  }

  function verdict(sum, max) {
    var pct = MC.percent(sum, max);
    return pct >= 90 ? "Uncanny!" : pct >= 70 ? "Sharp estimating" : pct >= 50 ? "In the ballpark" : pct >= 30 ? "Some close calls" : "Wild guesses";
  }

  function endlessTitle(n) {
    return n >= 25 ? "A marathon of numbers" : n >= 15 ? "Long, steady run" : n >= 8 ? "Good run" : "Short run";
  }

  function finishRun(silent) {
    var n = run.answers.length;
    var sum = total(run, mode, n);
    var max = runMax();
    var scoreText = max ? fmt(sum) + "/" + fmt(max) : fmt(sum) + " points, " + n + (n === 1 ? " question" : " questions");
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
    var short = run.timeUp && n < runLength() ? " Time ran out after " + n + (n === 1 ? " question." : " questions.") : "";
    frame.finish({
      won: true,
      score: pct,
      bucket: bucket,
      slot: mode.id,
      title: max ? verdict(sum, max) : endlessTitle(n),
      text: (max ? "You scored " + fmt(sum) + " out of " + fmt(max) : "You answered " + n + (n === 1 ? " question" : " questions") + " for " + fmt(sum) + " points") + " in " + mode.cfg.name + "." + short,
      share: share,
      detail: mode.cfg.name + " " + fmt(sum) + (max ? "/" + fmt(max) : " points"),
      silent: silent,
      celebrate: max ? pct >= 50 : n >= 8,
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
    var shown = ph === "result" ? run.answers.length : run.acked;
    chipBtn.innerHTML = "";
    chipBtn.insertAdjacentHTML("afterbegin", modeIcon(mode.cfg.icon));
    chipBtn.appendChild(el("span", { text: mode.cfg.name }));
    chipBtn.setAttribute("aria-label", mode.cfg.name + " mode. Choose another mode");
    chipBtn.style.setProperty("--mode-accent", mode.cfg.accent);
    pipsEl.innerHTML = "";
    var len = runLength();
    if (len === Infinity) {
      pipsEl.appendChild(el("li", { className: "md-pip md-pip--more", text: "Question " + (ph === "over" ? run.answers.length : run.answers.length + (ph === "result" ? 0 : 1)) }));
    } else {
      var now = ph === "result" ? run.answers.length - 1 : ph === "over" ? -1 : run.answers.length;
      for (var i = 0; i < len; i++) {
        var done = i < shown;
        var missed = !done && run.timeUp && ph === "over";
        var li = el("li", {
          className: "md-pip" + (done ? " md-pip--done" : "") + (i === now ? " md-pip--current" : "") + (missed ? " bp-pip--missed" : ""),
          "aria-label": "Question " + (i + 1) + ": " + (done ? pointsAt(run, mode, i) + " points" : missed ? "not reached" : i === now ? "now" : "to come"),
          "aria-current": i === now ? "step" : null
        }, [el("span", { text: String(i + 1), "aria-hidden": "true" })]);
        if (done) li.style.setProperty("--tier", "var(--tier-" + tierAt(run, i).index + ")");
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

  function placeMark(node, value, answer) {
    var spot = B.rulerSpot(value, answer);
    node.style.setProperty("--at", (spot.at * 100).toFixed(2) + "%");
    node.classList.toggle("bp-ruler__mark--low", spot.clipped && spot.at === 0);
    node.classList.toggle("bp-ruler__mark--high", spot.clipped && spot.at === 1);
  }

  function renderCard() {
    var ph = phase();
    var revealed = ph === "result";
    var i = revealed ? run.answers.length - 1 : run.answers.length;
    var q = question(i);
    var len = runLength();
    countEl.textContent = "Question " + (i + 1) + (len === Infinity ? "" : " of " + len);
    questionEl.textContent = q.question;
    unitEl.textContent = q.unit;
    unitEl.hidden = !q.unit;
    input.setAttribute("aria-label", "Your estimate" + (q.unit ? ", in " + q.unit : ""));
    form.hidden = revealed;
    readsEl.hidden = revealed;
    revealEl.hidden = !revealed;
    nextRow.hidden = !revealed;
    var hinted = !!mode.cfg.hint && !revealed;
    hintEl.hidden = !hinted;
    if (hinted) {
      var h = hintFor(i);
      hintText.textContent = "It's somewhere between " + fmt(h.low) + " and " + withUnit(h.high, q) + ".";
      hintLow.textContent = fmt(h.low);
      hintHigh.textContent = fmt(h.high);
      input.setAttribute("aria-describedby", "bp-hint-text bp-reads");
    } else {
      input.setAttribute("aria-describedby", "bp-reads");
    }
    if (!revealed) {
      if (input.value !== run.pending.text) input.value = run.pending.text;
      readInput();
      return;
    }
    var a = run.answers[i];
    var p = pointsAt(run, mode, i);
    var t = tierAt(run, i);
    pointsEl.innerHTML = "";
    pointsEl.appendChild(el("strong", { text: "+" + p }));
    pointsEl.appendChild(el("span", { text: p === 1 ? "point" : "points" }));
    pointsEl.style.setProperty("--tier", "var(--tier-" + t.index + ")");
    tierEl.textContent = "";
    tierEl.appendChild(el("span", { text: t.emoji, "aria-hidden": "true" }));
    tierEl.appendChild(document.createTextNode(t.name));
    tierEl.style.setProperty("--tier", "var(--tier-" + t.index + ")");
    answerEl.innerHTML = "";
    answerEl.appendChild(el("span", { className: "bp-answer__label", text: "Answer " }));
    answerEl.appendChild(el("strong", { text: withUnit(q.answer, q) }));
    var yours;
    if (a.g === null) yours = "Time ran out with no number typed.";
    else yours = (a.late ? "Time ran out. " : "") + "You said " + B.formatNumber(a.g) + ": " + B.howFar(a.g, q.answer).toLowerCase() + ".";
    if (endless() && t.index === LAST_TIER) yours += " Strike " + strikes(run, i + 1) + " of " + C.ENDLESS_STRIKES + ".";
    yoursEl.textContent = yours;
    placeMark(markAnswer, q.answer, q.answer);
    markYou.hidden = a.g === null;
    if (a.g !== null) placeMark(markYou, a.g, q.answer);
    // A tick label right under "You" steps aside.
    var youAt = a.g === null ? -1 : B.rulerSpot(a.g, q.answer).at * 100;
    ticks.forEach(function (tick) {
      tick.classList.toggle("bp-ruler__tick--under", youAt >= 0 && Math.abs(Number(tick.getAttribute("data-at")) - youAt) < 7);
    });
    explainEl.textContent = q.explain;
    nextBtn.textContent = runOver() ? "See results" : "Next question";
  }

  function renderSummary() {
    var n = run.answers.length;
    var sum = total(run, mode, n);
    var max = runMax();
    scoreEl.innerHTML = "";
    scoreEl.appendChild(el("strong", { text: fmt(sum) }));
    if (max) scoreEl.appendChild(el("span", { text: "/" + fmt(max) }));
    scoreEl.setAttribute("aria-label", max ? sum + " out of " + max : sum + " points");
    summaryMode.textContent = mode.cfg.name + (run.day !== undefined ? ", Daily No. " + (run.day + 1) : ", Unlimited");
    summaryTitle.textContent = max ? verdict(sum, max) : endlessTitle(n);
    reviewEl.innerHTML = "";
    run.answers.forEach(function (a, i) {
      var q = question(i), t = tierAt(run, i), p = pointsAt(run, mode, i);
      var badge = el("span", { className: "md-review__num", text: String(i + 1), "aria-hidden": "true" });
      badge.style.setProperty("--tier", "var(--tier-" + t.index + ")");
      reviewEl.appendChild(el("li", { className: "md-review__item" }, [
        badge,
        el("span", { className: "md-review__name" }, [
          q.question,
          el("span", { className: "md-review__kind", text: "Answer " + withUnit(q.answer, q) + (a.g === null ? ". No number typed." : ". You said " + B.formatNumber(a.g) + ".") })
        ]),
        el("span", { className: "md-review__points" }, [
          el("span", { className: "visually-hidden", text: t.name + ", " }),
          p + (p === 1 ? " pt" : " pts")
        ])
      ]));
    });
    var len = runLength();
    if (run.timeUp && len !== Infinity && n < len) {
      reviewEl.appendChild(el("li", { className: "md-review__item bp-review__missed" }, [
        el("span", { className: "md-review__num", text: "–", "aria-hidden": "true" }),
        el("span", { className: "md-review__name", text: (len - n) + (len - n === 1 ? " question" : " questions") + " not reached in time" }),
        el("span", { className: "md-review__points", text: "0 pts" })
      ]));
    }
    if (isDaily()) againBtn.textContent = run.day !== frame.today ? "Play today's questions" : "Play another mode";
    else againBtn.textContent = "New run";
  }

  function render() {
    var ph = phase();
    stage.classList.toggle("md-stage--modes", ph === "modes");
    stage.classList.toggle("md-stage--over", ph === "over");
    modesEl.hidden = ph !== "modes";
    boardEl.hidden = ph === "modes" || ph === "over";
    summaryEl.hidden = ph !== "over";
    frame.toolButtons.modes.hidden = ph === "modes";
    frame.toolButtons["new"].hidden = isDaily() || ph === "modes";
    setLabel();
    if (ph === "modes") {
      renderModes();
      frame.setProgress(0, 0);
      renderClock(0);
      syncPause();
      return;
    }
    if (ph === "over") renderSummary();
    else {
      renderTop();
      renderCard();
    }
    var t = getTimer();
    renderClock(t ? MC.timerLeft(t, Date.now()) : clockMs());
    syncPause();
    if (runLength() === Infinity) frame.setProgress(0, 0);
    else frame.setProgress(run.acked, runLength());
  }

  // Draws the run as it stands, as after a refresh.
  function showRun() {
    render();
    if (phase() !== "play") return;
    startClock();
    // A question whose clock ran out while the page was closed ends now.
    var t = getTimer();
    if (t && MC.timerLeft(t, Date.now()) <= 0) lockIn(true);
  }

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

    var select = el("select", { className: "field md-stats__pick", id: "bp-stats-mode" });
    select.appendChild(el("option", { value: "all", text: "All modes" }));
    shown.forEach(function (m) { select.appendChild(el("option", { value: m.id, text: m.cfg.name })); });
    select.value = view;
    var section = el("div", { className: "md-stats", "aria-live": "polite" });
    select.addEventListener("change", function () {
      view = select.value;
      fill();
    });
    body.appendChild(el("div", { className: "md-stats__head" }, [
      el("label", { className: "md-stats__label", "for": "bp-stats-mode", text: "Show" }),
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
        section.appendChild(el("h3", { className: "section-title", text: "How close, every answer" }));
        if (!tiers.some(Boolean)) section.appendChild(el("p", { className: "empty-note", text: "Your answers will show here." }));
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
        var carried = CB.store.get(KEYS.carried, 0);
        if (typeof carried === "number" && carried > 0) {
          section.appendChild(el("p", { className: "setting__hint", text: carried + (carried === 1 ? " day" : " days") + " here came from Ballpark before modes, and count as Medium." }));
        }
      } else {
        var m = modes.byId[view];
        var st2 = all[m.id];
        var d = st2.daily;
        var max = m.rounds * C.POINTS;
        section.appendChild(el("div", { className: "stat-row" }, [
          statBox(d.played, "Played"),
          statBox(d.best === null ? "–" : fmt(d.best), "Best of " + fmt(max)),
          statBox(d.played ? fmt(Math.round(d.total / d.played)) : "–", "Average"),
          statBox(CB.stats.visibleStreak(d, today), "Day streak")
        ]));
        section.appendChild(el("h3", { className: "section-title", text: m.cfg.name + " daily results" }));
        if (!d.played) section.appendChild(el("p", { className: "empty-note", text: "Finish a " + m.cfg.name + " Daily run to start your chart." }));
        else section.appendChild(chart(C.PERCENT_LABELS.map(function (label, i) { return { label: label, count: d.dist[i] }; }), result && result.mode === "daily" && mode === m ? result.bucket : -1));
        section.appendChild(el("h3", { className: "section-title", text: "How close, every answer" }));
        if (!st2.tiers.some(Boolean)) section.appendChild(el("p", { className: "empty-note", text: "Your " + m.cfg.name + " answers will show here." }));
        else section.appendChild(chart(tierRows(st2.tiers), -1));
        section.appendChild(el("h3", { className: "section-title", text: "Unlimited" }));
        var lens = m.cfg.rounds ? [m.cfg.rounds] : C.RUN_LENGTHS;
        section.appendChild(el("div", { className: "stat-row" }, lens.map(function (len) {
          return statBox(st2.best[len] === undefined ? "–" : fmt(st2.best[len]), "Best, " + LENGTH_NAMES[len].toLowerCase());
        })));
        if (!st2.history.length) {
          section.appendChild(el("p", { className: "empty-note", text: "Finish an Unlimited run to see it here." }));
        } else {
          var list = el("ol", { className: "md-history", "aria-label": "Last " + st2.history.length + " Unlimited runs" });
          st2.history.forEach(function (h) {
            var what = LENGTH_NAMES[h.length] + (h.length && h.rounds < h.length ? " (" + h.rounds + " answered)" : "");
            list.appendChild(el("li", { className: "md-history__item" }, [
              el("span", { className: "md-history__what", text: what }),
              el("span", { className: "md-history__when", text: CB.time.dateLabel(new Date(h.date)) }),
              el("span", { className: "md-history__score", text: fmt(h.score) + (h.max ? "/" + fmt(h.max) : " in " + h.rounds) })
            ]));
          });
          section.appendChild(list);
        }
      }
      section.appendChild(el("p", { className: "setting__hint", text: "Daily runs count toward streaks, one day for any mode." }));
    }
    fill();
  }

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Pick a mode. Each question has a number for an answer: type your best estimate, like 1200, 1.5k, or 3 million." }));
    var list = el("ul", { className: "md-help-list" });
    [
      "Up to 100 points a question. Guessing double is as far off as guessing half.",
      "Easy shows a range to aim inside. Expert and Sprint run on a clock.",
      "Themed packs keep to one subject."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "Daily: the same questions for everyone. Unlimited: as many as you like." }));
  }

  // ---------- Start ----------

  migrateOnce();
  loadPrefs();
  CB.ui.setFocusFallback(input);

  var restored = prefs.screen === "run" && prefs.lastMode && openMode(prefs.lastMode, true);
  if (!restored) showModes(false);
  if (!frame.firstVisit() && phase() === "over" && isDaily()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
})();
