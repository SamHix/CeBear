// Runs in <head> so the saved theme and colors apply before the page paints.
(function () {
  var s = {};
  try {
    s = JSON.parse(localStorage.getItem("bb:v1:settings")) || {};
  } catch (e) {}
  var dark = typeof s.dark === "boolean" ? s.dark : !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  document.documentElement.setAttribute("data-contrast", s.highContrast ? "high" : "normal");
})();
