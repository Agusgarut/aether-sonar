/* discoveryLog.js — discovery data, log history, passive buffs applied in real time. */
window.AETHER = window.AETHER || {};
(function () {
  var BUFF_INFO = {
    lens: { label: 'GRAVITY LENS', effect: 'Slingshot: −40% fuel burn near planets' },
    pulse: { label: 'PULSE AMPLIFIER', effect: 'Sonar range +53%, cooldown −42%' },
    cryo: { label: 'CRYO-THRUSTER', effect: '−25% fuel burn in Mid-Rim / Deep Void' },
    drill: { label: 'SUB-SURFACE DRILL', effect: 'Rover extraction ~2× faster' }
  };
  var TYPE_LABEL = {
    lens: 'GRAVITY LENS', pulse: 'PULSE AMPLIFIER', cryo: 'CRYO-THRUSTER', drill: 'SUB-SURFACE DRILL',
    relic: 'DERELICT RELIC', vein: 'MINERAL VEIN', bloom: 'VOID BLOOM', signal: 'UNKNOWN SIGNAL'
  };

  function discover(G, an) {
    if (an.discovered) return;
    an.discovered = true;
    var isBuff = !!BUFF_INFO[an.type];
    G.res.data += an.value;
    var entry = {
      kind: an.type, label: TYPE_LABEL[an.type], name: an.name,
      x: Math.round(an.x), y: Math.round(an.y), zone: an.zone,
      value: an.value, lore: an.lore,
      effect: isBuff ? BUFF_INFO[an.type].effect : null,
      t: G.timeMs, tPlus: Math.round(G.elapsed)
    };
    G.discoveries.push(entry);
    if (isBuff && !G.buffs[an.type]) {
      G.buffs[an.type] = true;
      window.AETHER.main.renderBuffs();
      window.AETHER.main.toast('BUFF ONLINE — ' + BUFF_INFO[an.type].label + ': ' + BUFF_INFO[an.type].effect, 'cyan');
    }
    G.flash = 1;
    G.rings.push({ x: an.x, y: an.y, r: 10, maxR: 260, life: 1 });
    window.AETHER.audio.discovery();
    window.AETHER.main.toast('DISCOVERY — ' + entry.name + ' · +' + an.value + ' DATA (' + an.zone + ')', 'emerald');
    window.AETHER.main.renderLog();
    if (G.res.data >= G.quota && G.mode !== 'GAMEOVER') {
      window.AETHER.main.endRun('SURVEY QUOTA MET', 'You mapped ' + G.quota + ' DATA worth of the sector. The cartographers are already arguing over your name.');
    }
  }

  function addSurfaceSample(G, planet, sig, val) {
    var entry = {
      kind: 'sample', label: 'SURFACE SAMPLE', name: planet.name + ' SAMPLE-' + (sig.id + 1),
      x: Math.round(G.ship.x), y: Math.round(G.ship.y), zone: planet.zone,
      value: val, lore: 'Core sample from the ' + planet.name + ' regolith, pulled from ' + Math.round(sig.x) + ' m along the traverse. The lab will want this one.',
      effect: null, t: G.timeMs, tPlus: Math.round(G.elapsed)
    };
    G.discoveries.push(entry);
    window.AETHER.main.renderLog();
    if (G.res.data >= G.quota && G.mode !== 'GAMEOVER') {
      window.AETHER.main.endRun('SURVEY QUOTA MET', 'You mapped ' + G.quota + ' DATA worth of the sector. The cartographers are already arguing over your name.');
    }
  }

  window.AETHER.discoveryLog = {
    discover: discover, addSurfaceSample: addSurfaceSample,
    BUFF_INFO: BUFF_INFO, TYPE_LABEL: TYPE_LABEL
  };
})();
