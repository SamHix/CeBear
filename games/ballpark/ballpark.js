/*
 * Ballpark: five questions with number answers; estimate each one and
 * score by how close you get on a log scale. Rules live in
 * ballpark-core.js and the questions in questions.js; this file handles
 * the form, the reveal ruler, the summary, and saving.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var B = window.BallparkCore;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "ballpark" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var pipsEl = $("[data-pips]");
  var totalEl = $("[data-total]");
  var playEl = $("[data-play]");
  var countEl = $("[data-count]");
  var questionEl = $("[data-question]");
  var form = $("[data-form]");
  var input = $("[data-input]");
  var unitEl = $("[data-unit]");
  var submitBtn = $("[data-submit]");
  var readsEl = $("[data-reads]");
  var revealEl = $("[data-reveal]");
  var pointsEl = $("[data-points]");
  var answerEl = $("[data-answer]");
  var yoursEl = $("[data-yours]");
  var markAnswer = $("[data-mark-answer]");
  var markYou = $("[data-mark-you]");
  var explainEl = $("[data-explain]");
  var nextRow = $("[data-next-row]");
  var nextBtn = $("[data-next]");
  var summaryEl = $("[data-summary]");
  var scoreEl = $("[data-score]");
  var summaryTitle = $("[data-summary-title]");
  var reviewEl = $("[data-review]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");

  var bank = B.load(window.CB_BALLPARK_QUESTIONS);

  // ---------- State ----------

  var round = null;     // { ids, guesses }
  var deck = null;      // practice only
  var revealed = false; // showing the answer to the latest guess

  var frame = CB.game.setup({
    id: "ballpark",
    scored: true,
    helpBuild: buildHelp,
    distTitle: "Daily totals",
    distLabels: ["0–99", "100–199", "200–299", "300–399", "400–500"],
    tools: [
      { id: "new", label: "New round", icon: "refresh", onClick: newPractice, title: "Deal five new questions" }
    ],
    onMode: function () { loadRound(); },
    onNewDay: function () { loadRound(); },
    onPractice: newPractice
  });

  if (bank.all.length < B.ROUND * 2) {
    stage.innerHTML = "";
    stage.appendChild(el("div", { className: "stage-message" }, [
      el("h2", { text: "The questions didn't load" }),
      el("p", { text: "Try reloading the page." })
    ]));
    return;
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-at]"), function (node) {
    node.style.setProperty("--at", node.getAttribute("data-at") + "%");
  });

  function question(i) {
    return bank.byId[round.ids[i]];
  }

  function finished() {
    return B.done(round);
  }

  function cardIndex() {
    return revealed ? round.guesses.length - 1 : round.guesses.length;
  }

  function withUnit(n, q) {
    return B.formatNumber(n) + (q.unit ? " " + q.unit : "");
  }

  // ---------- Guessing ----------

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
    return r;
  }

  input.addEventListener("input", readInput);

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (revealed || finished()) return;
    var r = readInput();
    if (r.error) {
      if (r.error === "empty") readsEl.textContent = "Type your estimate first";
      readsEl.classList.add("bp-reads--error");
      CB.fx.shake(form);
      input.focus();
      return;
    }
    guess(r.value);
  });

  function guess(value) {
    var q = question(round.guesses.length);
    round.guesses.push(value);
    revealed = true;
    saveRound();
    var p = B.points(value, q.answer);
    CB.sound.play(p >= 80 ? "good" : p >= 40 ? "select" : "bad");
    frame.markPlaying(round.guesses.length + " of " + B.ROUND + " answered");
    render();
    CB.ui.announce(p + " points. The answer is " + withUnit(q.answer, q) + ". You said " + B.formatNumber(value) + ", " + B.howFar(value, q.answer).toLowerCase() + ". " + q.explain);
    CB.fx.pop(pointsEl, 1.1);
    nextBtn.focus({ preventScroll: true });
  }

  function next() {
    if (!revealed) return;
    revealed = false;
    input.value = "";
    readInput();
    if (finished()) {
      render();
      finish(false);
      summaryTitle.focus({ preventScroll: true });
      return;
    }
    render();
    input.focus({ preventScroll: true });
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
    var sum = B.total(round, bank);
    var share = [
      frame.shareTitle(),
      B.shareRow(round, bank) + " " + sum + "/" + B.MAX_ROUND,
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    frame.finish({
      won: true,
      score: sum,
      bucket: B.bucket(sum),
      title: B.verdictTitle(sum),
      text: "You scored " + sum + " out of " + B.MAX_ROUND + ".",
      share: share,
      detail: "Scored " + sum + "/" + B.MAX_ROUND,
      silent: silent,
      delay: 700
    });
  }

  // ---------- Saving and loading ----------

  function saveRound() {
    var data = { ids: round.ids, guesses: round.guesses };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("ballpark:daily", data);
    } else {
      CB.store.set("ballpark:practice", { deck: deck, round: data });
    }
  }

  function dealPractice() {
    var dealt = B.dealPractice(deck, bank, Math.random);
    deck = dealt.deck;
    round = { ids: dealt.ids, guesses: [] };
  }

  function loadRound() {
    revealed = false;
    input.value = "";
    readInput();
    if (frame.mode === "daily") {
      deck = null;
      var ids = B.dailyIds(bank, frame.today);
      var saved = CB.store.get("ballpark:daily", null);
      var clean = saved && typeof saved === "object" && saved.day === frame.today ? B.cleanRound(saved, bank) : null;
      round = clean && B.sameIds(clean.ids, ids) ? clean : { ids: ids, guesses: [] };
      frame.setLabel(frame.dailyLabel());
    } else {
      var raw = CB.store.get("ballpark:practice", null);
      raw = raw && typeof raw === "object" ? raw : {};
      deck = B.cleanDeck(raw.deck, bank, Math.random);
      round = B.cleanRound(raw.round, bank);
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
      var raw = CB.store.get("ballpark:practice", null);
      var old = raw && typeof raw === "object" ? B.cleanRound(raw.round, bank) : null;
      if (old && B.done(old)) {
        deck = B.cleanDeck(raw.deck, bank, Math.random);
        dealPractice();
        CB.store.set("ballpark:practice", { deck: deck, round: round });
      }
      frame.setMode("practice");
    } else {
      revealed = false;
      input.value = "";
      readInput();
      dealPractice();
      frame.clearFinished();
      saveRound();
      render();
    }
    if (!finished()) input.focus({ preventScroll: true });
  }

  // ---------- Drawing ----------

  function renderTop() {
    pipsEl.innerHTML = "";
    var current = finished() && !revealed ? -1 : cardIndex();
    round.ids.forEach(function (id, i) {
      var q = bank.byId[id];
      var answered = i < round.guesses.length;
      var p = answered ? B.points(round.guesses[i], q.answer) : 0;
      var li = el("li", {
        className: "bp-pip" + (answered ? " bp-pip--done" : "") + (i === current ? " bp-pip--current" : ""),
        "aria-label": "Question " + (i + 1) + ": " + (answered ? p + " points" : i === current ? "now" : "to come"),
        "aria-current": i === current ? "step" : null
      });
      if (answered) li.style.setProperty("--fill", p + "%");
      li.appendChild(el("span", { className: "bp-pip__num", text: answered ? String(p) : String(i + 1), "aria-hidden": "true" }));
      pipsEl.appendChild(li);
    });
    var sum = B.total(round, bank);
    totalEl.innerHTML = "";
    totalEl.appendChild(el("strong", { text: String(sum) }));
    totalEl.appendChild(el("span", { text: " / " + B.MAX_ROUND }));
    totalEl.setAttribute("aria-label", "Total " + sum + " of " + B.MAX_ROUND);
  }

  function placeMark(node, value, answer) {
    var spot = B.rulerSpot(value, answer);
    node.style.setProperty("--at", (spot.at * 100).toFixed(2) + "%");
    node.classList.toggle("bp-ruler__mark--low", spot.clipped && spot.at === 0);
    node.classList.toggle("bp-ruler__mark--high", spot.clipped && spot.at === 1);
  }

  function renderCard() {
    var i = cardIndex();
    var q = question(i);
    countEl.textContent = "Question " + (i + 1) + " of " + B.ROUND;
    questionEl.textContent = q.question;
    unitEl.textContent = q.unit;
    unitEl.hidden = !q.unit;
    input.setAttribute("aria-label", "Your estimate" + (q.unit ? ", in " + q.unit : ""));
    form.hidden = revealed;
    readsEl.hidden = revealed;
    revealEl.hidden = !revealed;
    nextRow.hidden = !revealed;
    if (revealed) {
      var g = round.guesses[i];
      var p = B.points(g, q.answer);
      pointsEl.innerHTML = "";
      pointsEl.appendChild(el("strong", { text: "+" + p }));
      pointsEl.appendChild(el("span", { text: p === 1 ? "point" : "points" }));
      answerEl.innerHTML = "";
      answerEl.appendChild(el("span", { className: "bp-answer__label", text: "Answer " }));
      answerEl.appendChild(el("strong", { text: withUnit(q.answer, q) }));
      yoursEl.textContent = "You said " + B.formatNumber(g) + ": " + B.howFar(g, q.answer).toLowerCase() + ".";
      placeMark(markAnswer, q.answer, q.answer);
      placeMark(markYou, g, q.answer);
      explainEl.textContent = q.explain;
      nextBtn.textContent = finished() ? "See results" : "Next question";
    }
  }

  function renderSummary() {
    var sum = B.total(round, bank);
    scoreEl.innerHTML = "";
    scoreEl.appendChild(el("strong", { text: String(sum) }));
    scoreEl.appendChild(el("span", { text: "/" + B.MAX_ROUND }));
    scoreEl.setAttribute("aria-label", sum + " out of " + B.MAX_ROUND);
    summaryTitle.textContent = B.verdictTitle(sum);
    reviewEl.innerHTML = "";
    round.ids.forEach(function (id, i) {
      var q = bank.byId[id];
      var g = round.guesses[i];
      var p = B.points(g, q.answer);
      reviewEl.appendChild(el("li", { className: "bp-review__item" }, [
        el("span", { className: "bp-review__points", text: String(p), "aria-label": p + " points" }),
        el("div", { className: "bp-review__body" }, [
          el("p", { className: "bp-review__q", text: q.question }),
          el("p", { className: "bp-review__a" }, [
            el("strong", { text: withUnit(q.answer, q) }),
            el("span", { text: ". You said " + B.formatNumber(g) + "." })
          ])
        ])
      ]));
    });
    againBtn.textContent = frame.mode === "practice" ? "Next five questions" : "Play a practice round";
  }

  function render() {
    var over = finished() && !revealed;
    renderTop();
    playEl.hidden = over;
    summaryEl.hidden = !over;
    if (over) renderSummary();
    else renderCard();
    frame.setProgress(round.guesses.length, B.ROUND);
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
    stage.classList.toggle("bp-stage--done", over);
  }

  againBtn.addEventListener("click", newPractice);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  CB.ui.setFocusFallback(input);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Five questions with number answers. Nobody knows them offhand, so make your best estimate." }));
    var list = el("ul", { className: "bp-help-list" });
    [
      "Type a number. You can write 1.5k, 2 million, or 3 billion.",
      "Each answer scores up to 100. What counts is how many times too high or low you are.",
      "Twice the answer, or half of it, still scores about 60.",
      "Your total is out of 500."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "There are five new questions every day." }));
  }

  // ---------- Start ----------

  loadRound();
  if (!frame.firstVisit() && finished()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen() && !finished()) input.focus({ preventScroll: true });
})();
