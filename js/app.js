/*
 * Page behavior: renders the subject tabs, grade filter, and game cards,
 * and handles search, saving, link copying, theme, and the game player.
 */
(function () {
  "use strict";

  var config = window.FF_CONFIG || { siteName: "", subjects: [], gradeBands: [] };
  var catalog = window.FFCatalog;
  var result = catalog.normalizeGames(window.FF_GAMES || [], config);
  var games = result.games;

  if (result.problems.length && window.console) {
    console.warn("Problems in data/games.js:\n- " + result.problems.join("\n- "));
  }

  var SAVED_KEY = "ff-saved";
  var THEME_KEY = "ff-theme";
  var EXTERNAL_ICON = "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5";
  var PLAY_ICON = "M8 5.5v13l10.5-6.5z";

  var subjectsById = {};
  config.subjects.forEach(function (s) { subjectsById[s.id] = s; });
  var gradesById = {};
  config.gradeBands.forEach(function (g) { gradesById[g.id] = g; });

  // ---------- Elements ----------

  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  var el = {
    browse: $(".browse"),
    searchForm: $("[data-search-form]"),
    search: $("[data-search-input]"),
    tabs: $("[data-subject-tabs]"),
    chips: $("[data-grade-chips]"),
    sort: $("[data-sort]"),
    count: $("[data-result-count]"),
    results: $("[data-results]"),
    empty: $("[data-empty]"),
    emptyTitle: $("[data-empty-title]"),
    emptyText: $("[data-empty-text]"),
    emptyAction: $("[data-empty-action]"),
    savedToggle: $("[data-saved-toggle]"),
    savedCount: $("[data-saved-count]"),
    themeToggle: $("[data-theme-toggle]"),
    template: $("#game-card"),
    toast: $("[data-toast]"),
    player: $("[data-player]"),
    playerTitle: $("[data-player-title]"),
    playerOpen: $("[data-player-open]"),
    playerOpenLabel: $("[data-player-open-label]"),
    playerStage: $("[data-player-stage]"),
    playerFullscreen: $("[data-player-fullscreen]"),
    playerClose: $("[data-player-close]")
  };

  // ---------- Storage (fails quietly when the browser blocks it) ----------

  function readStore(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function writeStore(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }

  function loadSaved() {
    try {
      var list = JSON.parse(readStore(SAVED_KEY) || "[]");
      return Array.isArray(list) ? list.filter(function (id) { return typeof id === "string"; }) : [];
    } catch (e) {
      return [];
    }
  }

  // ---------- State ----------

  var params = new URLSearchParams(window.location.search);
  var state = {
    query: params.get("q") || "",
    subject: params.get("subject") || "",
    grade: params.get("grade") || "",
    savedOnly: params.get("saved") === "1",
    sort: params.get("sort") === "newest" ? "newest" : "az",
    saved: loadSaved()
  };

  // Subjects with games get a tab. While the collection is empty, every
  // subject shows so the layout is visible.
  var totalCounts = catalog.countBySubject(games);
  var tabSubjects = games.length
    ? config.subjects.filter(function (s) { return totalCounts[s.id]; })
    : config.subjects.slice();

  if (!tabSubjects.some(function (s) { return s.id === state.subject; })) state.subject = "";
  if (!gradesById[state.grade]) state.grade = "";

  function setState(changes) {
    Object.keys(changes).forEach(function (key) { state[key] = changes[key]; });
    syncUrl();
    render();
  }

  function syncUrl() {
    var next = new URLSearchParams();
    if (state.query.trim()) next.set("q", state.query.trim());
    if (state.subject) next.set("subject", state.subject);
    if (state.grade) next.set("grade", state.grade);
    if (state.savedOnly) next.set("saved", "1");
    if (state.sort !== "az") next.set("sort", state.sort);
    var search = next.toString();
    var url = window.location.pathname + (search ? "?" + search : "") + window.location.hash;
    try { window.history.replaceState(null, "", url); } catch (e) {}
  }

  function currentFilters(overrides) {
    var filters = {
      query: state.query,
      subject: state.subject,
      grade: state.grade,
      savedOnly: state.savedOnly,
      savedIds: state.saved
    };
    Object.keys(overrides || {}).forEach(function (key) { filters[key] = overrides[key]; });
    return filters;
  }

  // ---------- Building the controls ----------

  function makeTab(id, name, color) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "tab" + (id ? "" : " tab--all");
    button.setAttribute("data-subject-id", id);
    if (color) button.style.setProperty("--subject", color);

    var label = document.createElement("span");
    label.textContent = name;
    button.appendChild(label);

    var count = document.createElement("span");
    count.className = "tab__count";
    count.setAttribute("data-tab-count", "");
    button.appendChild(count);

    button.addEventListener("click", function () {
      setState({ subject: id });
    });
    return button;
  }

  function buildTabs() {
    el.tabs.appendChild(makeTab("", "All games", ""));
    tabSubjects.forEach(function (s) {
      el.tabs.appendChild(makeTab(s.id, s.name, s.color));
    });
  }

  function makeChip(id, name) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.setAttribute("data-grade-id", id);
    button.textContent = name;
    if (id) button.setAttribute("aria-label", "Grades " + name);
    button.addEventListener("click", function () {
      setState({ grade: id });
    });
    return button;
  }

  function buildChips() {
    el.chips.appendChild(makeChip("", "Any"));
    config.gradeBands.forEach(function (g) {
      el.chips.appendChild(makeChip(g.id, g.name));
    });
  }

  // ---------- Rendering ----------

  function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
  }

  function firstLetter(title) {
    var match = title.match(/[\p{L}\p{N}]/u);
    return match ? match[0].toUpperCase() : "?";
  }

  function setPlayIcon(svg, pathData) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", pathData);
    svg.appendChild(path);
  }

  function renderCard(game) {
    var node = el.template.content.firstElementChild.cloneNode(true);
    var folder = $(".game__folder", node);
    var subject = subjectsById[game.subject];
    if (subject) folder.style.setProperty("--subject", subject.color);

    $("[data-subject]", node).textContent = subject ? subject.name : "";
    $("[data-title]", node).textContent = game.title;
    $("[data-source]", node).textContent = "from " + game.source;
    $("[data-desc]", node).textContent = game.description;

    var grades = $("[data-grades]", node);
    if (game.grades.length) {
      var label = document.createElement("span");
      label.textContent = game.grades.length === 1 ? "Grade" : "Grades";
      grades.appendChild(label);
      game.grades.forEach(function (id) {
        var chip = document.createElement("span");
        chip.className = "game__grade";
        chip.textContent = gradesById[id].name;
        grades.appendChild(chip);
      });
    }

    var art = $("[data-art]", node);
    var letter = $("[data-letter]", node);
    letter.textContent = firstLetter(game.title);
    if (game.image) {
      var img = document.createElement("img");
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      img.src = game.image;
      img.addEventListener("error", function () {
        img.remove();
        letter.hidden = false;
      });
      letter.hidden = true;
      art.appendChild(img);
    }

    var play = $("[data-play]", node);
    play.href = game.url;
    play.target = "_blank";
    play.rel = "noopener noreferrer";
    var hint = $("[data-play-hint]", node);
    if (game.embed) {
      setPlayIcon($("[data-play-icon]", node), PLAY_ICON);
      $("[data-play-icon]", node).classList.add("icon--solid");
      hint.textContent = " " + game.title;
      play.addEventListener("click", function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        openPlayer(game, play);
      });
    } else {
      setPlayIcon($("[data-play-icon]", node), EXTERNAL_ICON);
      hint.textContent = " " + game.title + ", opens " + game.domain + " in a new tab";
    }

    var save = $("[data-save]", node);
    var isSaved = state.saved.indexOf(game.id) !== -1;
    save.setAttribute("aria-pressed", String(isSaved));
    save.setAttribute("aria-label", "Save " + game.title);
    save.title = isSaved ? "Saved" : "Save";
    save.setAttribute("data-game-id", game.id);
    save.addEventListener("click", function () {
      toggleSaved(game);
    });

    var copy = $("[data-copy]", node);
    copy.setAttribute("aria-label", "Copy link to " + game.title);
    copy.title = "Copy link";
    copy.addEventListener("click", function () {
      copyLink(game);
    });

    return node;
  }

  function renderTabs() {
    var matching = catalog.filterGames(games, currentFilters({ subject: "" }), config);
    var counts = catalog.countBySubject(matching);
    var allCount = matching.length;

    Array.prototype.forEach.call(el.tabs.children, function (tab) {
      var id = tab.getAttribute("data-subject-id");
      tab.setAttribute("aria-pressed", String(id === state.subject));
      var count = $("[data-tab-count]", tab);
      count.textContent = games.length ? String(id ? counts[id] || 0 : allCount) : "";
    });

    var active = subjectsById[state.subject];
    if (active) {
      el.browse.style.setProperty("--active", active.color);
    } else {
      el.browse.style.removeProperty("--active");
    }
  }

  function renderChips() {
    Array.prototype.forEach.call(el.chips.children, function (chip) {
      chip.setAttribute("aria-pressed", String(chip.getAttribute("data-grade-id") === state.grade));
    });
  }

  function renderSaved() {
    el.savedCount.textContent = String(state.saved.filter(function (id) {
      return games.some(function (g) { return g.id === id; });
    }).length);
    el.savedToggle.setAttribute("aria-pressed", String(state.savedOnly));
  }

  function showEmpty(title, text, actionLabel, action) {
    el.emptyTitle.textContent = title;
    el.emptyText.textContent = text;
    if (actionLabel) {
      el.emptyAction.textContent = actionLabel;
      el.emptyAction.onclick = action;
      el.emptyAction.hidden = false;
    } else {
      el.emptyAction.hidden = true;
      el.emptyAction.onclick = null;
    }
    el.empty.hidden = false;
  }

  function clearFilters() {
    el.search.value = "";
    setState({ query: "", subject: "", grade: "", savedOnly: false });
  }

  function renderResults() {
    var list = catalog.sortGames(catalog.filterGames(games, currentFilters(), config), state.sort);

    var fragment = document.createDocumentFragment();
    list.forEach(function (game) { fragment.appendChild(renderCard(game)); });
    el.results.replaceChildren(fragment);

    if (!games.length) {
      el.count.textContent = "";
    } else if (list.length === games.length) {
      el.count.textContent = plural(games.length, "game");
    } else {
      el.count.textContent = "Showing " + list.length + " of " + plural(games.length, "game");
    }

    el.empty.hidden = true;
    if (list.length) return;

    if (!games.length) {
      showEmpty("No games yet", "Games will appear here as they're added to the collection.");
    } else if (state.savedOnly && !state.saved.length) {
      showEmpty(
        "No saved games yet",
        "Select the star on any game to save it here. Saved games stay in this browser.",
        "Show all games",
        function () { setState({ savedOnly: false }); }
      );
    } else {
      var query = state.query.trim();
      showEmpty(
        query ? "No games match “" + query + "”" : "No games match these filters",
        "Try a different search, or clear the filters to see every game.",
        "Clear filters",
        clearFilters
      );
    }
  }

  function isShown(node) {
    return document.body.contains(node) && node.getClientRects().length > 0;
  }

  function render() {
    // If the focused card or button disappears in the redraw, move focus to
    // the results (or the empty message) instead of losing it.
    var active = document.activeElement;
    var watch = active && (el.results.contains(active) || el.empty.contains(active));

    renderTabs();
    renderChips();
    renderSaved();
    renderResults();
    el.sort.value = state.sort;

    if (watch && !isShown(active)) {
      (el.empty.hidden ? el.results : el.empty).focus();
    }
  }

  // ---------- Actions ----------

  function toggleSaved(game) {
    var index = state.saved.indexOf(game.id);
    var saved = state.saved.slice();
    if (index === -1) {
      saved.push(game.id);
    } else {
      saved.splice(index, 1);
    }
    writeStore(SAVED_KEY, JSON.stringify(saved));
    var wasSaved = index !== -1;

    // Keep focus on the same star after the cards are redrawn.
    setState({ saved: saved });
    var star = el.results.querySelector('[data-save][data-game-id="' + game.id + '"]');
    if (star) star.focus();
    showToast(wasSaved ? "Removed from saved" : "Saved");
  }

  var toastTimer = null;
  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.classList.remove("is-visible");
    }, 2200);
  }

  function copyLink(game) {
    function fallback() {
      var field = document.createElement("textarea");
      field.value = game.url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      field.remove();
      showToast(ok ? "Link copied" : "Couldn't copy. The link is " + game.url);
    }

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(game.url).then(function () {
        showToast("Link copied");
      }, fallback);
    } else {
      fallback();
    }
  }

  // ---------- Player ----------

  var playerReturnFocus = null;

  function openPlayer(game, trigger) {
    playerReturnFocus = trigger;
    el.playerTitle.textContent = game.title;
    el.playerOpen.href = game.url;
    el.playerOpenLabel.textContent = "Open on " + game.domain;

    var frame = document.createElement("iframe");
    frame.src = game.url;
    frame.title = game.title;
    frame.allow = "fullscreen; autoplay; gamepad";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    el.playerStage.replaceChildren(frame);

    el.player.showModal();
    el.playerClose.focus();
  }

  function closePlayer() {
    if (el.player.open) el.player.close();
  }

  el.player.addEventListener("close", function () {
    el.playerStage.replaceChildren();
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    if (playerReturnFocus && document.body.contains(playerReturnFocus)) playerReturnFocus.focus();
    playerReturnFocus = null;
  });

  el.playerClose.addEventListener("click", closePlayer);

  el.playerFullscreen.addEventListener("click", function () {
    var stage = el.playerStage;
    if (stage.requestFullscreen) {
      stage.requestFullscreen().catch(function () {
        showToast("Full screen isn't available here");
      });
    } else {
      showToast("Full screen isn't available here");
    }
  });

  // ---------- Theme ----------

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function renderThemeToggle() {
    el.themeToggle.setAttribute(
      "aria-label",
      currentTheme() === "dark" ? "Switch to whiteboard theme" : "Switch to chalkboard theme"
    );
    el.themeToggle.title = el.themeToggle.getAttribute("aria-label");
  }

  el.themeToggle.addEventListener("click", function () {
    var next = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    writeStore(THEME_KEY, next);
    renderThemeToggle();
  });

  // ---------- Wiring ----------

  el.searchForm.addEventListener("submit", function (event) {
    event.preventDefault();
    el.results.focus();
  });

  el.search.addEventListener("input", function () {
    setState({ query: el.search.value });
  });

  el.sort.addEventListener("change", function () {
    setState({ sort: el.sort.value === "newest" ? "newest" : "az" });
  });

  el.savedToggle.addEventListener("click", function () {
    setState({ savedOnly: !state.savedOnly });
  });

  // Press "/" anywhere to jump to the search box.
  document.addEventListener("keydown", function (event) {
    if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
    var target = event.target;
    var tag = target && target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (target && target.isContentEditable)) return;
    if (el.player.open) return;
    event.preventDefault();
    el.search.focus();
  });

  // Keep the saved list in step across open tabs.
  window.addEventListener("storage", function (event) {
    if (event.key === SAVED_KEY) setState({ saved: loadSaved() });
  });

  // ---------- Start ----------

  if (config.siteName) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-site-name]"), function (node) {
      node.textContent = config.siteName;
    });
    document.title = config.siteName + ": school-friendly games for teachers";
    var brand = $(".brand");
    if (brand) brand.setAttribute("aria-label", config.siteName + " home");
  }

  // Fade the tab row's edge when more tabs are hidden off to that side.
  function updateDrawerOverflow() {
    var d = el.tabs;
    var more = d.scrollWidth - d.clientWidth;
    var atStart = d.scrollLeft <= 2;
    var atEnd = d.scrollLeft >= more - 2;
    var value = more <= 2 ? "" : atStart ? "end" : atEnd ? "start" : "both";
    if (value) d.setAttribute("data-overflow", value); else d.removeAttribute("data-overflow");
  }

  el.tabs.addEventListener("scroll", updateDrawerOverflow, { passive: true });
  window.addEventListener("resize", updateDrawerOverflow);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateDrawerOverflow);

  el.search.value = state.query;
  buildTabs();
  buildChips();
  renderThemeToggle();
  syncUrl();
  render();
  updateDrawerOverflow();

  // Bring a tab chosen through the link into view on narrow screens.
  var activeTab = el.tabs.querySelector('[aria-pressed="true"]');
  if (activeTab && state.subject) activeTab.scrollIntoView({ block: "nearest", inline: "center" });
})();
