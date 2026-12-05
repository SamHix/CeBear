/*
 * Hearsay: five claims, true or false, with the real story after each.
 * Rules live in hearsay-core.js and the claims in claims.js; this file
 * handles the card, the answer buttons, the summary, and saving.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var H = window.HearsayCore;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "hearsay" });

  var stage = document.querySelector("[data-stage]");
  var pipsEl = document.querySelector("[data-pips]");
  var playEl = document.querySelector("[data-play]");
  var topicEl = document.querySelector("[data-topic]");
  var claimEl = document.querySelector("[data-claim]");
  var verdictEl = document.querySelector("[data-verdict]");
  var stampEl = document.querySelector("[data-stamp]");
  var resultEl = document.querySelector("[data-result]");
  var explainEl = document.querySelector("[data-explain]");
  var answerRow = document.querySelector("[data-answer-row]");
  var nextRow = document.querySelector("[data-next-row]");
  var nextBtn = document.querySelector("[data-next]");
  var trueBtn = document.querySelector('[data-answer="true"]');
  var falseBtn = document.querySelector('[data-answer="false"]');
  var summaryEl = document.querySelector("[data-summary]");
  var scoreEl = document.querySelector("[data-score]");
  var summaryTitle = document.querySelector("[data-summary-title]");
  var reviewEl = document.querySelector("[data-review]");
  var againBtn = document.querySelector("[data-again]");
  var statsBtn = document.querySelector("[data-show-stats]");

  var bank = H.load(window.CB_HEARSAY_CLAIMS);

  // ---------- State ----------

  var round = null;     // { ids, picks }
  var deck = null;      // practice only: { order, pos }
  var revealed = false; // showing the story behind the latest answer

  var frame = CB.game.setup({
    id: "hearsay",
    scored: true,
    helpBuild: buildHelp,
    distTitle: "Scores",
    distLabels: ["0", "1", "2", "3", "4", "5"],
    tools: [
      { id: "new", label: "New round", icon: "refresh", onClick: newPractice, title: "Deal five new claims" }
    ],
    onMode: function () { loadRound(); },
    onNewDay: function () { loadRound(); },
    onPractice: newPractice
  });

  if (bank.topics.length < H.ROUND || bank.all.length < H.ROUND * 2) {
    stage.innerHTML = "";
    stage.appendChild(el("div", { className: "stage-message" }, [
      el("h2", { text: "The claims didn't load" }),
      el("p", { text: "Try reloading the page." })
    ]));
    return;
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-icon]"), function (node) {
    node.innerHTML = CB.ui.icon(node.getAttribute("data-icon"));
  });

  function claim(i) {
    return bank.byId[round.ids[i]];
  }

  function finished() {
    return H.done(round);
  }

  // The claim on the card: the one just answered while its story shows,
  // otherwise the next unanswered one.
  function cardIndex() {
    return revealed ? round.picks.length - 1 : round.picks.length;
  }

  // ---------- Answering ----------

  function answer(value) {
    if (revealed || finished()) return;
    var i = round.picks.length;
    var c = claim(i);
    round.picks.push(value);
    revealed = true;
    saveRound();
    var right = value === c.answer;
    CB.sound.play(right ? "good" : "bad");
    frame.markPlaying(round.picks.length + " of " + H.ROUND + " answered");
    render();
    CB.ui.announce((right ? "Right. " : "Not quite. ") + "It's " + (c.answer ? "true. " : "false. ") + c.explain);
    CB.fx.pop(stampEl, 1.08);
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
    render();
    var i = cardIndex();
    CB.ui.announce("Claim " + (i + 1) + " of " + H.ROUND + ", " + claim(i).topicName + ". " + claim(i).text);
    trueBtn.focus({ preventScroll: true });
  }

  trueBtn.addEventListener("click", function () { answer(true); });
  falseBtn.addEventListener("click", function () { answer(false); });
  nextBtn.addEventListener("click", next);

  document.addEventListener("keydown", function (event) {
    if (CB.ui.shouldIgnoreKey(event)) return;
    var key = event.key;
    if (!revealed && !finished()) {
      if (key === "t" || key === "T" || key === "1") { event.preventDefault(); answer(true); }
      else if (key === "f" || key === "F" || key === "2") { event.preventDefault(); answer(false); }
      return;
    }
    if (revealed && (key === "Enter" || key === " ") && !CB.ui.onControl(event)) {
      event.preventDefault();
      next();
    }
  });

  // ---------- Results ----------

  function finish(silent) {
    var n = H.score(round, bank);
    var share = [
      frame.shareTitle(),
      H.shareRow(round, bank) + " " + n + "/" + H.ROUND,
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    frame.finish({
      won: true,
      score: n,
      bucket: n,
      title: H.verdictTitle(n),
      text: "You got " + n + " of " + H.ROUND + " right.",
      share: share,
      detail: "Scored " + n + "/" + H.ROUND,
      silent: silent,
      delay: 700
    });
  }

  // ---------- Saving and loading ----------

  function saveRound() {
    if (frame.mode === "daily") {
      CB.store.set("hearsay:daily", { day: frame.today, ids: round.ids, picks: round.picks });
    } else {
      CB.store.set("hearsay:practice", { deck: deck, round: { ids: round.ids, picks: round.picks } });
    }
  }

  function dealPractice() {
    var dealt = H.dealPractice(deck, bank, Math.random);
    deck = dealt.deck;
    round = { ids: dealt.ids, picks: [] };
  }

  function loadRound() {
    revealed = false;
    if (frame.mode === "daily") {
      deck = null;
      var ids = H.dailyIds(bank, frame.today);
      var saved = CB.store.get("hearsay:daily", null);
      var clean = saved && typeof saved === "object" && saved.day === frame.today ? H.cleanRound(saved, bank) : null;
      round = clean && H.sameIds(clean.ids, ids) ? clean : { ids: ids, picks: [] };
      frame.setLabel(frame.dailyLabel());
    } else {
      var raw = CB.store.get("hearsay:practice", null);
      raw = raw && typeof raw === "object" ? raw : {};
      deck = H.cleanDeck(raw.deck, bank, Math.random);
      round = H.cleanRound(raw.round, bank);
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
      // Switching modes loads the saved practice round; start a fresh one
      // if that round is already over.
      var raw = CB.store.get("hearsay:practice", null);
      var old = raw && typeof raw === "object" ? H.cleanRound(raw.round, bank) : null;
      if (old && H.done(old)) {
        deck = H.cleanDeck(raw.deck, bank, Math.random);
        dealPractice();
        CB.store.set("hearsay:practice", { deck: deck, round: round });
      }
      frame.setMode("practice");
    } else {
      revealed = false;
      dealPractice();
      frame.clearFinished();
      saveRound();
      render();
    }
    if (!finished()) trueBtn.focus({ preventScroll: true });
  }

  // ---------- Drawing ----------

  function renderPips() {
    pipsEl.innerHTML = "";
    var current = finished() && !revealed ? -1 : cardIndex();
    round.ids.forEach(function (id, i) {
      var c = bank.byId[id];
      var answered = i < round.picks.length;
      var right = answered && round.picks[i] === c.answer;
      var label = "Claim " + (i + 1) + ": " + (answered ? (right ? "right" : "wrong") : i === current ? "now" : "to come");
      var li = el("li", {
        className: "hs-pip" + (answered ? (right ? " hs-pip--right" : " hs-pip--wrong") : "") + (i === current ? " hs-pip--current" : ""),
        "aria-label": label,
        "aria-current": i === current ? "step" : null
      });
      if (answered) li.innerHTML = CB.ui.icon(right ? "check" : "close");
      else li.appendChild(el("span", { text: String(i + 1), "aria-hidden": "true" }));
      pipsEl.appendChild(li);
    });
  }

  function renderCard() {
    var i = cardIndex();
    var c = claim(i);
    topicEl.textContent = c.topicName + ", claim " + (i + 1) + " of " + H.ROUND;
    claimEl.textContent = c.text;
    verdictEl.hidden = !revealed;
    answerRow.hidden = revealed;
    nextRow.hidden = !revealed;
    playEl.classList.toggle("hs-play--revealed", revealed);
    if (revealed) {
      var right = round.picks[i] === c.answer;
      stampEl.className = "hs-stamp hs-stamp--" + (c.answer ? "true" : "false");
      stampEl.innerHTML = CB.ui.icon(c.answer ? "check" : "close");
      stampEl.appendChild(el("span", { text: c.answer ? "True" : "False" }));
      resultEl.className = "hs-verdict__result hs-verdict__result--" + (right ? "right" : "wrong");
      resultEl.textContent = right ? "You're right." : "Not quite. You said " + (round.picks[i] ? "true" : "false") + ".";
      explainEl.textContent = c.explain;
      nextBtn.textContent = finished() ? "See results" : "Next claim";
    }
  }

  function renderSummary() {
    var n = H.score(round, bank);
    scoreEl.innerHTML = "";
    scoreEl.appendChild(el("strong", { text: String(n) }));
    scoreEl.appendChild(el("span", { text: "/" + H.ROUND }));
    scoreEl.setAttribute("aria-label", n + " out of " + H.ROUND);
    summaryTitle.textContent = H.verdictTitle(n);
    reviewEl.innerHTML = "";
    round.ids.forEach(function (id, i) {
      var c = bank.byId[id];
      var right = round.picks[i] === c.answer;
      var mark = el("span", { className: "hs-review__mark hs-review__mark--" + (right ? "right" : "wrong"), html: CB.ui.icon(right ? "check" : "close") });
      reviewEl.appendChild(el("li", { className: "hs-review__item" }, [
        mark,
        el("div", { className: "hs-review__body" }, [
          el("p", { className: "hs-review__claim" }, [
            el("span", { className: "visually-hidden", text: right ? "You got this right. " : "You got this wrong. " }),
            el("span", { text: c.text })
          ]),
          el("p", { className: "hs-review__explain" }, [
            el("strong", { text: c.answer ? "True. " : "False. " }),
            el("span", { text: c.explain })
          ])
        ])
      ]));
    });
    againBtn.textContent = frame.mode === "practice" ? "Next five claims" : "Play a practice round";
  }

  function render() {
    var over = finished() && !revealed;
    renderPips();
    playEl.hidden = over;
    summaryEl.hidden = !over;
    if (over) renderSummary();
    else renderCard();
    frame.setProgress(round.picks.length, H.ROUND);
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
    stage.classList.toggle("hs-stage--done", over);
  }

  againBtn.addEventListener("click", newPractice);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  CB.ui.setFocusFallback(trueBtn);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Five claims about science, history, nature, food, and space. Decide whether each one is true or false." }));
    var list = el("ul", { className: "hs-help-list" });
    [
      "Press True or False, or the T and F keys.",
      "After each answer you'll see what's really going on.",
      "Your score is how many of the five you get right.",
      "Practice deals new claims without repeats until you've seen them all."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "There's a new set of five every day." }));
  }

  // ---------- Start ----------

  loadRound();
  if (!frame.firstVisit() && finished()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen() && !finished()) trueBtn.focus({ preventScroll: true });
})();
