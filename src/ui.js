(function (Hydra) {
const { ABILITIES, ACHIEVEMENTS, TUTORIAL_STEPS, getLevelConfig, getTodayKey } = Hydra;

class UIManager {
  constructor() {
    this.screens = {
      splash: document.getElementById('screen-splash'),
      loading: document.getElementById('screen-loading'),
      menu: document.getElementById('screen-menu'),
      levels: document.getElementById('screen-levels'),
      game: document.getElementById('screen-game')
    };
  }

  showScreen(name) {
    Object.entries(this.screens).forEach(([k, el]) => {
      if (el) el.classList.toggle('active', k === name);
    });
  }

  showModal(id, show) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('hidden', !show);
  }

  runLoadingSequence(onComplete) {
    this.showScreen('loading');
    const bar = document.getElementById('loading-bar');
    const status = document.getElementById('loading-status');
    const messages = [
      'Pressurizing primary aqueducts...',
      'Calibrating pendulum hydro-rails...',
      'Synchronizing metronome harmonics...',
      'Online. Entering Sector-09.'
    ];
    let pct = 0;
    const timer = setInterval(() => {
      pct += 8 + Math.random() * 14;
      if (pct >= 100) {
        pct = 100;
        bar.style.width = '100%';
        status.textContent = messages[3];
        clearInterval(timer);
        setTimeout(onComplete, 260);
      } else {
        bar.style.width = `${Math.round(pct)}%`;
        const idx = Math.min(2, Math.floor((pct / 100) * 3));
        status.textContent = messages[idx];
      }
    }, 95);
  }

  updateMenuStats(save) {
    const l1Stars = save.levelStats.level1?.stars || 0;
    const l2Stars = save.levelStats.level2?.stars || 0;
    document.getElementById('menu-total-stars').textContent = `${l1Stars + l2Stars} / 6`;
    document.getElementById('menu-best-endless').textContent = (save.levelStats.endless?.bestScore || 0).toLocaleString();
    document.getElementById('menu-best-daily').textContent = (save.levelStats.daily?.bestScore || 0).toLocaleString();
    document.getElementById('menu-ach-count').textContent = `${save.achievements.length} / ${ACHIEVEMENTS.length} Unlocked`;
    document.getElementById('daily-menu-sub').textContent = `Trial ${getTodayKey()}`;
  }

  renderLevelSelect(save, onSelectLevel) {
    const grid = document.getElementById('level-cards-grid');
    grid.innerHTML = '';
    const l1Stars = save.levelStats.level1?.stars || 0;
    const l2Stars = save.levelStats.level2?.stars || 0;
    document.getElementById('levels-stars-summary').textContent = `${l1Stars + l2Stars} / 6 STARS`;

    const levelIds = ['level1', 'level2', 'endless', 'daily'];
    levelIds.forEach((id) => {
      const cfg = getLevelConfig(id);
      const unlocked = save.unlockedLevels.includes(id);
      const st = save.levelStats[id] || {};
      const stars = st.stars || 0;
      const best = st.bestScore || 0;

      const card = document.createElement('div');
      card.className = `level-card${unlocked ? '' : ' locked'}`;
      card.innerHTML = `
        <canvas class="level-preview" width="320" height="140"></canvas>
        <div class="level-body">
          <div class="level-tag-row">
            <span>${cfg.tag}</span>
            <span>${cfg.bpm} BPM</span>
          </div>
          <div class="level-name">${cfg.name}</div>
          <div class="level-desc">${cfg.desc}</div>
          <div class="level-meta">
            <div class="card-stars">
              ${[1, 2, 3].map((n) => `<div class="mini-star ${stars >= n ? 'earned' : ''}"></div>`).join('')}
            </div>
            <span class="mono" style="font-size:0.82rem;color:var(--cyan);">BEST: ${best.toLocaleString()}</span>
          </div>
          <button class="${unlocked ? 'btn-primary' : 'btn-ghost'}" style="width:100%;padding:10px;" ${unlocked ? '' : 'disabled'}>
            ${unlocked ? 'LAUNCH SECTOR' : 'LOCKED — CLEAR SECTOR 01'}
          </button>
        </div>
      `;

      const previewCanvas = card.querySelector('.level-preview');
      this.drawLevelPreview(previewCanvas, id);

      if (unlocked) {
        card.querySelector('button').addEventListener('click', () => onSelectLevel(id));
      }
      grid.appendChild(card);
    });
  }

  drawLevelPreview(canvas, id) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (id === 'level2') {
      grad.addColorStop(0, '#160928');
      grad.addColorStop(1, '#041428');
    } else if (id === 'daily') {
      grad.addColorStop(0, '#092438');
      grad.addColorStop(1, '#030c18');
    } else {
      grad.addColorStop(0, '#072a40');
      grad.addColorStop(1, '#020914');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Mini tunnel arcs
    ctx.strokeStyle = id === 'level2' ? 'rgba(255, 51, 102, 0.25)' : 'rgba(0, 240, 255, 0.22)';
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, i * 36, i * 18, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Mini pendulum & nodes
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, 18);
    ctx.lineTo(w / 2 + 26, 62);
    ctx.stroke();
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.arc(w / 2 + 26, 62, 7, 0, Math.PI * 2);
    ctx.fill();

    if (id === 'level2') {
      ctx.fillStyle = '#ff3366';
      ctx.beginPath();
      ctx.arc(w / 2, 74, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  renderAchievements(save) {
    const grid = document.getElementById('achievements-grid');
    grid.innerHTML = '';
    for (const ach of ACHIEVEMENTS) {
      const unlocked = save.achievements.includes(ach.id);
      const card = document.createElement('div');
      card.className = `ach-card ${unlocked ? 'unlocked' : ''}`;
      card.innerHTML = `
        <div class="ach-title">${unlocked ? '[UNLOCKED] ' : ''}${ach.title}</div>
        <div class="ach-desc">${ach.desc}</div>
      `;
      grid.appendChild(card);
    }
  }

  showToast(title) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = `ACHIEVEMENT UNLOCKED: ${title}`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  updateHUD(sim) {
    document.getElementById('hud-score').textContent = String(Math.floor(sim.score)).padStart(6, '0');
    document.getElementById('hud-combo').textContent = `${sim.combo}x`;

    const mins = Math.floor(sim.time / 60);
    const secs = Math.floor(sim.time % 60);
    document.getElementById('hud-timer').textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    document.getElementById('hud-level-name').textContent = sim.config.name;
    if (sim.config.isEndless) {
      document.getElementById('hud-objective').textContent = `Wave ${sim.wave} — Synchronize canal nodes`;
    } else if (sim.boss.active && !sim.boss.defeated) {
      document.getElementById('hud-objective').textContent = 'Rebound pulses off bumpers into Aegis-IX Core!';
    } else {
      document.getElementById('hud-objective').textContent = 'Synchronize all canal nodes to 100%';
    }

    // Lives
    const livesEl = document.getElementById('hud-lives');
    if (livesEl.childElementCount !== sim.maxLives) {
      livesEl.innerHTML = '';
      for (let i = 0; i < sim.maxLives; i++) {
        const pip = document.createElement('div');
        pip.className = 'life-pip';
        livesEl.appendChild(pip);
      }
    }
    Array.from(livesEl.children).forEach((pip, idx) => {
      pip.classList.toggle('lost', idx >= sim.lives);
    });

    // Gauges
    const flow = Math.round(sim.waterFlow);
    const sync = Math.round(sim.syncPercent);
    const energy = Math.round(sim.energy);
    document.getElementById('hud-flow-pct').textContent = `${flow}%`;
    document.getElementById('hud-flow-bar').style.width = `${flow}%`;
    document.getElementById('hud-sync-pct').textContent = `${sync}%`;
    document.getElementById('hud-sync-bar').style.width = `${sync}%`;
    document.getElementById('hud-energy-pct').textContent = `${energy}%`;
    document.getElementById('hud-energy-bar').style.width = `${energy}%`;

    // Boss HUD
    const bossHud = document.getElementById('hud-boss');
    if (sim.boss.active && !sim.boss.defeated) {
      bossHud.classList.remove('hidden');
      document.getElementById('hud-boss-phase').textContent = `PHASE ${sim.boss.phase} / 3`;
      document.getElementById('hud-boss-fill').style.width = `${Math.max(0, sim.boss.hp)}%`;
    } else {
      bossHud.classList.add('hidden');
    }

    // Tutorial banner
    const tutEl = document.getElementById('hud-tutorial');
    if (sim.config.hasTutorial) {
      tutEl.classList.remove('hidden');
      const step = TUTORIAL_STEPS[Math.min(TUTORIAL_STEPS.length - 1, sim.tutorialStep)];
      document.getElementById('tut-step-badge').textContent = step.badge;
      document.getElementById('tut-text').textContent = step.text;
    } else {
      tutEl.classList.add('hidden');
    }

    // Abilities rack
    const slots = document.querySelectorAll('.ability-slot');
    slots.forEach((slot, idx) => {
      const ab = ABILITIES[idx];
      slot.classList.toggle('selected', idx === sim.selectedAbility);
      slot.classList.toggle('active-buff', sim.abilityTimers[ab.id] > 0);
      const cdPct = (sim.abilityCooldowns[idx] / ab.cooldown) * 100;
      slot.querySelector('.ab-cd').style.width = `${Math.min(100, cdPct)}%`;
    });
  }

  showVictory(sim, stars, newlyUnlockedNext) {
    const flowBonus = Math.round(sim.waterFlow * 12 + sim.lives * 250);
    const comboBonus = sim.maxCombo * 180;
    const total = Math.round(sim.score + flowBonus);

    document.getElementById('victory-title').textContent = `${sim.config.name} CLEARED`;
    document.getElementById('vic-base').textContent = Math.round(sim.score).toLocaleString();
    document.getElementById('vic-combo').textContent = `+${comboBonus.toLocaleString()} (${sim.maxCombo}x)`;
    document.getElementById('vic-flow').textContent = `+${flowBonus.toLocaleString()}`;
    document.getElementById('vic-total').textContent = total.toLocaleString();

    const rewardsEl = document.getElementById('victory-rewards');
    if (newlyUnlockedNext) {
      rewardsEl.classList.remove('hidden');
      rewardsEl.textContent = 'NEW SECTOR UNLOCKED: LEVEL 2 — FLOODGATE CHAOS!';
    } else {
      rewardsEl.classList.add('hidden');
    }

    const nextBtn = document.getElementById('btn-vic-next');
    nextBtn.classList.toggle('hidden', sim.config.id !== 'level1');

    const starEls = document.querySelectorAll('#victory-stars .star-slot');
    starEls.forEach((el) => el.classList.remove('earned'));
    this.showModal('modal-victory', true);

    starEls.forEach((el, idx) => {
      if (idx < stars) {
        setTimeout(() => el.classList.add('earned'), 280 * (idx + 1));
      }
    });

    return total;
  }

  showGameOver(sim) {
    document.getElementById('gameover-reason').textContent = sim.failReason;
    document.getElementById('go-score').textContent = Math.round(sim.score).toLocaleString();
    document.getElementById('go-combo').textContent = `${sim.maxCombo}x`;
    document.getElementById('go-sync').textContent = `${Math.round(sim.syncPercent)}%`;
    this.showModal('modal-gameover', true);
  }
}

Hydra.UIManager = UIManager;
})(window.Hydra = window.Hydra || {});
