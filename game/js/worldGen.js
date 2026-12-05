/* worldGen.js — procedural sector + surface-map generator. Seeded, deterministic. */
window.AETHER = window.AETHER || {};
(function () {
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var PLANET_NAMES = ['VELA', 'KESTREL', 'ORPHEUS', 'TALOS', 'MERIDIAN', 'HALCYON', 'NEREID', 'SOLSTICE', 'PERIHELION', 'AZUREL', 'KORVAN', 'LYRA-9'];
  var PLANET_TINTS = ['#2dd4bf', '#d97b3f', '#3fae8a', '#c96f2e', '#14b8a6', '#e07840', '#4a7fb0', '#5f8f6a', '#a05a2c'];
  var ANOMALY_FIRST = ['WHISPERING', 'SILENT', 'PALE', 'HOLLOW', 'ANCIENT', 'SLEEPING', 'FRACTURED', 'GILDED', 'HIDDEN', 'BURNING'];
  var ANOMALY_SECOND = ['CHOIR', 'MONOLITH', 'SIGNAL', 'GARDEN', 'ENGINE', 'ARCHIVE', 'BLOOM', 'VAULT', 'MIRROR', 'HEART'];

  var LORE = {
    lens: 'A bent sheet of spacetime that drinks starlight and hands it back. Slingshot burns cost less near planets now.',
    pulse: 'A resonant crystal that hums in sympathy with your sonar. Your pulse reaches further and recharges faster.',
    cryo: 'Frozen methane veins, colder than the void itself. Your thrusters sip fuel in the outer zones from here on.',
    drill: 'A self-sharpening alloy drill-bit, still warm. Rover extraction runs nearly twice as fast.',
    relic: 'A derelict probe from a survey that never came home. Its star-charts are yours now.',
    vein: 'A seam of iridescent ore under dead rock. The assayer on board is already smiling.',
    bloom: 'A flower of frozen gas that only opens in hard vacuum. Beautiful, and worth a fortune to the lab.',
    signal: 'A repeating signal in a language nobody speaks. It counts down. It has always been counting down.'
  };

  function zoneForDist(d) { return d < 1200 ? 'CORE' : d < 2600 ? 'MID-RIM' : 'DEEP VOID'; }
  function zoneMult(zone) { return zone === 'CORE' ? 1 : zone === 'MID-RIM' ? 2.2 : 4.5; }

  function generateWorld(seed) {
    var rnd = mulberry32(seed);
    var SIZE = 6000;
    var origin = { x: SIZE / 2, y: SIZE / 2 };
    var world = { size: SIZE, origin: origin, planets: [], anomalies: [], asteroids: [], radiation: [], stars: [], nebulae: [] };

    // Sparse background stars (sector coordinates).
    for (var s = 0; s < 420; s++) {
      world.stars.push({ x: rnd() * SIZE, y: rnd() * SIZE, r: 0.6 + rnd() * 1.6, tw: rnd() * 6.28 });
    }

    // Nebula / cosmic-dust clouds: large, thin, slow-drifting, tinted by zone.
    var NEB_RGB = { 'CORE': '45,225,194', 'MID-RIM': '224,120,64', 'DEEP VOID': '126,110,224' };
    for (var n = 0; n < 7; n++) {
      var nang = rnd() * Math.PI * 2;
      var ndist = 400 + rnd() * 2600;
      var nz = zoneForDist(ndist);
      world.nebulae.push({
        x: origin.x + Math.cos(nang) * ndist,
        y: origin.y + Math.sin(nang) * ndist,
        r: 320 + rnd() * 420, zone: nz, rgb: NEB_RGB[nz],
        drift: 2 + rnd() * 5, phase: rnd() * 6.28, a: 0.05 + rnd() * 0.05
      });
    }

    // Planets: 3 per zone, placed at increasing distance, spread by angle.
    var usedAngles = [];
    var names = PLANET_NAMES.slice();
    for (var z = 0; z < 3; z++) {
      var dMin = [420, 1400, 2700][z], dMax = [1050, 2400, 2950][z];
      for (var k = 0; k < 3; k++) {
        var ang = (k / 3) * Math.PI * 2 + z * 0.9 + rnd() * 0.7;
        var dist = dMin + rnd() * (dMax - dMin);
        var px = origin.x + Math.cos(ang) * dist;
        var py = origin.y + Math.sin(ang) * dist;
        px = Math.max(320, Math.min(SIZE - 320, px));
        py = Math.max(320, Math.min(SIZE - 320, py));
        var r = 95 + rnd() * 105;
        var zone = zoneForDist(dist);
        var name = names.splice(Math.floor(rnd() * names.length), 1)[0];
        var planet = {
          name: name, x: px, y: py, r: r, zone: zone,
          tint: PLANET_TINTS[Math.floor(rnd() * PLANET_TINTS.length)],
          ring: rnd() < 0.45, ringTilt: -0.4 + rnd() * 0.8,
          grav: 0.8 + rnd() * 0.9, seed: Math.floor(rnd() * 1e9),
          dataValue: Math.round(60 * zoneMult(zone)),
          surface: null
        };
        planet.surface = generateSurface(planet, rnd);
        world.planets.push(planet);
        usedAngles.push(ang);
      }
    }

    // Hidden anomalies: 16 — 8 grant the 4 buffs (2 each), 8 are lore/flavour finds.
    // Names are unique: the survey log lists finds by name, and two different
    // finds sharing a name reads as a copy-paste bug.
    var buffTypes = ['lens', 'lens', 'pulse', 'pulse', 'cryo', 'cryo', 'drill', 'drill'];
    var flavorTypes = ['relic', 'relic', 'vein', 'vein', 'bloom', 'bloom', 'signal', 'signal'];
    var types = buffTypes.concat(flavorTypes);
    // Shuffle.
    for (var i = types.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = types[i]; types[i] = types[j]; types[j] = t; }
    var usedNames = {};
    for (var a = 0; a < 16; a++) {
      var aang = rnd() * Math.PI * 2;
      var adist = 500 + rnd() * 2500;
      var ax = origin.x + Math.cos(aang) * adist;
      var ay = origin.y + Math.sin(aang) * adist;
      ax = Math.max(200, Math.min(SIZE - 200, ax));
      ay = Math.max(200, Math.min(SIZE - 200, ay));
      var type = types[a];
      var azone = zoneForDist(adist);
      var anName = ANOMALY_FIRST[Math.floor(rnd() * ANOMALY_FIRST.length)] + ' ' + ANOMALY_SECOND[Math.floor(rnd() * ANOMALY_SECOND.length)];
      var guard = 0;
      while (usedNames[anName] && guard++ < 20) {
        anName = ANOMALY_FIRST[Math.floor(rnd() * ANOMALY_FIRST.length)] + ' ' + ANOMALY_SECOND[Math.floor(rnd() * ANOMALY_SECOND.length)];
      }
      usedNames[anName] = true;
      world.anomalies.push({
        id: a, type: type, x: ax, y: ay, zone: azone,
        name: anName,
        lore: LORE[type],
        value: Math.round((type === 'lens' || type === 'pulse' || type === 'cryo' || type === 'drill' ? 50 : 35) * zoneMult(azone)),
        discovered: false, revealed: false, pingT: 0
      });
    }

    // Asteroid field: denser further out.
    for (var m = 0; m < 150; m++) {
      var mang = rnd() * Math.PI * 2;
      var mdist = 380 + Math.pow(rnd(), 0.6) * 2650;
      var mx = origin.x + Math.cos(mang) * mdist;
      var my = origin.y + Math.sin(mang) * mdist;
      if (mx < 120 || mx > SIZE - 120 || my < 120 || my > SIZE - 120) continue;
      // Keep the spawn clearing free.
      if (Math.hypot(mx - origin.x, my - origin.y) < 320) continue;
      world.asteroids.push({
        x: mx, y: my, r: 6 + rnd() * 16,
        vx: (rnd() - 0.5) * 14, vy: (rnd() - 0.5) * 14,
        rot: rnd() * 6.28, vr: (rnd() - 0.5) * 0.5,
        verts: 7 + Math.floor(rnd() * 4), seed: rnd() * 100
      });
    }

    // Radiation pockets in the Deep Void.
    for (var q = 0; q < 5; q++) {
      var qang = rnd() * Math.PI * 2;
      var qdist = 2650 + rnd() * 300;
      world.radiation.push({
        x: origin.x + Math.cos(qang) * qdist,
        y: origin.y + Math.sin(qang) * qdist,
        r: 150 + rnd() * 130
      });
    }
    return world;
  }

  function generateSurface(planet, rnd) {
    rnd = rnd || mulberry32(planet.seed);
    var width = 2400;
    var waves = [];
    for (var i = 0; i < 4; i++) {
      waves.push({ amp: 26 + rnd() * 46, freq: 0.0016 + rnd() * 0.004, phase: rnd() * 6.28 });
    }
    var base = 520;
    function heightAt(x) {
      var h = base;
      for (var i = 0; i < waves.length; i++) h += waves[i].amp * Math.sin(x * waves[i].freq + waves[i].phase);
      return h;
    }
    // 2-3 signal points on flat-ish stretches.
    var signals = [];
    var nSig = 2 + Math.floor(rnd() * 2);
    for (var s = 0; s < nSig; s++) {
      var sx = 260 + (s + 0.5) * ((width - 520) / nSig) + (rnd() - 0.5) * 160;
      signals.push({ x: sx, y: heightAt(sx), progress: 0, done: false, value: planet.dataValue, id: s });
    }
    return { width: width, waves: waves, base: base, heightAt: heightAt, signals: signals, seed: planet.seed };
  }

  window.AETHER.worldGen = {
    mulberry32: mulberry32, generateWorld: generateWorld, generateSurface: generateSurface,
    zoneForDist: zoneForDist, zoneMult: zoneMult
  };
})();
