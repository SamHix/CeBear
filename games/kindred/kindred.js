/*
 * Kindred: guess the secret word; each guess shows how close it is in
 * meaning, as a rank among every word the game knows. Rules live in
 * kindred-core.js; this file handles the form, the guess list, hints,
 * giving up, and saving.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var K = window.KindredCore;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "kindred" });

  var stage = document.querySelector("[data-stage]");
  var form = document.querySelector("[data-form]");
  var input = document.querySelector("[data-input]");
  var submitBtn = document.querySelector("[data-submit]");
  var countEl = document.querySelector("[data-count]");
  var latestEl = document.querySelector("[data-latest]");
  var listEl = document.querySelector("[data-list]");
  var howBtn = document.querySelector("[data-how]");

  var model = K.load(window.CB_KINDRED_VECTORS);
  var ANSWERS = (window.CB_KINDRED_ANSWERS || []).filter(function (w) { return model && K.has(model, w); });

  // ---------- State ----------

  var answer = "";
  var info = null;      // { ranks, order } for the answer
  var guesses = [];     // word indexes, in the order guessed
  var hints = [];       // word indexes given as hints
  var gaveUp = false;
  var latest = -1;      // the word index to show as the latest result

  var frame = CB.game.setup({
    id: "kindred",
    helpBuild: buildHelp,
    distTitle: "Guesses in wins",
    distLabels: ["1–10", "11–25", "26–50", "51–100", "100+"],
    tools: [
      { id: "new", label: "New puzzle", icon: "refresh", onClick: newPractice, title: "Start a new practice puzzle" },
      { id: "hint", label: "Hint", icon: "hint", onClick: useHint, title: "Show a word closer than your best guess" },
      { id: "end", label: "Give up", icon: "flag", quiet: true, onClick: giveUp, title: "Give up and see the word" }
    ],
    onMode: function () { loadPuzzle(); },
    onNewDay: function () { loadPuzzle(); },
    onPractice: newPractice
  });

  if (!model || !ANSWERS.length) {
    stage.innerHTML = "";
    stage.appendChild(el("div", { className: "stage-message" }, [
      el("h2", { text: "The word list didn't load" }),
      el("p", { text: "Try reloading the page." })
    ]));
    return;
  }

  var answerIndex = function () { return model.index[answer]; };

  function won() {
    return guesses.indexOf(answerIndex()) !== -1;
  }

  function locked() {
    return won() || gaveUp;
  }

  function rankOf(i) {
    return info.ranks[i];
  }

  function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
  }

  // ---------- Guessing ----------

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    guess(input.value);
  });

  function guess(text) {
    if (locked()) return;
    var read = K.readGuess(model, text);
    if (read.error) {
      if (read.error === "unknown") CB.ui.toast("Kindred doesn't know “" + read.word + "”. Try a more common word.", 2600);
      else if (read.error === "letters") CB.ui.toast("Use letters only, one word at a time", 2200);
      if (read.error !== "empty") CB.fx.shake(form);
      input.select();
      return;
    }
    var i = model.index[read.word];
    input.value = "";
    if (read.from) CB.ui.toast("Using “" + read.word + "” for “" + read.from + "”", 2000);
    if (guesses.indexOf(i) !== -1 || hints.indexOf(i) !== -1) {
      latest = i;
      render();
      CB.ui.toast("You've already tried “" + read.word + "”");
      flashRow(i);
      return;
    }
    guesses.push(i);
    latest = i;
    CB.sound.play(rankOf(i) === 1 ? "select" : "tap");
    saveProgress();
    if (won()) {
      render();
      finish(false);
      return;
    }
    frame.markPlaying(guessText(guesses.length));
    render();
    flashRow(i);
  }

  function flashRow(i) {
    var row = listEl.querySelector('[data-word="' + i + '"]');
    if (row) CB.fx.pop(row, 1.03);
  }

  // ---------- Hints and giving up ----------

  function useHint() {
    if (locked()) return;
    if (frame.hardMode()) {
      CB.ui.toast("Hints are off in hard mode");
      return;
    }
    var w = K.hintWord(info, guesses.concat(hints));
    if (w < 0) {
      CB.ui.toast("Your best guess is as close as it gets. The next one is the word!", 2600);
      return;
    }
    hints.push(w);
    latest = w;
    CB.sound.play("select");
    saveProgress();
    frame.markPlaying(guessText(guesses.length) + ", " + plural(hints.length, "hint"));
    render();
    flashRow(w);
    input.focus();
  }

  function giveUp() {
    if (locked()) return;
    CB.ui.confirm({
      title: "Give up on this word?",
      text: "You'll see the word and its 50 closest neighbours, and the puzzle will count as unsolved.",
      confirmLabel: "Give up"
    }).then(function (yes) {
      if (!yes || locked()) return;
      gaveUp = true;
      saveProgress();
      render();
      finish(false);
    });
  }

  // ---------- Results ----------

  function guessText(n) {
    return n + (n === 1 ? " guess" : " guesses");
  }

  function bucketFor(n) {
    return n <= 10 ? 0 : n <= 25 ? 1 : n <= 50 ? 2 : n <= 100 ? 3 : 4;
  }

  function topList() {
    var list = el("ol", { className: "kn-top" });
    info.order.slice(0, K.TOP + 1).forEach(function (w, r) {
      var mine = guesses.indexOf(w) !== -1;
      list.appendChild(el("li", { className: "kn-top__item" + (mine ? " kn-top__item--mine" : "") }, [
        el("span", { className: "kn-top__rank", text: String(r + 1) }),
        el("span", { className: "kn-top__word", text: model.words[w] }),
        mine ? el("span", { className: "visually-hidden", text: ", you guessed this" }) : null
      ]));
    });
    return el("div", { className: "kn-reveal" }, [
      el("p", { className: "kn-reveal__answer" }, [
        el("span", { text: "The word was " }),
        el("strong", { text: answer })
      ]),
      el("h3", { className: "kn-reveal__title", text: "Its closest neighbours" }),
      list
    ]);
  }

  function finish(silent) {
    var win = won() && !gaveUp;
    var n = guesses.length;
    var counts = { close: 0, warm: 0, far: 0 };
    guesses.forEach(function (w) { if (w !== answerIndex()) counts[K.band(rankOf(w))]++; });
    var extras = [];
    if (hints.length) extras.push(plural(hints.length, "hint"));
    if (frame.hardMode()) extras.push("hard mode");
    var share = [
      frame.shareTitle() + (extras.length ? " (" + extras.join(", ") + ")" : ""),
      win ? "Found it in " + guessText(n) : "Gave up after " + guessText(n),
      "🟩 " + counts.close + "  🟨 " + counts.warm + "  🟥 " + counts.far,
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    frame.finish({
      won: win,
      bucket: win ? bucketFor(n) : undefined,
      title: win ? (n <= 10 ? "Brilliant!" : "Found it!") : "Puzzle ended",
      text: win
        ? "You found it in " + guessText(n) + (hints.length ? " with " + plural(hints.length, "hint") : "") + "."
        : "Better luck with the next word.",
      share: share,
      reveal: topList(),
      detail: win ? "Found in " + guessText(n) : "Gave up",
      silent: silent,
      delay: win ? 900 : 600
    });
  }

  // ---------- Saving and loading ----------

  function progressData() {
    var name = function (i) { return model.words[i]; };
    return { answer: answer, guesses: guesses.map(name), hints: hints.map(name), gaveUp: gaveUp };
  }

  function saveProgress() {
    var data = progressData();
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("kindred:daily", data);
    } else {
      CB.store.set("kindred:practice", data);
    }
  }

  function dailyAnswer() {
    return ANSWERS[frame.today % ANSWERS.length];
  }

  function pickPractice() {
    var avoid = [dailyAnswer(), answer];
    var options = ANSWERS.filter(function (w) { return avoid.indexOf(w) === -1; });
    return options.length ? options[CB.rng.randInt(options.length)] : ANSWERS[0];
  }

  function loadPuzzle() {
    var raw = null;
    if (frame.mode === "daily") {
      answer = dailyAnswer();
      var saved = CB.store.get("kindred:daily", null);
      if (saved && typeof saved === "object" && saved.day === frame.today && saved.answer === answer) raw = saved;
      frame.setLabel(frame.dailyLabel());
    } else {
      var practice = CB.store.get("kindred:practice", null);
      if (practice && typeof practice === "object" && ANSWERS.indexOf(practice.answer) !== -1) {
        answer = practice.answer;
        raw = practice;
      } else {
        answer = pickPractice();
      }
      frame.setLabel("Practice puzzle");
    }
    info = K.rankAll(model, answer);
    var p = K.cleanProgress(raw, model);
    guesses = p.guesses;
    hints = p.hints;
    gaveUp = p.gaveUp && !won();
    latest = guesses.length ? guesses[guesses.length - 1] : -1;
    input.value = "";
    frame.clearFinished();
    saveProgress();
    render();
    if (locked()) finish(true);
  }

  function newPractice() {
    CB.store.set("kindred:practice", { answer: pickPractice() });
    if (frame.mode !== "practice") frame.setMode("practice");
    else loadPuzzle();
    input.focus();
  }

  // ---------- Drawing ----------

  function row(i, isLatest) {
    var rank = rankOf(i);
    var band = K.band(rank);
    var isHint = hints.indexOf(i) !== -1;
    var fill = el("span", { className: "kn-bar__fill" });
    fill.style.setProperty("--size", String(K.barSize(rank, model.words.length)));
    return el("li", { className: "kn-row kn-row--" + band + (rank === 1 ? " kn-row--found" : "") + (isLatest ? " kn-row--latest" : ""), "data-word": isLatest ? null : String(i) }, [
      el("span", { className: "kn-row__word" }, [
        el("span", { text: model.words[i] }),
        isHint ? el("span", { className: "kn-row__tag", text: "hint" }) : null
      ]),
      el("span", { className: "kn-bar", "aria-hidden": "true" }, [fill]),
      el("span", { className: "kn-row__rank" }, [
        el("span", { className: "visually-hidden", text: "rank " }),
        el("span", { text: String(rank) }),
        el("span", { className: "visually-hidden", text: ", " + (rank === 1 ? "the secret word" : band) })
      ])
    ]);
  }

  function render() {
    // Guess count
    countEl.innerHTML = "";
    countEl.appendChild(el("strong", { text: String(guesses.length) }));
    countEl.appendChild(document.createTextNode(guesses.length === 1 ? " guess" : " guesses"));
    if (hints.length) countEl.appendChild(document.createTextNode(", " + plural(hints.length, "hint")));

    // Latest result
    latestEl.innerHTML = "";
    if (latest >= 0) {
      var ol = el("ol", { className: "kn-list kn-list--latest" }, [row(latest, true)]);
      ol.setAttribute("aria-label", "Latest");
      latestEl.appendChild(ol);
    } else if (!locked()) {
      latestEl.appendChild(el("p", { className: "kn-empty", text: "Guess any word. The closer it is in meaning, the lower its number. The secret word is number 1." }));
    }

    // Everything so far, closest first
    listEl.innerHTML = "";
    guesses.concat(hints)
      .slice()
      .sort(function (a, b) { return rankOf(a) - rankOf(b); })
      .forEach(function (i) { listEl.appendChild(row(i, false)); });

    // Controls
    var off = locked();
    var hard = frame.hardMode();
    input.disabled = off;
    submitBtn.disabled = off;
    input.placeholder = won() ? "Found it!" : gaveUp ? "Puzzle ended" : "Type a word";
    frame.toolButtons.hint.disabled = off || hard;
    frame.toolButtons.hint.title = hard ? "Hints are off in hard mode" : "Show a word closer than your best guess";
    frame.toolButtons.end.disabled = off;
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
    stage.classList.toggle("kn-stage--done", off);
  }

  document.addEventListener("cb:settings", render);

  // ---------- How it works ----------

  howBtn.innerHTML = CB.ui.icon("about");
  howBtn.appendChild(el("span", { text: "How Kindred measures closeness" }));
  var how = CB.ui.dialog("kindred-how", "How Kindred measures closeness");
  how.onOpen = function () {
    var b = how.body;
    b.innerHTML = "";
    var p = function (t) { b.appendChild(el("p", { className: "kn-how__p", text: t })); };
    p("Kindred knows " + model.words.length.toLocaleString("en-US") + " common English words. Each one comes with a list of 100 numbers, called a word vector. The vectors come from GloVe, a model trained on billions of words of Wikipedia and news writing. Words used in similar sentences end up with similar numbers.");
    p("To score a guess, Kindred compares its vector with the secret word's (cosine similarity: how closely the two point the same way). Every known word is ranked this way. Your guess's number is its place in that line-up, so 2 is the closest word of all.");
    b.appendChild(el("h3", { className: "kn-how__title", text: "What it gets wrong" }));
    var list = el("ul", { className: "kn-how__list" });
    [
      "It measures how words are used, not exactly what they mean. Opposites like hot and cold are often close, because they show up in the same kinds of sentences.",
      "Other meanings and names leak in. A word can sit near a company, a team, or a book series that shares its name.",
      "News writing tilts things toward politics, business, and sport.",
      "Only " + model.words.length.toLocaleString("en-US") + " words are known, so some perfectly good words are turned away.",
      "The numbers are rounded to keep the download small, which can shuffle words that are almost tied."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    b.appendChild(list);
    p("Everything runs in your browser. Your guesses never leave your device.");
  };
  howBtn.addEventListener("click", function () { how.open(); });

  CB.ui.setFocusFallback(input);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Find the secret word. Type any word and Kindred tells you how close it is in meaning." }));
    var list = el("ul", { className: "kn-help-list" });
    [
      "Each guess gets a rank. The secret word is 1; lower is closer.",
      "Green bars are close, yellow are warm, red are far.",
      "There's no limit on guesses. Hint shows a word closer than your best guess.",
      "Give up to see the word and its 50 nearest neighbours."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "There's a new word every day." }));
  }

  // ---------- Start ----------

  loadPuzzle();
  if (!frame.firstVisit() && locked()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen() && !locked()) input.focus({ preventScroll: true });
})();
