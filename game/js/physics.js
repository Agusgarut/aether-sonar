/* physics.js — ship inertia, thrust, drift, planet gravity, rover movement. */
window.AETHER = window.AETHER || {};
(function () {
  var TAU = Math.PI * 2;

  function zoneOf(x, y, origin) {
    var d = Math.hypot(x - origin.x, y - origin.y);
    if (d < 1200) return 'CORE';
    if (d < 2600) return 'MID-RIM';
    return 'DEEP VOID';
  }
  function zoneIndex(zone) { return zone === 'CORE' ? 0 : zone === 'MID-RIM' ? 1 : 2; }

  function fuelBurnRate(G, thrusting) {
    if (!thrusting) return 0;
    var rate = 2.2; // per second of thrust
    var b = G.buffs;
    if (b.cryo && (G.zone === 'MID-RIM' || G.zone === 'DEEP VOID')) rate *= 0.75;
    if (b.lens) {
      // Gravitational slingshot: near a planet, manoeuvres cost less.
      for (var i = 0; i < G.world.planets.length; i++) {
        var p = G.world.planets[i];
        if (Math.hypot(G.ship.x - p.x, G.ship.y - p.y) < p.r * 3.2) { rate *= 0.6; break; }
      }
    }
    return rate;
  }

  function stepShip(G, dt) {
    var s = G.ship, k = G.keys;
    var thrusting = false;
    // Rotation with angular damping.
    var rot = 0;
    if (k.left) rot -= 1;
    if (k.right) rot += 1;
    s.angVel += rot * 5.2 * dt;
    s.angVel *= Math.pow(0.12, dt); // angular damping
    s.angle += s.angVel * dt;
    // Thrust along heading.
    if ((k.up || k.thrust) && G.res.fuel > 0) {
      thrusting = true;
      s.vx += Math.cos(s.angle) * 150 * dt;
      s.vy += Math.sin(s.angle) * 150 * dt;
    }
    if (k.brake && G.res.fuel > 0) {
      // Retro-brake: kill velocity, small fuel cost.
      s.vx *= Math.pow(0.12, dt);
      s.vy *= Math.pow(0.12, dt);
      G.res.fuel = Math.max(0, G.res.fuel - 1.1 * dt);
    }
    // Planet gravity: stronger further out.
    var gz = 1 + zoneIndex(G.zone) * 0.45;
    for (var i = 0; i < G.world.planets.length; i++) {
      var p = G.world.planets[i];
      var dx = p.x - s.x, dy = p.y - s.y;
      var d2 = dx * dx + dy * dy, d = Math.sqrt(d2) || 1;
      var reach = p.r * 6;
      if (d < reach && d > p.r * 0.9) {
        var pull = (p.grav * gz * 26000) / Math.max(d2, p.r * p.r * 0.6);
        pull = Math.min(pull, 150);
        s.vx += (dx / d) * pull * dt;
        s.vy += (dy / d) * pull * dt;
      }
    }
    // Soft speed cap.
    var sp = Math.hypot(s.vx, s.vy);
    var maxSp = 430;
    if (sp > maxSp) { s.vx *= maxSp / sp; s.vy *= maxSp / sp; }
    // Tiny linear damping so drift decays over very long coasts (space dust).
    s.vx *= Math.pow(0.9995, dt * 60);
    s.vy *= Math.pow(0.9995, dt * 60);
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    // Sector bounds: soft bounce.
    var W = G.world.size, m = 60;
    if (s.x < m) { s.x = m; s.vx = Math.abs(s.vx) * 0.6; }
    if (s.x > W - m) { s.x = W - m; s.vx = -Math.abs(s.vx) * 0.6; }
    if (s.y < m) { s.y = m; s.vy = Math.abs(s.vy) * 0.6; }
    if (s.y > W - m) { s.y = W - m; s.vy = -Math.abs(s.vy) * 0.6; }
    // Fuel burn.
    if (thrusting) G.res.fuel = Math.max(0, G.res.fuel - fuelBurnRate(G, true) * dt);
    s.thrusting = thrusting;
    s.speed = Math.hypot(s.vx, s.vy);
    // Collisions: asteroids.
    for (var j = 0; j < G.world.asteroids.length; j++) {
      var a = G.world.asteroids[j];
      var adx = s.x - a.x, ady = s.y - a.y;
      var ad = Math.hypot(adx, ady);
      if (ad < a.r + 12 && ad > 0.01) {
        var now = G.timeMs || 0;
        if (now - (a.lastHit || 0) > 700) {
          a.lastHit = now;
          G.res.hull = Math.max(0, G.res.hull - 8);
          G.shake = 14;
          window.AETHER.audio.damage();
          spawnSparks(G, s.x, s.y, 14);
          var nx = adx / ad, ny = ady / ad;
          s.vx = nx * 190 + a.vx; s.vy = ny * 190 + a.vy;
          toast(G, 'HULL IMPACT — asteroid strike, −8 HULL', 'amber');
        }
      }
    }
    // Planet graze: bounce + damage unless slow enough to land.
    for (var q = 0; q < G.world.planets.length; q++) {
      var pl = G.world.planets[q];
      var pdx = s.x - pl.x, pdy = s.y - pl.y;
      var pd = Math.hypot(pdx, pdy);
      if (pd < pl.r + 14 && pd > 0.01) {
        var nx2 = pdx / pd, ny2 = pdy / pd;
        s.x = pl.x + nx2 * (pl.r + 14);
        s.y = pl.y + ny2 * (pl.r + 14);
        var into = s.vx * nx2 + s.vy * ny2;
        if (into < 0) {
          s.vx -= 1.7 * into * nx2; s.vy -= 1.7 * into * ny2;
          if (Math.abs(into) > 60) {
            G.res.hull = Math.max(0, G.res.hull - 10);
            G.shake = 16;
            window.AETHER.audio.damage();
            spawnSparks(G, s.x, s.y, 18);
            toast(G, 'GRAZE — hull scraped on ' + pl.name + ', −10 HULL', 'amber');
          }
        }
      }
    }
    // Radiation pockets in the Deep Void drain hull slowly.
    if (G.zone === 'DEEP VOID') {
      for (var r = 0; r < G.world.radiation.length; r++) {
        var rad = G.world.radiation[r];
        if (Math.hypot(s.x - rad.x, s.y - rad.y) < rad.r) {
          G.res.hull = Math.max(0, G.res.hull - 2.4 * dt);
          if (!G._radWarn || G.timeMs - G._radWarn > 4000) {
            G._radWarn = G.timeMs;
            toast(G, 'RADIATION FIELD — hull degrading, get clear', 'amber');
          }
        }
      }
    }
  }

  function spawnSparks(G, x, y, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, sp = 60 + Math.random() * 180;
      G.particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5 + Math.random() * 0.4, max: 0.9, size: 2 + Math.random() * 2, color: '#e07840' });
    }
  }

  function canLand(G) {
    var s = G.ship;
    for (var i = 0; i < G.world.planets.length; i++) {
      var p = G.world.planets[i];
      var d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < p.r + 150 && s.speed < 70) return p;
    }
    return null;
  }

  function stepRover(G, dt) {
    var r = G.rover, k = G.keys;
    var surf = r.planet.surface;
    var accel = 0;
    if (k.left) accel -= 1;
    if (k.right) accel += 1;
    r.vx += accel * 320 * dt;
    r.vx *= Math.pow(0.25, dt); // surface friction
    if (r.vx > 170) r.vx = 170;
    if (r.vx < -170) r.vx = -170;
    r.x += r.vx * dt;
    if (r.x < 30) { r.x = 30; r.vx = 0; }
    if (r.x > surf.width - 30) { r.x = surf.width - 30; r.vx = 0; }
    r.y = surf.heightAt(r.x) - 10;
    // Extraction: hold E near a signal point.
    var sig = nearestSignal(G);
    r.nearSignal = sig;
    if (sig && k.interact && !sig.done) {
      var rate = G.buffs.drill ? 0.55 : 0.30; // progress per second
      sig.progress += rate * dt;
      G.extracting = true;
      if (Math.random() < dt * 6) window.AETHER.audio.extractTick();
      if (sig.progress >= 1) {
        sig.done = true;
        sig.progress = 1;
        var val = sig.value;
        G.res.data += val;
        G.stats.extracted++;
        window.AETHER.audio.sampleDone();
        window.AETHER.discoveryLog.addSurfaceSample(G, r.planet, sig, val);
        toast(G, 'SAMPLE SECURED — +' + val + ' DATA from ' + r.planet.name, 'emerald');
      }
    } else {
      G.extracting = false;
    }
  }

  function nearestSignal(G) {
    var r = G.rover;
    if (!r) return null;
    for (var i = 0; i < r.planet.surface.signals.length; i++) {
      var s = r.planet.surface.signals[i];
      if (!s.done && Math.abs(r.x - s.x) < 90) return s;
    }
    return null;
  }

  function toast(G, msg, kind) {
    if (window.AETHER.main) window.AETHER.main.toast(msg, kind);
  }

  window.AETHER.physics = {
    stepShip: stepShip, stepRover: stepRover, canLand: canLand,
    zoneOf: zoneOf, zoneIndex: zoneIndex, nearestSignal: nearestSignal,
    spawnSparks: spawnSparks
  };
})();
