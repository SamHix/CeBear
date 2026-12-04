/*
 * Hightail sounds, made with Web Audio (no sound files).
 *
 *   HightailAudio.unlock()      call from a key press, click, or tap: the
 *                               browser only lets sound start after one
 *   HightailAudio.play(name)    "jump", "duck", "land", "milestone",
 *                               "crash", "best"
 *   HightailAudio.setVolume(v)  0 to 1
 *   HightailAudio.setEnabled(b) the site's sound effects switch
 */
(function (root) {
  "use strict";

  var ctx = null;
  var master = null;
  var volume = 0.7;
  var enabled = true;

  // Each sound is a few notes: [start s, length s, from Hz, to Hz, wave, level].
  var SOUNDS = {
    jump:      [[0, 0.12, 360, 720, "triangle", 0.5]],
    duck:      [[0, 0.08, 300, 180, "triangle", 0.35]],
    land:      [[0, 0.07, 150, 90, "sine", 0.45]],
    milestone: [[0, 0.1, 880, 880, "triangle", 0.4], [0.09, 0.16, 1320, 1320, "triangle", 0.4]],
    crash:     [[0, 0.22, 320, 70, "sawtooth", 0.35], [0.02, 0.18, 180, 60, "square", 0.18]],
    best:      [[0, 0.1, 660, 660, "triangle", 0.4], [0.09, 0.1, 880, 880, "triangle", 0.4], [0.18, 0.22, 1320, 1320, "triangle", 0.4]]
  };

  function unlock() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      return;
    }
    var Ctx = root.AudioContext || root.webkitAudioContext;
    if (!Ctx) return;
    try {
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = volume * 0.5;
      master.connect(ctx.destination);
    } catch (e) {
      ctx = null;
    }
  }

  function play(name) {
    if (!enabled || !ctx || volume <= 0) return;
    var notes = SOUNDS[name];
    if (!notes) return;
    try {
      var t0 = ctx.currentTime + 0.005;
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        var start = t0 + n[0];
        var end = start + n[1];
        osc.type = n[4];
        osc.frequency.setValueAtTime(n[2], start);
        if (n[3] !== n[2]) osc.frequency.exponentialRampToValueAtTime(n[3], end);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(n[5], start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(end + 0.02);
      }
    } catch (e) {}
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (master) master.gain.value = volume * 0.5;
  }

  function setEnabled(on) {
    enabled = !!on;
  }

  root.HightailAudio = { unlock: unlock, play: play, setVolume: setVolume, setEnabled: setEnabled };
})(typeof self !== "undefined" ? self : this);
