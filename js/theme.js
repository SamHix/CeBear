// Runs in <head> so the saved theme is applied before the page paints.
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem("ff-theme");
  } catch (e) {}
  if (theme !== "light" && theme !== "dark") {
    theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.setAttribute("data-theme", theme);
})();
