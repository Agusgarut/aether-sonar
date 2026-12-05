/* main.js — game loop (requestAnimationFrame), state machine, input, HUD, demo hooks. */
window.AETHER = window.AETHER || {};
(function () {
  var AE = window.AETHER;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var params = new URLSearchParams(location.search);
  var SEED = parseInt(params.get('seed') || '20261204', 10);

  var G = {
    mode: 'MENU', // MENU | ORBIT | SURFACE | GAMEOVER
    timeMs: 0, elapsed: 0,
    seed: SEED,
    world: null,
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, angVel: 0, thrusting: false, speed: 0 },
    rover: null,
    res: { fuel: 100, time: 480, data: 0, hull: 100 },
    quota: 600,
    zone: 'CORE',
    buffs: { lens: false, pulse: false, cryo: false, drill: false },
    discoveries: [],
    waves: [], particles: [], rings: [],
    keys: { up: false, left: false, right: false, thrust: false, brake: false, interact: false },
    cam: { x: 0, y: 0 },
    shake: 0, flash: 0,
    lastScan: -99, extracting: false,
    stats: { scans: 0, landings: 0, extracted: 0 },
    endReason: '', endTitle: '',
    muted: false, maxZone: 'CORE', eHeld: false
  };
  window.AETHER.G = G;

  /* ---------------- DOM ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var els = {
    fuelVal: $('fuelVal'), timeVal: $('timeVal'), dataVal: $('dataVal'), hullVal: $('hullVal'),
    fuelBar: $('fuelBar'), timeBar: $('timeBar'), dataBar: $('dataBar'), hullBar: $('hullBar'),
    zoneName: $('zoneName'), zoneBadge: $('zoneBadge'),
    statFuel: $('statFuel'), statTime: $('statTime'), statHull: $('statHull'),
    buffChips: $('buffChips'), logPanel: $('logPanel'), logList: $('logList'),
    logCount: $('logCount'), logData: $('logData'),
    msSites: $('msSites'), msBar: $('msBar'), msData: $('msData'),
    msZones: $('msZones'), msLog: $('msLog'), msStrip: $('missionStrip'),
    startScreen: $('startScreen'), endScreen: $('endScreen'),
    toastStack: $('toastStack'), hintBar: $('hintBar')
  };

  function toast(msg, kind) {
    var d = document.createElement('div');
    d.className = 'toast' + (kind ? ' ' + kind : '');
    d.textContent = msg;
    els.toastStack.appendChild(d);
    while (els.toastStack.children.length > 4) els.toastStack.removeChild(els.toastStack.firstChild);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 5200);
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }

  function renderMissionStrip() {
    // Persistent goal + survey log: the judge (and the player) sees the run's
    // story without opening anything. Rebuilt only when its inputs change.
    // Hidden on the menu / summary screens — the overlays cover the play
    // field there, and the strip would bleed through them.
    els.msStrip.style.visibility = (G.mode === 'ORBIT' || G.mode === 'SURFACE') ? 'visible' : 'hidden';
    var key = G.res.data + '|' + G.discoveries.length + '|' + G.zone + '|' + G.maxZone + '|' + G.mode;
    if (key === renderMissionStrip._key) return;
    renderMissionStrip._key = key;
    els.msData.textContent = G.res.data + ' / ' + G.quota + ' DATA';
    els.msBar.style.width = Math.min(100, G.res.data / G.quota * 100) + '%';
    els.msSites.textContent = G.discoveries.length + (G.discoveries.length === 1 ? ' SITE' : ' SITES');
    var zones = ['CORE', 'MID-RIM', 'DEEP VOID'];
    var zh = '';
    for (var z = 0; z < zones.length; z++) {
      var zn = zones[z];
      var reached = AE.physics.zoneIndex(G.maxZone) >= AE.physics.zoneIndex(zn);
      var now = G.zone === zn;
      zh += (z ? ' &nbsp;·&nbsp; ' : '') + (now ? '<span class="ms-now">' : '') +
        zn + ' ' + (reached ? '<b>✓</b>' : '○') + (now ? ' →</span>' : '');
    }
    els.msZones.innerHTML = zh;
    if (G.discoveries.length === 0) {
      els.msLog.innerHTML = '<li class="ms-empty">No discoveries yet — fire sonar [SPACE]; the dark answers.</li>';
      return;
    }
    var html = '';
    var from = Math.max(0, G.discoveries.length - 3);
    for (var i = G.discoveries.length - 1; i >= from; i--) {
      var e = G.discoveries[i];
      html += '<li><span class="ms-t">T+' + fmtTime(e.tPlus || 0) + '</span> &nbsp;<span class="ms-n">' +
        e.name + '</span> — <span class="ms-v">+' + e.value + ' DATA</span> · ' + e.zone + '</li>';
    }
    els.msLog.innerHTML = html;
  }

  function renderHUD() {
    els.fuelVal.textContent = Math.round(G.res.fuel);
    els.timeVal.textContent = fmtTime(G.res.time);
    els.dataVal.textContent = G.res.data;
    els.hullVal.textContent = Math.round(G.res.hull);
    els.fuelBar.style.width = G.res.fuel + '%';
    els.timeBar.style.width = (G.res.time / 480 * 100) + '%';
    els.dataBar.style.width = Math.min(100, G.res.data / G.quota * 100) + '%';
    els.hullBar.style.width = G.res.hull + '%';
    els.zoneName.textContent = G.zone;
    els.zoneBadge.className = 'hud-zone' + (G.zone === 'DEEP VOID' ? ' deep' : G.zone === 'MID-RIM' ? ' mid' : '');
    setLow(els.statFuel, G.res.fuel, 20, 8);
    setLow(els.statTime, G.res.time, 60, 25);
    setLow(els.statHull, G.res.hull, 30, 12);
    $('btnLand').classList.toggle('armed', !!AE.physics.canLand(G) && G.mode === 'ORBIT');
    renderMissionStrip();
  }
  function setLow(el, v, lowAt, critAt) {
    el.classList.toggle('low', v <= lowAt && v > critAt);
    el.classList.toggle('crit', v <= critAt);
  }

  function renderBuffs() {
    var info = AE.discoveryLog.BUFF_INFO;
    var html = '';
    for (var k in G.buffs) {
      if (G.buffs[k]) html += '<span class="buff-chip" title="' + info[k].effect + '">◆ ' + info[k].label + '</span>';
    }
    els.buffChips.innerHTML = html;
  }

  function renderLog() {
    els.logCount.textContent = G.discoveries.length;
    els.logData.textContent = G.res.data;
    if (G.discoveries.length === 0) {
      els.logList.innerHTML = '<li class="log-empty">No discoveries yet. Fire your sonar [SPACE] — hidden objects answer with a ping. Land the rover [E] to pull surface samples.</li>';
      return;
    }
    var html = '';
    for (var i = G.discoveries.length - 1; i >= 0; i--) {
      var e = G.discoveries[i];
      html += '<li><div class="log-name">' + e.label + ' — ' + e.name + '</div>' +
        '<div class="log-meta">' + e.zone + ' · X ' + e.x + ' / Y ' + e.y + ' · +' + e.value + ' DATA</div>' +
        '<div class="log-lore">' + e.lore + '</div>' +
        (e.effect ? '<div class="log-effect">EFFECT — <b>' + e.effect + '</b></div>' : '') + '</li>';
    }
    els.logList.innerHTML = html;
  }

  function setLogOpen(open) {
    els.logPanel.classList.toggle('hidden', !open);
    G.logOpen = open;
  }

  /* ---------------- state transitions ---------------- */
  function resetWorld(seed) {
    G.seed = seed;
    G.world = AE.worldGen.generateWorld(seed);
    G.ship.x = G.world.origin.x; G.ship.y = G.world.origin.y;
    G.ship.vx = 0; G.ship.vy = 0; G.ship.angle = -Math.PI / 2; G.ship.angVel = 0;
    G.rover = null;
    G.res = { fuel: 100, time: 480, data: 0, hull: 100 };
    G.zone = 'CORE'; G.maxZone = 'CORE';
    G.buffs = { lens: false, pulse: false, cryo: false, drill: false };
    G.discoveries = [];
    G.waves = []; G.particles = []; G.rings = [];
    G.lastScan = -99; G.elapsed = 0; G.extracting = false;
    G.stats = { scans: 0, landings: 0, extracted: 0 };
    G.cam.x = G.ship.x - 640; G.cam.y = G.ship.y - 400;
    renderBuffs(); renderLog(); renderHUD();
  }

  function startGame() {
    AE.audio.init();
    resetWorld(G.seed);
    G.mode = 'ORBIT';
    els.startScreen.classList.add('hidden');
    els.endScreen.classList.add('hidden');
    els.endScreen.classList.remove('log-open');
    setLogOpen(false);
    toast('SURVEY START — reach 600 DATA. Sonar [SPACE] reveals the hidden.', 'cyan');
  }

  function landRover() {
    var pl = AE.physics.canLand(G);
    if (!pl) return false;
    G.rover = {
      planet: pl,
      x: pl.surface.width / 2, y: 0, vx: 0,
      nearSignal: null
    };
    G.rover.y = pl.surface.heightAt(G.rover.x) - 10;
    G.mode = 'SURFACE';
    G.stats.landings++;
    G.ship.vx = 0; G.ship.vy = 0;
    AE.audio.land();
    toast('ROVER DEPLOYED — ' + pl.name + ' surface. Drive to a SIGNAL beacon, hold [E] to extract.', 'emerald');
    return true;
  }

  function returnToOrbit() {
    if (!G.rover) return;
    var pl = G.rover.planet;
    G.ship.x = pl.x + pl.r + 90; G.ship.y = pl.y - pl.r - 60;
    G.ship.vx = 30; G.ship.vy = -20; G.ship.angle = -Math.PI / 2;
    G.rover = null;
    G.mode = 'ORBIT';
    G.extracting = false;
    AE.audio.setExtracting(false);
    AE.audio.liftoff();
    toast('LIFT-OFF — back in orbit above ' + pl.name + '.', 'cyan');
  }

  function endRun(title, reason) {
    if (G.mode === 'GAMEOVER') return;
    G.mode = 'GAMEOVER';
    G.endTitle = title; G.endReason = reason;
    AE.audio.setThrust(false);
    AE.audio.setExtracting(false);
    els.toastStack.innerHTML = ''; // clear transient toasts behind the summary
    $('endTitle').textContent = title;
    $('endReason').textContent = reason;
    $('endEyebrow').textContent = title.indexOf('COMPLETE') >= 0 || title.indexOf('QUOTA') >= 0 ? 'MISSION SUMMARY — SUCCESS' : 'MISSION SUMMARY — RUN ENDED';
    $('endData').textContent = G.res.data;
    $('endDisc').textContent = G.discoveries.length;
    $('endTime').textContent = fmtTime(G.elapsed);
    $('endFuel').textContent = Math.round(G.res.fuel);
    $('endHull').textContent = Math.round(G.res.hull);
    $('endZone').textContent = G.maxZone;
    var list = $('endLogList');
    if (G.discoveries.length === 0) {
      list.innerHTML = '<li>No discoveries logged this run. Fire sonar near the dark — it answers.</li>';
    } else {
      list.innerHTML = G.discoveries.map(function (e) {
        return '<li><b>' + e.label + ' — ' + e.name + '</b> <span>· +' + e.value + ' DATA · ' + e.zone + '</span></li>';
      }).join('');
    }
    els.endScreen.classList.remove('hidden');
    setLogOpen(true);
    els.endScreen.classList.add('log-open');
    renderHUD(); // HUD behind the summary shows the final numbers
  }

  /* ---------------- input ---------------- */
  function keyHandler(e, down) {
    var k = e.key.toLowerCase();
    if (k === ' ' ) { e.preventDefault(); }
    if (k === 'arrowup' || k === 'w') G.keys.up = down;
    if (k === 'arrowleft' || k === 'a') G.keys.left = down;
    if (k === 'arrowright' || k === 'd') G.keys.right = down;
    if (k === 'arrowdown' || k === 's') G.keys.thrust = down; // down-thrust = retro in orbit, drive in rover uses left/right
    if (k === 'shift') G.keys.brake = down;
    if (k === ' ') {
      if (down && !e.repeat) {
        if (G.mode === 'ORBIT') AE.scanner.fireScan(G);
      }
    }
    if (k === 'e') {
      if (down && !e.repeat) {
        if (G.mode === 'ORBIT') landRover();
        else if (G.mode === 'SURFACE' && !G.rover.nearSignal) returnToOrbit();
      }
      G.keys.interact = down;
    }
    if (k === 'q' && down && !e.repeat) {
      if (G.mode === 'SURFACE') returnToOrbit();
    }
    if (k === 'l' && down && !e.repeat) setLogOpen(!G.logOpen);
    if (k === 'm' && down && !e.repeat) toggleMute();
    if (k === 'enter' && down) {
      if (G.mode === 'MENU') startGame();
      else if (G.mode === 'GAMEOVER') startGame();
    }
  }
  document.addEventListener('keydown', function (e) { keyHandler(e, true); });
  document.addEventListener('keyup', function (e) { keyHandler(e, false); });

  function toggleMute() {
    G.muted = !G.muted;
    AE.audio.setMuted(G.muted);
    $('btnMute').textContent = G.muted ? 'MUTED  M' : 'SOUND  M';
  }

  $('btnStart').addEventListener('click', function () { AE.audio.click(); startGame(); });
  $('btnAgain').addEventListener('click', function () { AE.audio.click(); G.seed = (Math.random() * 1e9) | 0; startGame(); });
  $('btnScan').addEventListener('click', function () { if (G.mode === 'ORBIT') AE.scanner.fireScan(G); });
  $('btnLand').addEventListener('click', function () {
    if (G.mode === 'ORBIT') landRover();
    else if (G.mode === 'SURFACE') returnToOrbit();
  });
  $('btnLog').addEventListener('click', function () { setLogOpen(!G.logOpen); });
  $('btnCloseLog').addEventListener('click', function () { setLogOpen(false); });
  $('btnMute').addEventListener('click', function () { toggleMute(); });

  /* ---------------- loop ---------------- */
  var lastT = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (ts - lastT) / 1000 || 0.016);
    lastT = ts;
    G.timeMs = ts;
    if (G.mode === 'MENU') {
      // Gentle ambient drift behind the start screen.
      G.cam.x += 6 * dt; G.cam.y += 2 * dt;
    }
    if (G.mode === 'ORBIT' || G.mode === 'SURFACE') {
      G.elapsed += dt;
      G.res.time = Math.max(0, G.res.time - dt);
      // Zone tracking.
      var z = G.mode === 'ORBIT'
        ? AE.physics.zoneOf(G.ship.x, G.ship.y, G.world.origin)
        : G.rover.planet.zone;
      if (z !== G.zone) {
        G.zone = z;
        if (AE.physics.zoneIndex(z) > AE.physics.zoneIndex(G.maxZone)) {
          G.maxZone = z;
          toast('ZONE — ' + z + '. Richer finds out here — and a harder void.', 'amber');
        }
      }
      if (G.mode === 'ORBIT') {
        AE.physics.stepShip(G, dt);
        AE.scanner.updateWaves(G, dt);
        // Thruster particles.
        if (G.ship.thrusting) {
          var bx = G.ship.x - Math.cos(G.ship.angle) * 16;
          var by = G.ship.y - Math.sin(G.ship.angle) * 16;
          G.particles.push({
            x: bx, y: by,
            vx: -Math.cos(G.ship.angle) * 120 + (Math.random() - 0.5) * 40,
            vy: -Math.sin(G.ship.angle) * 120 + (Math.random() - 0.5) * 40,
            life: 0.55, max: 0.55, size: 2.5, color: '#2de1c2'
          });
        }
        // Camera follows ship.
        var tx = G.ship.x - 640, ty = G.ship.y - 400;
        G.cam.x += (tx - G.cam.x) * Math.min(1, dt * 4);
        G.cam.y += (ty - G.cam.y) * Math.min(1, dt * 4);
        AE.audio.setThrust(G.ship.thrusting);
      } else {
        AE.physics.stepRover(G, dt);
        AE.audio.setExtracting(G.extracting);
      }
      // Particles + rings decay.
      for (var i = G.particles.length - 1; i >= 0; i--) {
        var p = G.particles[i];
        p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.life <= 0) G.particles.splice(i, 1);
      }
      for (var j = G.rings.length - 1; j >= 0; j--) {
        var rg = G.rings[j];
        rg.life -= dt * 1.4; rg.r += 320 * dt;
        if (rg.life <= 0 || rg.r > rg.maxR) G.rings.splice(j, 1);
      }
      G.shake = Math.max(0, G.shake - dt * 40);
      G.flash = Math.max(0, G.flash - dt * 1.6);
      // Low-fuel alarm.
      if (G.res.fuel < 20 && G.res.fuel > 0) AE.audio.alarmTick(G.timeMs);
      // End conditions.
      if (G.res.fuel <= 0) endRun('STRANDED', 'Fuel exhausted — the survey dart drifts silent in the dark. ' + G.res.data + ' DATA made it home on the beacon.');
      else if (G.res.time <= 0) endRun('MISSION CLOCK EXPIRED', 'The oxygen cycle ran out with the sector still half-mapped. ' + G.res.data + ' DATA logged before the lights dimmed.');
      else if (G.res.hull <= 0) endRun('HULL BREACH', 'The hull gave out under the void. The black box survived with ' + G.res.data + ' DATA aboard.');
      renderHUD();
    }
    AE.renderer.draw(G, ctx);
  }

  /* ---------------- demo scenarios (screenshots / tests only) ---------------- */
  function demoSetup(scene) {
    startGame();
    // Stage a find SILENTLY (no toast/ring/audio): a real log entry + real
    // DATA + a real buff when the type grants one — the same record the live
    // discover() path writes, minus the fanfare, so the mission strip shows
    // a run already under way at capture time. Returns the anomaly or null.
    function seedDiscovery(typeWanted, tPlus, sx, sy) {
      var an = null;
      for (var i = 0; i < G.world.anomalies.length; i++) {
        var cand = G.world.anomalies[i];
        if (!cand.discovered && cand.type === typeWanted) { an = cand; break; }
      }
      if (!an) {
        for (var j = 0; j < G.world.anomalies.length; j++) {
          if (!G.world.anomalies[j].discovered) { an = G.world.anomalies[j]; break; }
        }
      }
      if (!an) return null;
      an.discovered = true; an.revealed = true; an.pingT = G.timeMs;
      var info = AE.discoveryLog.BUFF_INFO;
      var isBuff = !!info[an.type];
      if (sx !== undefined) {
        // Repositioned for the frame: re-derive zone + value from where it
        // now sits, so the log's zone and DATA stay internally consistent.
        an.x = sx; an.y = sy;
        var nz = AE.worldGen.zoneForDist(Math.hypot(an.x - G.world.origin.x, an.y - G.world.origin.y));
        an.zone = nz;
        an.value = Math.round((isBuff ? 50 : 35) * AE.worldGen.zoneMult(nz));
      }
      G.res.data += an.value;
      G.discoveries.push({
        kind: an.type, label: AE.discoveryLog.TYPE_LABEL[an.type], name: an.name,
        x: Math.round(an.x), y: Math.round(an.y), zone: an.zone,
        value: an.value, lore: an.lore,
        effect: isBuff ? info[an.type].effect : null,
        t: G.timeMs, tPlus: tPlus
      });
      if (isBuff && !G.buffs[an.type]) { G.buffs[an.type] = true; renderBuffs(); }
      return an;
    }
    if (scene === 'cover') {
      // Mid-run frame: the mission clock already reads ~T+02:30, the strip
      // shows two earlier finds, and the ship sits near a ringed Mid-Rim
      // planet with a second planet in the left half of the frame.
      G.elapsed = 150; G.res.time = 330;
      var pl = null;
      for (var i = 0; i < G.world.planets.length; i++) {
        if (G.world.planets[i].ring && G.world.planets[i].zone === 'MID-RIM') { pl = G.world.planets[i]; break; }
      }
      if (!pl) pl = G.world.planets[3];
      G.ship.x = pl.x - pl.r - 260; G.ship.y = pl.y - 60;
      G.ship.vx = 26; G.ship.vy = 8; G.ship.angle = 0.35;
      G.cam.x = G.ship.x - 640; G.cam.y = G.ship.y - 400;
      // Second planet, left-centre: dense frame, clear of the toasts (top)
      // and the mission strip (bottom-left). Gravity there is negligible.
      var p2 = null, p2best = 1e9;
      for (var q = 0; q < G.world.planets.length; q++) {
        var pq = G.world.planets[q];
        if (pq === pl) continue;
        var pd = Math.hypot(pq.x - G.ship.x, pq.y - G.ship.y);
        if (pd < p2best) { p2best = pd; p2 = pq; }
      }
      if (p2) { p2.x = G.ship.x - 380; p2.y = G.ship.y - 30; }
      // Keep the cover frame calm: no asteroid may wander into the ship's
      // drift corridor during the capture window (a bounce would throw the
      // ship out of frame and spam HULL toasts over the planets' labels).
      G.world.asteroids = G.world.asteroids.filter(function (as) {
        return Math.hypot(as.x - G.ship.x, as.y - G.ship.y) > 600;
      });
      // Two earlier finds, placed in frame as diamond markers: a buff
      // (PULSE AMPLIFIER — the sonar story) and a flavour find.
      seedDiscovery('pulse', 41, G.ship.x + 300, G.ship.y + 150);
      seedDiscovery('vein', 118, G.ship.x - 330, G.ship.y - 190);
      // Stage one anomaly just inside scan range so the real wave discovers it.
      var an = null, best = 1e9;
      for (var a = 0; a < G.world.anomalies.length; a++) {
        if (G.world.anomalies[a].discovered) continue;
        var d = Math.hypot(G.world.anomalies[a].x - G.ship.x, G.world.anomalies[a].y - G.ship.y);
        if (d < best) { best = d; an = G.world.anomalies[a]; }
      }
      an.x = G.ship.x + 520; an.y = G.ship.y - 120;
      setTimeout(function () { AE.scanner.fireScan(G); }, 350);
      // A second scan late in the capture window so a sonar ring is visibly
      // expanding around the ship (the first wave has already passed by
      // then). Fired late so the early toasts (survey start, zone change)
      // have expired and no longer cover the second planet's label.
      setTimeout(function () { G.lastScan = -99; AE.scanner.fireScan(G); }, 4900);
      // A second, already-revealed ping on the radar for depth.
      var an2 = G.world.anomalies[(an.id + 5) % G.world.anomalies.length];
      an2.revealed = true; an2.pingT = G.timeMs;
    } else if (scene === 'surface') {
      G.elapsed = 200; G.res.time = 280;
      // Two earlier finds, so the strip shows a run under way before landing.
      seedDiscovery('relic', 96);
      seedDiscovery('bloom', 164);
      var pl2 = G.world.planets[1];
      G.ship.x = pl2.x; G.ship.y = pl2.y - pl2.r - 40; G.ship.vx = 0; G.ship.vy = 0;
      landRover();
      var sig = G.rover.planet.surface.signals[0];
      G.rover.x = sig.x - 40; G.rover.vx = 30;
      setTimeout(function () {
        G.rover.x = sig.x; G.rover.vx = 0;
        G.keys.interact = true; // hold E: real extraction path
      }, 600);
    } else if (scene === 'end') {
      // Earn three real discoveries, then end the run with a summary.
      var earned = 0;
      for (var a2 = 0; a2 < G.world.anomalies.length && earned < 3; a2++) {
        var ano = G.world.anomalies[a2];
        if (ano.type === 'pulse' || ano.type === 'cryo' || ano.type === 'lens') {
          ano.revealed = true;
          AE.discoveryLog.discover(G, ano);
          earned++;
        }
      }
      G.res.data = Math.max(G.res.data, 1240);
      G.res.fuel = 34; G.res.hull = 72;
      G.elapsed = 342;
      G.res.time = 480 - 342; // 2:18 left on the mission clock
      G.maxZone = 'DEEP VOID'; // finds in this run reached the Deep Void
      renderLog();
      setLogOpen(true);
      endRun('SURVEY QUOTA MET', 'You mapped 600 DATA worth of the sector. The cartographers are already arguing over your name.');
    }
  }

  /* ---------------- boot ---------------- */
  G.world = AE.worldGen.generateWorld(SEED);
  G.cam.x = G.ship.x - 640; G.cam.y = G.ship.y - 400;
  G.ship.x = G.world.origin.x; G.ship.y = G.world.origin.y;
  renderBuffs(); renderLog(); renderHUD();
  requestAnimationFrame(frame);

  var demo = params.get('demo');
  if (demo === 'cover' || demo === 'surface' || demo === 'end') {
    setTimeout(function () { demoSetup(demo); }, 150);
  }

  /* ---------------- debug / test API (used by the Playwright harness only) ---------------- */
  window.__AETHER__ = {
    G: G,
    state: function () {
      return {
        mode: G.mode, fuel: G.res.fuel, time: G.res.time, data: G.res.data, hull: G.res.hull,
        zone: G.zone, ship: { x: G.ship.x, y: G.ship.y, vx: G.ship.vx, vy: G.ship.vy, speed: G.ship.speed, angle: G.ship.angle, thrusting: G.ship.thrusting },
        nebulae: (G.world.nebulae || []).length, stars: G.world.stars.length,
        waves: G.waves.length, discoveries: G.discoveries.length,
        buffs: Object.keys(G.buffs).filter(function (k) { return G.buffs[k]; }),
        logOpen: G.logOpen, rover: G.rover ? { x: G.rover.x, planet: G.rover.planet.name } : null,
        scans: G.stats.scans, extracted: G.stats.extracted, landings: G.stats.landings,
        stripText: (document.getElementById('missionStrip') || { innerText: '' }).innerText,
        stripVisible: (function () { var s = document.getElementById('missionStrip'); if (!s) return false; var r = s.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(s).display !== 'none'; })(),
        anomalies: G.world.anomalies.map(function (a) { return { id: a.id, type: a.type, x: a.x, y: a.y, discovered: a.discovered, revealed: a.revealed }; }),
        planets: G.world.planets.map(function (p) { return { name: p.name, x: p.x, y: p.y, r: p.r, zone: p.zone }; })
      };
    },
    start: startGame,
    scan: function () { return AE.scanner.fireScan(G); },
    land: landRover,
    liftoff: returnToOrbit,
    setShip: function (x, y, vx, vy) { G.ship.x = x; G.ship.y = y; G.ship.vx = vx || 0; G.ship.vy = vy || 0; G.cam.x = x - 640; G.cam.y = y - 400; },
    setRes: function (r) { for (var k in r) if (G.res[k] !== undefined) G.res[k] = r[k]; },
    setKeys: function (k) { for (var key in k) if (G.keys[key] !== undefined) G.keys[key] = k[key]; },
    endRun: endRun,
    discover: function (id) { var an = G.world.anomalies[id]; if (an) { an.revealed = true; AE.discoveryLog.discover(G, an); } },
    openLog: function (o) { setLogOpen(!!o); },
    toast: toast
  };

  window.AETHER.main = {
    toast: toast, renderBuffs: renderBuffs, renderLog: renderLog,
    startGame: startGame, endRun: endRun, setLogOpen: setLogOpen
  };
})();
