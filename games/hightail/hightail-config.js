/*
 * Hightail settings. Every number the game plays by is here; the core,
 * the solver, the bot and the tests read them.
 *
 * Units: logical pixels and seconds. The view is VIEW.w × VIEW.h with the
 * ground at VIEW.ground (y grows downward on screen). Heights in the
 * simulation are measured UP from the ground: 0 is standing on it.
 *
 * Jump, with these numbers:
 *   a tap (released at once) rises about 120 px, a full hold about 210 px;
 *   a full jump is in the air about 0.78 s.
 */
(function (root) {
  "use strict";

  var config = {
    VIEW: { w: 1000, h: 360, ground: 300 },
    BEAR_X: 110,             // where the bear's back edge sits in the view

    STEP: 1 / 120,           // fixed simulation step
    MAX_FRAME: 0.1,          // a longer frame (a throttled tab) is clamped

    // Speed depends only on distance: v(d) = √(v0² + 2·a·d), up to max.
    SPEED: { start: 380, accel: 9, max: 920 },
    PX_PER_POINT: 40,        // score is distance ÷ 40
    MILESTONE: 100,          // a chime every 100 points

    JUMP: {
      gravity: 3000,
      v0: 900,               // upward speed at takeoff
      holdGravity: 0.45,     // gravity × this while the key is held, rising
      holdMin: 0.08,         // a tap still counts as held this long
      holdMax: 0.18,         // the most the hold can last
      cutV: 560,             // letting go early caps upward speed here
      fastFall: 2.6,         // gravity × this holding Down in the air
      buffer: 0.12           // a jump pressed this soon before landing happens on landing
    },

    // Hitboxes (inset about 15% from what's drawn): w × h, from the bear's
    // back edge forward and from its feet up.
    BEAR: {
      run: { w: 46, h: 50 },
      duck: { w: 62, h: 30 },
      jump: { w: 44, h: 46 }
    },

    // Obstacle hitboxes: w wide, from bottom to top above the ground.
    // top: null reaches the top of the view (a hanging branch).
    // need: what gets past it: "jump", "duck" (or jump, for a bird low
    // enough to clear), or "none" (a high bird you run under).
    OBSTACLES: {
      "log-s":  { w: 42, bottom: 0, top: 28, need: "jump", ground: true, small: true },
      "rock-s": { w: 34, bottom: 0, top: 30, need: "jump", ground: true, small: true },
      "log-l":  { w: 66, bottom: 0, top: 32, need: "jump", ground: true },
      "rock-l": { w: 46, bottom: 0, top: 42, need: "jump", ground: true },
      "stump":  { w: 30, bottom: 0, top: 50, need: "jump", ground: true },
      "bird-high": { w: 40, bottom: 80, top: 104, need: "none" },
      "bird-mid":  { w: 40, bottom: 38, top: 62, need: "duck" },
      "bird-low":  { w: 40, bottom: 4, top: 30, need: "jump" },
      "branch":    { w: 84, bottom: 38, top: null, need: "duck" }
    },
    GROUP_SPACE: [6, 14],    // space between obstacles in a group

    // Spawning. Each group gets room for a full jump plus a reaction time
    // at the speed where it stands, plus its own width, plus a random
    // share of extra room.
    SPAWN: {
      firstAt: 900,          // the first obstacle, in px from the start
      reaction: 0.18,        // s
      unduck: 0.12,          // s more after a group you duck under
      extra: [0.15, 0.9],    // extra room, in seconds at that speed
      // What appears from a score on: kinds and group sizes.
      stages: [
        { from: 0,   ground: ["log-s", "rock-s"], sizes: [1] },
        { from: 200, ground: ["log-s", "rock-s", "log-l", "rock-l"], sizes: [1, 1, 2] },
        { from: 350, ground: ["log-s", "rock-s", "log-l", "rock-l", "stump"], sizes: [1, 1, 2], air: ["bird-high"], airShare: 0.15 },
        { from: 500, ground: ["log-s", "rock-s", "log-l", "rock-l", "stump"], sizes: [1, 2, 2], air: ["bird-high", "bird-mid", "branch"], airShare: 0.25 },
        { from: 700, ground: ["log-s", "rock-s", "log-l", "rock-l", "stump"], sizes: [1, 2, 2], air: ["bird-high", "bird-mid", "branch", "bird-low"], airShare: 0.3 },
        { from: 900, ground: ["log-s", "rock-s", "log-l", "rock-l", "stump"], sizes: [1, 2, 2, 3], air: ["bird-high", "bird-mid", "branch", "bird-low"], airShare: 0.3 }
      ]
    },

    // Daily Run: the course seed is the day number mixed with this.
    DAILY_SALT: 0x48544c,

    // Restarting after a crash waits this long, so a held key doesn't.
    RESTART_GUARD: 0.3,

    HISTORY: 20,             // runs kept in stats
    UNLOCKS: [               // bear colors, by best score
      { id: "brown", name: "Brown", at: 0 },
      { id: "honey", name: "Honey", at: 1000 },
      { id: "polar", name: "Polar", at: 2500 },
      { id: "midnight", name: "Midnight", at: 5000 }
    ]
  };

  if (typeof module === "object" && module.exports) module.exports = config;
  else root.CB_HIGHTAIL_CONFIG = config;
})(typeof self !== "undefined" ? self : this);
