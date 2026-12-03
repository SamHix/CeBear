/*
 * Nibble puzzles: 5 x 5 crosswords. Each grid is five rows of lowercase
 * letters, with "#" for a black square. Clues come from data/clues.js;
 * every answer needs one there (or in a `clues` object on the puzzle).
 * See js/crossword-core.js for the full format.
 *
 * Daily puzzles go through this list in order, one per day.
 */
(function (root) {
  var puzzles = [
    { grid: ["##hat", "tribe", "halls", "inlet", "sky##"] },
    { grid: ["ill##", "noise", "tonal", "opens", "##see"] },
    { grid: ["#drop", "#ripe", "woven", "ever#", "beta#"] },
    { grid: ["poll#", "ocean", "scare", "tusks", "#rest"] },
    { grid: ["lost#", "ethic", "shame", "seven", "#rest"] },
    { grid: ["#loan", "large", "index", "scent", "pert#"] },
    { grid: ["share", "talon", "about", "rinse", "steer"] },
    { grid: ["risk#", "until", "space", "hulks", "#test"] },
    { grid: ["two##", "arrow", "badge", "spell", "##red"] },
    { grid: ["line#", "adult", "nerve", "eases", "#lest"] },
    { grid: ["#has#", "guppy", "ample", "galas", "#net#"] },
    { grid: ["five#", "ideal", "tinge", "souls", "#meet"] },
    { grid: ["#feel", "heavy", "anger", "scene", "hers#"] },
    { grid: ["#sold", "tower", "olive", "renew", "edge#"] },
    { grid: ["#stub", "#menu", "windy", "else#", "deer#"] },
    { grid: ["#care", "solid", "along", "gouge", "ends#"] },
    { grid: ["#half", "belie", "alive", "sleet", "sons#"] },
    { grid: ["#plan", "#hale", "cadet", "user#", "tent#"] },
    { grid: ["host#", "autos", "stall", "hello", "#rest"] },
    { grid: ["##arm", "spree", "algae", "fault", "eye##"] },
    { grid: ["two##", "harps", "undue", "stern", "##red"] },
    { grid: ["##one", "panel", "alias", "store", "ton##"] },
    { grid: ["#per#", "foxed", "altar", "tardy", "#ray#"] },
    { grid: ["##yes", "stole", "house", "inner", "peg##"] },
    { grid: ["own##", "neigh", "uncle", "steel", "##red"] },
    { grid: ["#row#", "hewed", "inner", "seedy", "#wry#"] },
    { grid: ["camp#", "user#", "tides", "#disk", "#easy"] },
    { grid: ["soon#", "atlas", "chime", "seven", "#rest"] },
    { grid: ["#home", "vowel", "amiss", "sense", "edgy#"] },
    { grid: ["#low#", "filet", "under", "needy", "#dry#"] },
    { grid: ["each#", "cheap", "heave", "oases", "#dent"] },
    { grid: ["off##", "plugs", "eerie", "nerve", "##yes"] },
    { grid: ["##say", "spice", "arena", "fever", "eye##"] },
    { grid: ["#ice#", "trunk", "horde", "envoy", "#yew#"] },
    { grid: ["##win", "scare", "canoe", "amend", "red##"] }
  ];
  if (typeof module === "object" && module.exports) module.exports = puzzles;
  else root.CB_NIBBLE_PUZZLES = puzzles;
})(typeof self !== "undefined" ? self : this);
