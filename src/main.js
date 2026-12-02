(function (Hydra) {
const {
  AudioEngine,
  ACHIEVEMENTS,
  getLevelConfig,
  GameSimulation,
  GameRenderer,
  getTodayKey,
  loadSave,
  persistSave,
  resetSaveData,
  unlockAchievement,
  UIManager
} = Hydra;

const ui = new UIManager();
const audio = new AudioEngine();
let save = loadSave();
audio.applySettings(save.settings);

const gameCanvas = document.getElementById('game-canvas');
const renderer = new GameRenderer(gameCanvas);

// Ambient menu background particles
const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const bgDrops = Array.from({ length: 48 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 1 + Math.random() * 2.5,
  s: 0.02 + Math.random() * 0.05
}));

let sim = null;
let currentLevelId = 'level1';
let paused = false;
let inGame = false;
let lastTs = performance.now();
let draggingPendulumIdx = -1;
const keys = { left: false, right: false };

function resizeAll() {
  bgCanvas.width = window.innerWidth;
  bgCanvas.height = window.innerHeight;
  renderer.resize();
}
window.addEventListener('resize', resizeAll);
resizeAll();

function grantAchievement(id) {
  if (unlockAchievement(save, id)) {
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (def) ui.showToast(def.title);
    ui.updateMenuStats(save);
  }
}

function syncSettingsUI() {
  document.getElementById('set-master-vol').value = Math.round(save.settings.masterVol * 100);
  document.getElementById('set-music-vol').value = Math.round(save.settings.musicVol * 100);
  document.getElementById('set-sfx-vol').value = Math.round(save.settings.sfxVol * 100);
  document.getElementById('set-mute').checked = !!save.settings.muted;
  document.getElementById('set-shake').checked = !!save.settings.screenShake;
  document.getElementById('set-particles').checked = !!save.settings.highParticles;
  document.getElementById('btn-hud-mute').textContent = save.settings.muted ? 'MUTED' : 'VOL';
}

function startLevel(levelId) {
  audio.init();
  currentLevelId = levelId;
  const cfg = getLevelConfig(levelId);
  paused = false;
  inGame = true;
  keys.left = false;
  keys.right = false;

  ui.showModal('modal-pause', false);
  ui.showModal('modal-victory', false);
  ui.showModal('modal-gameover', false);
  ui.showScreen('game');
  renderer.resize();

  sim = new GameSimulation(cfg, {
    screenShake: save.settings.screenShake,
    highParticles: save.settings.highParticles,
    onRebound: (combo) => audio.playRebound(combo),
    onSync: (tier) => audio.playSync(tier),
    onAbility: () => audio.playAbility(),
    onHazard: () => audio.playHazard(),
    onBossWarning: () => audio.playBossWarning(),
    onAchievement: (id) => grantAchievement(id),
    onVictory: () => handleVictory(),
    onGameOver: () => handleGameOver()
  });
}

function handleVictory() {
  audio.playVictory();
  const cfg = sim.config;
  const flowBonus = Math.round(sim.waterFlow * 12 + sim.lives * 250);
  const finalScore = Math.round(sim.score + flowBonus);

  let stars = 1;
  if (finalScore >= cfg.starThresholds[2]) stars = 3;
  else if (finalScore >= cfg.starThresholds[1]) stars = 2;

  let newlyUnlockedNext = false;
  if (cfg.id === 'level1') {
    grantAchievement('level1_clear');
    if (stars === 3) grantAchievement('level1_3star');
    if (!save.unlockedLevels.includes('level2')) {
      save.unlockedLevels.push('level2');
      newlyUnlockedNext = true;
    }
  } else if (cfg.id === 'level2') {
    if (stars === 3) grantAchievement('level2_3star');
  } else if (cfg.id === 'daily') {
    grantAchievement('daily_clear');
    save.levelStats.daily.lastDate = getTodayKey();
    save.levelStats.daily.completed = true;
  }

  const st = save.levelStats[cfg.id] || { stars: 0, bestScore: 0 };
  st.stars = Math.max(st.stars || 0, stars);
  st.bestScore = Math.max(st.bestScore || 0, finalScore);
  st.completed = true;
  save.levelStats[cfg.id] = st;
  persistSave(save);
  ui.updateMenuStats(save);

  ui.showVictory(sim, stars, newlyUnlockedNext);
}

function handleGameOver() {
  audio.playDefeat();
  if (sim.config.id === 'endless') {
    const st = save.levelStats.endless;
    st.bestScore = Math.max(st.bestScore || 0, Math.round(sim.score));
    st.bestWave = Math.max(st.bestWave || 0, sim.wave);
    persistSave(save);
    ui.updateMenuStats(save);
  }
  ui.showGameOver(sim);
}

function togglePause() {
  if (!inGame || !sim || sim.ended) return;
  paused = !paused;
  ui.showModal('modal-pause', paused);
}

// SPLASH & NAVIGATION
document.getElementById('btn-splash-enter').addEventListener('click', () => {
  audio.init();
  audio.playAbility();
  ui.runLoadingSequence(() => {
    ui.updateMenuStats(save);
    ui.showScreen('menu');
  });
});

document.getElementById('btn-menu-play').addEventListener('click', () => {
  audio.playMechanical();
  ui.renderLevelSelect(save, startLevel);
  ui.showScreen('levels');
});

document.getElementById('btn-menu-endless').addEventListener('click', () => {
  audio.playMechanical();
  startLevel('endless');
});

document.getElementById('btn-menu-daily').addEventListener('click', () => {
  audio.playMechanical();
  startLevel('daily');
});

document.getElementById('btn-levels-back').addEventListener('click', () => {
  ui.updateMenuStats(save);
  ui.showScreen('menu');
});

document.getElementById('btn-menu-achievements').addEventListener('click', () => {
  ui.renderAchievements(save);
  ui.showModal('modal-achievements', true);
});
document.getElementById('btn-ach-close').addEventListener('click', () => ui.showModal('modal-achievements', false));

document.getElementById('btn-menu-settings').addEventListener('click', () => {
  syncSettingsUI();
  ui.showModal('modal-settings', true);
});
document.getElementById('btn-settings-close').addEventListener('click', () => ui.showModal('modal-settings', false));

document.getElementById('btn-menu-howto').addEventListener('click', () => ui.showModal('modal-howto', true));
document.getElementById('btn-howto-close').addEventListener('click', () => ui.showModal('modal-howto', false));

// SETTINGS CONTROLS
function updateSettingsFromUI() {
  save.settings.masterVol = Number(document.getElementById('set-master-vol').value) / 100;
  save.settings.musicVol = Number(document.getElementById('set-music-vol').value) / 100;
  save.settings.sfxVol = Number(document.getElementById('set-sfx-vol').value) / 100;
  save.settings.muted = document.getElementById('set-mute').checked;
  save.settings.screenShake = document.getElementById('set-shake').checked;
  save.settings.highParticles = document.getElementById('set-particles').checked;
  audio.applySettings(save.settings);
  if (sim) {
    sim.callbacks.screenShake = save.settings.screenShake;
    sim.callbacks.highParticles = save.settings.highParticles;
  }
  document.getElementById('btn-hud-mute').textContent = save.settings.muted ? 'MUTED' : 'VOL';
  persistSave(save);
}

['set-master-vol', 'set-music-vol', 'set-sfx-vol', 'set-mute', 'set-shake', 'set-particles'].forEach((id) => {
  document.getElementById(id).addEventListener('input', updateSettingsFromUI);
});

document.getElementById('btn-reset-save').addEventListener('click', () => {
  save = resetSaveData();
  audio.applySettings(save.settings);
  syncSettingsUI();
  ui.updateMenuStats(save);
  ui.showModal('modal-settings', false);
});

// HUD & PAUSE & RESULT BUTTONS
document.getElementById('btn-hud-mute').addEventListener('click', () => {
  save.settings.muted = !save.settings.muted;
  audio.applySettings(save.settings);
  syncSettingsUI();
  persistSave(save);
});
document.getElementById('btn-hud-restart').addEventListener('click', () => startLevel(currentLevelId));
document.getElementById('btn-hud-pause').addEventListener('click', togglePause);

document.getElementById('btn-pause-resume').addEventListener('click', togglePause);
document.getElementById('btn-pause-restart').addEventListener('click', () => startLevel(currentLevelId));
document.getElementById('btn-pause-howto').addEventListener('click', () => ui.showModal('modal-howto', true));
document.getElementById('btn-pause-settings').addEventListener('click', () => {
  syncSettingsUI();
  ui.showModal('modal-settings', true);
});
document.getElementById('btn-pause-quit').addEventListener('click', () => {
  inGame = false;
  paused = false;
  ui.showModal('modal-pause', false);
  ui.updateMenuStats(save);
  ui.showScreen('menu');
});

document.getElementById('btn-vic-replay').addEventListener('click', () => startLevel(currentLevelId));
document.getElementById('btn-vic-menu').addEventListener('click', () => {
  inGame = false;
  ui.showModal('modal-victory', false);
  ui.renderLevelSelect(save, startLevel);
  ui.showScreen('levels');
});
document.getElementById('btn-vic-next').addEventListener('click', () => startLevel('level2'));

document.getElementById('btn-go-retry').addEventListener('click', () => startLevel(currentLevelId));
document.getElementById('btn-go-menu').addEventListener('click', () => {
  inGame = false;
  ui.showModal('modal-gameover', false);
  ui.updateMenuStats(save);
  ui.showScreen('menu');
});

// ABILITY CLICKS
document.querySelectorAll('.ability-slot').forEach((slot) => {
  slot.addEventListener('click', () => {
    if (!sim || paused || sim.ended) return;
    const idx = Number(slot.dataset.ability);
    if (sim.selectedAbility === idx) {
      sim.activateSelectedAbility();
    } else {
      sim.selectAbility(idx);
    }
  });
});

// MOUSE DRAGGING FOR PENDULUM WEIGHTS
function getNormCoords(e) {
  const rect = gameCanvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width,
    y: (e.clientY - rect.top) / rect.height
  };
}

