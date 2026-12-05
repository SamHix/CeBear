/*
 * cebear shared utilities. Every page loads this after js/games.js.
 *
 *   CB.store     Saved data in localStorage (fails quietly, survives bad data)
 *   CB.settings  Theme, colorblind colors, sound, reduce motion, hard mode
 *   CB.profile   The player's optional name
 *   CB.time      Local dates, daily puzzle numbers, greeting, midnight rollover
 *   CB.rng       Seeded random numbers for repeatable puzzles
 *   CB.ui        Icons, elements, dialogs, toasts, confirm, clipboard
 *   CB.sound     Small synthesized sound effects (no audio files)
 *   CB.fx        Animations and the win confetti, all respecting reduce motion
 *   CB.stats     Per-game stats, streaks, and distributions
 *   CB.shell     Navigation, footer, settings, welcome popup
 *   CB.game      The shared frame around every game (header, modes, help,
 *                stats and results, daily status for the home page)
 *
 * The game logic itself lives in games/<id>/.
 */
(function () {
  "use strict";

  var REG = window.CB_REGISTRY;
  var PREFIX = "cebear:v1:";
  var rootEl = document.documentElement;
  var BASE = rootEl.getAttribute("data-root") || "";

  // Pure logic (dates, names, random numbers, stats) lives in js/core.js.
  var core = window.CBCore;
  var NAME_MAX = core.NAME_MAX;
  var sanitizeName = core.sanitizeName;
  var dayNumber = function (date) { return core.dayNumber(date || new Date(), REG.site.launch); };
  var msUntilMidnight = core.msUntilMidnight;
  var formatCountdown = core.formatCountdown;
  var formatClock = core.formatClock;
  var greetingWord = core.greetingWord;
  var greeting = core.greeting;
  var hashString = core.hashString;
  var mulberry32 = core.mulberry32;
  var randInt = core.randInt;
  var shuffle = core.shuffle;
  var pick = core.pick;
  var cleanStats = core.cleanStats;
  var applyResult = core.applyResult;
  var visibleStreak = core.visibleStreak;
  var winPercent = core.winPercent;

  // ==========================================================================
  // Storage
  // ==========================================================================

  var store = {
    get: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(PREFIX + key);
        if (raw === null) return fallback;
        var value = JSON.parse(raw);
        return value === null || value === undefined ? fallback : value;
      } catch (e) {
        return fallback; // blocked storage or corrupted JSON
      }
    },
    set: function (key, value) {
      try {
        window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false;
      }
    },
    remove: function (key) {
      try {
        window.localStorage.removeItem(PREFIX + key);
      } catch (e) {}
    },
    // Deletes every cebear key and nothing else.
    clearAll: function () {
      try {
        var keys = [];
        for (var i = 0; i < window.localStorage.length; i++) {
          var k = window.localStorage.key(i);
          if (k && k.indexOf(PREFIX) === 0) keys.push(k);
        }
        keys.forEach(function (k) { window.localStorage.removeItem(k); });
      } catch (e) {}
    }
  };

  function isObject(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  // ==========================================================================
  // Settings
  // ==========================================================================

  var systemReduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var systemLight = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;

  function resolvedTheme() {
    var t = readSettings().theme;
    if (t === "system") return systemLight && systemLight.matches ? "light" : "dark";
    return t;
  }

  function readSettings() {
    var raw = store.get("settings", {});
    if (!isObject(raw)) raw = {};
    return {
      // "system" follows the device's light or dark setting.
      theme: raw.theme === "light" || raw.theme === "system" ? raw.theme : "dark",
      colorblind: raw.colorblind === true,
      sound: raw.sound !== false,
      // null means "follow the device setting"
      reduceMotion: typeof raw.reduceMotion === "boolean" ? raw.reduceMotion : null,
      hardMode: raw.hardMode === true,
      hideTimer: raw.hideTimer === true,
      // Crosswords: both on unless the player turned them off.
      autoAdvance: raw.autoAdvance !== false,
      skipFilled: raw.skipFilled !== false,
      // Bearings: distance units ("mi" or "km"), no place names on the
      // globe, and latitude and longitude lines.
      units: raw.units === "mi" || raw.units === "km" ? raw.units : defaultUnits(),
      globeExpert: raw.globeExpert === true,
      globeGrid: raw.globeGrid === true,
      // Hightail: Practice (nothing saved, hitboxes shown, start farther
      // along), where Practice starts (in points), high contrast, and the
      // volume of its sounds (0 to 100).
      runnerPractice: raw.runnerPractice === true,
      runnerStart: clampInt(raw.runnerStart, 0, 2000, 0, 100),
      runnerContrast: raw.runnerContrast === true,
      runnerVolume: clampInt(raw.runnerVolume, 0, 100, 70, 10)
    };
  }

  // A whole number in [lo, hi] on a step from lo, or the fallback.
  function clampInt(v, lo, hi, fallback, step) {
    if (typeof v !== "number" || !isFinite(v)) return fallback;
    v = Math.max(lo, Math.min(hi, v));
    return lo + Math.round((v - lo) / step) * step;
  }

  // Miles for browsers set to US English, kilometers everywhere else.
  function defaultUnits() {
    var langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""]);
    return /^en-US$/i.test(String(langs[0] || "")) ? "mi" : "km";
  }

  function reducedMotion() {
    var s = readSettings();
    if (s.reduceMotion !== null) return s.reduceMotion;
    return !!(systemReduce && systemReduce.matches);
  }

  // The title bar color for each theme (the same as js/theme-boot.js).
  var BAR_COLORS = { dark: "#14102A", light: "#F3F1FB" };

  function applySettings() {
    var s = readSettings();
    var theme = resolvedTheme();
    rootEl.setAttribute("data-theme", theme);
    Array.prototype.forEach.call(document.querySelectorAll('meta[name="theme-color"]'), function (m) {
      m.setAttribute("content", BAR_COLORS[theme] || BAR_COLORS.dark);
    });
    rootEl.setAttribute("data-colorblind", s.colorblind ? "on" : "off");
    rootEl.setAttribute("data-motion", reducedMotion() ? "reduce" : "full");
    rootEl.setAttribute("data-hide-timer", s.hideTimer ? "on" : "off");
  }

  function setSetting(key, value) {
    var s = readSettings();
    s[key] = value;
    store.set("settings", s);
    applySettings();
    document.dispatchEvent(new CustomEvent("cb:settings", { detail: { key: key } }));
  }

  // Follow the device when its motion or light/dark setting changes.
  [[systemReduce, "reduceMotion"], [systemLight, "theme"]].forEach(function (pair) {
    var mq = pair[0];
    if (!mq) return;
    var onChange = function () {
      applySettings();
      document.dispatchEvent(new CustomEvent("cb:settings", { detail: { key: pair[1] } }));
    };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else if (mq.addListener) mq.addListener(onChange);
  });

  // ==========================================================================
  // Profile (player name)
  // ==========================================================================

  function readProfile() {
    var raw = store.get("profile", {});
    if (!isObject(raw)) raw = {};
    return { name: sanitizeName(raw.name), welcomed: raw.welcomed === true };
  }

  function saveProfile(next) {
    var p = readProfile();
    if (next.name !== undefined) p.name = sanitizeName(next.name);
    if (next.welcomed !== undefined) p.welcomed = !!next.welcomed;
    store.set("profile", p);
    document.dispatchEvent(new CustomEvent("cb:profile"));
    return p;
  }

  // ==========================================================================
  // Time
  // ==========================================================================

  function dateLabel(date) {
    return (date || new Date()).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  }

  // Calls back once whenever the local date changes while the page is open.
  var dayWatchers = [];
  var watchedDay = dayNumber(new Date());
  function checkDayChange() {
    var now = dayNumber(new Date());
    if (now === watchedDay) return;
    watchedDay = now;
    dayWatchers.forEach(function (fn) {
      try { fn(now); } catch (e) { setTimeout(function () { throw e; }, 0); }
    });
  }
  window.setInterval(checkDayChange, 20000);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") checkDayChange();
  });
  window.addEventListener("focus", checkDayChange);

  // ==========================================================================
  // Seeded random numbers
  // ==========================================================================

  // A fresh seed for practice puzzles.
  function newSeed() {
    if (window.crypto && window.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] >>> 0;
    }
    return Math.floor(Math.random() * 4294967296) >>> 0;
  }

  // ==========================================================================
  // Icons (drawn for cebear; 24x24 stroke icons)
  // ==========================================================================

  var ICONS = {
    home: '<path d="M4 11.2 12 4.5l8 6.7"/><path d="M6.2 9.6V19.5h11.6V9.6"/><path d="M10 19.5v-5h4v5"/>',
    games: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    settings: '<path d="M4 7h8M16.5 7H20M4 17h3.5M12 17h8"/><circle cx="14.2" cy="7" r="2.3"/><circle cx="9.8" cy="17" r="2.3"/>',
    about: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.2"/><path d="M12 7.6h.01" stroke-width="2.8"/>',
    credits: '<path d="M12 19.5s-7.5-4.4-7.5-9.6A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 2.3c0 5.2-7.5 9.6-7.5 9.6z"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7"/><path d="M12 16.9h.01" stroke-width="2.8"/>',
    stats: '<path d="M5 19.5v-6M10 19.5V5.5M15 19.5v-9M20 19.5v-4"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    share: '<path d="M12 14.5V3.8M8 7.6l4-3.8 4 3.8"/><path d="M5.5 11.5v6.5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-6.5"/>',
    flame: '<path d="M12 3.5c.8 3.3 5 5.4 5 9.9a5 5 0 0 1-10 0c0-2.3 1.1-3.8 2.3-4.9.2 1.5.9 2.5 1.9 2.9.4-2.5-.1-5.2.8-7.9z"/>',
    check: '<path d="M5 12.6l4.3 4.2L19 7.2"/>',
    hint: '<path d="M9.3 17.6h5.4M10.3 20.6h3.4"/><path d="M12 3.4a6 6 0 0 0-3.7 10.7c.7.6 1 1.3 1 2.1v1.4h5.4v-1.4c0-.8.3-1.5 1-2.1A6 6 0 0 0 12 3.4z"/>',
    shuffle: '<path d="M4 7h3.5c4.5 0 4.5 10 9 10H20"/><path d="M4 17h3.5c1.7 0 2.7-1.4 3.5-3M13 10c.8-1.6 1.8-3 3.5-3H20"/><path d="M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.3h-4.3"/>',
    backspace: '<path d="M9 5.5h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9L3.5 12z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    eye: '<path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="2.7"/>',
    flag: '<path d="M5.5 20.5V4"/><path d="M5.5 4.5h11l-2.3 4 2.3 4h-11"/>',
    pencil: '<path d="M4.5 19.5l1-4.3L15.8 4.9a2.1 2.1 0 0 1 3 3L8.5 18.2z"/><path d="M14 6.7l3 3"/>',
    undo: '<path d="M8.5 5.5 4.5 9.5l4 4"/><path d="M4.5 9.5h9.5a5.5 5.5 0 0 1 0 11H10"/>',
    eraser: '<path d="M8.6 19.5h10.9"/><path d="M4.9 15.3 14.6 5.6a2 2 0 0 1 2.8 0l2.3 2.3a2 2 0 0 1 0 2.8L11 19.5H8.6l-3.7-3.7a.4.4 0 0 1 0-.5z"/><path d="M9.4 10.8l5.1 5.1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4"/>',
    moon: '<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z"/>',
    enter: '<path d="M19 5.5v5.5a3 3 0 0 1-3 3H5.5"/><path d="M9 10.5 5.5 14 9 17.5"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="0.9" fill="currentColor"/>',
    chevron: '<path d="M6.5 9.5 12 15l5.5-5.5"/>',
    star: '<path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6L12 16.5l-5 2.7 1-5.6-4.1-3.9 5.6-.7z"/>',
    focus: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
    sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>',
    pause: '<path d="M9 6v12M15 6v12"/>',
    monitor: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="2"/><path d="M9 20h6M12 16v4"/>',
    heart: '<path d="M12 19.5s-7.5-4.4-7.5-9.6A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 2.3c0 5.2-7.5 9.6-7.5 9.6z"/>',
    // Game glyphs
    "g-hunch": '<rect x="2.8" y="8.5" width="5.4" height="7" rx="1.4"/><rect x="9.3" y="8.5" width="5.4" height="7" rx="1.4"/><rect x="15.8" y="8.5" width="5.4" height="7" rx="1.4"/>',
    "g-huddle": '<rect x="4" y="4" width="7" height="7" rx="2.2"/><rect x="13" y="4" width="7" height="7" rx="2.2"/><rect x="4" y="13" width="7" height="7" rx="2.2"/><rect x="13" y="13" width="7" height="7" rx="2.2"/>',
    "g-meander": '<path d="M4 18.5c2.6 0 3.2-5.5 6-5.5s3.2 4 5.8 4c2.8 0 2.4-11 4.2-11.5"/><circle cx="4" cy="18.5" r="1.3"/><circle cx="20" cy="5.5" r="1.3"/>',
    "g-honeypot": '<path d="M12 3.2l7.6 4.4v8.8L12 20.8l-7.6-4.4V7.6z"/><circle cx="12" cy="12" r="2.4"/>',
    "g-nibble": '<rect x="4" y="4" width="16" height="16" rx="2.4"/><path d="M4 12h16M12 4v16"/><path d="M4.8 4.8h6.4v6.4H4.8z" fill="currentColor" stroke="none"/>',
    "g-feast": '<rect x="3.5" y="3.5" width="17" height="17" rx="2.4"/><path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17"/>',
    "g-ringside": '<rect x="5.5" y="5.5" width="13" height="13" rx="2"/><circle cx="12" cy="3.2" r="1.3"/><circle cx="12" cy="20.8" r="1.3"/><circle cx="3.2" cy="12" r="1.3"/><circle cx="20.8" cy="12" r="1.3"/>',
    "g-mosaic": '<path d="M12 3l9 9-9 9-9-9z"/><path d="M12 8l4 4-4 4-4-4z"/>',
    "g-ninefold": '<rect x="3.5" y="3.5" width="17" height="17" rx="2.4"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" stroke-width="1.2"/><path d="M11 10.6h2.2v3.2" stroke-width="1.6"/>',
    "g-kindred": '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    "g-hearsay": '<path d="M6.5 4.5h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11.5l-5 3.6v-3.6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z"/><path d="M8.8 10.6l2.2 2.2 4.2-4.4"/>',
    "g-ballpark": '<path d="M3.5 17.5h17"/><path d="M5 17.5v-3M9 17.5v-2M12 17.5v-4.5M15 17.5v-2M19 17.5v-3"/><path d="M12 9.5V4.5M9.8 6.8 12 4.5l2.2 2.3"/>',
    "g-yearmark": '<path d="M3 18.5h18"/><path d="M5.5 18.5v-2M9.5 18.5v-2M14.5 18.5v-2M18.5 18.5v-2"/><path d="M12 15V4.5l5.5 2.5L12 9.5"/>',
    "g-stature": '<path d="M3 20.5h18"/><circle cx="6.5" cy="7" r="1.8"/><path d="M6.5 9.8v5.6M6.5 15.4l-1.6 5.1M6.5 15.4l1.6 5.1M4.3 12h4.4"/><rect x="12" y="10" width="6.5" height="10.5" rx="1.2"/><path d="M15.5 6.5 19.5 2.5M16.6 2.5h2.9v2.9"/>',
    "g-fulcrum": '<path d="M2 20.5h20"/><path d="M3 14.5h18"/><path d="M9 14.5l-3.2 6h6.4z"/><rect x="4" y="9" width="5" height="5.5" rx="1"/>',
    "g-twine": '<rect x="3" y="3" width="18" height="18" rx="3.5"/><path d="M8 8l4 4h4v4"/><circle cx="8" cy="8" r="1.3"/><circle cx="16" cy="16" r="1.3"/>',
    "g-budge": '<path d="M21 9.5V5.5A2.5 2.5 0 0 0 18.5 3h-13A2.5 2.5 0 0 0 3 5.5v13A2.5 2.5 0 0 0 5.5 21h13a2.5 2.5 0 0 0 2.5-2.5v-4"/><rect x="5.8" y="10" width="8" height="4" rx="1.6"/><path d="M16.5 12h5M19.5 10l2 2-2 2"/>',
    "g-slipkey": '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h3M21 15h-3" stroke-width="3"/><circle cx="8" cy="15" r="2.4"/><path d="M10.4 15H15M15 13v4"/>',
    "g-scurry": '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v7h5M15 21v-6h-5"/><circle cx="16.5" cy="7.5" r="1.8"/><circle cx="6.5" cy="16.5" r="1.8"/>',
    "g-bearings": '<circle cx="10.5" cy="13.5" r="7.5"/><path d="M3 13.5h15M10.5 6c-2.4 2.3-2.4 12.7 0 15M10.5 6c2.4 2.3 2.4 12.7 0 15"/><path d="M18 2.5a3.2 3.2 0 0 0-3.2 3.2c0 2.3 3.2 5.3 3.2 5.3s3.2-3 3.2-5.3A3.2 3.2 0 0 0 18 2.5z"/>',
    "g-snug": '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h12v6H9v6M15 3v6"/><path d="M15 15h6"/>',
    "g-hightail": '<path d="M6 17.5h10.5a1.75 1.75 0 0 1 0 3.5H6a1.75 1.75 0 0 1 0-3.5z"/><path d="M6.5 11.5c.4-3 2.8-4.8 6-4.8h3.3l1.4-1.6.6 1.9c1.6.5 2.7 1.7 2.7 3.2 0 1.1-.9 1.8-2 1.8H6.5z"/><path d="M9 12l-2.2 2.6M16 12l2 2.2M2.5 9.5h2.5"/>'
  };

  function icon(name) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICONS[name] || "") + "</svg>";
  }

  // The cebear mark: a geometric bear head.
  function brandMark() {
    return (
      '<svg class="brand__mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false">' +
      '<circle cx="9.5" cy="10" r="6.2" fill="#FF5C8A"/>' +
      '<circle cx="30.5" cy="10" r="6.2" fill="#FF5C8A"/>' +
      '<circle cx="9.5" cy="10" r="2.6" fill="#14102A" opacity=".35"/>' +
      '<circle cx="30.5" cy="10" r="2.6" fill="#14102A" opacity=".35"/>' +
      '<rect x="4" y="7.5" width="32" height="29" rx="14.5" fill="#FFB938"/>' +
      '<ellipse cx="20" cy="27" rx="8.5" ry="6.6" fill="#FFE2A3"/>' +
      '<circle cx="14" cy="19.5" r="2.1" fill="#14102A"/>' +
      '<circle cx="26" cy="19.5" r="2.1" fill="#14102A"/>' +
      '<path d="M17.4 24.4h5.2l-2.6 3.2z" fill="#14102A" stroke="#14102A" stroke-width="1.4" stroke-linejoin="round"/>' +
      "</svg>"
    );
  }

  // ==========================================================================
  // Small DOM helpers
  // ==========================================================================

  // el("p", { className: "x", text: "Hi" }, [children])
  function el(tag, props, children) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (key) {
        var value = props[key];
        if (value === undefined || value === null || value === false) return;
        if (key === "className") node.className = value;
        else if (key === "text") node.textContent = value;
        else if (key === "html") node.innerHTML = value; // only ever used with our own icon markup
        else if (key === "on") {
          Object.keys(value).forEach(function (evt) { node.addEventListener(evt, value[evt]); });
        } else if (key === "dataset") {
          Object.keys(value).forEach(function (d) { node.dataset[d] = value[d]; });
        } else if (value === true) node.setAttribute(key, "");
        else node.setAttribute(key, String(value));
      });
    }
    (children || []).forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  function injectIcons(scope) {
    Array.prototype.forEach.call((scope || document).querySelectorAll("[data-icon]"), function (node) {
      node.innerHTML = icon(node.getAttribute("data-icon"));
    });
  }

  // ==========================================================================
  // Pointer vs keyboard (decides where focus returns after a dialog)
  // ==========================================================================

  var lastInput = "keyboard";
  document.addEventListener("pointerdown", function () { lastInput = "pointer"; }, true);
  document.addEventListener("keydown", function () { lastInput = "keyboard"; }, true);

  // ==========================================================================
  // Dialogs
  // ==========================================================================

  var dialogs = [];
  var focusFallback = null; // the game board on game pages

  function createDialog(id, title, options) {
    var opts = options || {};
    var dlg = el("dialog", { className: "modal" + (opts.wide ? " modal--wide" : ""), id: id + "-dialog", "aria-labelledby": id + "-title" });
    var heading = el("h2", { className: "modal__title", id: id + "-title", text: title });
    var closeBtn = el("button", { type: "button", className: "icon-btn", "aria-label": "Close", html: icon("close") });
    var body = el("div", { className: "modal__body" });
    dlg.appendChild(el("div", { className: "modal__head" }, [heading, closeBtn]));
    dlg.appendChild(body);
    document.body.appendChild(dlg);

    var api = {
      el: dlg,
      body: body,
      heading: heading,
      onOpen: null,
      onClose: null,
      opener: null,
      openedBy: "keyboard",
      returnTo: null,
      open: function () {
        if (dlg.open) return;
        dialogs.forEach(function (d) { if (d !== api && d.el.open) d.close(); });
        api.opener = document.activeElement;
        api.openedBy = lastInput;
        if (api.onOpen) api.onOpen();
        dlg.showModal();
        var first = opts.initialFocus ? dlg.querySelector(opts.initialFocus) : null;
        (first || closeBtn).focus();
      },
      close: function () {
        if (dlg.open) dlg.close();
      },
      setTitle: function (text) {
        heading.textContent = text;
      }
    };

    closeBtn.addEventListener("click", api.close);
    // A click on the dimmed area outside the box closes it.
    dlg.addEventListener("click", function (event) {
      if (event.target !== dlg) return;
      var r = dlg.getBoundingClientRect();
      var inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
      if (!inside) api.close();
    });
    dlg.addEventListener("close", function () {
      if (api.onClose) api.onClose();
      var target = api.returnTo;
      api.returnTo = null;
      if (target && document.body.contains(target)) {
        target.focus();
      } else {
        // Keyboard users go back to the button they used. Mouse and touch
        // users go back to the game so typing keeps working.
        var opener = api.opener;
        var back = api.openedBy === "keyboard" && opener && opener !== document.body && document.body.contains(opener) && !opener.closest("dialog");
        if (back) opener.focus();
        else if (focusFallback && document.body.contains(focusFallback)) focusFallback.focus({ preventScroll: true });
      }
      api.opener = null;
    });

    dialogs.push(api);
    return api;
  }

  function anyDialogOpen() {
    return !!document.querySelector("dialog[open]");
  }

  // A yes/no question. Resolves true only if the confirm button is used.
  var confirmDialog = null;
  function confirmAction(options) {
    if (!confirmDialog) confirmDialog = createDialog("confirm", "");
    var d = confirmDialog;
    return new Promise(function (resolve) {
      var answered = false;
      d.setTitle(options.title);
      d.body.innerHTML = "";
      d.body.appendChild(el("p", { className: "modal__lead", text: options.text }));
      var cancel = el("button", { type: "button", className: "btn btn--ghost", text: options.cancelLabel || "Cancel" });
      var ok = el("button", { type: "button", className: "btn" + (options.danger ? " btn--danger" : ""), text: options.confirmLabel });
      cancel.addEventListener("click", function () { d.close(); });
      ok.addEventListener("click", function () {
        answered = true;
        d.close();
      });
      d.body.appendChild(el("div", { className: "modal__actions" }, [cancel, ok]));
      d.onClose = function () {
        d.onClose = null;
        resolve(answered);
      };
      d.open();
      cancel.focus();
    });
  }

  // ==========================================================================
  // Toasts
  // ==========================================================================

  var toastBox = null;
  var live = null;

  function announce(text) {
    if (!live) {
      live = el("div", { className: "visually-hidden", "aria-live": "polite", "aria-atomic": "true" });
      document.body.appendChild(live);
    }
    live.textContent = "";
    window.setTimeout(function () { live.textContent = text; }, 60);
  }

  function toast(message, duration) {
    if (!toastBox) toastBox = el("div", { className: "toasts", "aria-hidden": "true" });
    // An open dialog sits in the top layer, so the toast goes inside it.
    var host = document.querySelector("dialog[open]") || document.body;
    if (toastBox.parentNode !== host) host.appendChild(toastBox);
    var item = el("div", { className: "toast", text: message });
    toastBox.insertBefore(item, toastBox.firstChild);
    while (toastBox.children.length > 3) toastBox.removeChild(toastBox.lastChild);
    announce(message);
    window.setTimeout(function () {
      item.classList.add("is-leaving");
      window.setTimeout(function () { if (item.parentNode) item.parentNode.removeChild(item); }, 260);
    }, duration || 1600);
  }

  // ==========================================================================
  // Clipboard
  // ==========================================================================

  function copyText(text) {
    function fallback() {
      var field = el("textarea", { readonly: true, "aria-hidden": "true" });
      field.value = text;
      field.style.position = "fixed";
      field.style.top = "0";
      field.style.left = "0";
      field.style.opacity = "0";
      (document.querySelector("dialog[open]") || document.body).appendChild(field);
      field.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      field.parentNode.removeChild(field);
      return ok ? Promise.resolve() : Promise.reject(new Error("copy failed"));
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(fallback);
    }
    return fallback();
  }

  // ==========================================================================
  // Sound: tiny synthesized tones (no audio files, nothing to license)
  // ==========================================================================

  var audio = null;
  var SOUNDS = {
    tap: [[520, 0, 0.05, "triangle", 0.05]],
    select: [[660, 0, 0.07, "triangle", 0.06]],
    good: [[587, 0, 0.1, "sine", 0.09], [880, 0.09, 0.14, "sine", 0.09]],
    bad: [[196, 0, 0.16, "square", 0.035], [147, 0.08, 0.18, "square", 0.03]],
    win: [[523, 0, 0.14, "sine", 0.1], [659, 0.11, 0.14, "sine", 0.1], [784, 0.22, 0.14, "sine", 0.1], [1047, 0.33, 0.32, "sine", 0.09]],
    lose: [[392, 0, 0.2, "sine", 0.08], [330, 0.16, 0.2, "sine", 0.08], [262, 0.32, 0.36, "sine", 0.07]]
  };

  function playSound(name) {
    if (!readSettings().sound) return;
    var notes = SOUNDS[name];
    if (!notes) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audio) audio = new Ctx();
      if (audio.state === "suspended") audio.resume();
      var start = audio.currentTime + 0.01;
      notes.forEach(function (n) {
        var osc = audio.createOscillator();
        var gain = audio.createGain();
        osc.type = n[3];
        osc.frequency.value = n[0];
        var t0 = start + n[1];
        var t1 = t0 + n[2];
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(n[4], t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t1);
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(t0);
        osc.stop(t1 + 0.02);
      });
    } catch (e) {}
  }

  // ==========================================================================
  // Motion
  // ==========================================================================

  function animate(node, frames, options) {
    if (reducedMotion() || !node || typeof node.animate !== "function") return Promise.resolve();
    try {
      return node.animate(frames, options).finished.then(function () {}, function () {});
    } catch (e) {
      return Promise.resolve();
    }
  }

  function shake(node) {
    return animate(node, [
      { transform: "translateX(0)" },
      { transform: "translateX(-7px)" },
      { transform: "translateX(7px)" },
      { transform: "translateX(-5px)" },
      { transform: "translateX(5px)" },
      { transform: "translateX(-2px)" },
      { transform: "translateX(0)" }
    ], { duration: 380, easing: "ease-in-out" });
  }

  function pop(node, scale) {
    return animate(node, [
      { transform: "scale(1)" },
      { transform: "scale(" + (scale || 1.1) + ")" },
      { transform: "scale(1)" }
    ], { duration: 140, easing: "ease-out" });
  }

  // Win celebration: a short burst of paper-like confetti on a canvas.
  function confetti(colors) {
    if (reducedMotion()) return;
    var canvas = el("canvas", { className: "confetti", "aria-hidden": "true" });
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      return;
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth;
    var h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.scale(dpr, dpr);
    var palette = colors && colors.length ? colors : ["#FFB938", "#FF5C8A", "#45E3D3"];
    var bits = [];
    for (var i = 0; i < 150; i++) {
      var fromLeft = i % 2 === 0;
      bits.push({
        x: fromLeft ? w * 0.18 : w * 0.82,
        y: h * 0.62,
        vx: (fromLeft ? 1 : -1) * (2 + Math.random() * 7),
        vy: -(9 + Math.random() * 9),
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.3,
        color: palette[i % palette.length],
        wobble: Math.random() * 10
      });
    }
    var start = performance.now();
    var DURATION = 2200;
    function frame(now) {
      var t = now - start;
      ctx.clearRect(0, 0, w, h);
      bits.forEach(function (b) {
        b.vy += 0.32;
        b.vx *= 0.985;
        b.x += b.vx + Math.sin((t / 140) + b.wobble) * 0.6;
        b.y += b.vy;
        b.rot += b.spin;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t / DURATION);
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
        ctx.restore();
      });
      if (t < DURATION) window.requestAnimationFrame(frame);
      else canvas.remove();
    }
    window.requestAnimationFrame(frame);
  }

  // ==========================================================================
  // Stats
  // ==========================================================================

  function loadStats(gameId, buckets) {
    return cleanStats(store.get(gameId + ":stats", null), buckets);
  }

  function recordStats(gameId, buckets, result) {
    var next = applyResult(loadStats(gameId, buckets), result);
    store.set(gameId + ":stats", next);
    return next;
  }

  // ==========================================================================
  // Daily status (read by the home page)
  // ==========================================================================

  // status: "playing" | "won" | "lost"; detail: a short phrase for the tile.
  // "at" (when it was last played) and "progress" (0-100, from the header
  // bar) let the home page offer "Continue where you left off".
  function saveDailyStatus(gameId, day, status, detail) {
    var prev = store.get(gameId + ":today", null);
    var next = { day: day, status: status, detail: detail || "", at: Date.now() };
    if (status === "playing" && isObject(prev) && prev.day === day && typeof prev.progress === "number") next.progress = prev.progress;
    store.set(gameId + ":today", next);
  }

  function dailyStatus(gameId, today) {
    var s = store.get(gameId + ":today", null);
    if (!isObject(s) || s.day !== today) return { status: "new", detail: "", at: 0, progress: null };
    var status = s.status === "won" || s.status === "lost" || s.status === "playing" ? s.status : "new";
    return {
      status: status,
      detail: typeof s.detail === "string" ? s.detail.slice(0, 60) : "",
      at: typeof s.at === "number" ? s.at : 0,
      progress: typeof s.progress === "number" && s.progress >= 0 && s.progress <= 100 ? Math.round(s.progress) : null
    };
  }

  // Day numbers on which any daily puzzle was finished (from every game's
  // stats), for the weekly tracker.
  function activeDays() {
    var days = [];
    REG.games.concat(REG.retired || []).forEach(function (g) {
      var raw = store.get(g.id + ":stats", null);
      if (!isObject(raw) || !Array.isArray(raw.recorded)) return;
      raw.recorded.forEach(function (key) {
        var d = typeof key === "string" ? parseInt(key, 10) : NaN;
        if (isFinite(d)) days.push(d);
      });
    });
    return days;
  }

  function findGame(id) {
    for (var i = 0; i < REG.games.length; i++) if (REG.games[i].id === id) return REG.games[i];
    return null;
  }

  // Games in their home/sidebar groups, in registry order. Groups with no
  // games yet are left out.
  function gameGroups() {
    return (REG.groups || [{ id: "", name: "Games" }]).map(function (gr) {
      return {
        id: gr.id,
        name: gr.name,
        games: REG.games.filter(function (g) { return !REG.groups || g.group === gr.id; })
      };
    }).filter(function (gr) { return gr.games.length; });
  }

  function gameUrl(id) {
    return BASE + "games/" + id + "/index.html";
  }

  // ==========================================================================
  // Shell: navigation, footer, settings, welcome
  // ==========================================================================

  var settingsDialog = null;
  var gamesSheet = null;

  function navLink(opts) {
    var a = el(opts.href ? "a" : "button", {
      className: "nav__link",
      href: opts.href,
      type: opts.href ? null : "button",
      "aria-current": opts.current ? "page" : null,
      "aria-label": opts.ariaLabel || null,
      title: opts.title || null
    });
    var glyph = el("span", { className: "nav__glyph" + (opts.accent ? "" : " nav__glyph--plain"), html: icon(opts.icon) });
    if (opts.accent) {
      a.style.setProperty("--link-accent", opts.accent);
    }
    a.appendChild(glyph);
    a.appendChild(el("span", { className: "nav__label", text: opts.label }));
    if (opts.onClick) a.addEventListener("click", opts.onClick);
    return a;
  }

  function buildNav(page, gameId) {
    var nav = document.querySelector("[data-nav]");
    if (!nav) return;
    nav.innerHTML = "";

    var brand = el("a", { className: "brand", href: BASE + "index.html", "aria-label": REG.site.name + " home", html: brandMark() });
    brand.appendChild(el("span", { className: "brand__name", text: REG.site.name, "aria-hidden": "true" }));
    var toggle = el("button", { type: "button", className: "nav__toggle", html: icon("sidebar") });
    toggle.addEventListener("click", function () {
      navPref = rootEl.getAttribute("data-sidebar") === "rail" ? "expanded" : "collapsed";
      store.set("nav", navPref);
      syncNavMode();
    });
    navToggle = toggle;
    nav.appendChild(el("div", { className: "nav__top" }, [brand, toggle]));

    var scroll = el("div", { className: "nav__scroll" });
    var main = el("ul", { className: "nav__list" });
    main.appendChild(el("li", null, [navLink({ href: BASE + "index.html", icon: "home", label: "Home", current: page === "home", title: "Home" })]));
    scroll.appendChild(main);
    gameGroups().forEach(function (gr) {
      var hid = "nav-group-" + gr.id;
      var list = el("ul", { className: "nav__list", "aria-labelledby": hid });
      gr.games.forEach(function (g) {
        list.appendChild(el("li", null, [navLink({ href: gameUrl(g.id), icon: "g-" + g.id, label: g.name, accent: g.accent, current: page === "game" && gameId === g.id, title: g.name })]));
      });
      scroll.appendChild(el("div", { className: "nav__group" }, [el("p", { className: "nav__heading", id: hid, text: gr.name }), list]));
    });
    nav.appendChild(scroll);

    var foot = el("div", { className: "nav__foot" });
    window.requestAnimationFrame(function () { revealCurrentLink(scroll); });
    foot.appendChild(navLink({ href: BASE + "about.html", icon: "about", label: "About", current: page === "about", title: "About" }));
    foot.appendChild(navLink({ href: BASE + "credits.html", icon: "credits", label: "Credits", current: page === "credits", title: "Credits and licenses" }));
    foot.appendChild(navLink({ icon: "settings", label: "Settings", title: "Settings", onClick: function () { settingsDialog.open(); } }));
    nav.appendChild(foot);

    // Phones: a bottom bar with four items.
    var mobile = el("div", { className: "nav__mobile" });
    mobile.appendChild(navLink({ href: BASE + "index.html", icon: "home", label: "Home", current: page === "home" }));
    mobile.appendChild(navLink({ icon: "games", label: "Games", current: page === "game", onClick: function () { gamesSheet.open(); } }));
    mobile.appendChild(navLink({ href: BASE + "about.html", icon: "about", label: "About", current: page === "about" || page === "credits" }));
    mobile.appendChild(navLink({ icon: "settings", label: "Settings", onClick: function () { settingsDialog.open(); } }));
    nav.appendChild(mobile);
  }

  // With many games the list scrolls; bring the current game into view.
  function revealCurrentLink(scroll) {
    var cur = scroll.querySelector('[aria-current="page"]');
    if (!cur || !scroll.clientHeight) return;
    var r = cur.getBoundingClientRect();
    var s = scroll.getBoundingClientRect();
    if (r.bottom > s.bottom || r.top < s.top) scroll.scrollTop += r.top - s.top - (s.height - r.height) / 2;
  }

  // Sidebar width: icons only ("rail") or full. The player's choice wins;
  // otherwise screens under 1180px get the rail. Phones use the bottom bar.
  var navToggle = null;
  var navPref = null; // used when the browser won't save anything
  function syncNavMode() {
    var pref = store.get("nav", navPref);
    var w = window.innerWidth;
    var rail = w >= 720 && (pref === "collapsed" || (pref !== "expanded" && w < 1180));
    rootEl.setAttribute("data-sidebar", rail ? "rail" : "full");
    if (navToggle) {
      var label = rail ? "Expand sidebar" : "Collapse sidebar";
      navToggle.setAttribute("aria-label", label);
      navToggle.setAttribute("title", label);
      navToggle.setAttribute("aria-expanded", String(!rail));
    }
  }
  var navResizeTimer = 0;
  window.addEventListener("resize", function () {
    window.clearTimeout(navResizeTimer);
    navResizeTimer = window.setTimeout(syncNavMode, 80);
  });

  function buildGamesSheet(gameId) {
    gamesSheet = createDialog("games", "Games", { wide: true });
    gameGroups().forEach(function (gr) {
      gamesSheet.body.appendChild(el("h3", { className: "settings__group", text: gr.name }));
      var roster = el("div", { className: "game-roster" });
      gr.games.forEach(function (g) {
        var a = el("a", { href: gameUrl(g.id), "aria-current": g.id === gameId ? "page" : null });
        var glyph = el("span", { className: "nav__glyph", html: icon("g-" + g.id) });
        glyph.style.setProperty("--link-accent", g.accent);
        a.appendChild(glyph);
        a.appendChild(el("span", null, [el("strong", { text: g.name }), el("span", { className: "roster__tag", text: g.tagline })]));
        roster.appendChild(a);
      });
      gamesSheet.body.appendChild(roster);
    });
  }

  function buildFooter() {
    var foot = document.querySelector("[data-foot]");
    if (!foot) return;
    foot.innerHTML = "";
    var inner = el("div", { className: "site-foot__inner" });
    inner.appendChild(el("p", { text: REG.site.name + " is an independent project. It isn't affiliated with, endorsed by, or connected to any other game, puzzle, or publisher." }));
    inner.appendChild(el("p", { className: "site-foot__links" }, [
      el("a", { href: BASE + "about.html", text: "About" }),
      el("a", { href: BASE + "credits.html", text: "Credits and licenses" })
    ]));
    foot.appendChild(inner);
  }

  function buildBackdrop() {
    if (document.querySelector(".backdrop")) return;
    var bd = el("div", { className: "backdrop", "aria-hidden": "true" });
    document.body.insertBefore(bd, document.body.firstChild);
  }

  // ---------- Settings dialog ----------

  function settingRow(label, hint, control) {
    var id = "set-" + Math.random().toString(36).slice(2, 8);
    var text = el("div", { className: "setting__text" }, [el("div", { className: "setting__label", id: id, text: label })]);
    if (hint) text.appendChild(el("div", { className: "setting__hint", id: id + "-hint", text: hint }));
    control.setAttribute("aria-labelledby", id);
    if (hint) control.setAttribute("aria-describedby", id + "-hint");
    return el("div", { className: "setting" }, [text, control]);
  }

  function makeSwitch(getValue, onChange) {
    var sw = el("button", { type: "button", className: "switch", role: "switch" });
    function sync() { sw.setAttribute("aria-checked", String(getValue())); }
    sw.addEventListener("click", function () {
      onChange(sw.getAttribute("aria-checked") !== "true");
      sync();
    });
    sync();
    sw.sync = sync;
    return sw;
  }

  function buildSettings() {
    settingsDialog = createDialog("settings", "Settings", { wide: true });
    var body = settingsDialog.body;
    var syncers = [];

    function group(title) {
      body.appendChild(el("h3", { className: "settings__group", text: title }));
    }
    function switches(list) {
      list.forEach(function (t) {
        var sw = makeSwitch(t[3], function (on) { setSetting(t[0], on); });
        syncers.push(sw.sync);
        body.appendChild(settingRow(t[1], t[2], sw));
      });
    }

    group("Appearance");
    var theme = el("div", { className: "segmented", role: "group" });
    [["dark", "Dark", "moon"], ["light", "Light", "sun"], ["system", "System", "monitor"]].forEach(function (t) {
      var b = el("button", { type: "button", "data-theme-choice": t[0], html: icon(t[2]) });
      b.appendChild(document.createTextNode(t[1]));
      b.addEventListener("click", function () {
        setSetting("theme", t[0]);
        syncTheme();
      });
      theme.appendChild(b);
    });
    function syncTheme() {
      var cur = readSettings().theme;
      Array.prototype.forEach.call(theme.querySelectorAll("button"), function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-theme-choice") === cur));
      });
    }
    syncers.push(syncTheme);
    body.appendChild(settingRow("Theme", "System follows your device's light or dark setting.", theme));

    switches([
      ["colorblind", "Colorblind-friendly colors", "Blue and orange instead of green and yellow, plus stronger outlines.", function () { return readSettings().colorblind; }],
      ["reduceMotion", "Reduce motion", "Turns off flips, shakes, confetti, and other animation. Follows your device until you change it here.", reducedMotion]
    ]);

    group("Gameplay");
    switches([
      ["sound", "Sound effects", "Short, quiet tones when you play.", function () { return readSettings().sound; }],
      ["hardMode", "Hard mode", "No hints in any game, and crosswords can't check squares. Hunch makes you reuse letters you've found, and Huddle stops telling you when you're one away.", function () { return readSettings().hardMode; }],
      ["hideTimer", "Hide timer", "The clock still runs for your results, but isn't shown while you play.", function () { return readSettings().hideTimer; }]
    ]);

    group("Crosswords");
    switches([
      ["autoAdvance", "Auto-advance to next word", "When you finish an answer, jump to the next one that still has empty squares.", function () { return readSettings().autoAdvance; }],
      ["skipFilled", "Skip filled cells", "While typing, jump over squares that already have a letter.", function () { return readSettings().skipFilled; }]
    ]);

    group("Globe");
    var units = el("div", { className: "segmented", role: "group" });
    [["mi", "Miles"], ["km", "Kilometers"]].forEach(function (u) {
      var b = el("button", { type: "button", "data-units": u[0], text: u[1] });
      b.addEventListener("click", function () {
        setSetting("units", u[0]);
        syncUnits();
      });
      units.appendChild(b);
    });
    function syncUnits() {
      var cur = readSettings().units;
      Array.prototype.forEach.call(units.querySelectorAll("button"), function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-units") === cur));
      });
    }
    syncers.push(syncUnits);
    body.appendChild(settingRow("Distance units", "How far off your pins were, in Bearings.", units));
    // (Bearings never names places on the globe during a round, so the
    // old "Expert: no labels" switch is gone; its saved value is ignored.)
    switches([
      ["globeGrid", "Latitude and longitude lines", "Draws a faint grid on the globe.", function () { return readSettings().globeGrid; }]
    ]);

    group("Hightail");
    switches([
      ["runnerPractice", "Practice runs", "Shows the hitboxes, lets you start farther along, and saves no scores.", function () { return readSettings().runnerPractice; }],
      ["runnerContrast", "High contrast", "Plain backgrounds and strong outlines on the bear and everything in its way.", function () { return readSettings().runnerContrast; }]
    ]);
    [["runnerStart", "Practice start", "Where Practice runs begin. Endless and Daily Run always start at the beginning.", 0, 2000, 100, function (v) { return v ? "At " + v + " points" : "At the beginning"; }],
     ["runnerVolume", "Volume", "How loud Hightail's sounds are, when sound effects are on.", 0, 100, 10, function (v) { return v + "%"; }]].forEach(function (t) {
      var id = "settings-" + t[0];
      var out = el("output", { className: "setting__value", for: id });
      var range = el("input", { className: "range", type: "range", id: id, min: String(t[3]), max: String(t[4]), step: String(t[5]) });
      function show() {
        var v = readSettings()[t[0]];
        range.value = String(v);
        out.textContent = t[6](v);
        range.setAttribute("aria-valuetext", t[6](v));
      }
      range.addEventListener("input", function () {
        setSetting(t[0], Number(range.value));
        show();
      });
      syncers.push(show);
      var row = el("div", { className: "setting setting--stack" });
      row.appendChild(el("label", { className: "setting__label", for: id, text: t[1] }));
      row.appendChild(el("div", { className: "setting__hint", id: id + "-hint", text: t[2] }));
      range.setAttribute("aria-describedby", id + "-hint");
      row.appendChild(el("div", { className: "range-row" }, [range, out]));
      body.appendChild(row);
    });

    group("Profile");
    var nameWrap = el("div", { className: "setting setting--stack" });
    nameWrap.appendChild(el("label", { className: "setting__label", for: "settings-name", text: "Your name" }));
    nameWrap.appendChild(el("div", { className: "setting__hint", id: "settings-name-hint", text: "Used only for your greeting. Up to 20 characters, saved on this device." }));
    var nameInput = el("input", { className: "field", id: "settings-name", type: "text", maxlength: String(NAME_MAX), autocomplete: "given-name", spellcheck: "false", "aria-describedby": "settings-name-hint" });
    var saveName = el("button", { type: "button", className: "btn btn--sm", text: "Save" });
    var removeName = el("button", { type: "button", className: "btn btn--ghost btn--sm", text: "Remove" });
    nameWrap.appendChild(el("div", { className: "name-row" }, [nameInput, saveName, removeName]));
    function syncName() {
      var p = readProfile();
      nameInput.value = p.name;
      removeName.disabled = !p.name;
    }
    syncers.push(syncName);
    function commitName() {
      var clean = sanitizeName(nameInput.value);
      saveProfile({ name: clean, welcomed: true });
      syncName();
      toast(clean ? "Saved. Hi, " + clean + "!" : "Name removed");
    }
    saveName.addEventListener("click", commitName);
    nameInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        commitName();
      }
    });
    removeName.addEventListener("click", function () {
      saveProfile({ name: "", welcomed: true });
      syncName();
      toast("Name removed");
      nameInput.focus();
    });
    body.appendChild(nameWrap);

    // App: Install (Chrome and Chromebook), or how to add it on iPhone and
    // iPad. Hidden when there's nothing to offer, or inside the app.
    var appTitle = el("h3", { className: "settings__group", text: "App" });
    var installBtn = el("button", { type: "button", className: "btn btn--accent btn--sm", text: "Install app" });
    installBtn.addEventListener("click", promptInstall);
    var installRow = settingRow("Install " + REG.site.name, "It opens in its own window, works offline, and sits with your other apps.", installBtn);
    var iosRow = el("div", { className: "setting" }, [
      el("div", { className: "setting__text" }, [
        el("div", { className: "setting__label", text: "Add to Home Screen" }),
        el("div", { className: "setting__hint", text: "In Safari, tap Share, then Add to Home Screen, then Add. It opens full screen and works offline." })
      ])
    ]);
    body.appendChild(appTitle);
    body.appendChild(installRow);
    body.appendChild(iosRow);
    function syncInstall() {
      var inApp = isStandalone();
      installRow.hidden = inApp || !installPrompt;
      iosRow.hidden = inApp || !isIosSafari();
      appTitle.hidden = installRow.hidden && iosRow.hidden;
    }
    installWatchers.push(syncInstall);
    syncers.push(syncInstall);
    syncInstall();

    group("Data");
    var reset = el("button", { type: "button", className: "btn btn--danger btn--sm", text: "Reset all data" });
    reset.addEventListener("click", function () {
      confirmAction({
        title: "Reset all data?",
        text: "This deletes every stat, streak, saved puzzle, your name, and your settings on this device. It can't be undone.",
        confirmLabel: "Delete everything",
        danger: true
      }).then(function (yes) {
        if (!yes) return;
        store.clearAll();
        window.location.reload();
      });
    });
    body.appendChild(settingRow("Reset all data", "Start over with nothing saved.", reset));

    settingsDialog.onOpen = function () {
      syncers.forEach(function (fn) { fn(); });
    };
    document.addEventListener("cb:settings", function () {
      if (settingsDialog.el.open) syncers.forEach(function (fn) { fn(); });
    });
  }

  // ---------- Welcome popup (first visit, home page) ----------

  function maybeWelcome() {
    if (readProfile().welcomed) return;
    var d = createDialog("welcome", "Welcome to " + REG.site.name, { initialFocus: "#welcome-name" });
    d.body.appendChild(el("p", { className: "modal__lead", text: REG.games.length + " daily games, plus endless practice. Nothing to sign up for." }));
    var label = el("label", { for: "welcome-name", className: "setting__label welcome__label", text: "What should we call you?" });
    var input = el("input", { className: "field welcome__field", id: "welcome-name", type: "text", maxlength: String(NAME_MAX), autocomplete: "given-name", spellcheck: "false", placeholder: "Your first name", "aria-describedby": "welcome-hint" });
    var hint = el("p", { className: "setting__hint welcome__hint", id: "welcome-hint", text: "Optional. Up to 20 characters. It's only used to greet you and stays on this device." });
    var skip = el("button", { type: "button", className: "btn btn--ghost", text: "Skip" });
    var save = el("button", { type: "button", className: "btn", text: "Save name" });
    d.body.appendChild(label);
    d.body.appendChild(input);
    d.body.appendChild(hint);
    d.body.appendChild(el("div", { className: "modal__actions" }, [skip, save]));

    function finish(name) {
      saveProfile({ name: name, welcomed: true });
      d.close();
    }
    skip.addEventListener("click", function () { finish(""); });
    save.addEventListener("click", function () {
      var clean = sanitizeName(input.value);
      finish(clean);
      if (clean) toast("Nice to meet you, " + clean + "!");
    });
    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        save.click();
      }
    });
    // Closing with Escape or the X counts as skipping.
    d.onClose = function () {
      if (!readProfile().welcomed) saveProfile({ welcomed: true });
    };
    d.open();
  }

  // Private windows and some school setups block localStorage. Say so once,
  // so nobody is surprised when progress is gone after closing the tab.
  function storageWorks() {
    try {
      var k = PREFIX + "probe";
      window.localStorage.setItem(k, "1");
      window.localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }

  function storageNotice() {
    var main = document.querySelector(".main");
    if (!main || storageWorks()) return;
    var close = el("button", { type: "button", className: "icon-btn", "aria-label": "Dismiss", title: "Dismiss", html: icon("close") });
    var box = el("div", { className: "notice", role: "status" }, [
      el("p", { text: "This browser isn't letting " + REG.site.name + " save anything, so progress and settings will be lost when you close the tab." }),
      close
    ]);
    close.addEventListener("click", function () { box.remove(); });
    main.insertBefore(box, main.firstChild);
  }

  // ==========================================================================
  // Installed app: how the site is running, and offers to install it
  // ==========================================================================

  var standaloneQuery = window.matchMedia ? window.matchMedia("(display-mode: standalone)") : null;

  // True inside the installed app: Chrome and others report the display
  // mode; iPhone and iPad Safari set navigator.standalone.
  function isStandalone() {
    return !!(standaloneQuery && standaloneQuery.matches) || window.navigator.standalone === true;
  }

  // Safari on an iPhone or iPad, where the only way to install is Share >
  // Add to Home Screen. iPads asking for desktop sites say "Macintosh" but
  // have a touch screen. Other iOS browsers name themselves in the agent.
  function isIosSafari() {
    var ua = navigator.userAgent || "";
    var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return ios && /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo|YaBrowser|FBAN|FBAV|Instagram/.test(ua);
  }

  // Chrome (Chromebook, Android, desktop) offers to install through this
  // event. It's kept for the Install app button in Settings.
  var installPrompt = null;
  var installWatchers = [];

  function installChanged() {
    rootEl.setAttribute("data-display", isStandalone() ? "standalone" : "browser");
    installWatchers.forEach(function (fn) { fn(); });
  }

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    installPrompt = event;
    installChanged();
  });

  window.addEventListener("appinstalled", function () {
    installPrompt = null;
    installChanged();
  });

  if (standaloneQuery) {
    if (standaloneQuery.addEventListener) standaloneQuery.addEventListener("change", installChanged);
    else if (standaloneQuery.addListener) standaloneQuery.addListener(installChanged);
  }

  function promptInstall() {
    var event = installPrompt;
    if (!event) return;
    installPrompt = null;
    event.prompt();
    Promise.resolve(event.userChoice).then(function (choice) {
      if (choice && choice.outcome === "accepted") toast("Installing " + REG.site.name);
      installChanged();
    }).catch(function () { installChanged(); });
  }

  // iPhone and iPad Safari, not yet installed: a one-time note on the home
  // page on how to add the site to the Home Screen. Closing it hides it
  // for good on this device.
  var HINT_KEY = "install-hint";

  function installHint() {
    var main = document.querySelector(".main");
    if (!main || isStandalone() || !isIosSafari() || store.get(HINT_KEY, null) === "dismissed") return;
    var close = el("button", { type: "button", className: "icon-btn", "aria-label": "Dismiss", title: "Dismiss", html: icon("close") });
    var text = el("p", {}, [
      el("strong", { text: "Play " + REG.site.name + " like an app. " }),
      document.createTextNode("Tap Share "),
      el("span", { className: "install-hint__icon", "aria-hidden": "true", html: icon("share") }),
      document.createTextNode(", then Add to Home Screen, then Add.")
    ]);
    var box = el("div", { className: "notice install-hint", role: "note" }, [text, close]);
    close.addEventListener("click", function () {
      store.set(HINT_KEY, "dismissed");
      box.remove();
    });
    main.insertBefore(box, main.firstChild);
  }

  // ==========================================================================
  // Installed app: offline play and updates (the service worker is sw.js)
  // ==========================================================================

  // Service workers need a secure page: HTTPS, or this computer while
  // developing. Opened from a folder (file://), the site runs without one.
  function workerAllowed() {
    var host = window.location.hostname;
    return "serviceWorker" in navigator &&
      (window.location.protocol === "https:" || host === "localhost" || host === "127.0.0.1" || host === "[::1]");
  }

  var updateApproved = false;
  var updateBar = null;

  // "Update available": a new version has downloaded and is waiting. It
  // takes over only when the player taps Reload, so nothing changes in
  // the middle of a game. "Not now" hides the bar until the next page.
  function showUpdate(worker) {
    if (updateBar) return;
    var reload = el("button", { type: "button", className: "btn btn--accent btn--sm", text: "Reload" });
    var later = el("button", { type: "button", className: "icon-btn", "aria-label": "Not now", title: "Not now", html: icon("close") });
    updateBar = el("div", { className: "app-update", role: "status" }, [
      el("p", { className: "app-update__text", text: "Update available." }),
      reload,
      later
    ]);
    reload.addEventListener("click", function () {
      updateApproved = true;
      reload.disabled = true;
      worker.postMessage({ type: "SKIP_WAITING" });
    });
    later.addEventListener("click", function () {
      updateBar.remove();
    });
    document.body.appendChild(updateBar);
  }

  function registerWorker() {
    if (!workerAllowed()) return;
    var sw = navigator.serviceWorker;
    // The new version took over after the player tapped Reload: load the
    // page again from it. (The first install also takes over, quietly.)
    // If Reload was tapped in another tab, this tab's bar goes: the update
    // is done, and its next page comes from the new version.
    var reloading = false;
    sw.addEventListener("controllerchange", function () {
      if (!updateApproved) {
        if (updateBar) updateBar.remove();
        return;
      }
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
    sw.register(BASE + "sw.js").then(function (reg) {
      var watch = function (worker) {
        if (!worker) return;
        worker.addEventListener("statechange", function () {
          if (worker.state === "installed" && sw.controller) showUpdate(worker);
        });
      };
      if (reg.waiting && sw.controller) showUpdate(reg.waiting);
      watch(reg.installing);
      reg.addEventListener("updatefound", function () { watch(reg.installing); });
      // An installed app can stay open for days: look for a new version
      // when it comes back to the screen, at most every 30 minutes.
      var lastCheck = Date.now();
      document.addEventListener("visibilitychange", function () {
        if (document.hidden || Date.now() - lastCheck < 30 * 60 * 1000) return;
        lastCheck = Date.now();
        reg.update().catch(function () {});
      });
    }).catch(function () {
      // Offline play is a bonus: the site works the same without it.
    });
  }

  function initShell(options) {
    var opts = options || {};
    applySettings();
    buildBackdrop();
    buildSettings();
    buildGamesSheet(opts.gameId);
    buildNav(opts.page || "", opts.gameId);
    syncNavMode();
    buildFooter();
    storageNotice();
    if (opts.page === "home") installHint();
    installChanged();
    injectIcons();
    registerWorker();
  }

  // ==========================================================================
  // Game frame
  // ==========================================================================

  /*
   * CB.game.setup(options) builds the header, help, and stats for a game page
   * and handles daily vs practice, first-visit help, and results.
   *
   * options:
   *   id           Registry id
   *   helpBuild    function (bodyElement) that fills the how-to-play popup
   *   distTitle    Heading for the distribution chart
   *   distLabels   Labels for each distribution bucket
   *   tools        [{ id, label, icon, onClick, title }] extra header buttons
   *   onMode       function (mode) called when the player switches modes
   *   onNewDay     function (day) called after midnight in daily mode
   *   practiceNote Text under the practice result (optional)
   *   onPractice   function () that starts a new practice puzzle
   *   canSwitch    function () returning false while switching modes
   *                would interrupt something (optional)
   *   scored       true for games that end with a score rather than a win
   *                or loss. Stats then show Played, Best, Average, and the
   *                streak; any finished daily keeps the streak going. Pass
   *                score (and won: true) to frame.finish.
   *   lowerBetter  with scored, true when a lower score is better, such as
   *                a total time. Best is then the lowest.
   *   formatScore  with scored, function (n) that writes a score for the
   *                stats panel, such as "3:05" for seconds (optional)
   *   bestLabel    with scored, the label under the best score (optional,
   *                "Best score" by default)
   *   practiceName Name of the second mode's tab and results (optional,
   *                "Practice" by default)
   *   practiceAgain Label of the stats panel's start-again button (optional,
   *                "New practice puzzle" by default)
   *   statsExtra   function (body, result) that adds the game's own section
   *                at the end of the stats panel (optional)
   *   statsBody    function (body, result) that draws the stats panel's
   *                record in place of the standard one, for games that keep
   *                several records (optional; statsExtra still follows)
   */
  // The tab a game was last left on, or its default if none was saved
  // (or what was saved is unreadable).
  function savedMode(id, fallback) {
    var m = store.get(id + ":mode", fallback);
    return m === "daily" || m === "practice" ? m : fallback;
  }

  function setupGame(options) {
    var game = findGame(options.id);
    if (!game) throw new Error("Unknown game " + options.id);
    var buckets = options.distLabels.length;
    rootEl.style.setProperty("--accent", game.accent);
    document.title = game.name + " | " + REG.site.name;

    var frame = {
      game: game,
      // Most games open on the daily puzzle; a game can open on its other
      // tab instead (defaultMode "practice") until the player picks one.
      mode: savedMode(game.id, options.defaultMode === "practice" ? "practice" : "daily"),
      today: dayNumber(new Date()),
      buckets: buckets,
      finished: null // the last result, while its puzzle is on screen
    };

    // ---------- Header ----------
    var head = document.querySelector("[data-game-head]");
    head.innerHTML = "";
    var glyph = el("span", { className: "game-head__glyph", html: icon("g-" + game.id) });
    var titleBox = el("div", { className: "game-head__titles" }, [
      el("h1", { className: "game-head__name", text: game.name }),
      el("p", { className: "game-head__label", "data-puzzle-label": "" })
    ]);
    var modes = el("div", { className: "segmented game-head__modes", role: "group", "aria-label": "Puzzle mode" });
    var modeButtons = {};
    var practiceName = options.practiceName || "Practice";
    [["daily", "Daily"], ["practice", practiceName]].forEach(function (m) {
      var b = el("button", { type: "button", text: m[1], "data-mode": m[0] });
      b.addEventListener("click", function () { setMode(m[0]); });
      modeButtons[m[0]] = b;
      modes.appendChild(b);
    });
    // Tools sit in three groups: the game's own actions, then the quiet
    // end-the-puzzle action, then help and stats.
    var tools = el("div", { className: "game-head__tools" });
    var actionGroup = el("div", { className: "tool-group" });
    var endGroup = el("div", { className: "tool-group tool-group--end" });
    var metaGroup = el("div", { className: "tool-group tool-group--meta" });
    frame.toolButtons = {};
    (options.tools || []).forEach(function (t) {
      var b = el("button", { type: "button", className: "tool-btn" + (t.iconOnly ? " tool-btn--icon" : "") + (t.quiet ? " tool-btn--quiet" : ""), title: t.title || t.label, "aria-label": t.iconOnly ? t.label : null, html: icon(t.icon) });
      if (!t.iconOnly) b.appendChild(el("span", { className: "tool-btn__text", text: t.label }));
      b.addEventListener("click", t.onClick);
      frame.toolButtons[t.id] = b;
      (t.quiet ? endGroup : actionGroup).appendChild(b);
    });
    var helpBtn = el("button", { type: "button", className: "icon-btn", "aria-label": "How to play", title: "How to play", html: icon("help") });
    var statsBtn = el("button", { type: "button", className: "icon-btn", "aria-label": "Statistics", title: "Statistics", html: icon("stats") });
    // Focus mode hides the sidebar so the board gets the whole screen.
    var focusBtn = el("button", { type: "button", className: "icon-btn game-head__focus", "aria-label": "Focus mode", title: "Focus mode: hide the sidebar", html: icon("focus") });
    var focusPref = store.get("focus", false) === true;
    function syncFocus() {
      rootEl.setAttribute("data-focus", focusPref ? "on" : "off");
      focusBtn.setAttribute("aria-pressed", String(focusPref));
    }
    focusBtn.addEventListener("click", function () {
      focusPref = !focusPref;
      store.set("focus", focusPref);
      syncFocus();
      window.dispatchEvent(new Event("resize"));
    });
    syncFocus();
    metaGroup.appendChild(focusBtn);
    metaGroup.appendChild(helpBtn);
    metaGroup.appendChild(statsBtn);
    [actionGroup, endGroup, metaGroup].forEach(function (g) {
      if (g.childNodes.length) tools.appendChild(g);
    });
    head.appendChild(el("div", { className: "game-head__id" }, [glyph, titleBox]));
    head.appendChild(modes);
    head.appendChild(tools);

    var labelEl = head.querySelector("[data-puzzle-label]");
    frame.setLabel = function (text) { labelEl.textContent = text; };

    // ---------- Progress ----------
    // A thin bar along the bottom of the header. Games call
    // frame.setProgress(done, total); pass total 0 to hide it.
    var progress = el("div", { className: "game-progress", role: "progressbar", "aria-label": "Puzzle progress", "aria-valuemin": "0", "aria-valuemax": "100", hidden: "" }, [el("span", { className: "game-progress__fill" })]);
    head.appendChild(progress);
    var lastPct = -1;
    frame.setProgress = function (done, total) {
      if (!total) {
        progress.hidden = true;
        return;
      }
      var pct = Math.max(0, Math.min(100, Math.round((100 * done) / total)));
      progress.hidden = false;
      progress.setAttribute("aria-valuenow", String(pct));
      progress.setAttribute("aria-valuetext", done + " of " + total);
      progress.firstChild.style.setProperty("--pct", pct + "%");
      if (pct !== lastPct && frame.mode === "daily") {
        var cur = store.get(game.id + ":today", null);
        if (isObject(cur) && cur.day === frame.today && cur.status === "playing") {
          cur.progress = pct;
          store.set(game.id + ":today", cur);
          lastPct = pct;
        }
      }
    };

    // ---------- Pause ----------
    // Timed games call frame.enablePause(). Pausing hides the board (so the
    // clock can't be beaten by peeking) and stops the clock.
    frame.paused = false;
    frame.enablePause = function (opts) {
      var pauseBtn = el("button", { type: "button", className: "tool-btn tool-btn--icon", "aria-label": "Pause", title: "Pause", html: icon("pause") });
      actionGroup.insertBefore(pauseBtn, actionGroup.firstChild);
      if (!actionGroup.parentNode) tools.insertBefore(actionGroup, tools.firstChild);
      var stage = document.querySelector("#stage");
      var resume = el("button", { type: "button", className: "btn btn--accent", html: icon("play") });
      resume.appendChild(el("span", { text: "Resume" }));
      var cover = el("div", { className: "stage-message pause-cover", role: "region", "aria-label": "Paused", hidden: "" }, [
        el("h2", { className: "pause-cover__title", text: "Paused" }),
        el("p", { text: "The clock is stopped and the puzzle is hidden until you come back." }),
        resume
      ]);
      stage.parentNode.insertBefore(cover, stage.nextSibling);
      function set(on) {
        if (on === frame.paused) return;
        frame.paused = on;
        stage.hidden = on;
        cover.hidden = !on;
        pauseBtn.innerHTML = icon(on ? "play" : "pause");
        pauseBtn.setAttribute("aria-label", on ? "Resume" : "Pause");
        pauseBtn.title = on ? "Resume" : "Pause";
        if (on) {
          resume.focus();
          if (opts && opts.onPause) opts.onPause();
        } else {
          window.dispatchEvent(new Event("resize"));
          if (opts && opts.onResume) opts.onResume();
        }
      }
      pauseBtn.addEventListener("click", function () { set(!frame.paused); });
      resume.addEventListener("click", function () { set(false); });
      frame.setPaused = set;
      frame.syncPause = function (canPause) {
        pauseBtn.disabled = !canPause;
        if (!canPause) set(false);
      };
    };
    frame.setPaused = function () {};
    frame.syncPause = function () {};

    function syncModeButtons() {
      Object.keys(modeButtons).forEach(function (k) {
        modeButtons[k].setAttribute("aria-pressed", String(k === frame.mode));
      });
    }
    syncModeButtons();

    function setMode(mode) {
      if (mode === frame.mode) return;
      // Games can block switching for a moment (for example mid-animation).
      if (options.canSwitch && !options.canSwitch()) return;
      frame.mode = mode;
      store.set(game.id + ":mode", mode);
      syncModeButtons();
      frame.finished = null;
      options.onMode(mode);
    }
    frame.setMode = setMode;

    frame.dailyLabel = function () {
      return "No. " + (frame.today + 1) + ", " + dateLabel(new Date());
    };

    // ---------- Help ----------
    var help = createDialog(game.id + "-help", "How to play " + game.name);
    help.onOpen = function () {
      help.body.innerHTML = "";
      options.helpBuild(help.body);
    };
    helpBtn.addEventListener("click", function () { help.open(); });
    frame.help = help;

    // ---------- Stats and results ----------
    var statsDlg = createDialog(game.id + "-stats", "Statistics");
    var countdownTimer = null;
    frame.statsDialog = statsDlg;

    function showScore(n) {
      return typeof options.formatScore === "function" ? options.formatScore(n) : n;
    }

    function statBox(value, label) {
      return el("div", { className: "stat" }, [
        el("span", { className: "stat__value", text: String(value) }),
        el("span", { className: "stat__label", text: label })
      ]);
    }

    function renderStats(result) {
      var body = statsDlg.body;
      body.innerHTML = "";
      var stats = loadStats(game.id, buckets);

      if (result) {
        var hero = el("div", { className: "result-hero" }, [
          el("p", { className: "result-hero__title", text: result.title }),
          result.text ? el("p", { className: "result-hero__text", text: result.text }) : null
        ]);
        if (result.reveal) hero.appendChild(result.reveal);
        var chips = el("div", { className: "result-chips" });
        if (result.mode === "daily" && result.won) {
          var streak = visibleStreak(stats, frame.today);
          if (streak > 0) {
            chips.appendChild(el("span", { className: "result-chip result-chip--streak", html: icon("flame") }, [
              el("span", { text: streak === 1 ? "1-day streak" : streak + "-day streak" })
            ]));
          }
        }
        if (typeof result.seconds === "number") {
          chips.appendChild(el("span", { className: "result-chip", html: icon("clock") }, [
            el("span", { text: formatClock(result.seconds) })
          ]));
        }
        if (chips.childNodes.length) hero.appendChild(chips);
        body.appendChild(hero);
      }

      if (typeof options.statsBody === "function") {
        options.statsBody(body, result || null);
      } else if (!result || result.mode === "daily") {
        var row = el("div", { className: "stat-row" }, options.scored ? [
          statBox(stats.played, "Played"),
          statBox(stats.best === null ? "–" : showScore(stats.best), options.bestLabel || "Best score"),
          statBox(stats.played ? showScore(core.averageScore(stats)) : 0, "Average"),
          statBox(visibleStreak(stats, frame.today), "Current streak")
        ] : [
          statBox(stats.played, "Played"),
          statBox(winPercent(stats), "Win %"),
          statBox(visibleStreak(stats, frame.today), "Current streak"),
          statBox(stats.maxStreak, "Max streak")
        ]);
        body.appendChild(row);
        body.appendChild(el("h3", { className: "section-title", text: options.distTitle }));
        if (!stats.wins) {
          body.appendChild(el("p", { className: "empty-note", text: options.scored ? "Finish a daily game to start your chart." : "Win a daily puzzle to start your chart." }));
        } else {
          var most = Math.max.apply(null, stats.dist) || 1;
          var list = el("ol", { className: "dist" });
          stats.dist.forEach(function (count, i) {
            var current = result && result.mode === "daily" && result.won && result.bucket === i;
            var bar = el("span", { className: "dist__bar" });
            bar.style.width = "calc((100% - 3em) * " + (count / most) + ")";
            list.appendChild(el("li", { className: "dist__row" + (current ? " dist__row--current" : "") }, [
              el("span", { className: "dist__label", text: options.distLabels[i] }),
              el("span", { className: "dist__track" }, [bar, el("span", { className: "dist__count", text: String(count) })])
            ]));
          });
          body.appendChild(list);
        }
        body.appendChild(el("p", { className: "setting__hint", text: "Stats and streaks count daily puzzles only." }));
      }

      if (typeof options.statsExtra === "function") options.statsExtra(body, result || null);

      var dailyDone = frame.mode === "daily" && dailyStatus(game.id, frame.today).status !== "new" && dailyStatus(game.id, frame.today).status !== "playing";
      var foot = el("div", { className: "result-foot" });
      var left = el("div");
      var actions = el("div", { className: "result-actions" });
      if (frame.mode === "daily" && dailyDone) {
        left.appendChild(el("div", { className: "countdown__label", text: "Next daily puzzle in" }));
        left.appendChild(el("div", { className: "countdown__time", "data-countdown": "", text: formatCountdown(msUntilMidnight()) }));
      } else if (frame.mode === "daily") {
        left.appendChild(el("p", { className: "setting__hint", text: "Finish today's puzzle to see the countdown and share your result." }));
      }
      if (frame.finished && frame.finished.share) {
        var shareBtn = el("button", { type: "button", className: "btn btn--accent", html: icon("share") });
        shareBtn.insertBefore(el("span", { text: "Share" }), shareBtn.firstChild);
        shareBtn.addEventListener("click", function () {
          copyText(frame.finished.share).then(function () {
            toast("Result copied. Paste it anywhere.", 1800);
          }, function () {
            toast("Couldn't copy. Try again.", 1800);
          });
        });
        actions.appendChild(shareBtn);
      }
      if (frame.mode === "practice" && options.onPractice) {
        var again = el("button", { type: "button", className: "btn" + (frame.finished && frame.finished.share ? " btn--ghost" : ""), html: icon("refresh") });
        again.insertBefore(el("span", { text: options.practiceAgain || "New practice puzzle" }), again.firstChild);
        again.addEventListener("click", function () {
          statsDlg.close();
          options.onPractice();
        });
        actions.appendChild(again);
      }
      if (left.childNodes.length || actions.childNodes.length) {
        foot.appendChild(left);
        foot.appendChild(actions);
        body.appendChild(foot);
      }
    }

    function tick() {
      var node = statsDlg.body.querySelector("[data-countdown]");
      if (node) node.textContent = formatCountdown(msUntilMidnight());
    }

    frame.openStats = function (result) {
      statsDlg.setTitle(result ? (result.mode === "practice" ? practiceName + " result" : "Today's result") : "Statistics");
      statsDlg.onOpen = function () {
        renderStats(result || null);
        window.clearInterval(countdownTimer);
        countdownTimer = window.setInterval(tick, 1000);
      };
      statsDlg.open();
    };
    statsDlg.onClose = function () {
      window.clearInterval(countdownTimer);
      countdownTimer = null;
    };
    statsBtn.addEventListener("click", function () {
      frame.openStats(frame.finished && frame.finished.mode === frame.mode ? frame.finished : null);
    });

    /*
     * Call when a puzzle ends.
     *   won, bucket (distribution index), share (text), title, text,
     *   reveal (optional element), slot (for games with several daily
     *   puzzles), detail (short status for the home page), silent (true
     *   when restoring a finished puzzle after a refresh: no sound,
     *   confetti, or popup), delay (ms before the popup), celebrate
     *   (false: a finished but poor run, so no confetti or win sound)
     */
    frame.finish = function (result) {
      var r = {
        mode: frame.mode,
        won: !!result.won,
        bucket: result.bucket,
        share: result.share || "",
        title: result.title,
        text: result.text || "",
        reveal: result.reveal || null,
        seconds: typeof result.seconds === "number" ? result.seconds : null
      };
      frame.finished = r;
      if (frame.mode === "daily") {
        recordStats(game.id, buckets, { day: frame.today, won: r.won, bucket: r.bucket, slot: result.slot, score: typeof result.score === "number" ? result.score : undefined, lowerBetter: options.lowerBetter === true });
        if (result.detail !== false) saveDailyStatus(game.id, frame.today, r.won ? "won" : "lost", result.detail || "");
      }
      if (result.silent) return;
      if (r.won && result.celebrate === false) {
        playSound("select");
      } else if (r.won) {
        playSound("win");
        window.setTimeout(function () { confetti([game.accent, "#FFB938", "#FF5C8A", "#45E3D3"]); }, 150);
      } else {
        playSound("lose");
      }
      window.setTimeout(function () {
        if (!anyDialogOpen()) frame.openStats(r);
      }, typeof result.delay === "number" ? result.delay : 1100);
    };

    // Marks today's daily puzzle as started, for the home page.
    frame.markPlaying = function (detail) {
      if (frame.mode !== "daily") return;
      var cur = dailyStatus(game.id, frame.today);
      if (cur.status === "won" || cur.status === "lost") return;
      saveDailyStatus(game.id, frame.today, "playing", detail || "In progress");
    };

    frame.clearFinished = function () {
      frame.finished = null;
    };

    // Practice share/heading helpers
    frame.shareTitle = function (extra) {
      var label = frame.mode === "daily" ? "No. " + (frame.today + 1) : practiceName;
      return REG.site.name + " " + game.name + " " + label + (extra ? " " + extra : "");
    };
    frame.shareUrl = function () {
      return /^https?:$/.test(window.location.protocol) ? window.location.origin + window.location.pathname : "";
    };
    frame.hardMode = function () {
      return readSettings().hardMode;
    };

    // ---------- Midnight ----------
    dayWatchers.push(function (day) {
      frame.today = day;
      if (frame.mode === "daily" && options.onNewDay) {
        frame.finished = null;
        options.onNewDay(day);
        toast("A new daily puzzle is ready", 2200);
      }
    });

    // ---------- First visit ----------
    frame.firstVisit = function () {
      if (store.get(game.id + ":help-seen", false) === true) return false;
      store.set(game.id + ":help-seen", true);
      help.open();
      return true;
    };

    return frame;
  }

  // True when a page-level keyboard shortcut should be ignored because the
  // player is typing in a field, a dialog is open, or a modifier is held.
  function shouldIgnoreKey(event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return true;
    if (anyDialogOpen()) return true;
    var t = event.target;
    return !!(t && t.closest && t.closest("input, textarea, select, [contenteditable]"));
  }

  // True when focus is on a button or link (Enter should press it).
  function onControl(event, except) {
    var t = event.target;
    return !!(t && t !== except && t.closest && t.closest("button, a, [role='button']"));
  }

  // ==========================================================================
  // Export
  // ==========================================================================

  applySettings();

  window.CB = {
    registry: REG,
    base: BASE,
    store: store,
    settings: { get: readSettings, set: setSetting, reducedMotion: reducedMotion },
    profile: { get: readProfile, save: saveProfile, sanitize: sanitizeName, MAX: NAME_MAX },
    time: {
      dayNumber: dayNumber,
      msUntilMidnight: msUntilMidnight,
      formatCountdown: formatCountdown,
      formatClock: formatClock,
      greeting: greeting,
      greetingWord: greetingWord,
      dateLabel: dateLabel,
      onNewDay: function (fn) { dayWatchers.push(fn); }
    },
    rng: { hash: hashString, mulberry32: mulberry32, shuffle: shuffle, pick: pick, randInt: randInt, newSeed: newSeed },
    ui: {
      el: el,
      icon: icon,
      brandMark: brandMark,
      injectIcons: injectIcons,
      dialog: createDialog,
      anyDialogOpen: anyDialogOpen,
      confirm: confirmAction,
      toast: toast,
      announce: announce,
      copy: copyText,
      setFocusFallback: function (node) { focusFallback = node; },
      shouldIgnoreKey: shouldIgnoreKey,
      onControl: onControl
    },
    sound: { play: playSound },
    fx: { animate: animate, shake: shake, pop: pop, confetti: confetti },
    stats: { load: loadStats, clean: cleanStats, apply: applyResult, record: recordStats, visibleStreak: visibleStreak, winPercent: winPercent, activeDays: activeDays, activeStreak: core.activeStreak },
    daily: { status: dailyStatus, save: saveDailyStatus },
    findGame: findGame,
    gameGroups: gameGroups,
    gameUrl: gameUrl,
    shell: { init: initShell, welcome: maybeWelcome },
    app: { standalone: isStandalone, iosSafari: isIosSafari, canInstall: function () { return !!installPrompt; }, install: promptInstall },
    game: { setup: setupGame }
  };
})();
