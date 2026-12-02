/*
 * Runs in <head> before the page draws, so saved settings apply without a
 * flash of the wrong theme. js/cebear.js keeps these attributes in sync later.
 */
(function () {
  "use strict";
  var s = {};
  try {
    s = JSON.parse(window.localStorage.getItem("cebear:v1:settings")) || {};
  } catch (e) {
    s = {};
  }
  if (!s || typeof s !== "object") s = {};
  var root = document.documentElement;
  var systemReduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  root.setAttribute("data-theme", s.theme === "light" ? "light" : "dark");
  root.setAttribute("data-colorblind", s.colorblind === true ? "on" : "off");
  root.setAttribute("data-motion", (typeof s.reduceMotion === "boolean" ? s.reduceMotion : systemReduce) ? "reduce" : "full");
})();
