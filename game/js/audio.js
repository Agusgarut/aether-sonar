/* audio.js — Web Audio API synthesizer. No audio files, everything generated. */
window.AETHER = window.AETHER || {};
(function () {
  var ctx = null, master = null, thrustGain = null, thrustSrc = null, extractOsc = null, extractGain = null;
  var muted = false, alarmTimer = null, lastAlarm = 0;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);
      // Thruster: looping filtered noise, gain driven by thrust state.
      var len = ctx.sampleRate * 2;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      var last = 0;
      for (var i = 0; i < len; i++) {
        var w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02; // pink-ish
        d[i] = last * 3.2;
      }
      thrustSrc = ctx.createBufferSource();
      thrustSrc.buffer = buf; thrustSrc.loop = true;
      var filt = ctx.createBiquadFilter();
      filt.type = 'lowpass'; filt.frequency.value = 420; filt.Q.value = 0.8;
      thrustGain = ctx.createGain(); thrustGain.gain.value = 0;
      thrustSrc.connect(filt); filt.connect(thrustGain); thrustGain.connect(master);
      thrustSrc.start();
      return true;
    } catch (e) { return false; }
  }

  function blip(freq, dur, type, vol, when) {
    if (!ctx || muted) return;
    var t = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.22, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  var AudioEngine = {
    init: function () { ensure(); },
    setMuted: function (m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : 0.55;
      if (muted && thrustGain) thrustGain.gain.value = 0;
    },
    isMuted: function () { return muted; },
    setThrust: function (on) {
      if (!ctx || !thrustGain) return;
      var target = (on && !muted) ? 0.14 : 0;
      thrustGain.gain.setTargetAtTime(target, ctx.currentTime, 0.06);
    },
    ping: function (kind) {
      // Echo pitch differs per object type: planet low, anomaly mid, buff high.
      var f = { planet: 520, anomaly: 760, buff: 980, relic: 640, sample: 880 }[kind] || 700;
      blip(f, 0.9, 'sine', 0.22);
      blip(f * 0.5, 1.2, 'sine', 0.10, 0.18); // sonar echo
    },
    scan: function () {
      if (!ctx || muted) return;
      var t = ctx.currentTime;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1200, t);
      o.frequency.exponentialRampToValueAtTime(320, t + 0.55);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.65);
    },
    discovery: function () {
      // Small fanfare: rising arpeggio.
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) blip(notes[i], 0.5, 'triangle', 0.2, i * 0.09);
      blip(1567.98, 0.8, 'sine', 0.12, 0.38);
    },
    land: function () { blip(220, 0.5, 'triangle', 0.18); blip(165, 0.6, 'triangle', 0.14, 0.12); },
    liftoff: function () { blip(180, 0.4, 'triangle', 0.16); blip(330, 0.5, 'triangle', 0.16, 0.1); },
    damage: function () {
      if (!ctx || muted) return;
      var t = ctx.currentTime;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(60, t + 0.25);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.35);
    },
    extractTick: function () { blip(920 + Math.random() * 120, 0.12, 'square', 0.05); },
    sampleDone: function () { blip(880, 0.3, 'triangle', 0.2); blip(1174.66, 0.5, 'triangle', 0.2, 0.1); },
    click: function () { blip(1400, 0.06, 'square', 0.08); },
    alarmTick: function (nowMs) {
      if (!ctx || muted) return;
      if (nowMs - lastAlarm < 950) return;
      lastAlarm = nowMs;
      blip(1046, 0.12, 'square', 0.09);
      blip(784, 0.12, 'square', 0.09, 0.16);
    },
    setExtracting: function (on) {
      if (!ctx) return;
      if (on && !extractOsc) {
        extractOsc = ctx.createOscillator(); extractGain = ctx.createGain();
        extractOsc.type = 'sawtooth'; extractOsc.frequency.value = 68;
        extractGain.gain.value = muted ? 0 : 0.05;
        extractOsc.connect(extractGain); extractGain.connect(master);
        extractOsc.start();
      } else if (!on && extractOsc) {
        try { extractOsc.stop(); } catch (e) {}
        extractOsc.disconnect(); extractOsc = null; extractGain = null;
      }
    }
  };
  window.AETHER.audio = AudioEngine;
})();
