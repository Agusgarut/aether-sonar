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
    bg.addColorStop(0, '#05070f'); bg.addColorStop(0.6, '#04060c'); bg.addColorStop(1, '#03050a');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    if (G.mode === 'MENU') { drawMenuBackdrop(G, ctx); ctx.restore(); return; }
    if (G.mode === 'SURFACE') { drawSurface(G, ctx); ctx.restore(); return; }
    drawOrbit(G, ctx);
    ctx.restore();
  }

  /* ---------------- menu backdrop: slow starfield + one clean vector planet ---------------- */
  function drawMenuBackdrop(G, ctx) {
    var t = G.timeMs / 1000;
    // Two faint drifting nebula clouds behind the menu.
    var menuNeb = [
      { x: 330, y: 180, r: 420, rgb: '45,225,194', a: 0.05, drift: 3 },
      { x: 1080, y: 640, r: 480, rgb: '224,120,64', a: 0.045, drift: 2 }
    ];
    for (var n = 0; n < menuNeb.length; n++) {
      var nb = menuNeb[n];
      var nx = ((nb.x + t * nb.drift) % (W + 500)) - 250;
      var ng = ctx.createRadialGradient(nx, nb.y, 0, nx, nb.y, nb.r);
      ng.addColorStop(0, 'rgba(' + nb.rgb + ',' + nb.a + ')');
      ng.addColorStop(1, 'rgba(' + nb.rgb + ',0)');
      ctx.fillStyle = ng;
      ctx.beginPath(); ctx.arc(nx, nb.y, nb.r, 0, TAU); ctx.fill();
    }
    var MENU_STARS = ['#eaf6ff', '#9fd8ff', '#e8d9a0', '#2de1c2'];
    for (var i = 0; i < 220; i++) {
      var sx = (i * 173.3 + t * (4 + (i % 5))) % W;
      var sy = (i * 97.7) % H;
      ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.7 + i));
      ctx.fillStyle = MENU_STARS[i % MENU_STARS.length];
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
    }
    ctx.globalAlpha = 1;
    // One clean vector planet, lower right, with a single thin orbit ring.
    drawPlanetBody(ctx, 1010, 560, 210, '#2dd4bf', 0.9, t, 7);
    ctx.save();
    ctx.strokeStyle = 'rgba(45,225,194,0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(1010, 560, 330, 92, -0.18, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  /* ---------------- orbit view ---------------- */
  function drawOrbit(G, ctx) {
    var t = G.timeMs / 1000;
    var cam = G.cam;
    var shx = (Math.random() - 0.5) * G.shake, shy = (Math.random() - 0.5) * G.shake;
    ctx.save();
    ctx.translate(shx, shy);
    drawGrid(ctx, cam.x, cam.y, t, 0.55);
    drawZoneRings(G, ctx, cam);
    // Radiation pockets.
    for (var r = 0; r < G.world.radiation.length; r++) {
      var rad = G.world.radiation[r];
      var rx = rad.x - cam.x, ry = rad.y - cam.y;
      if (rx < -rad.r || rx > W + rad.r || ry < -rad.r || ry > H + rad.r) continue;
      var pulse = 0.10 + 0.06 * Math.sin(t * 2 + r);
      ctx.fillStyle = 'rgba(224,120,64,' + pulse + ')';
      ctx.beginPath(); ctx.arc(rx, ry, rad.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(224,120,64,0.5)'; ctx.setLineDash([6, 8]);
      ctx.beginPath(); ctx.arc(rx, ry, rad.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#e07840'; ctx.font = '11px monospace'; ctx.textAlign = 'center';
      ctx.fillText('⚠ RADIATION', rx, ry - rad.r - 8);
    }
    // Nebula / cosmic-dust clouds — slowest parallax layer, thin and faint.
    drawNebulae(G, ctx, cam, t);
    // Parallax stars: three layers at different depths, varied size/colour.
    var LAYER = [
      { par: 0.78, size: 0.75, dim: 0.55, tw: 0.5 },
      { par: 0.88, size: 1.0, dim: 0.8, tw: 0.8 },
      { par: 0.96, size: 1.6, dim: 1.0, tw: 1.3 }
    ];
    var STAR_COLORS = ['#eaf6ff', '#9fd8ff', '#e8d9a0', '#2de1c2', '#e07840'];
    for (var s = 0; s < G.world.stars.length; s++) {
      var st = G.world.stars[s];
      var lay = LAYER[s % 3];
      var sx = st.x - cam.x * lay.par, sy = st.y - cam.y * lay.par;
      sx = ((sx % 2600) + 2600) % 2600 - 660; sy = ((sy % 1800) + 1800) % 1800 - 500;
      if (sx < -6 || sx > W + 6 || sy < -6 || sy > H + 6) continue;
      var twk = 0.3 + 0.7 * Math.abs(Math.sin(t * lay.tw + st.tw));
      ctx.globalAlpha = lay.dim * twk;
      ctx.fillStyle = STAR_COLORS[Math.floor(st.tw * 7) % STAR_COLORS.length];
      var sr = st.r * lay.size;
      ctx.fillRect(sx, sy, sr, sr);
      // Brightest near stars get a tiny cross sparkle.
      if (lay.size > 1.4 && twk > 0.85 && sr > 2) {
        ctx.globalAlpha = lay.dim * (twk - 0.7);
        ctx.fillRect(sx + sr / 2 - 0.5, sy - 2.5, 1, sr + 5);
        ctx.fillRect(sx - 2.5, sy + sr / 2 - 0.5, sr + 5, 1);
      }
    }
    ctx.globalAlpha = 1;
    // Asteroids: solid textured rocks (baked once, drawn rotated) — positions,
    // sizes, collisions unchanged; only the rendering is solid and textured.
    for (var a = 0; a < G.world.asteroids.length; a++) {
      var as = G.world.asteroids[a];
      var ax = as.x - cam.x, ay = as.y - cam.y;
      if (ax < -40 || ax > W + 40 || ay < -40 || ay > H + 40) continue;
      var rtex = rockTexture(as);
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(as.rot + t * as.vr);
      ctx.drawImage(rtex.canvas, -rtex.size / 2, -rtex.size / 2);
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
      ctx.strokeStyle = '#3ddc97'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(anx, any - 13); ctx.lineTo(anx + 13, any); ctx.lineTo(anx, any + 13); ctx.lineTo(anx - 13, any); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(anx, any, 22 + 6 * Math.sin(t * 3), 0, TAU); ctx.stroke();
      ctx.fillStyle = '#3ddc97'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
      ctx.fillText(ano.discovered ? '◆ ' + ano.name : '? SIGNAL', anx, any - 28);
      ctx.restore();
    }
    // Scan waves.
    for (var w = 0; w < G.waves.length; w++) {
      var wv = G.waves[w];
      var wx = wv.x - cam.x, wy = wv.y - cam.y;
      var alpha = Math.max(0, 1 - wv.r / wv.maxR);
      ctx.strokeStyle = 'rgba(45,225,194,' + (0.85 * alpha + 0.15) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(wx, wy, wv.r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(45,225,194,' + (0.35 * alpha) + ')';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(wx, wy, wv.r * 0.92, 0, TAU); ctx.stroke();
    }
    // Discovery rings.
    for (var rg = G.rings.length - 1; rg >= 0; rg--) {
      var ring = G.rings[rg];
      var gx = ring.x - cam.x, gy = ring.y - cam.y;
      ctx.strokeStyle = 'rgba(61,220,151,' + ring.life + ')'; ctx.lineWidth = 3;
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
      ctx.fillStyle = 'rgba(61,220,151,' + (G.flash * 0.14) + ')';
      ctx.fillRect(-20, -20, W + 40, H + 40);
    }
    ctx.restore();
    drawRadar(G, ctx, t);
    drawLandingPrompt(G, ctx);
  }

  // Mix a hex colour toward white (f > 0) or black (f < 0). f in [-1, 1].
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    var t = f < 0 ? 0 : 255, p = Math.abs(f);
    r = Math.round(r + (t - r) * p); g = Math.round(g + (t - g) * p); b = Math.round(b + (t - b) * p);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  // ---- Offscreen texture caches (SwiftShader software rendering stalls on
  // per-frame gradients/shadowBlur; bake static textures once, drawImage after).
  var planetTexCache = {};
  function planetTexture(r, tint, seed, type) {
    var key = seed + ':' + r + ':' + tint;
    if (planetTexCache[key]) return planetTexCache[key];
    var S = Math.ceil(r * 2 + 4);
    var c = document.createElement('canvas'); c.width = S; c.height = S;
    var x = c.getContext('2d');
    var cx = S / 2, cy = S / 2;
    var rnd = window.AETHER.worldGen.mulberry32(seed * 7919 + 13);
    var light = shade(tint, 0.55);
    x.save();
    x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.clip();
    var base = x.createLinearGradient(cx - r * 0.75, cy - r * 0.75, cx + r * 0.75, cy + r * 0.75);
    base.addColorStop(0, light); base.addColorStop(0.45, tint); base.addColorStop(1, '#070b16');
    x.fillStyle = base;
    x.fillRect(0, 0, S, S);
    if (type === 0) {
      for (var p = 0; p < 4; p++) {
        var px = cx + (rnd() - 0.5) * r * 1.3, py = cy + (rnd() - 0.5) * r * 1.3;
        x.fillStyle = 'rgba(0,0,0,0.20)';
        x.beginPath(); x.arc(px, py, r * (0.22 + rnd() * 0.22), 0, TAU); x.fill();
      }
      for (var cc = 0; cc < 16; cc++) {
        var ccx = cx + (rnd() - 0.5) * r * 1.7, ccy = cy + (rnd() - 0.5) * r * 1.7;
        var ccr = r * (0.03 + rnd() * 0.085);
        if (Math.hypot(ccx - cx, ccy - cy) > r * 0.92) continue;
        x.fillStyle = 'rgba(0,0,0,0.38)';
        x.beginPath(); x.arc(ccx, ccy, ccr, 0, TAU); x.fill();
        x.strokeStyle = 'rgba(255,240,220,0.35)'; x.lineWidth = 1;
        x.beginPath(); x.arc(ccx - ccr * 0.18, ccy - ccr * 0.18, ccr * 0.85, Math.PI * 0.9, Math.PI * 1.7); x.stroke();
      }
    } else if (type === 1) {
      var ice = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      ice.addColorStop(0, 'rgba(220,240,248,0.5)'); ice.addColorStop(0.5, 'rgba(160,200,225,0.22)'); ice.addColorStop(1, 'rgba(10,20,40,0.35)');
      x.fillStyle = ice;
      x.fillRect(0, 0, S, S);
      x.strokeStyle = 'rgba(8,24,48,0.5)'; x.lineWidth = 1.1;
      for (var k = 0; k < 8; k++) {
        var kx = cx + (rnd() - 0.5) * r * 1.6, ky = cy + (rnd() - 0.5) * r * 1.6;
        x.beginPath(); x.moveTo(kx, ky);
        var ka = rnd() * TAU;
        for (var s2 = 0; s2 < 3; s2++) {
          ka += (rnd() - 0.5) * 1.4;
          kx += Math.cos(ka) * r * 0.22; ky += Math.sin(ka) * r * 0.22;
          x.lineTo(kx, ky);
        }
        x.stroke();
      }
      for (var f = 0; f < 5; f++) {
        x.fillStyle = 'rgba(20,50,90,0.30)';
        x.beginPath(); x.arc(cx + (rnd() - 0.5) * r * 1.4, cy + (rnd() - 0.5) * r * 1.4, r * (0.1 + rnd() * 0.16), 0, TAU); x.fill();
      }
    } else {
      for (var b = 0; b < 6; b++) {
        var by = cy - r + (b + 0.5) * (r * 2 / 6);
        x.fillStyle = b % 2 === 0 ? 'rgba(255,235,205,0.28)' : 'rgba(10,10,26,0.30)';
        x.beginPath(); x.ellipse(cx, by, r * 1.02, r * (0.13 + rnd() * 0.12), 0, 0, TAU); x.fill();
      }
    }
    x.restore();
    var tex = { canvas: c, size: S, type: type };
    planetTexCache[key] = tex;
    return tex;
  }

  // Baked rock texture, cached on the asteroid itself (lazy, only on-screen).
  var ROCK_BASE = ['#7a6a58', '#6b5a4a', '#5d6a72', '#7d6b52', '#6a5f52'];
  function rockTexture(as) {
    if (as._tex) return as._tex;
    var S = Math.ceil(as.r * 2 + 4);
    var c = document.createElement('canvas'); c.width = S; c.height = S;
    var x = c.getContext('2d');
    var cx = S / 2, cy = S / 2;
    var rockRnd = window.AETHER.worldGen.mulberry32((as.seed * 1000 | 0) + 5);
    var rockBase = ROCK_BASE[Math.floor(rockRnd() * ROCK_BASE.length)];
    var verts = [];
    for (var v = 0; v < as.verts; v++) {
      var va = (v / as.verts) * TAU;
      var vr = as.r * (0.72 + 0.28 * Math.abs(Math.sin(as.seed + v * 2.7)));
      verts.push([Math.cos(va) * vr, Math.sin(va) * vr]);
    }
    var rockPath = function () {
      x.beginPath();
      for (var q = 0; q < verts.length; q++) {
        if (q === 0) x.moveTo(cx + verts[q][0], cy + verts[q][1]);
        else x.lineTo(cx + verts[q][0], cy + verts[q][1]);
      }
      x.closePath();
    };
    var rg = x.createRadialGradient(cx - as.r * 0.35, cy - as.r * 0.35, as.r * 0.1, cx, cy, as.r * 1.25);
    rg.addColorStop(0, shade(rockBase, 0.45));
    rg.addColorStop(0.55, rockBase);
    rg.addColorStop(1, shade(rockBase, -0.75));
    rockPath(); x.fillStyle = rg; x.fill();
    x.save(); rockPath(); x.clip();
    var tg = x.createLinearGradient(cx - as.r, cy - as.r, cx + as.r, cy + as.r);
    tg.addColorStop(0, 'rgba(0,0,0,0)');
    tg.addColorStop(0.6, 'rgba(0,0,0,0.18)');
    tg.addColorStop(1, 'rgba(0,0,0,0.5)');
    x.fillStyle = tg; x.fillRect(0, 0, S, S);
    var nCrat = as.r > 14 ? 4 : as.r > 9 ? 3 : 2;
    for (var c2 = 0; c2 < nCrat; c2++) {
      var ccx = cx + (rockRnd() - 0.5) * as.r * 1.1, ccy = cy + (rockRnd() - 0.5) * as.r * 1.1;
      var ccr = as.r * (0.13 + rockRnd() * 0.12);
      if (Math.hypot(ccx - cx, ccy - cy) > as.r * 0.62) continue;
      x.fillStyle = 'rgba(0,0,0,0.42)';
      x.beginPath(); x.arc(ccx, ccy, ccr, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(255,235,210,0.30)'; x.lineWidth = 0.8;
      x.beginPath(); x.arc(ccx - ccr * 0.15, ccy - ccr * 0.15, ccr * 0.85, Math.PI * 0.9, Math.PI * 1.7); x.stroke();
    }
    x.restore();
    rockPath(); x.strokeStyle = '#241c14'; x.lineWidth = 1.2; x.stroke();
    x.strokeStyle = 'rgba(255,240,220,0.4)'; x.lineWidth = 1.2;
    x.beginPath();
    for (var h = 0; h <= 8; h++) {
      var ha = Math.PI * (0.95 + (h / 8) * 0.7);
      var hr = as.r * (0.72 + 0.28 * Math.abs(Math.sin(as.seed + Math.floor(ha / TAU * as.verts) * 2.7)));
      var hx = cx + Math.cos(ha) * hr, hy = cy + Math.sin(ha) * hr;
      if (h === 0) x.moveTo(hx, hy); else x.lineTo(hx, hy);
    }
    x.stroke();
    as._tex = { canvas: c, size: S };
    return as._tex;
  }

  // Baked nebula blob, cached on the nebula itself; breathing via globalAlpha.
  function nebulaTexture(nb) {
    if (nb._tex) return nb._tex;
    var S = Math.ceil(nb.r * 2);
    var c = document.createElement('canvas'); c.width = S; c.height = S;
    var x = c.getContext('2d');
    var g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, nb.r);
    g.addColorStop(0, 'rgba(' + nb.rgb + ',' + nb.a + ')');
    g.addColorStop(0.55, 'rgba(' + nb.rgb + ',' + (nb.a * 0.45) + ')');
    g.addColorStop(1, 'rgba(' + nb.rgb + ',0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(S / 2, S / 2, nb.r, 0, TAU); x.fill();
    nb._tex = { canvas: c, size: S };
    return nb._tex;
  }

  // Slow-drifting nebula clouds on the deepest parallax layer (0.55).
  function drawNebulae(G, ctx, cam, t) {
    var nebs = G.world.nebulae || [];
    ctx.save();
    for (var i = 0; i < nebs.length; i++) {
      var nb = nebs[i];
      var nx = nb.x - cam.x * 0.55 + t * nb.drift;
      var ny = nb.y - cam.y * 0.55 + Math.sin(t * 0.11 + nb.phase) * 24;
      nx = ((nx % 3600) + 3600) % 3600 - 1160;
      ny = ((ny % 2400) + 2400) % 2400 - 800;
      if (nx < -nb.r || nx > W + nb.r || ny < -nb.r || ny > H + nb.r) continue;
      var tex = nebulaTexture(nb);
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 0.23 + nb.phase);
      ctx.drawImage(tex.canvas, nx - tex.size / 2, ny - tex.size / 2);
    }
    ctx.restore();
  }

  function drawGrid(ctx, camX, camY, t, alpha) {
    // One faint, wide vector grid — breathing room, no coordinate clutter.
    ctx.save();
    ctx.strokeStyle = 'rgba(45,225,194,' + (0.05 * alpha + 0.015) + ')';
    ctx.lineWidth = 1;
    var step = 256;
    var ox = -(camX % step), oy = -(camY % step);
    ctx.beginPath();
    for (var x = ox; x <= W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (var y = oy; y <= H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    ctx.restore();
  }

  function drawZoneRings(G, ctx, cam) {
    var o = G.world.origin;
    var ox = o.x - cam.x, oy = o.y - cam.y;
    var rings = [
      { r: 1200, label: 'CORE', color: 'rgba(45,225,194,0.30)' },
      { r: 2600, label: 'MID-RIM', color: 'rgba(61,220,151,0.30)' }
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
    ctx.strokeStyle = 'rgba(45,225,194,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(ox, oy, 10, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ox - 18, oy); ctx.lineTo(ox + 18, oy); ctx.moveTo(ox, oy - 18); ctx.lineTo(ox, oy + 18); ctx.stroke();
    ctx.fillStyle = '#2de1c2'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
    ctx.fillText('HOME BEACON', ox + 22, oy + 4);
    ctx.restore();
  }

  // Realistic textured planet: baked seeded surface (crater desert / ice ocean /
  // gas giant) + per-frame terminator shadow, atmospheric halo + rim light.
  // `seed` picks the texture type and fixes every feature deterministically.
  function drawPlanetBody(ctx, x, y, r, tint, ring, t, seed) {
    seed = (seed === undefined ? 1 : seed) | 0;
    var type = ((seed % 3) + 3) % 3; // 0 desert craters, 1 ice ocean, 2 gas giant
    var light = shade(tint, 0.55);
    // Atmospheric halo.
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.3);
    g.addColorStop(0, tint + '44'); g.addColorStop(0.55, tint + '1c'); g.addColorStop(1, tint + '00');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 1.3, 0, TAU); ctx.fill();

    // Baked surface texture.
    var tex = planetTexture(r, tint, seed, type);
    ctx.drawImage(tex.canvas, x - tex.size / 2, y - tex.size / 2);

    // Gas giant only: slow band shimmer + a drifting storm spot (cheap, alive).
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
    if (type === 2) {
      for (var b = 0; b < 2; b++) {
        var by = y - r * 0.3 + b * r * 0.55 + Math.sin(t * 0.07 + seed + b * 1.7) * 4;
        ctx.fillStyle = b === 0 ? 'rgba(255,235,205,0.16)' : 'rgba(10,10,26,0.18)';
        ctx.beginPath(); ctx.ellipse(x, by, r * 1.02, r * 0.1, 0, 0, TAU); ctx.fill();
      }
      var stormX = x + Math.sin(t * 0.05 + seed * 2.1) * r * 0.35;
      var stormY = y + r * 0.28;
      ctx.fillStyle = 'rgba(224,120,64,0.5)';
      ctx.beginPath(); ctx.ellipse(stormX, stormY, r * 0.2, r * 0.11, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,190,0.55)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(stormX, stormY, r * 0.2, r * 0.11, 0, 0, TAU); ctx.stroke();
    }
    // Terminator: the dark side swallows the texture.
    var term = ctx.createLinearGradient(x - r * 0.8, y - r * 0.8, x + r * 0.85, y + r * 0.85);
    term.addColorStop(0, 'rgba(2,4,10,0)');
    term.addColorStop(0.55, 'rgba(2,4,10,0.12)');
    term.addColorStop(0.85, 'rgba(2,4,10,0.72)');
    term.addColorStop(1, 'rgba(2,4,10,0.92)');
    ctx.fillStyle = term;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();

    // Rim light on the lit side (two-pass stroke, no shadowBlur) + crisp rim.
    ctx.save();
    ctx.strokeStyle = tint; ctx.lineWidth = 6;
    ctx.globalAlpha = 0.22;
    ctx.beginPath(); ctx.arc(x, y, r - 1.5, Math.PI * 0.75, Math.PI * 1.75); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = light; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(x, y, r - 1.5, Math.PI * 0.75, Math.PI * 1.75); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = tint; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    if (ring) {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(0.35);
      ctx.strokeStyle = tint + 'aa'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.55, r * 0.34, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(210,232,228,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.72, r * 0.4, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlanet(G, ctx, pl, cam, t) {
    var x = pl.x - cam.x, y = pl.y - cam.y;
    if (x < -pl.r * 2 || x > W + pl.r * 2 || y < -pl.r * 2 || y > H + pl.r * 2) return;
    // Gravity well hint.
    ctx.strokeStyle = 'rgba(224,120,64,0.13)'; ctx.setLineDash([4, 10]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, pl.r * 2.4, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    drawPlanetBody(ctx, x, y, pl.r, pl.tint, pl.ring, t, pl.seed);
    // Name label + zone + ping flash.
    ctx.textAlign = 'center';
    var ping = pl.pingT && (G.timeMs - pl.pingT) < 1600;
    ctx.fillStyle = ping ? '#2de1c2' : '#d2e8e4';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(pl.name, x, y - pl.r - 26);
    ctx.fillStyle = '#5d7a80'; ctx.font = '10px monospace';
    ctx.fillText(pl.zone + ' · SURVEY VALUE ' + pl.dataValue, x, y - pl.r - 12);
    if (ping) {
      ctx.strokeStyle = 'rgba(45,225,194,' + (1 - (G.timeMs - pl.pingT) / 1600) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, pl.r + 12 + (G.timeMs - pl.pingT) / 40, 0, TAU); ctx.stroke();
    }
    // Landing hint when in range and slow.
    var d = Math.hypot(G.ship.x - pl.x, G.ship.y - pl.y);
    if (d < pl.r + 150 && G.ship.speed < 70 && G.mode === 'ORBIT') {
      ctx.fillStyle = '#3ddc97'; ctx.font = 'bold 12px monospace';
      ctx.fillText('▼ LAND [E] — ' + pl.name + ' ▼', x, y + pl.r + 26);
    }
  }

  function drawShip(G, ctx, cam) {
    var s = G.ship;
    var x = s.x - cam.x, y = s.y - cam.y;
    // Velocity vector: drift direction + magnitude.
    var sp = Math.hypot(s.vx, s.vy);
    if (sp > 24) {
      ctx.strokeStyle = 'rgba(45,225,194,0.65)'; ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + s.vx * 0.55, y + s.vy * 0.55); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#2de1c2'; ctx.font = '10px monospace'; ctx.textAlign = 'left';
      ctx.fillText(Math.round(sp) + ' m/s', x + s.vx * 0.55 + 6, y + s.vy * 0.55);
    }
    ctx.save();
    ctx.translate(x, y); ctx.rotate(s.angle); // tip follows the steering heading
    ctx.scale(1.45, 1.45);
    // Soft glow halo behind the cursor (radial gradient, no shadowBlur).
    var hg = ctx.createRadialGradient(0, 0, 0, 0, 0, 48);
    hg.addColorStop(0, 'rgba(45,225,194,0.20)');
    hg.addColorStop(1, 'rgba(45,225,194,0)');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(0, 0, 48, 0, TAU); ctx.fill();
    // Ion thruster flame bursting from the cursor's back notch (W / Up held).
    if (s.thrusting) {
      var fl = 18 + Math.random() * 14;
      ctx.fillStyle = 'rgba(45,225,194,0.85)';
      ctx.beginPath(); ctx.moveTo(-2, -4.5); ctx.lineTo(-2 - fl, 0); ctx.lineTo(-2, 4.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(224,240,255,0.95)';
      ctx.beginPath(); ctx.moveTo(-2, -2.2); ctx.lineTo(-2 - fl * 0.55, 0); ctx.lineTo(-2, 2.2); ctx.closePath(); ctx.fill();
    }
    // Mouse-cursor pointer: sharp symmetric arrowhead with an angled V-notch
    // tail — the recognisable silhouette. Bright neon outline, dark fill, glow.
    var cursorPath = function () {
      ctx.beginPath();
      ctx.moveTo(22, 0);      // tip
      ctx.lineTo(-10, -13);   // upper back corner
      ctx.lineTo(-2, 0);      // V-notch point (thruster sits here)
      ctx.lineTo(-10, 13);    // lower back corner
      ctx.closePath();
    };
    ctx.save();
    var cg = ctx.createLinearGradient(22, 0, -10, 0);
    cg.addColorStop(0, 'rgba(20,48,66,0.92)');
    cg.addColorStop(1, 'rgba(8,16,28,0.92)');
    cursorPath(); ctx.fillStyle = cg; ctx.fill();
    ctx.strokeStyle = 'rgba(45,225,194,0.35)'; ctx.lineWidth = 5;
    cursorPath(); ctx.stroke();
    ctx.strokeStyle = '#8ff5dd'; ctx.lineWidth = 2;
    cursorPath(); ctx.stroke();
    ctx.restore();
    // Inner hairline echo of the cursor + bright tip accent.
    ctx.strokeStyle = 'rgba(45,225,194,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(15, 0); ctx.lineTo(-6, -8.5); ctx.lineTo(-1.5, 0); ctx.lineTo(-6, 8.5);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#eafff7';
    ctx.beginPath(); ctx.arc(13, 0, 1.8, 0, TAU); ctx.fill();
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
    ctx.strokeStyle = 'rgba(45,225,194,0.35)';
    ctx.beginPath(); ctx.arc(rx + size / 2, ry + size / 2, 1200 * scale, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(61,220,151,0.35)';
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
        ctx.fillStyle = '#3ddc97';
        ctx.fillRect(rx + ano.x * scale - 2, ry + ano.y * scale - 2, 4, 4);
      } else if (blink) {
        ctx.strokeStyle = '#3ddc97'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(rx + ano.x * scale, ry + ano.y * scale, 5, 0, TAU); ctx.stroke();
      }
    }
    // Ship triangle.
    var sx = rx + G.ship.x * scale, sy = ry + G.ship.y * scale;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(G.ship.angle);
    ctx.fillStyle = '#2de1c2';
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -4.5); ctx.lineTo(-5, 4.5); ctx.closePath(); ctx.fill();
    ctx.restore();
    // View rect.
    ctx.strokeStyle = 'rgba(210,232,228,0.4)';
    ctx.strokeRect(rx + G.cam.x * scale, ry + G.cam.y * scale, W * scale, H * scale);
    ctx.fillStyle = '#5d7a80'; ctx.font = '10px monospace'; ctx.textAlign = 'left';
    ctx.fillText('SECTOR RADAR · ' + G.zone, rx + 2, ry + size + 13);
    ctx.restore();
  }

  function drawLandingPrompt(G, ctx) {
    var pl = window.AETHER.physics.canLand(G);
    if (!pl || G.mode !== 'ORBIT') return;
    ctx.save();
    ctx.fillStyle = 'rgba(61,220,151,0.95)';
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
    sky.addColorStop(0, '#04060d'); sky.addColorStop(0.7, '#080e1c'); sky.addColorStop(1, '#0a111f');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 130; i++) {
      var sx = (i * 211.7) % W, sy = (i * 131.3) % 300;
      ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(t * 0.6 + i));
      ctx.fillStyle = '#d8efe9';
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
    // Distant planet in the sky (the one we came from is below; show a neighbour).
    drawPlanetBody(ctx, 1050, 120, 52, '#3fae8a', false, t, 21);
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
    // Traverse grid + distance ticks.
    ctx.fillStyle = '#5d7a80'; ctx.font = '10px monospace'; ctx.textAlign = 'left';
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
        ctx.fillStyle = '#5d7a80'; ctx.font = '11px monospace'; ctx.textAlign = 'center';
        ctx.fillText('✓ SAMPLED', sgx, sgy - 46);
        continue;
      }
      ctx.strokeStyle = 'rgba(61,220,151,' + (0.5 + pulse * 0.5) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sgx, sgy); ctx.lineTo(sgx, sgy - 120 - pulse * 22); ctx.stroke();
      ctx.fillStyle = '#3ddc97';
      ctx.beginPath(); ctx.arc(sgx, sgy - 8, 5 + pulse * 2, 0, TAU); ctx.fill();
      var lx = Math.max(95, Math.min(W - 95, sgx));
      ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
      ctx.fillText('SIGNAL ' + (s + 1) + ' · +' + sig.value + ' DATA', lx, sgy - 132 - pulse * 10);
      if (sig.progress > 0 && sig.progress < 1) {
        // Extraction progress ring + bar.
        ctx.fillStyle = 'rgba(6,9,19,0.85)';
        ctx.fillRect(sgx - 70, sgy - 108, 140, 16);
        ctx.strokeStyle = '#3ddc97'; ctx.strokeRect(sgx - 70, sgy - 108, 140, 16);
        ctx.fillStyle = '#3ddc97';
        ctx.fillRect(sgx - 68, sgy - 106, 136 * sig.progress, 12);
        ctx.fillStyle = '#3ddc97'; ctx.font = '11px monospace';
        ctx.fillText('EXTRACTING ' + Math.round(sig.progress * 100) + '%', lx, sgy - 112);
      }
    }
    // Rover.
    var rx = r.x - camX, ry = r.y;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.fillStyle = '#0e2233'; ctx.strokeStyle = '#3ddc97'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(-22, -16, 44, 16); ctx.fill(); ctx.stroke();
    // Dish + mast.
    ctx.strokeStyle = '#3ddc97'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(6, -16); ctx.lineTo(14, -30); ctx.stroke();
    ctx.beginPath(); ctx.arc(14, -32, 6, Math.PI, 0); ctx.stroke();
    // Wheels.
    ctx.fillStyle = '#12294a'; ctx.strokeStyle = '#2de1c2';
    for (var wxi = -16; wxi <= 16; wxi += 16) {
      ctx.beginPath(); ctx.arc(wxi, 2, 6, 0, TAU); ctx.fill(); ctx.stroke();
    }
    // Headlight beam while moving.
    if (Math.abs(r.vx) > 8) {
      var dir = r.vx > 0 ? 1 : -1;
      ctx.fillStyle = 'rgba(45,225,194,0.10)';
      ctx.beginPath(); ctx.moveTo(dir * 22, -8); ctx.lineTo(dir * 120, -34); ctx.lineTo(dir * 120, 4); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Surface header (top-right, clear of the toast stack on the left).
    ctx.fillStyle = '#d2e8e4'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'right';
    ctx.fillText('SURFACE // ' + r.planet.name + '  ·  ' + r.planet.zone + '  ·  TRAVERSE ' + Math.round(r.x) + 'm', W - 16, 30);
    ctx.fillStyle = '#5d7a80'; ctx.font = '11px monospace';
    ctx.fillText('Drive to a SIGNAL beacon — hold [E] to extract · [Q] lifts off any time', W - 16, 50);
    if (r.nearSignal && !r.nearSignal.done) {
      ctx.fillStyle = '#3ddc97'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
      ctx.fillText('HOLD [E] — EXTRACTING SAMPLE', W / 2, H - 52);
    } else {
      ctx.fillStyle = '#d2e8e4'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
      ctx.fillText('PRESS [E] — RETURN TO ORBIT', W / 2, H - 52);
    }
  }

  window.AETHER.renderer = { draw: draw, W: W, H: H };
})();
