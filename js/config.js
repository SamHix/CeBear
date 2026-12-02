/*
 * Site settings: the name shown in the header, the subjects games are
 * sorted into, and the grade bands teachers can filter by.
 *
 * Each subject's `color` is used for its folder tab. Pick a color dark
 * enough for white text to stay readable (run `npm run check` to verify).
 */
(function (root) {
  var config = {
    siteName: "Flashlight Fables",
    subjects: [
      { id: "math", name: "Math", color: "#2459D6" },
      { id: "reading", name: "Reading & writing", color: "#C8323A" },
      { id: "science", name: "Science", color: "#13795B" },
      { id: "social-studies", name: "Social studies", color: "#B4500E" },
      { id: "typing", name: "Typing & computers", color: "#6A48D7" },
      { id: "logic", name: "Logic & puzzles", color: "#0E6F7E" },
      { id: "art-music", name: "Art & music", color: "#AD2F73" }
    ],
    gradeBands: [
      { id: "K-2", name: "K–2" },
      { id: "3-5", name: "3–5" },
      { id: "6-8", name: "6–8" },
      { id: "9-12", name: "9–12" }
    ]
  };

  if (typeof module === "object" && module.exports) {
    module.exports = config;
  } else {
    root.FF_CONFIG = config;
  }
})(typeof self !== "undefined" ? self : this);
