/*
 * Yearmark: five events from history each day; pick the year each one
 * happened. Type it or use the slider, then see both on a timeline strip.
 * Rules live in yearmark-core.js and the events in events.js; this file
 * handles the inputs, the reveal, the summary, and saving.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var Y = window.YearmarkCore;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "yearmark" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var pipsEl = $("[data-pips]");
  var totalEl = $("[data-total]");
  var playEl = $("[data-play]");
  var countEl = $("[data-count]");
  var eventEl = $("[data-event]");
  var form = $("[data-form]");
  var yearInput = $("[data-year]");
  var range = $("[data-range]");
  var ticksEl = $("[data-ticks]");
  var hintEl = $("[data-hint]");
  var revealEl = $("[data-reveal]");
  var pointsEl = $("[data-points]");
  var answerEl = $("[data-answer]");
  var yoursEl = $("[data-yours]");
  var stripTicks = $("[data-strip-ticks]");
  var markAnswer = $("[data-mark-answer]");
  var markAnswerYear = $("[data-mark-answer-year]");
  var markYou = $("[data-mark-you]");
  var stripGap = $("[data-strip-gap]");
  var explainEl = $("[data-explain]");
  var nextRow = $("[data-next-row]");
  var nextBtn = $("[data-next]");
  var summaryEl = $("[data-summary]");
  var scoreEl = $("[data-score]");
  var summaryTitle = $("[data-summary-title]");
  var reviewEl = $("[data-review]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");

  var bank = Y.load(window.CB_YEARMARK_EVENTS);

  // Every event starts the slider in the middle of the range.
  var START = 1500;
  var HINT = "Type a year from " + Y.FIRST + " to " + Y.LAST + ", or use the slider.";

  // ---------- State ----------

  var round = null;     // { ids, guesses }
  var deck = null;      // practice only
  var revealed = false; // showing the answer to the latest guess

  var frame = CB.game.setup({
    id: "yearmark",
    scored: true,
    helpBuild: buildHelp,
    distTitle: "Daily totals",
    distLabels: ["0–99", "100–199", "200–299", "300–399", "400–500"],
    tools: [
      { id: "new", label: "New round", icon: "refresh", onClick: newPractice, title: "Deal five new events" }
    ],
    onMode: function () { loadRound(); },
    onNewDay: function () { loadRound(); },
    onPractice: newPractice
  });

  if (bank.all.length < Y.ROUND * 2) {
    stage.innerHTML = "";
    stage.appendChild(el("div", { className: "stage-message" }, [
      el("h2", { text: "The events didn't load" }),
      el("p", { text: "Try reloading the page." })
    ]));
    return;
  }

  range.min = String(Y.FIRST);
  range.max = String(Y.LAST);

  [1000, 1200, 1400, 1600, 1800, 2000].forEach(function (year) {
    var tick = el("span", { className: "ym-tick", text: String(year) });
    tick.style.setProperty("--at", ((year - Y.FIRST) / (Y.LAST - Y.FIRST) * 100).toFixed(2) + "%");
    ticksEl.appendChild(tick);
  });

  function item(i) {
    return bank.byId[round.ids[i]];
  }

  function finished() {
    return Y.done(round);
  }

  function cardIndex() {
    return revealed ? round.guesses.length - 1 : round.guesses.length;
  }

  // ---------- Picking a year ----------

  var ERRORS = {
    empty: "Type a year first.",
    invalid: "Use digits only, like 1850.",
    range: "Pick a year from " + Y.FIRST + " to " + Y.LAST + "."
  };

  function setHint(message, isError) {
    hintEl.textContent = message;
    hintEl.classList.toggle("ym-hint--error", !!isError);
  }

  function paintRange() {
    range.style.setProperty("--pos", ((Number(range.value) - Y.FIRST) / (Y.LAST - Y.FIRST) * 100).toFixed(2) + "%");
  }

  // Puts a year in both the field and the slider.
  function setYear(year) {
    var y = Y.clampYear(year);
    range.value = String(y);
    yearInput.value = String(y);
    paintRange();
    setHint(HINT, false);
  }

  function currentYear() {
    var r = Y.parseYear(yearInput.value);
    return r.error ? Number(range.value) : r.value;
  }

  yearInput.addEventListener("focus", function () { yearInput.select(); });

  // A valid year moves the slider as you type. Errors wait until four
  // digits are in, so "18" on the way to "1850" isn't flagged.
  yearInput.addEventListener("input", function () {
    var r = Y.parseYear(yearInput.value);
    if (!r.error) {
      range.value = String(r.value);
      paintRange();
      setHint(HINT, false);
    } else if (r.error === "invalid" || yearInput.value.trim().length >= 4) {
      setHint(ERRORS[r.error], true);
    } else {
      setHint(HINT, false);
    }
  });

  range.addEventListener("input", function () { setYear(Number(range.value)); });

  // Arrows move a year, Shift+arrows ten, Page Up and Page Down fifty, and
  // Enter locks the guess in.
  range.addEventListener("keydown", function (event) {
    var step = 0;
    var k = event.key;
    if (k === "Enter") {
      event.preventDefault();
      submit();
      return;
    }
    if (k === "ArrowUp" || k === "ArrowRight") step = event.shiftKey ? 10 : 1;
    else if (k === "ArrowDown" || k === "ArrowLeft") step = event.shiftKey ? -10 : -1;
    else if (k === "PageUp") step = 50;
    else if (k === "PageDown") step = -50;
    if (!step) return;
    event.preventDefault();
    setYear(Number(range.value) + step);
  });

  // Up and down arrows in the field step the year too.
  yearInput.addEventListener("keydown", function (event) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    setYear(currentYear() + (event.key === "ArrowUp" ? 1 : -1) * (event.shiftKey ? 10 : 1));
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-nudge]"), function (btn) {
    btn.addEventListener("click", function () {
      setYear(currentYear() + Number(btn.getAttribute("data-nudge")));
      CB.sound.play("tap");
    });
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    submit();
  });

  function submit() {
    if (revealed || finished()) return;
    var r = Y.parseYear(yearInput.value);
    if (r.error) {
      setHint(ERRORS[r.error], true);
      CB.fx.shake(form);
      yearInput.focus();
      return;
    }
    guess(r.value);
  }

  function guess(year) {
    var e = item(round.guesses.length);
    round.guesses.push(year);
    revealed = true;
    saveRound();
    var p = Y.points(year, e.year);
    CB.sound.play(p >= 80 ? "good" : p >= 40 ? "select" : "bad");
    frame.markPlaying(round.guesses.length + " of " + Y.ROUND + " answered");
    render();
    CB.ui.announce(p + " points. It happened in " + e.year + ". You said " + year + ", " + Y.howFar(year, e.year).toLowerCase() + ". " + e.explain);
    CB.fx.pop(pointsEl, 1.1);
    nextBtn.focus({ preventScroll: true });
  }

  function next() {
    if (!revealed) return;
    revealed = false;
    if (finished()) {
      render();
      finish(false);
      summaryTitle.focus({ preventScroll: true });
      return;
    }
    setYear(START);
    render();
    yearInput.focus({ preventScroll: true });
  }

  nextBtn.addEventListener("click", next);

  document.addEventListener("keydown", function (event) {
    if (!revealed || CB.ui.shouldIgnoreKey(event) || CB.ui.onControl(event)) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      next();
    }
  });

  // ---------- Results ----------

  function finish(silent) {
    var sum = Y.total(round, bank);
    var share = [
      frame.shareTitle(),
      Y.shareRow(round, bank) + " " + sum + "/" + Y.MAX_ROUND,
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    frame.finish({
      won: true,
      score: sum,
      bucket: Y.bucket(sum),
      title: Y.verdictTitle(sum),
      text: "You scored " + sum + " out of " + Y.MAX_ROUND + ".",
      share: share,
      detail: "Scored " + sum + "/" + Y.MAX_ROUND,
      silent: silent,
      delay: 700
    });
  }

  // ---------- Saving and loading ----------

  function saveRound() {
    var data = { ids: round.ids, guesses: round.guesses };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("yearmark:daily", data);
    } else {
      CB.store.set("yearmark:practice", { deck: deck, round: data });
    }
  }

  function dealPractice() {
    var dealt = Y.dealPractice(deck, bank, Math.random);
    deck = dealt.deck;
    round = { ids: dealt.ids, guesses: [] };
  }

  function loadRound() {
    revealed = false;
    setYear(START);
    if (frame.mode === "daily") {
      deck = null;
      var ids = Y.dailyIds(bank, frame.today);
      var saved = CB.store.get("yearmark:daily", null);
      var clean = saved && typeof saved === "object" && saved.day === frame.today ? Y.cleanRound(saved, bank) : null;
      round = clean && Y.sameIds(clean.ids, ids) ? clean : { ids: ids, guesses: [] };
      frame.setLabel(frame.dailyLabel());
    } else {
      var raw = CB.store.get("yearmark:practice", null);
      raw = raw && typeof raw === "object" ? raw : {};
      deck = Y.cleanDeck(raw.deck, bank, Math.random);
      round = Y.cleanRound(raw.round, bank);
      if (!round) dealPractice();
      frame.setLabel("Practice round");
    }
    frame.clearFinished();
    saveRound();
    render();
    if (finished()) finish(true);
  }

  function newPractice() {
    if (frame.mode !== "practice") {
      var raw = CB.store.get("yearmark:practice", null);
      var old = raw && typeof raw === "object" ? Y.cleanRound(raw.round, bank) : null;
      if (old && Y.done(old)) {
        deck = Y.cleanDeck(raw.deck, bank, Math.random);
        dealPractice();
        CB.store.set("yearmark:practice", { deck: deck, round: round });
      }
      frame.setMode("practice");
    } else {
      revealed = false;
      setYear(START);
      dealPractice();
      frame.clearFinished();
      saveRound();
      render();
    }
    if (!finished()) yearInput.focus({ preventScroll: true });
  }

  // ---------- Drawing ----------

  function renderTop() {
    pipsEl.innerHTML = "";
    var now = finished() && !revealed ? -1 : cardIndex();
    round.ids.forEach(function (id, i) {
      var e = bank.byId[id];
      var answered = i < round.guesses.length;
      var p = answered ? Y.points(round.guesses[i], e.year) : 0;
      var li = el("li", {
        className: "ym-pip" + (answered ? " ym-pip--done" : "") + (i === now ? " ym-pip--current" : ""),
        "aria-label": "Event " + (i + 1) + ": " + (answered ? p + " points" : i === now ? "now" : "to come"),
        "aria-current": i === now ? "step" : null
      });
      if (answered) li.style.setProperty("--fill", p + "%");
      li.appendChild(el("span", { className: "ym-pip__num", text: answered ? String(p) : String(i + 1), "aria-hidden": "true" }));
      pipsEl.appendChild(li);
    });
    var sum = Y.total(round, bank);
    totalEl.innerHTML = "";
    totalEl.appendChild(el("strong", { text: String(sum) }));
    totalEl.appendChild(el("span", { text: " / " + Y.MAX_ROUND }));
    totalEl.setAttribute("aria-label", "Total " + sum + " of " + Y.MAX_ROUND);
  }

  // The timeline strip, zoomed so the guess and the answer both fit.
  function drawStrip(g, answer) {
    var win = Y.timeline(g, answer);
    var you = Y.spot(g, win);
    var real = Y.spot(answer, win);
    function pct(f) { return (f * 100).toFixed(2) + "%"; }
    // Labels closer than about 44 pixels to "You" would sit under it.
    var width = markYou.parentNode.getBoundingClientRect().width;
    var near = width > 0 ? 44 / width : 0.12;
    stripTicks.innerHTML = "";
    win.ticks.forEach(function (t) {
      var at = Y.spot(t, win);
      // A year label right under "You" would be covered by it.
      var tick = el("span", { className: "ym-strip__tick" + (Math.abs(at - you) < near ? " ym-strip__tick--under" : ""), text: String(t) });
      tick.style.setProperty("--at", pct(at));
      stripTicks.appendChild(tick);
    });
    markAnswer.style.setProperty("--at", pct(real));
    markYou.style.setProperty("--at", pct(you));
    stripGap.style.setProperty("--from", pct(Math.min(you, real)));
    stripGap.style.setProperty("--span", pct(Math.abs(you - real)));
    markAnswerYear.textContent = String(answer);
  }

  function renderCard() {
    var i = cardIndex();
    var e = item(i);
    countEl.textContent = "Event " + (i + 1) + " of " + Y.ROUND;
    eventEl.textContent = e.text;
    form.hidden = revealed;
    revealEl.hidden = !revealed;
    nextRow.hidden = !revealed;
    if (!revealed) return;
    var g = round.guesses[i];
    var p = Y.points(g, e.year);
    pointsEl.innerHTML = "";
    pointsEl.appendChild(el("strong", { text: "+" + p }));
    pointsEl.appendChild(el("span", { text: p === 1 ? "point" : "points" }));
    answerEl.innerHTML = "";
    answerEl.appendChild(el("span", { className: "ym-answer__label", text: "It happened in " }));
    answerEl.appendChild(el("strong", { text: String(e.year) }));
    yoursEl.textContent = "You said " + g + ": " + Y.howFar(g, e.year).toLowerCase() + ".";
    drawStrip(g, e.year);
    explainEl.textContent = e.explain;
    nextBtn.textContent = finished() ? "See results" : "Next event";
  }

  function renderSummary() {
    var sum = Y.total(round, bank);
    scoreEl.innerHTML = "";
    scoreEl.appendChild(el("strong", { text: String(sum) }));
    scoreEl.appendChild(el("span", { text: "/" + Y.MAX_ROUND }));
    scoreEl.setAttribute("aria-label", sum + " out of " + Y.MAX_ROUND);
    summaryTitle.textContent = Y.verdictTitle(sum);
    reviewEl.innerHTML = "";
    round.ids.forEach(function (id, i) {
      var e = bank.byId[id];
      var g = round.guesses[i];
      var p = Y.points(g, e.year);
      reviewEl.appendChild(el("li", { className: "ym-review__item" }, [
        el("span", { className: "ym-review__points", text: String(p), "aria-label": p + " points" }),
        el("div", { className: "ym-review__body" }, [
          el("p", { className: "ym-review__q", text: e.text }),
          el("p", { className: "ym-review__a" }, [
            el("strong", { text: String(e.year) }),
            el("span", { text: ". You said " + g + "." })
          ])
        ])
      ]));
    });
    againBtn.textContent = frame.mode === "practice" ? "Next five events" : "Play a practice round";
  }

  function render() {
    var over = finished() && !revealed;
    renderTop();
    playEl.hidden = over;
    summaryEl.hidden = !over;
    if (over) renderSummary();
    else renderCard();
    frame.setProgress(round.guesses.length, Y.ROUND);
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  againBtn.addEventListener("click", newPractice);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  CB.ui.setFocusFallback(yearInput);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Five moments from history. Read each one and name the year it happened." }));
    var list = el("ul", { className: "ym-help-list" });
    [
      "Type a year, or drag the slider. The + and − buttons and arrow keys move one year.",
      "The exact year scores 100. Ten years off still scores 76; 60 or more scores nothing.",
      "Each answer shows both years on a timeline.",
      "Your total is out of 500."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "There are five new events every day." }));
  }

  // ---------- Start ----------

  loadRound();
  if (!frame.firstVisit() && finished()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen() && !finished()) yearInput.focus({ preventScroll: true });
})();
