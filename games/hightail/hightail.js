/*
 * Hightail: the page. Runs the game loop, reads the keyboard, mouse, and
 * touch, keeps score and stats, and shows the start, crash, and pause
 * cards. The rules are in hightail-core.js, the drawing in
 * hightail-art.js, and the sounds in hightail-audio.js.
 *
 * Two tabs: Daily Run (the same course for everyone today, as many tries
 * as you like, best kept) and Endless (a new course each run, the
 * default). Practice, a switch in Settings, shows the hitboxes, can start
 * farther along, and saves nothing.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var H = window.HightailCore;
  var Art = window.HightailArt;
  var SND = window.HightailAudio;
  var C = H.config;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "hightail" });

  var $ = function (sel) { return document.querySelector(sel); };
  var fieldEl = $("[data-field]");
  var canvas = $("[data-canvas]");
  var hudEl = $("[data-hud]");
  var scoreEl = $("[data-score]");
  var bestEl = $("[data-best]");
  var bestLabelEl = $("[data-best-label]");
  var practiceTag = $("[data-practice-tag]");
  var readyEl = $("[data-ready]");
  var readyTitle = $("[data-ready-title]");
  var readyText = $("[data-ready-text]");
  var coatRow = $("[data-coat-row]");
  var startBtn = $("[data-start]");
  var overEl = $("[data-over]");
  var overScore = $("[data-over-score]");
  var overTitle = $("[data-over-title]");
  var overText = $("[data-over-text]");
  var againBtn = $("[data-again]");
  var shareBtn = $("[data-share]");
  var overStatsBtn = $("[data-over-stats]");
  var pauseEl = $("[data-pause]");
  var resumeBtn = $("[data-resume]");
  var countEl = $("[data-count]");

  var STATS_KEY = "hightail:runs";
  var COAT_KEY = "hightail:coat";
  var BUCKETS = [250, 500, 1000, 2000];
  var SWIPE = 16;        // px down that makes a touch a duck
  var TAP_WAIT = 0.06;   // s a touch waits to see if it's a swipe

  // ---------- State ----------

  var state = "ready";   // ready, running, paused, countdown, over
  var run = null;
  var info = null;       // { mode, day, practice, seed } for the run
  var stats = H.cleanStats(CB.store.get(STATS_KEY, null));
  var input = { jump: false, down: false, jumpPressed: false };
  var held = {};         // key codes held down
  var pointer = { id: -1, jump: false, down: false, pending: false, t0: 0, y0: 0 };
  var showBoxes = false; // the H key
  var settings = CB.settings.get();
  var reduced = CB.settings.reducedMotion();
  var time = 0;
  var lastNow = 0;
  var rafId = 0;
  var guardUntil = 0;
  var overAt = 0;
  var countLeft = 0;
  var shownPoints = -1;
  var flashTimer = 0;
  var overTimer = 0;
  var lastShare = "";

  var art = Art.create(canvas);
  var scene = {
    dist: 0, y: 0, bear: null, course: null, crashed: false, points: 0,
    time: 0, dt: 0, coat: "brown", hitboxes: false, contrast: false, reduced: false
  };

  var frame = CB.game.setup({
    id: "hightail",
    scored: true,
    defaultMode: "practice",
    practiceName: "Endless",
    practiceAgain: "Run again",
    formatScore: H.pad,
    helpBuild: buildHelp,
    distTitle: "Daily Run scores",
    distLabels: ["Under 250", "250–499", "500–999", "1,000–1,999", "2,000 or more"],
    tools: [
      { id: "pause", label: "Pause", icon: "pause", iconOnly: true, onClick: togglePause, title: "Pause (P)" }
    ],
    canSwitch: function () {
      if (!active()) return true;
      pause();
      CB.ui.confirm({
        title: "End this run?",
        text: "Switching now ends the run, and it won't be saved.",
        confirmLabel: "End run"
      }).then(function (yes) {
        if (!yes) return;
        state = "ready";
        frame.setMode(frame.mode === "daily" ? "practice" : "daily");
      });
      return false;
    },
    onMode: function () {
      toReady();
      // A tab picked from the keyboard: Enter now starts the run.
      if (document.activeElement && document.activeElement.closest && document.activeElement.closest(".game-head")) startBtn.focus({ preventScroll: true });
    },
    onNewDay: function () {
      if (active() || state === "over") updateLabel();
      else toReady();
    },
    onPractice: function () {
      frame.statsDialog.returnTo = fieldEl;
      startRun();
    },
    statsBody: buildStats
  });

  // ---------- Small helpers ----------

  function active() {
    return state === "running" || state === "paused" || state === "countdown";
  }

  function plural(n, one, many) {
    return n.toLocaleString("en-US") + " " + (n === 1 ? one : many);
  }

  function bucketFor(points) {
    var i = 0;
    while (i < BUCKETS.length && points >= BUCKETS[i]) i++;
    return i;
  }

  function practicing() {
    return settings.runnerPractice;
  }

  function coat() {
    var id = CB.store.get(COAT_KEY, "brown");
    return H.unlocked(stats.best).indexOf(id) >= 0 ? id : "brown";
  }

  function metres(px) {
    var m = Math.floor(px / C.PX_PER_POINT);
    return m >= 1000 ? (m / 1000).toFixed(1) + " km" : m + " m";
  }

  function todayBest() {
    var v = stats.daily[String(frame.today)];
    return typeof v === "number" ? v : null;
  }

  // ---------- Header and HUD ----------

  function updateLabel() {
    var text = frame.mode === "daily" ? "Daily Run, " + frame.dailyLabel() : "Endless";
    frame.setLabel(text + (info && info.practice ? ", practice" : ""));
  }

  function updateBest() {
    var daily = frame.mode === "daily";
    var best = daily ? todayBest() : stats.best;
    bestLabelEl.textContent = daily ? "Best today" : "Best";
    bestEl.textContent = H.pad(best || 0);
  }

  function updateScore(points) {
    if (points === shownPoints) return;
    shownPoints = points;
    scoreEl.textContent = H.pad(points);
  }

  function syncPauseButton() {
    var b = frame.toolButtons.pause;
    if (!b) return;
    var paused = state === "paused";
    b.disabled = !active();
    b.innerHTML = CB.ui.icon(paused ? "play" : "pause");
    b.setAttribute("aria-label", paused ? "Resume" : "Pause");
    b.title = paused ? "Resume (P)" : "Pause (P)";
  }

  function flash() {
    if (reduced) return;
    hudEl.classList.remove("is-flash");
    void hudEl.offsetWidth;
    hudEl.classList.add("is-flash");
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(function () { hudEl.classList.remove("is-flash"); }, 600);
  }

  // ---------- Coats ----------

  function buildCoats() {
    coatRow.innerHTML = "";
    var have = H.unlocked(stats.best);
    var cur = coat();
    C.UNLOCKS.forEach(function (u) {
      var open = have.indexOf(u.id) >= 0;
      var id = "ht-coat-" + u.id;
      var radio = el("input", { type: "radio", name: "ht-coat", id: id, value: u.id, className: "ht-coat__input" });
      radio.checked = u.id === cur;
      radio.disabled = !open;
      radio.addEventListener("change", function () {
        if (!radio.checked) return;
        CB.store.set(COAT_KEY, u.id);
        render(0);
      });
      var swatch = el("span", { className: "ht-coat__swatch ht-coat__swatch--" + u.id, "aria-hidden": "true" });
      var label = el("label", { className: "ht-coat", for: id }, [
        swatch,
        el("span", { className: "ht-coat__name", text: u.name }),
        open ? null : el("span", { className: "ht-coat__lock", text: "at " + u.at.toLocaleString("en-US") })
      ]);
      coatRow.appendChild(radio);
      coatRow.appendChild(label);
    });
  }

  // ---------- Runs ----------

  // The site notices midnight within 20 seconds; a run reads the date
  // itself, so one started just after midnight gets the new day's course.
  function syncToday() {
    var d = CB.time.dayNumber(new Date());
    if (d !== frame.today) frame.today = d;
  }

  function newRun() {
    syncToday();
    var practice = practicing();
    var daily = frame.mode === "daily";
    var seed = daily ? H.dailySeed(frame.today) : CB.rng.newSeed();
    info = { mode: frame.mode, day: daily ? frame.today : null, practice: practice, seed: seed };
    run = new H.Run(seed, { startDist: practice ? settings.runnerStart * C.PX_PER_POINT : 0 });
    art.reset();
    shownPoints = -1;
    updateScore(run.points);
  }

  // Back to the start card, with a fresh course waiting behind it.
  function toReady() {
    window.clearTimeout(overTimer);
    state = "ready";
    releaseAll();
    newRun();
    readyTitle.textContent = frame.mode === "daily" ? "Today's Daily Run" : "Endless";
    readyText.textContent = (frame.mode === "daily"
      ? "Everyone gets this course today. Run it as often as you like; your best counts."
      : "A new course every run. It gets faster the farther you go.") +
      (info.practice ? " Practice is on: hitboxes show and nothing is saved." : "");
    buildCoats();
    readyEl.hidden = false;
    overEl.hidden = true;
    pauseEl.hidden = true;
    countEl.hidden = true;
    practiceTag.hidden = !info.practice;
    updateLabel();
    updateBest();
    syncPauseButton();
    render(0);
  }

  function startRun() {
    SND.unlock();
    syncToday();
    if (!run || run.steps > 0 || !run.alive || info.mode !== frame.mode || info.practice !== practicing() || (info.day !== null && info.day !== frame.today)) newRun();
    window.clearTimeout(overTimer);
    state = "running";
    readyEl.hidden = true;
    overEl.hidden = true;
    pauseEl.hidden = true;
    countEl.hidden = true;
    practiceTag.hidden = !info.practice;
    releaseAll();
    updateLabel();
    updateBest();
    syncPauseButton();
    if (fieldEl.contains(document.activeElement) || document.activeElement === document.body) fieldEl.focus({ preventScroll: true });
    loop();
  }

  var CRASH_TEXT = {
    "log-s": "Tripped on a log", "log-l": "Tripped on a log",
    "rock-s": "Stubbed a paw on a rock", "rock-l": "Stubbed a paw on a rock",
    "stump": "Ran into a stump",
    "bird-high": "Bonked by a bird", "bird-mid": "Bonked by a bird", "bird-low": "Bonked by a bird",
    "branch": "Caught by a branch"
  };

  function crash() {
    state = "over";
    overAt = time;
    guardUntil = performance.now() + C.RESTART_GUARD * 1000;
    releaseAll();
    syncPauseButton();
    SND.play("crash");
    art.event("crash", run.dist, run.bear.y);
    var points = run.points;
    var day = info.day;
    var res = null;
    if (!info.practice) {
      var hadBest = stats.best;
      var hadDaily = day !== null && stats.daily[String(day)] !== undefined;
      var before = H.unlocked(stats.best).length;
      res = H.recordRun(stats, points, run.dist, day, Date.now());
      stats = res.stats;
      CB.store.set(STATS_KEY, stats);
      if (day !== null) {
        CB.daily.save("hightail", day, "won", "Best today " + H.pad(stats.daily[String(day)]));
        CB.stats.record("hightail", BUCKETS.length + 1, { day: day, won: true, bucket: bucketFor(points), score: points });
      }
      if (res.newBest && hadBest > 0) window.setTimeout(function () { SND.play("best"); }, 380);
      res.newCoat = H.unlocked(stats.best).length > before;
    }
    lastShare = H.shareText(points, day, CB.registry.site.name);
    syncToday();
    updateLabel();

    overScore.textContent = H.pad(points);
    overTitle.textContent = CRASH_TEXT[run.hit && run.hit.kind] || "Ouch";
    var lines = [];
    if (info.practice) {
      lines.push("Practice run: nothing saved.");
    } else if (day !== null) {
      if (day !== frame.today) {
        lines.push("That run started before midnight, so it counts for yesterday's course. Best that day: " + H.pad(stats.daily[String(day)]) + ".");
      } else {
        lines.push(res.newDailyBest && hadDaily ? "Your best Daily Run today." : "Best today: " + H.pad(stats.daily[String(day)]) + ".");
      }
    } else {
      lines.push(res.newBest ? "A new best." : "Best: " + H.pad(stats.best) + ".");
    }
    if (res && res.newCoat) lines.push("You've earned a new coat for the bear.");
    overText.textContent = lines.join(" ");
    updateBest();
    CB.ui.announce(overTitle.textContent + ". " + plural(points, "point", "points") + ". " + lines.join(" "));
    window.clearTimeout(overTimer);
    overTimer = window.setTimeout(showOver, reduced ? 0 : 450);
  }

  function showOver() {
    if (state !== "over") return;
    overEl.hidden = false;
    againBtn.focus({ preventScroll: true });
  }

  function restart() {
    if (state !== "over" || performance.now() < guardUntil) return;
    syncToday();
    if (info && info.mode === "daily" && info.day !== frame.today) {
      // Midnight passed during the last run: the next one is today's.
      toReady();
    }
    startRun();
  }

  // ---------- Pause ----------

  function pause() {
    if (state !== "running" && state !== "countdown") return;
    state = "paused";
    releaseAll();
    pauseEl.hidden = false;
    countEl.hidden = true;
    syncPauseButton();
    if (!CB.ui.anyDialogOpen()) resumeBtn.focus({ preventScroll: true });
  }

  function resume() {
    if (state !== "paused") return;
    state = "countdown";
    countLeft = 3;
    pauseEl.hidden = true;
    countEl.hidden = false;
    countEl.textContent = "3";
    CB.ui.announce("Starting in 3");
    syncPauseButton();
    fieldEl.focus({ preventScroll: true });
    loop();
  }

  function togglePause() {
    if (state === "paused") resume();
    else pause();
  }

  // ---------- The loop ----------

  function loop() {
    if (!rafId) {
      lastNow = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    rafId = 0;
    var dt = lastNow ? Math.min(0.25, (now - lastNow) / 1000) : 0;
    lastNow = now;
    time += dt;
    var alpha = 1;
    if ((state === "running" || state === "countdown") && CB.ui.anyDialogOpen()) pause();
    if (pointer.pending && time - pointer.t0 >= TAP_WAIT) touchJump();
    if (state === "running") {
      alpha = run.advance(dt, input);
      handleEvents();
    } else if (state === "countdown") {
      countLeft -= dt;
      var n = Math.ceil(countLeft);
      if (countLeft <= 0) {
        state = "running";
        countEl.hidden = true;
        syncPauseButton();
      } else if (countEl.textContent !== String(n)) {
        countEl.textContent = String(n);
      }
    }
    render(dt, alpha);
    var busy = state === "running" || state === "countdown" || (state === "over" && time - overAt < 1.2);
    if (busy) rafId = window.requestAnimationFrame(tick);
  }

  function handleEvents() {
    var ev = run.events;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e === "jump") {
        SND.play("jump");
        art.event("jump", run.dist, 0);
      } else if (e === "land") {
        SND.play("land");
        art.event("land", run.dist, 0);
      } else if (e === "duck") {
        SND.play("duck");
      } else if (e === "milestone") {
        SND.play("milestone");
        flash();
        var m = Math.floor(run.points / C.MILESTONE) * C.MILESTONE;
        if (m % 500 === 0) CB.ui.announce(m + " points");
      } else if (e === "crash") {
        ev.length = 0;
        crash();
        return;
      }
    }
    ev.length = 0;
    updateScore(run.points);
  }

  function render(dt, alpha) {
    if (!run) return;
    if (alpha === undefined) alpha = 1;
    var moving = state === "running";
    var a = moving ? alpha : 1;
    scene.dist = run.prev.dist + (run.dist - run.prev.dist) * a;
    scene.y = run.prev.y + (run.bear.y - run.prev.y) * a;
    scene.bear = run.bear;
    scene.course = run.course;
    scene.crashed = !run.alive;
    scene.points = H.pointsAt(scene.dist);
    scene.time = time;
    scene.dt = dt;
    scene.coat = coat();
    scene.hitboxes = showBoxes || (!!info && info.practice);
    scene.contrast = settings.runnerContrast;
    scene.reduced = reduced;
    art.draw(scene);
  }

  // ---------- Size ----------

  function fit() {
    var r = fieldEl.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    art.resize(r.width, r.height, window.devicePixelRatio || 1);
    render(0);
  }

  if (window.ResizeObserver) new ResizeObserver(fit).observe(fieldEl);
  // After a dialog closed with the mouse, keys go back to the game.
  CB.ui.setFocusFallback(fieldEl);
  window.addEventListener("resize", fit);

  // ---------- Input ----------

  function syncInput() {
    input.jump = !!(held.Space || held.ArrowUp || held.KeyW) || pointer.jump;
    input.down = !!(held.ArrowDown || held.KeyS) || pointer.down;
  }

  function releaseAll() {
    held = {};
    pointer.jump = false;
    pointer.down = false;
    pointer.pending = false;
    input.jumpPressed = false;
    syncInput();
  }

  function keyAction(e) {
    var code = e.code;
    if (e.key === " " || code === "Space") return "jump";
    if (e.key === "ArrowUp" || code === "KeyW") return "jump";
    if (e.key === "ArrowDown" || code === "KeyS") return "down";
    if (e.key === "Enter") return "go";
    if (code === "KeyR") return "restart";
    if (code === "KeyP" || (e.key === "Escape" && active())) return "pause";
    if (code === "KeyH") return "boxes";
    return null;
  }

  function heldCode(e) {
    if (e.key === " ") return "Space";
    if (e.key === "ArrowUp") return "ArrowUp";
    if (e.key === "ArrowDown") return "ArrowDown";
    return e.code;
  }

  document.addEventListener("keydown", function (e) {
    var act = keyAction(e);
    if (!act || CB.ui.shouldIgnoreKey(e)) return;
    // Space and Enter on a button press the button.
    if ((act === "jump" || act === "go") && e.key !== "ArrowUp" && e.code !== "KeyW" && CB.ui.onControl(e)) return;
    // Arrow keys move around the header's controls; leave them be there.
    if (e.target && e.target.closest && e.target.closest(".game-head, .nav")) return;
    e.preventDefault();
    if (e.repeat) return;
    SND.unlock();
    if (act === "boxes") {
      showBoxes = !showBoxes;
      CB.ui.announce(showBoxes ? "Hitboxes shown" : "Hitboxes hidden");
      render(0);
      return;
    }
    if (act === "pause") {
      togglePause();
      return;
    }
    if (state === "ready") {
      if (act === "jump" || act === "go") startRun();
      return;
    }
    if (state === "over") {
      if (act === "jump" || act === "go" || act === "restart") restart();
      return;
    }
    if (state === "paused") {
      if (act === "go") resume();
      return;
    }
    if (act === "jump" || act === "down") {
      held[heldCode(e)] = true;
      if (act === "jump" && state === "running") input.jumpPressed = true;
      syncInput();
    }
  });

  document.addEventListener("keyup", function (e) {
    var code = heldCode(e);
    if (held[code]) {
      held[code] = false;
      syncInput();
    }
  });

  // Mouse: press to jump, hold to go higher. Touch: tap to jump, swipe
  // down to duck (a touch waits a moment to see which).
  fieldEl.addEventListener("pointerdown", function (e) {
    if (e.button !== 0 || (e.target.closest && e.target.closest(".ht-card"))) return;
    SND.unlock();
    if (state === "ready") {
      e.preventDefault();
      startRun();
      return;
    }
    if (state === "over") {
      e.preventDefault();
      restart();
      return;
    }
    if (state !== "running" && state !== "countdown") return;
    e.preventDefault();
    pointer.id = e.pointerId;
    pointer.y0 = e.clientY;
    try { fieldEl.setPointerCapture(e.pointerId); } catch (err) {}
    if (e.pointerType === "mouse") {
      pointer.jump = true;
      if (state === "running") input.jumpPressed = true;
    } else {
      pointer.pending = true;
      pointer.t0 = time;
    }
    syncInput();
  });

  function touchJump() {
    pointer.pending = false;
    pointer.jump = true;
    if (state === "running") input.jumpPressed = true;
    syncInput();
  }

  fieldEl.addEventListener("pointermove", function (e) {
    if (e.pointerId !== pointer.id || pointer.down) return;
    if (e.pointerType !== "mouse" && e.clientY - pointer.y0 > SWIPE) {
      pointer.pending = false;
      pointer.jump = false;
      pointer.down = true;
      syncInput();
    }
  });

  function pointerEnd(e) {
    if (e.pointerId !== pointer.id) return;
    if (pointer.pending) {
      // A quick tap: a short hop.
      touchJump();
      pointer.jump = false;
    }
    pointer.id = -1;
    pointer.jump = false;
    pointer.down = false;
    syncInput();
  }
  fieldEl.addEventListener("pointerup", pointerEnd);
  fieldEl.addEventListener("pointercancel", pointerEnd);
  fieldEl.addEventListener("contextmenu", function (e) {
    if (active()) e.preventDefault();
  });

  startBtn.addEventListener("click", startRun);
  againBtn.addEventListener("click", restart);
  resumeBtn.addEventListener("click", resume);
  shareBtn.addEventListener("click", function () {
    CB.ui.copy(lastShare).then(function () {
      CB.ui.toast("Result copied. Paste it anywhere.", 1800);
    }, function () {
      CB.ui.toast("Couldn't copy. Try again.", 1800);
    });
  });
  overStatsBtn.addEventListener("click", function () { frame.openStats(null); });

  // Leaving the tab or window pauses the run.
  window.addEventListener("blur", pause);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) pause();
  });

  document.addEventListener("cb:settings", function () {
    var was = settings;
    settings = CB.settings.get();
    reduced = CB.settings.reducedMotion();
    SND.setVolume(settings.runnerVolume / 100);
    SND.setEnabled(settings.sound);
    if (state === "ready" && (was.runnerPractice !== settings.runnerPractice || was.runnerStart !== settings.runnerStart)) toReady();
    else render(0);
  });
  SND.setVolume(settings.runnerVolume / 100);
  SND.setEnabled(settings.sound);

  // ---------- Stats ----------

  function statBox(value, label) {
    return el("div", { className: "stat" }, [
      el("span", { className: "stat__value", text: String(value) }),
      el("span", { className: "stat__label", text: label })
    ]);
  }

  function buildStats(body) {
    var s = stats;
    body.appendChild(el("div", { className: "stat-row" }, [
      statBox(s.played ? H.pad(s.best) : "–", "Best"),
      statBox(s.played.toLocaleString("en-US"), "Runs"),
      statBox(s.played ? H.pad(Math.round(s.totalPoints / s.played)) : "–", "Average"),
      statBox(metres(s.totalDist), "Distance")
    ]));
    body.appendChild(el("h3", { className: "section-title", text: "Daily Run" }));
    var tb = todayBest();
    body.appendChild(el("div", { className: "stat-row" }, [
      statBox(tb === null ? "–" : H.pad(tb), "Best today"),
      statBox(H.streakNow(s, frame.today), "Day streak"),
      statBox(s.streak.longest, "Longest streak")
    ]));
    if (tb !== null) {
      var share = el("button", { type: "button", className: "btn btn--sm ht-stats__share", html: CB.ui.icon("share") });
      share.insertBefore(el("span", { text: "Copy today's best" }), share.firstChild);
      share.addEventListener("click", function () {
        CB.ui.copy(H.shareText(tb, frame.today, CB.registry.site.name)).then(function () {
          CB.ui.toast("Result copied. Paste it anywhere.", 1800);
        }, function () {
          CB.ui.toast("Couldn't copy. Try again.", 1800);
        });
      });
      body.appendChild(share);
    }
    body.appendChild(el("h3", { className: "section-title", text: "Last " + C.HISTORY + " runs" }));
    if (!s.history.length) {
      body.appendChild(el("p", { className: "empty-note", text: "Finish a run to start this list." }));
    } else {
      var list = el("ol", { className: "ht-history", "aria-label": "Most recent first" });
      s.history.forEach(function (h) {
        var top = h.points === s.best && s.best > 0;
        list.appendChild(el("li", { className: "ht-history__item" + (top ? " ht-history__item--best" : "") }, [
          el("span", { className: "ht-history__score", text: H.pad(h.points) }),
          typeof h.day === "number" ? el("span", { className: "ht-history__tag", text: "Daily" }) : null,
          top ? el("span", { className: "visually-hidden", text: " (your best)" }) : null
        ]));
      });
      body.appendChild(list);
    }
    body.appendChild(el("h3", { className: "section-title", text: "Coats" }));
    var have = H.unlocked(s.best);
    body.appendChild(el("ul", { className: "ht-unlocks" }, C.UNLOCKS.map(function (u) {
      var open = have.indexOf(u.id) >= 0;
      return el("li", { className: "ht-unlocks__item" + (open ? "" : " ht-unlocks__item--locked") }, [
        el("span", { className: "ht-coat__swatch ht-coat__swatch--" + u.id, "aria-hidden": "true" }),
        el("span", { text: u.name + (open ? "" : ": reach " + u.at.toLocaleString("en-US") + " points") })
      ]);
    })));
    body.appendChild(el("p", { className: "setting__hint", text: "Practice runs aren't counted. A coat changes only how the bear looks." }));
  }

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "The bear runs on its own and keeps speeding up. Get it past everything in its way for as long as you can. Your score is how far it gets." }));
    body.appendChild(el("ul", { className: "ht-help-list" }, [
      el("li", { text: "Space, Up, or W jumps. Hold it to jump higher; tap it for a short hop." }),
      el("li", { text: "Down or S ducks under birds and branches. In the air, it drops you faster." }),
      el("li", { text: "With a mouse, click to jump. On a touch screen, tap to jump and swipe down to duck." }),
      el("li", { text: "Logs, rocks, stumps, and low birds: jump. Birds at head height and branches: duck. High birds pass overhead." }),
      el("li", { text: "P pauses. Coming back starts a three-second count." })
    ]));
    body.appendChild(el("h3", { className: "section-title", text: "Endless and Daily Run" }));
    body.appendChild(el("p", { text: "Endless gives you a new course every run. The Daily Run is one course for everyone today: run it as often as you like, and your best counts." }));
    body.appendChild(el("h3", { className: "section-title", text: "Practice" }));
    body.appendChild(el("p", { text: "Turn on Practice runs in Settings to see the hitboxes, start farther along, and save nothing. H shows or hides the hitboxes any time." }));
  }

  // ---------- Start ----------

  toReady();
  fit();
  frame.firstVisit();
})();
