/*
 * Sizewise: five things to size up each day, from viruses to the Sun.
 * Slide to a guess on a log scale, then see it next to the real size.
 * Rules live in sizewise-core.js and the items in items.js; this file
 * handles the slider, the comparison, the summary, and saving.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var S = window.SizewiseCore;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "sizewise" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var pipsEl = $("[data-pips]");
  var totalEl = $("[data-total]");
  var playEl = $("[data-play]");
  var countEl = $("[data-count]");
  var questionEl = $("[data-question]");
  var form = $("[data-form]");
  var range = $("[data-range]");
  var ticksEl = $("[data-ticks]");
  var valueEl = $("[data-value]");
  var valueUsEl = $("[data-value-us]");
  var likeEl = $("[data-like]");
  var revealEl = $("[data-reveal]");
  var pointsEl = $("[data-points]");
  var answerEl = $("[data-answer]");
  var yoursEl = $("[data-yours]");
  var barYou = $("[data-bar-you]");
  var barAnswer = $("[data-bar-answer]");
  var barYouValue = $("[data-bar-you-value]");
  var barAnswerName = $("[data-bar-answer-name]");
  var barAnswerValue = $("[data-bar-answer-value]");
  var explainEl = $("[data-explain]");
  var nextRow = $("[data-next-row]");
  var nextBtn = $("[data-next]");
  var summaryEl = $("[data-summary]");
  var scoreEl = $("[data-score]");
  var summaryTitle = $("[data-summary-title]");
  var reviewEl = $("[data-review]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");

  var bank = S.load(window.CB_SIZEWISE);

  // Every question starts the slider at one meter.
  var START = S.metersToStep(1);

  // ---------- State ----------

  var round = null;     // { ids, guesses }
  var deck = null;      // practice only
  var revealed = false; // showing the answer to the latest guess

  var frame = CB.game.setup({
    id: "sizewise",
    scored: true,
    helpBuild: buildHelp,
    distTitle: "Daily totals",
    distLabels: ["0–199", "200–399", "400–599", "600–799", "800–1,000"],
    tools: [
      { id: "new", label: "New round", icon: "refresh", onClick: newPractice, title: "Deal five new things to size up" }
    ],
    onMode: function () { loadRound(); },
    onNewDay: function () { loadRound(); },
    onPractice: newPractice
  });

  if (bank.all.length < S.ROUND * 2 || !bank.references.length) {
    stage.innerHTML = "";
    stage.appendChild(el("div", { className: "stage-message" }, [
      el("h2", { text: "The items didn't load" }),
      el("p", { text: "Try reloading the page." })
    ]));
    return;
  }

  range.max = String(S.STEPS);

  // Scale marks under the slider.
  [[1e-6, "1 µm"], [1e-3, "1 mm"], [1, "1 m"], [1e3, "1 km"], [1e6, "1,000 km"], [1e9, "10⁶ km"]].forEach(function (t) {
    var tick = el("span", { className: "sw-tick", text: t[1] });
    tick.style.setProperty("--at", (S.tickSpot(t[0]) * 100).toFixed(2) + "%");
    ticksEl.appendChild(tick);
  });

  function item(i) {
    return bank.byId[round.ids[i]];
  }

  function finished() {
    return S.done(round);
  }

  function cardIndex() {
    return revealed ? round.guesses.length - 1 : round.guesses.length;
  }

  function withUs(m, digits) {
    var us = S.formatImperial(m);
    return S.formatLength(m, digits) + (us ? " (" + us + ")" : "");
  }

  // ---------- The slider ----------

  function current() {
    return S.stepToMeters(Number(range.value));
  }

  function showGuess() {
    var m = current();
    var q = item(cardIndex());
    var us = S.formatImperial(m);
    var like = S.compareTo(m, bank, q.meters);
    valueEl.textContent = S.formatLength(m);
    valueUsEl.textContent = us ? "(" + us + ")" : "";
    likeEl.textContent = like;
    range.setAttribute("aria-valuetext", S.spokenLength(m) + (us ? ", " + us.replace(/ in$/, " inches").replace(/ ft$/, " feet").replace(/ mi$/, " miles") : "") + ". " + like + ".");
    range.style.setProperty("--pos", (Number(range.value) / S.STEPS * 100).toFixed(2) + "%");
  }

  function setStep(step) {
    range.value = String(Math.max(0, Math.min(S.STEPS, Math.round(step))));
    showGuess();
  }

  range.addEventListener("input", showGuess);

  // Arrows fine-tune, Shift+arrows take bigger steps, Page Up and Page
  // Down jump by ten times, and Enter locks the guess in.
  range.addEventListener("keydown", function (event) {
    var step = 0;
    var k = event.key;
    if (k === "Enter") {
      event.preventDefault();
      submit();
      return;
    }
    if (k === "ArrowUp" || k === "ArrowRight") step = event.shiftKey ? 10 : 2;
    else if (k === "ArrowDown" || k === "ArrowLeft") step = event.shiftKey ? -10 : -2;
    else if (k === "PageUp") step = S.STEPS_PER_TEN;
    else if (k === "PageDown") step = -S.STEPS_PER_TEN;
    if (!step) return;
    event.preventDefault();
    setStep(Number(range.value) + step);
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-nudge]"), function (btn) {
    btn.addEventListener("click", function () {
      setStep(Number(range.value) + Number(btn.getAttribute("data-nudge")));
      CB.sound.play("tap");
    });
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    submit();
  });

  function submit() {
    if (revealed || finished()) return;
    guess(current());
  }

  function guess(m) {
    var q = item(round.guesses.length);
    round.guesses.push(m);
    revealed = true;
    saveRound();
    var p = S.points(m, q.meters);
    CB.sound.play(p >= 160 ? "good" : p >= 80 ? "select" : "bad");
    frame.markPlaying(round.guesses.length + " of " + S.ROUND + " answered");
    render();
    CB.ui.announce(p + " points. The answer is " + S.spokenLength(q.meters, 4) + ". You said " + S.spokenLength(m) + ", " + S.howFar(m, q.meters).toLowerCase() + ". " + q.explain);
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
    range.value = String(START);
    render();
    range.focus({ preventScroll: true });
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
    var sum = S.total(round, bank);
    var share = [
      frame.shareTitle(),
      S.shareRow(round, bank) + " " + sum + "/" + S.MAX_ROUND,
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    frame.finish({
      won: true,
      score: sum,
      bucket: S.bucket(sum),
      title: S.verdictTitle(sum),
      text: "You scored " + sum + " out of " + S.MAX_ROUND.toLocaleString("en-US") + ".",
      share: share,
      detail: "Scored " + sum + "/" + S.MAX_ROUND,
      silent: silent,
      delay: 700
    });
  }

  // ---------- Saving and loading ----------

  function saveRound() {
    var data = { ids: round.ids, guesses: round.guesses };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("sizewise:daily", data);
    } else {
      CB.store.set("sizewise:practice", { deck: deck, round: data });
    }
  }

  function dealPractice() {
    var dealt = S.dealPractice(deck, bank, Math.random);
    deck = dealt.deck;
    round = { ids: dealt.ids, guesses: [] };
  }

  function loadRound() {
    revealed = false;
    range.value = String(START);
    if (frame.mode === "daily") {
      deck = null;
      var ids = S.dailyIds(bank, frame.today);
      var saved = CB.store.get("sizewise:daily", null);
      var clean = saved && typeof saved === "object" && saved.day === frame.today ? S.cleanRound(saved, bank) : null;
      round = clean && S.sameIds(clean.ids, ids) ? clean : { ids: ids, guesses: [] };
      frame.setLabel(frame.dailyLabel());
    } else {
      var raw = CB.store.get("sizewise:practice", null);
      raw = raw && typeof raw === "object" ? raw : {};
      deck = S.cleanDeck(raw.deck, bank, Math.random);
      round = S.cleanRound(raw.round, bank);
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
      var raw = CB.store.get("sizewise:practice", null);
      var old = raw && typeof raw === "object" ? S.cleanRound(raw.round, bank) : null;
      if (old && S.done(old)) {
        deck = S.cleanDeck(raw.deck, bank, Math.random);
        dealPractice();
        CB.store.set("sizewise:practice", { deck: deck, round: round });
      }
      frame.setMode("practice");
    } else {
      revealed = false;
      range.value = String(START);
      dealPractice();
      frame.clearFinished();
      saveRound();
      render();
    }
    if (!finished()) range.focus({ preventScroll: true });
  }

  // ---------- Drawing ----------

  function renderTop() {
    pipsEl.innerHTML = "";
    var now = finished() && !revealed ? -1 : cardIndex();
    round.ids.forEach(function (id, i) {
      var q = bank.byId[id];
      var answered = i < round.guesses.length;
      var p = answered ? S.points(round.guesses[i], q.meters) : 0;
      var li = el("li", {
        className: "sw-pip" + (answered ? " sw-pip--done" : "") + (i === now ? " sw-pip--current" : ""),
        "aria-label": "Item " + (i + 1) + ": " + (answered ? p + " points" : i === now ? "now" : "to come"),
        "aria-current": i === now ? "step" : null
      });
      if (answered) li.style.setProperty("--fill", (p / S.PER * 100).toFixed(1) + "%");
      li.appendChild(el("span", { className: "sw-pip__num", text: answered ? String(p) : String(i + 1), "aria-hidden": "true" }));
      pipsEl.appendChild(li);
    });
    var sum = S.total(round, bank);
    totalEl.innerHTML = "";
    totalEl.appendChild(el("strong", { text: String(sum) }));
    totalEl.appendChild(el("span", { text: " / " + S.MAX_ROUND.toLocaleString("en-US") }));
    totalEl.setAttribute("aria-label", "Total " + sum + " of " + S.MAX_ROUND);
  }

  // Bars drawn to the same scale. Anything under 2 percent of the bigger
  // one shows as a speck with a note.
  function drawBar(node, m, biggest) {
    var f = m / biggest;
    node.style.setProperty("--h", (Math.max(f, 0.02) * 100).toFixed(2) + "%");
    node.classList.toggle("sw-bar--speck", f < 0.02);
  }

  function renderCard() {
    var i = cardIndex();
    var q = item(i);
    countEl.textContent = "Item " + (i + 1) + " of " + S.ROUND;
    questionEl.textContent = q.question;
    form.hidden = revealed;
    revealEl.hidden = !revealed;
    nextRow.hidden = !revealed;
    if (!revealed) {
      showGuess();
      return;
    }
    var g = round.guesses[i];
    var p = S.points(g, q.meters);
    pointsEl.innerHTML = "";
    pointsEl.appendChild(el("strong", { text: "+" + p }));
    pointsEl.appendChild(el("span", { text: p === 1 ? "point" : "points" }));
    answerEl.innerHTML = "";
    answerEl.appendChild(el("span", { className: "sw-answer__label", text: "Answer " }));
    answerEl.appendChild(el("strong", { text: withUs(q.meters, 4) }));
    yoursEl.textContent = "You said " + S.formatLength(g) + ": " + S.howFar(g, q.meters).toLowerCase() + ".";
    var biggest = Math.max(g, q.meters);
    drawBar(barYou, g, biggest);
    drawBar(barAnswer, q.meters, biggest);
    barYouValue.textContent = S.formatLength(g);
    barAnswerName.textContent = q.label;
    barAnswerValue.textContent = S.formatLength(q.meters, 4);
    explainEl.textContent = q.explain;
    nextBtn.textContent = finished() ? "See results" : "Next item";
  }

  function renderSummary() {
    var sum = S.total(round, bank);
    scoreEl.innerHTML = "";
    scoreEl.appendChild(el("strong", { text: String(sum) }));
    scoreEl.appendChild(el("span", { text: "/" + S.MAX_ROUND.toLocaleString("en-US") }));
    scoreEl.setAttribute("aria-label", sum + " out of " + S.MAX_ROUND);
    summaryTitle.textContent = S.verdictTitle(sum);
    reviewEl.innerHTML = "";
    round.ids.forEach(function (id, i) {
      var q = bank.byId[id];
      var g = round.guesses[i];
      var p = S.points(g, q.meters);
      reviewEl.appendChild(el("li", { className: "sw-review__item" }, [
        el("span", { className: "sw-review__points", text: String(p), "aria-label": p + " points" }),
        el("div", { className: "sw-review__body" }, [
          el("p", { className: "sw-review__q", text: q.question }),
          el("p", { className: "sw-review__a" }, [
            el("strong", { text: withUs(q.meters, 4) }),
            el("span", { text: ". You said " + S.formatLength(g) + "." })
          ])
        ])
      ]));
    });
    againBtn.textContent = frame.mode === "practice" ? "Next five items" : "Play a practice round";
  }

  function render() {
    var over = finished() && !revealed;
    renderTop();
    playEl.hidden = over;
    summaryEl.hidden = !over;
    if (over) renderSummary();
    else renderCard();
    frame.setProgress(round.guesses.length, S.ROUND);
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  againBtn.addEventListener("click", newPractice);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  CB.ui.setFocusFallback(range);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Five things to size up, from germs to planets. Slide to your guess, then see it next to the real size." }));
    var list = el("ul", { className: "sw-help-list" });
    [
      "The scale stretches: each mark is 1,000 times the one before.",
      "Arrow keys and the + and − buttons fine-tune. Page Up, Page Down, ×10, and ÷10 jump.",
      "Each item scores up to 200. Twice or half the real size still scores about 130.",
      "Your total is out of 1,000."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "There are five new items every day." }));
  }

  // ---------- Start ----------

  loadRound();
  if (!frame.firstVisit() && finished()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen() && !finished()) range.focus({ preventScroll: true });
})();
