/* renderer.js — every Canvas drawing function: grid, contours, planets, ship, particles, waves. */
window.AETHER = window.AETHER || {};
(function () {
  var W = 1280, H = 800;
  var TAU = Math.PI * 2;

  function draw(G, ctx) {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    // Deep blue-black base.
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070b18'); bg.addColorStop(0.6, '#060913'); bg.addColorStop(1, '#04060d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    if (G.mode === 'MENU') { drawMenuBackdrop(G, ctx); ctx.restore(); return; }
    if (G.mode === 'SURFACE') { drawSurface(G, ctx); ctx.restore(); return; }
    drawOrbit(G, ctx);
    ctx.restore();
  }

  /* ---------------- menu backdrop: slow starfield + a big topographic planet ---------------- */
  function drawMenuBackdrop(G, ctx) {
    var t = G.timeMs / 1000;
    for (var i = 0; i < 220; i++) {
      var sx = (i * 173.3 + t * (4 + (i % 5))) % W;
      var sy = (i * 97.7) % H;
      ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.7 + i));
      ctx.fillStyle = i % 9 === 0 ? '#00f0ff' : '#cfe8ef';
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
    }
    ctx.globalAlpha = 1;
    // Big planet, lower right, topographic contours.
    drawPlanetBody(ctx, 1010, 560, 210, '#2e86ab', 0.9, t);
    drawGrid(ctx, 0, 0, t, 0.10);
    drawContours(ctx, t);
  }

  /* ---------------- orbit view ---------------- */
  function drawOrbit(G, ctx) {
    var t = G.timeMs / 1000;
    var cam = G.cam;
    var shx = (Math.random() - 0.5) * G.shake, shy = (Math.random() - 0.5) * G.shake;
    ctx.save();
    ctx.translate(shx, shy);
    drawGrid(ctx, cam.x, cam.y, t, 0.55);
    drawContours(ctx, t, cam);
    drawZoneRings(G, ctx, cam);
    // Radiation pockets.
    for (var r = 0; r < G.world.radiation.length; r++) {
      var rad = G.world.radiation[r];
      var rx = rad.x - cam.x, ry = rad.y - cam.y;
      if (rx < -rad.r || rx > W + rad.r || ry < -rad.r || ry > H + rad.r) continue;
      var pulse = 0.10 + 0.06 * Math.sin(t * 2 + r);
      ctx.fillStyle = 'rgba(255,176,0,' + pulse + ')';
      ctx.beginPath(); ctx.arc(rx, ry, rad.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,176,0,0.5)'; ctx.setLineDash([6, 8]);
      ctx.beginPath(); ctx.arc(rx, ry, rad.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffb000'; ctx.font = '11px monospace'; ctx.textAlign = 'center';
      ctx.fillText('⚠ RADIATION', rx, ry - rad.r - 8);
    }
    // Parallax stars.
    for (var s = 0; s < G.world.stars.length; s++) {
      var st = G.world.stars[s];
      var sx = st.x - cam.x * 0.92, sy = st.y - cam.y * 0.92;
      sx = ((sx % 2600) + 2600) % 2600 - 660; sy = ((sy % 1800) + 1800) % 1800 - 500;
      if (sx < -4 || sx > W + 4 || sy < -4 || sy > H + 4) continue;
      ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * 0.8 + st.tw));
      ctx.fillStyle = '#d7ecf2';
      ctx.fillRect(sx, sy, st.r, st.r);
    }
    ctx.globalAlpha = 1;
    // Asteroids.
    for (var a = 0; a < G.world.asteroids.length; a++) {
      var as = G.world.asteroids[a];
      var ax = as.x - cam.x, ay = as.y - cam.y;
      if (ax < -40 || ax > W + 40 || ay < -40 || ay > H + 40) continue;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(as.rot + t * as.vr);
      ctx.strokeStyle = '#8a7a5a'; ctx.fillStyle = '#1a150c'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var v = 0; v < as.verts; v++) {
        var va = (v / as.verts) * TAU;
        var vr = as.r * (0.72 + 0.28 * Math.abs(Math.sin(as.seed + v * 2.7)));
        if (v === 0) ctx.moveTo(Math.cos(va) * vr, Math.sin(va) * vr);
        else ctx.lineTo(Math.cos(va) * vr, Math.sin(va) * vr);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // Planets.
    for (var p = 0; p < G.world.planets.length; p++) drawPlanet(G, ctx, G.world.planets[p], cam, t);
    // Revealed anomalies: diamond marker + blinking ring.
    for (var an = 0; an < G.world.anomalies.length; an++) {
      var ano = G.world.anomalies[an];
      if (!ano.revealed) continue;
      var anx = ano.x - cam.x, any = ano.y - cam.y;
      if (anx < -60 || anx > W + 60 || any < -60 || any > H + 60) continue;
      var blink = 0.45 + 0.55 * Math.abs(Math.sin(t * 3 + an));
      ctx.save();
      ctx.globalAlpha = blink;
      ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(anx, any - 13); ctx.lineTo(anx + 13, any); ctx.lineTo(anx, any + 13); ctx.lineTo(anx - 13, any); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(anx, any, 22 + 6 * Math.sin(t * 3), 0, TAU); ctx.stroke();
      ctx.fillStyle = '#00ff88'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
      ctx.fillText(ano.discovered ? '◆ ' + ano.name : '? SIGNAL', anx, any - 28);
      ctx.restore();
    }
    // Scan waves.
    for (var w = 0; w < G.waves.length; w++) {
      var wv = G.waves[w];
      var wx = wv.x - cam.x, wy = wv.y - cam.y;
      var alpha = Math.max(0, 1 - wv.r / wv.maxR);
      ctx.strokeStyle = 'rgba(0,240,255,' + (0.85 * alpha + 0.15) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(wx, wy, wv.r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,240,255,' + (0.35 * alpha) + ')';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(wx, wy, wv.r * 0.92, 0, TAU); ctx.stroke();
    }
    // Discovery rings.
    for (var rg = G.rings.length - 1; rg >= 0; rg--) {
      var ring = G.rings[rg];
      var gx = ring.x - cam.x, gy = ring.y - cam.y;
      ctx.strokeStyle = 'rgba(0,255,136,' + ring.life + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(gx, gy, ring.r, 0, TAU); ctx.stroke();
    }
    // Thruster particles + sparks.
    for (var pt = 0; pt < G.particles.length; pt++) {
      var pa = G.particles[pt];
      ctx.globalAlpha = Math.max(0, pa.life / pa.max);
      ctx.fillStyle = pa.color;
      ctx.fillRect(pa.x - cam.x - pa.size / 2, pa.y - cam.y - pa.size / 2, pa.size, pa.size);
    }
    ctx.globalAlpha = 1;
    // Ship + velocity vector.
    drawShip(G, ctx, cam);
    // Discovery flash.
    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(0,255,136,' + (G.flash * 0.14) + ')';
      ctx.fillRect(-20, -20, W + 40, H + 40);
    }
    ctx.restore();
    drawRadar(G, ctx, t);
    drawLandingPrompt(G, ctx);
  }

  function drawGrid(ctx, camX, camY, t, alpha) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0,150,180,' + (0.10 * alpha * 2 + 0.04) + ')';
    ctx.lineWidth = 1;
    var step = 128;
    var ox = -(camX % step), oy = -(camY % step);
    ctx.beginPath();
    for (var x = ox; x <= W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (var y = oy; y <= H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    // Coordinate ticks.
    ctx.fillStyle = 'rgba(95,125,140,0.8)';
    ctx.font = '10px monospace'; ctx.textAlign = 'left';
    for (var tx = ox; tx <= W; tx += step) ctx.fillText(String(Math.round(camX + tx)), tx + 4, 12);
    ctx.restore();
  }

  function drawContours(ctx, t, cam) {
    // Slow-drifting topographic contour curves across the playfield.
    ctx.save();
    ctx.strokeStyle = 'rgba(0,240,255,0.05)';
    ctx.lineWidth = 1;
    var off = cam ? cam.x * 0.15 : 0;
    for (var i = 0; i < 5; i++) {
      ctx.beginPath();
      var baseY = 120 + i * 150 + Math.sin(t * 0.11 + i) * 22;
      for (var x = -20; x <= W + 20; x += 16) {
        var y = baseY + Math.sin((x + off) * 0.006 + i * 1.7 + t * 0.12) * 34 + Math.sin((x + off) * 0.013 + i) * 14;
        if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawZoneRings(G, ctx, cam) {
    var o = G.world.origin;
    var ox = o.x - cam.x, oy = o.y - cam.y;
    var rings = [
      { r: 1200, label: 'CORE', color: 'rgba(0,240,255,0.30)' },
      { r: 2600, label: 'MID-RIM', color: 'rgba(0,255,136,0.30)' }
    ];
    ctx.save();
    for (var i = 0; i < rings.length; i++) {
      ctx.strokeStyle = rings[i].color; ctx.setLineDash([10, 10]); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(ox, oy, rings[i].r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = rings[i].color; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
      var la = -0.7;
      ctx.fillText(rings[i].label + ' BOUNDARY', ox + Math.cos(la) * rings[i].r, oy + Math.sin(la) * rings[i].r);
    }
    // Origin beacon.
    ctx.strokeStyle = 'rgba(0,240,255,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(ox, oy, 10, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ox - 18, oy); ctx.lineTo(ox + 18, oy); ctx.moveTo(ox, oy - 18); ctx.lineTo(ox, oy + 18); ctx.stroke();
    ctx.fillStyle = '#00f0ff'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
    ctx.fillText('HOME BEACON', ox + 22, oy + 4);
    ctx.restore();
  }

  function drawPlanetBody(ctx, x, y, r, tint, ring, t) {
    // Atmosphere tint + topographic contour rings + core shading.
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.25);
    g.addColorStop(0, tint + 'cc'); g.addColorStop(0.55, tint + '55'); g.addColorStop(1, tint + '00');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, TAU); ctx.fill();
    ctx.fillStyle = '#0a1226';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    // Contour rings inside the disc.
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
    ctx.strokeStyle = tint + '88'; ctx.lineWidth = 1.2;
    for (var i = 1; i <= 5; i++) {
      var cr = r * i / 5.4;
      ctx.beginPath();
      for (var a = 0; a <= TAU + 0.1; a += 0.2) {
        var wob = 1 + 0.12 * Math.sin(a * 3 + i * 2.1 + t * 0.05);
        var px = x + Math.cos(a) * cr * wob, py = y + Math.sin(a) * cr * wob * 0.82;
        if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    // Lit crescent.
    var lg = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    lg.addColorStop(0, 'rgba(255,255,255,0.20)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.02)'); lg.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.restore();
    // Rim.
    ctx.strokeStyle = tint; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    if (ring) {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(0.35);
      ctx.strokeStyle = tint + 'aa'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.55, r * 0.34, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(207,232,239,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.72, r * 0.4, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlanet(G, ctx, pl, cam, t) {
    var x = pl.x - cam.x, y = pl.y - cam.y;
    if (x < -pl.r * 2 || x > W + pl.r * 2 || y < -pl.r * 2 || y > H + pl.r * 2) return;
    // Gravity well hint.
    ctx.strokeStyle = 'rgba(255,176,0,0.13)'; ctx.setLineDash([4, 10]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, pl.r * 2.4, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    drawPlanetBody(ctx, x, y, pl.r, pl.tint, pl.ring, t);
    // Name label + zone + ping flash.
    ctx.textAlign = 'center';
    var ping = pl.pingT && (G.timeMs - pl.pingT) < 1600;
    ctx.fillStyle = ping ? '#00f0ff' : '#cfe8ef';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(pl.name, x, y - pl.r - 26);
    ctx.fillStyle = '#5f7d8c'; ctx.font = '10px monospace';
    ctx.fillText(pl.zone + ' · SURVEY VALUE ' + pl.dataValue, x, y - pl.r - 12);
    if (ping) {
      ctx.strokeStyle = 'rgba(0,240,255,' + (1 - (G.timeMs - pl.pingT) / 1600) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, pl.r + 12 + (G.timeMs - pl.pingT) / 40, 0, TAU); ctx.stroke();
    }
    // Landing hint when in range and slow.
    var d = Math.hypot(G.ship.x - pl.x, G.ship.y - pl.y);
    if (d < pl.r + 150 && G.ship.speed < 70 && G.mode === 'ORBIT') {
      ctx.fillStyle = '#00ff88'; ctx.font = 'bold 12px monospace';
      ctx.fillText('▼ LAND [E] — ' + pl.name + ' ▼', x, y + pl.r + 26);
    }
  }

  function drawShip(G, ctx, cam) {
    var s = G.ship;
    var x = s.x - cam.x, y = s.y - cam.y;
    // Velocity vector: drift direction + magnitude.
    var sp = Math.hypot(s.vx, s.vy);
    if (sp > 24) {
      ctx.strokeStyle = 'rgba(0,240,255,0.65)'; ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + s.vx * 0.55, y + s.vy * 0.55); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#00f0ff'; ctx.font = '10px monospace'; ctx.textAlign = 'left';
      ctx.fillText(Math.round(sp) + ' m/s', x + s.vx * 0.55 + 6, y + s.vy * 0.55);
    }
    ctx.save();
    ctx.translate(x, y); ctx.rotate(s.angle);
    ctx.scale(1.45, 1.45);
    // Thruster flame.
    if (s.thrusting) {
      var fl = 16 + Math.random() * 12;
      ctx.fillStyle = 'rgba(255,176,0,0.9)';
      ctx.beginPath(); ctx.moveTo(-13, -5); ctx.lineTo(-13 - fl, 0); ctx.lineTo(-13, 5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,240,255,0.8)';
      ctx.beginPath(); ctx.moveTo(-13, -2.5); ctx.lineTo(-13 - fl * 0.55, 0); ctx.lineTo(-13, 2.5); ctx.closePath(); ctx.fill();
    }
    // Survey dart with sonar dish — the recognisable silhouette.
    ctx.fillStyle = '#0d2036';
    ctx.strokeStyle = '#00f0ff'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(-8, -11); ctx.lineTo(-14, -5); ctx.lineTo(-14, 5); ctx.lineTo(-8, 11);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Sonar dish on top.
    ctx.strokeStyle = '#00f0ff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(2, -11, 6, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, -11); ctx.lineTo(2, -17); ctx.stroke();
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath(); ctx.arc(2, -18, 2, 0, TAU); ctx.fill();
    // Cockpit.
    ctx.fillStyle = '#7df9ff';
    ctx.beginPath(); ctx.arc(8, 0, 3, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawRadar(G, ctx, t) {
    var size = 172, rx = W - size - 14, ry = 14;
    var scale = size / G.world.size;
    ctx.save();
    ctx.fillStyle = 'rgba(6,12,24,0.88)';
    ctx.fillRect(rx, ry, size, size);
    ctx.strokeStyle = '#1d3a55'; ctx.lineWidth = 1.5;
    ctx.strokeRect(rx, ry, size, size);
    // Zone rings.
    ctx.strokeStyle = 'rgba(0,240,255,0.35)';
    ctx.beginPath(); ctx.arc(rx + size / 2, ry + size / 2, 1200 * scale, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,255,136,0.35)';
    ctx.beginPath(); ctx.arc(rx + size / 2, ry + size / 2, 2600 * scale, 0, TAU); ctx.stroke();
    // Planets.
    for (var p = 0; p < G.world.planets.length; p++) {
      var pl = G.world.planets[p];
      ctx.fillStyle = pl.tint;
      ctx.beginPath(); ctx.arc(rx + pl.x * scale, ry + pl.y * scale, Math.max(2, pl.r * scale * 1.3), 0, TAU); ctx.fill();
    }
    // Asteroid specks (sparse).
    ctx.fillStyle = 'rgba(138,122,90,0.8)';
    for (var a = 0; a < G.world.asteroids.length; a += 3) {
      var as = G.world.asteroids[a];
      ctx.fillRect(rx + as.x * scale - 0.5, ry + as.y * scale - 0.5, 1.4, 1.4);
    }
    // Discovery pings — blinking emerald.
    var blink = Math.abs(Math.sin(t * 3)) > 0.4;
    for (var an = 0; an < G.world.anomalies.length; an++) {
      var ano = G.world.anomalies[an];
      if (!ano.revealed) continue;
      if (ano.discovered) {
        ctx.fillStyle = '#00ff88';
        ctx.fillRect(rx + ano.x * scale - 2, ry + ano.y * scale - 2, 4, 4);
      } else if (blink) {
        ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(rx + ano.x * scale, ry + ano.y * scale, 5, 0, TAU); ctx.stroke();
      }
    }
    // Ship triangle.
    var sx = rx + G.ship.x * scale, sy = ry + G.ship.y * scale;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(G.ship.angle);
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -4.5); ctx.lineTo(-5, 4.5); ctx.closePath(); ctx.fill();
    ctx.restore();
    // View rect.
    ctx.strokeStyle = 'rgba(207,232,239,0.4)';
    ctx.strokeRect(rx + G.cam.x * scale, ry + G.cam.y * scale, W * scale, H * scale);
    ctx.fillStyle = '#5f7d8c'; ctx.font = '10px monospace'; ctx.textAlign = 'left';
    ctx.fillText('SECTOR RADAR · ' + G.zone, rx + 2, ry + size + 13);
    ctx.restore();
  }

  function drawLandingPrompt(G, ctx) {
    var pl = window.AETHER.physics.canLand(G);
    if (!pl || G.mode !== 'ORBIT') return;
    ctx.save();
    ctx.fillStyle = 'rgba(0,255,136,0.95)';
    ctx.font = 'bold 15px monospace'; ctx.textAlign = 'center';
    ctx.fillText('PRESS [E] — DEPLOY ROVER ON ' + pl.name, W / 2, H - 52);
    ctx.restore();
  }

  /* ---------------- surface view ---------------- */
  function drawSurface(G, ctx) {
    var t = G.timeMs / 1000;
    var r = G.rover, surf = r.planet.surface;
    var camX = Math.max(0, Math.min(surf.width - W, r.x - W / 2));
    // Sky.
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#05070f'); sky.addColorStop(0.7, '#0a1226'); sky.addColorStop(1, '#0d1526');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 130; i++) {
      var sx = (i * 211.7) % W, sy = (i * 131.3) % 300;
      ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(t * 0.6 + i));
      ctx.fillStyle = '#d7ecf2';
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
    // Distant planet in the sky (the one we came from is below; show a neighbour).
    drawPlanetBody(ctx, 1050, 120, 52, '#7a5fd0', false, t);
    // Terrain: filled profile + contour lines.
    var groundY = function (x) { return surf.heightAt(x + camX); };
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (var x = 0; x <= W; x += 8) ctx.lineTo(x, groundY(x));
    ctx.lineTo(W, H); ctx.closePath();
    var tg = ctx.createLinearGradient(0, 380, 0, H);
    tg.addColorStop(0, '#131c33'); tg.addColorStop(1, '#070b16');
    ctx.fillStyle = tg; ctx.fill();
    ctx.strokeStyle = r.planet.tint; ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x2 = 0; x2 <= W; x2 += 8) { var gy = groundY(x2); if (x2 === 0) ctx.moveTo(x2, gy); else ctx.lineTo(x2, gy); }
    ctx.stroke();
    // Contour lines following the terrain.
    ctx.strokeStyle = r.planet.tint + '44'; ctx.lineWidth = 1;
    for (var c = 1; c <= 3; c++) {
      ctx.beginPath();
      for (var x3 = 0; x3 <= W; x3 += 8) { var cy = groundY(x3) + c * 26; if (x3 === 0) ctx.moveTo(x3, cy); else ctx.lineTo(x3, cy); }
      ctx.stroke();
    }
    // Traverse grid + distance ticks.
    ctx.fillStyle = '#5f7d8c'; ctx.font = '10px monospace'; ctx.textAlign = 'left';
    for (var tx = 0; tx <= W; tx += 160) {
      ctx.fillText(Math.round(camX + tx) + 'm', tx + 4, groundY(tx) + 42 < H - 8 ? groundY(tx) + 42 : H - 8);
    }
    // Signal points: beacons + extraction beams.
    for (var s = 0; s < surf.signals.length; s++) {
      var sig = surf.signals[s];
      var sgx = sig.x - camX, sgy = sig.y;
      if (sgx < -40 || sgx > W + 40) continue;
      var pulse = 0.5 + 0.5 * Math.sin(t * 3 + s * 2);
      if (sig.done) {
        ctx.fillStyle = '#5f7d8c'; ctx.font = '11px monospace'; ctx.textAlign = 'center';
        ctx.fillText('✓ SAMPLED', sgx, sgy - 46);
        continue;
      }
      ctx.strokeStyle = 'rgba(0,255,136,' + (0.5 + pulse * 0.5) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sgx, sgy); ctx.lineTo(sgx, sgy - 120 - pulse * 22); ctx.stroke();
      ctx.fillStyle = '#00ff88';
      ctx.beginPath(); ctx.arc(sgx, sgy - 8, 5 + pulse * 2, 0, TAU); ctx.fill();
      var lx = Math.max(95, Math.min(W - 95, sgx));
      ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
      ctx.fillText('SIGNAL ' + (s + 1) + ' · +' + sig.value + ' DATA', lx, sgy - 132 - pulse * 10);
      if (sig.progress > 0 && sig.progress < 1) {
        // Extraction progress ring + bar.
        ctx.fillStyle = 'rgba(6,9,19,0.85)';
        ctx.fillRect(sgx - 70, sgy - 108, 140, 16);
        ctx.strokeStyle = '#00ff88'; ctx.strokeRect(sgx - 70, sgy - 108, 140, 16);
        ctx.fillStyle = '#00ff88';
        ctx.fillRect(sgx - 68, sgy - 106, 136 * sig.progress, 12);
        ctx.fillStyle = '#00ff88'; ctx.font = '11px monospace';
        ctx.fillText('EXTRACTING ' + Math.round(sig.progress * 100) + '%', lx, sgy - 112);
      }
    }
    // Rover.
    var rx = r.x - camX, ry = r.y;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.fillStyle = '#0d2036'; ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(-22, -16, 44, 16); ctx.fill(); ctx.stroke();
    // Dish + mast.
    ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(6, -16); ctx.lineTo(14, -30); ctx.stroke();
    ctx.beginPath(); ctx.arc(14, -32, 6, Math.PI, 0); ctx.stroke();
    // Wheels.
    ctx.fillStyle = '#12294a'; ctx.strokeStyle = '#00f0ff';
    for (var wxi = -16; wxi <= 16; wxi += 16) {
      ctx.beginPath(); ctx.arc(wxi, 2, 6, 0, TAU); ctx.fill(); ctx.stroke();
    }
    // Headlight beam while moving.
    if (Math.abs(r.vx) > 8) {
      var dir = r.vx > 0 ? 1 : -1;
      ctx.fillStyle = 'rgba(0,240,255,0.10)';
      ctx.beginPath(); ctx.moveTo(dir * 22, -8); ctx.lineTo(dir * 120, -34); ctx.lineTo(dir * 120, 4); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Surface header (top-right, clear of the toast stack on the left).
    ctx.fillStyle = '#cfe8ef'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'right';
    ctx.fillText('SURFACE // ' + r.planet.name + '  ·  ' + r.planet.zone + '  ·  TRAVERSE ' + Math.round(r.x) + 'm', W - 16, 30);
    ctx.fillStyle = '#5f7d8c'; ctx.font = '11px monospace';
    ctx.fillText('Drive to a SIGNAL beacon — hold [E] to extract · [Q] lifts off any time', W - 16, 50);
    if (r.nearSignal && !r.nearSignal.done) {
      ctx.fillStyle = '#00ff88'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
      ctx.fillText('HOLD [E] — EXTRACTING SAMPLE', W / 2, H - 52);
    } else {
      ctx.fillStyle = '#cfe8ef'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
      ctx.fillText('PRESS [E] — RETURN TO ORBIT', W / 2, H - 52);
    }
  }

  window.AETHER.renderer = { draw: draw, W: W, H: H };
})();
