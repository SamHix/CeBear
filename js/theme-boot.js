/*
 * Runs in <head> before the page draws, so saved settings apply without a
 * flash of the wrong theme or sidebar. js/cebear.js keeps these attributes
 * in sync afterwards (including when the device theme changes).
 */
(function () {
  "use strict";
  function read(key) {
    try {
      return JSON.parse(window.localStorage.getItem("cebear:v1:" + key));
    } catch (e) {
      return null;
    }
  }
  var s = read("settings");
  if (!s || typeof s !== "object") s = {};
  var root = document.documentElement;
  var media = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };

  var theme = s.theme === "light" || s.theme === "system" ? s.theme : "dark";
  if (theme === "system") theme = media("(prefers-color-scheme: light)") ? "light" : "dark";
  root.setAttribute("data-theme", theme);
  // The browser and installed-app title bar follow the theme in use, not
  // just the device's light or dark setting (the site defaults to dark).
  // js/cebear.js keeps these in step when the theme changes.
  var bar = theme === "light" ? "#F3F1FB" : "#14102A";
  var metas = document.querySelectorAll('meta[name="theme-color"]');
  for (var i = 0; i < metas.length; i++) metas[i].setAttribute("content", bar);
  root.setAttribute("data-colorblind", s.colorblind === true ? "on" : "off");
  root.setAttribute("data-focus", read("focus") === true ? "on" : "off");
  root.setAttribute("data-hide-timer", s.hideTimer === true ? "on" : "off");
  root.setAttribute("data-motion", (typeof s.reduceMotion === "boolean" ? s.reduceMotion : media("(prefers-reduced-motion: reduce)")) ? "reduce" : "full");

  // Sidebar: icons only when the player collapsed it, or by default on
  // screens narrower than 1180px. Phones use the bottom bar instead.
  var nav = read("nav");
  var wide = window.innerWidth >= 1180;
  var rail = window.innerWidth >= 720 && (nav === "collapsed" || (nav !== "expanded" && !wide));
  root.setAttribute("data-sidebar", rail ? "rail" : "full");
})();
