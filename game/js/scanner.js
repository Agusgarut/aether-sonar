/* scanner.js — sonar wave system: fire, expand, hit detection, ping answers. */
window.AETHER = window.AETHER || {};
(function () {
  function scanRange(G) { return G.buffs.pulse ? 1450 : 950; }
  function scanCooldown(G) { return G.buffs.pulse ? 1.5 : 2.6; }

  function fireScan(G) {
    if (G.mode !== 'ORBIT') return false;
    var now = G.timeMs / 1000;
    if (now - G.lastScan < scanCooldown(G)) return false;
    if (G.res.fuel < 1.5) return false;
    G.lastScan = now;
    G.res.fuel = Math.max(0, G.res.fuel - 1.5);
    G.stats.scans++;
    G.waves.push({ x: G.ship.x, y: G.ship.y, r: 24, maxR: scanRange(G), speed: 640, hit: {} });
    window.AETHER.audio.scan();
    return true;
  }

  function updateWaves(G, dt) {
    for (var i = G.waves.length - 1; i >= 0; i--) {
      var w = G.waves[i];
      var prevR = w.r;
      w.r += w.speed * dt;
      // Hidden anomalies answer when the wavefront crosses them.
      for (var a = 0; a < G.world.anomalies.length; a++) {
        var an = G.world.anomalies[a];
        if (w.hit[an.id]) continue;
        var d = Math.hypot(an.x - w.x, an.y - w.y);
        if (prevR < d && w.r >= d) {
          w.hit[an.id] = true;
          an.revealed = true;
          an.pingT = G.timeMs;
          window.AETHER.audio.ping(isBuff(an.type) ? 'buff' : 'anomaly');
          window.AETHER.discoveryLog.discover(G, an);
        }
      }
      // Planets answer with a ping too (no discovery, just an echo).
      for (var p = 0; p < G.world.planets.length; p++) {
        var pl = G.world.planets[p];
        if (w.hit['p' + p]) continue;
        var pd = Math.hypot(pl.x - w.x, pl.y - w.y);
        if (prevR < pd && w.r >= pd) {
          w.hit['p' + p] = true;
          pl.pingT = G.timeMs;
          pl.pinged = true;
          window.AETHER.audio.ping('planet');
        }
      }
      if (w.r >= w.maxR) G.waves.splice(i, 1);
    }
  }

  function isBuff(type) { return type === 'lens' || type === 'pulse' || type === 'cryo' || type === 'drill'; }

  window.AETHER.scanner = { fireScan: fireScan, updateWaves: updateWaves, scanRange: scanRange, scanCooldown: scanCooldown, isBuff: isBuff };
})();