gameCanvas.addEventListener('pointerdown', (e) => {
  if (!sim || paused || sim.ended) return;
  const pt = getNormCoords(e);
  let bestIdx = -1;
  let bestDist = 0.09;
  sim.pendulums.forEach((p, idx) => {
    const d = Math.hypot(pt.x - p.x, pt.y - p.y);
    const dBob = Math.hypot(pt.x - p.bobX, pt.y - p.bobY);
    const m = Math.min(d, dBob);
    if (m < bestDist) {
      bestDist = m;
      bestIdx = idx;
    }
  });
  if (bestIdx !== -1) {
    draggingPendulumIdx = bestIdx;
    sim.selectedPendulum = bestIdx;
    gameCanvas.setPointerCapture(e.pointerId);
  }
});

gameCanvas.addEventListener('pointermove', (e) => {
  if (draggingPendulumIdx === -1 || !sim || paused || sim.ended) return;
  const pt = getNormCoords(e);
  sim.movePendulum(draggingPendulumIdx, pt.x, 0.016);
});

gameCanvas.addEventListener('pointerup', () => {
  draggingPendulumIdx = -1;
});

// KEYBOARD CONTROLS
window.addEventListener('keydown', (e) => {
  if (!inGame || !sim) return;
  if (e.key === 'Escape') {
    togglePause();
    return;
  }
  if (e.key === 'r' || e.key === 'R') {
    startLevel(currentLevelId);
    return;
  }
  if (paused || sim.ended) return;

  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
  if (e.key === 'Tab') {
    e.preventDefault();
    sim.selectedPendulum = (sim.selectedPendulum + 1) % sim.pendulums.length;
  }
  if (e.key === ' ') {
    e.preventDefault();
    sim.activateSelectedAbility();
  }
  if (['1', '2', '3', '4', '5'].includes(e.key)) {
    sim.selectAbility(Number(e.key) - 1);
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
});

// MAIN ANIMATION LOOP
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  // Render subtle background particles when in menus
  if (!inGame) {
    bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    bgCtx.fillStyle = 'rgba(0, 240, 255, 0.25)';
    for (const d of bgDrops) {
      d.y += d.s * dt;
      if (d.y > 1.02) {
        d.y = -0.02;
        d.x = Math.random();
      }
      bgCtx.beginPath();
      bgCtx.arc(d.x * bgCanvas.width, d.y * bgCanvas.height, d.r, 0, Math.PI * 2);
      bgCtx.fill();
    }
  } else if (sim) {
    if (!paused && !sim.ended) {
      if (keys.left) sim.nudgeSelectedPendulum(-1, dt);
      if (keys.right) sim.nudgeSelectedPendulum(1, dt);
      sim.update(dt);
    }
    renderer.render(sim, dt);
    ui.updateHUD(sim);
  }

  requestAnimationFrame(frame);
}

syncSettingsUI();
ui.updateMenuStats(save);
requestAnimationFrame(frame);
})(window.Hydra = window.Hydra || {});
