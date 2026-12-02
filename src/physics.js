(function (Hydra) {
const ABILITIES = Hydra.ABILITIES;

class GameSimulation {
  constructor(config, callbacks) {
    this.config = structuredClone(config);
    this.callbacks = callbacks || {};

    this.time = 0;
    this.wave = 1;
    this.score = 0;
    this.baseScore = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.perfectStreak = 0;
    this.perfectCount = 0;

    this.waterFlow = config.startFlow;
    this.energy = config.startEnergy;
    this.lives = config.lives;
    this.maxLives = config.lives;
    this.syncPercent = 0;

    this.bpm = config.bpm;
    this.beatTimer = 0;
    this.beatPhase = 0; // 0..1

    this.selectedPendulum = 0;
    this.pendulums = config.pendulums.map((p, idx) => ({
      ...p,
      idx,
      vx: 0,
      angle: idx % 2 === 0 ? 0.45 : -0.45,
      angularVel: 0,
      bobX: p.x,
      bobY: p.y + p.length,
      dragging: false
    }));

    this.bumpers = config.bumpers.map((b, idx) => ({ ...b, idx, hitFlash: 0 }));
    this.platforms = config.platforms.map((pl) => ({ ...pl, vy: 0, glow: 0 }));
    this.nodes = config.nodes.map((n) => ({ ...n, pulse: 0, synced: false }));
    this.floodgates = config.floodgates.map((fg) => ({ ...fg, openAmount: fg.silted ? 0 : 1, hitFlash: 0 }));
    this.turbines = config.turbines.map((t) => ({ ...t }));

    this.pulses = [];
    this.particles = [];
    this.popups = [];
    this.chainArcs = [];

    // Abilities state
    this.selectedAbility = 0;
    this.abilityTimers = { timeSlow: 0, flowBoost: 0, shield: 0, precision: 0, chain: 0 };
    this.abilityCooldowns = [0, 0, 0, 0, 0];
    this.abilitiesUsedSet = new Set();

    // Boss state
    this.boss = {
      active: false,
      defeated: false,
      x: 0.5,
      y: 0.34,
      radius: 0.068,
      hp: 100,
      maxHp: 100,
      phase: 1,
      shieldAngle: 0,
      hitFlash: 0,
      attackTimer: 6
    };

    // Pressure surge
    this.pressureTimer = config.pressureInterval || 0;
    this.pressureWave = { active: false, x: 0, dir: 1 };

    // Camera & juice
    this.cameraZoom = 1.38; // Cinematic zoom-in at level start
    this.shakeTime = 0;
    this.shakeIntensity = 0;

    // Tutorial tracking
    this.tutorialStep = 0;
    this.hasSlid = false;
    this.hasRebounded = false;
    this.hasSynced = false;

    this.ended = false;
    this.won = false;
    this.failReason = '';
  }

  getTimeScale() {
    return this.abilityTimers.timeSlow > 0 ? 0.48 : 1.0;
  }

  getBeatAccuracy() {
    // 1.0 = dead on beat, 0.0 = off-beat
    const dist = Math.min(this.beatPhase, 1 - this.beatPhase);
    const windowScale = this.abilityTimers.precision > 0 ? 1.55 : 1.0;
    return Math.max(0, 1 - dist / (0.28 * windowScale));
  }

  movePendulum(idx, targetX, dt) {
    const p = this.pendulums[idx];
    if (!p) return;
    const clamped = Math.max(p.minX, Math.min(p.maxX, targetX));
    const dx = clamped - p.x;
    p.x = clamped;
    // Sliding the carriage imparts physical angular momentum to the pendulum bob
    p.angularVel -= dx * 16.0;
    if (Math.abs(dx) > 0.002) {
      this.hasSlid = true;
      this.advanceTutorial();
    }
  }

  nudgeSelectedPendulum(dir, dt) {
    const p = this.pendulums[this.selectedPendulum];
    if (!p) return;
    const speed = 0.44;
    this.movePendulum(this.selectedPendulum, p.x + dir * speed * dt, dt);
  }

  selectAbility(index) {
    if (index >= 0 && index < ABILITIES.length) {
      this.selectedAbility = index;
    }
  }

  activateSelectedAbility() {
    const idx = this.selectedAbility;
    const ab = ABILITIES[idx];
    if (!ab) return false;
    if (this.abilityCooldowns[idx] > 0 || this.energy < ab.cost) return false;

    this.energy = Math.max(0, this.energy - ab.cost);
    this.abilityCooldowns[idx] = ab.cooldown;
    this.abilityTimers[ab.id] = ab.duration;
    this.abilitiesUsedSet.add(ab.id);

    if (ab.id === 'flowBoost') {
      this.waterFlow = Math.min(100, this.waterFlow + 24);
      this.addPopup(0.5, 0.28, 'FLOW SURGE +24%', '#00f0ff', 1.25);
    } else if (ab.id === 'timeSlow') {
      this.addPopup(0.5, 0.28, 'CHRONO DAMPENER', '#a855f7', 1.25);
    } else if (ab.id === 'shield') {
      this.addPopup(0.5, 0.28, 'AEGIS SHIELD ACTIVE', '#00ffa6', 1.25);
    } else if (ab.id === 'precision') {
      this.addPopup(0.5, 0.28, 'PRECISION TRAJECTORY', '#ffd166', 1.25);
    } else if (ab.id === 'chain') {
      this.triggerChainReaction();
    }

    if (this.abilitiesUsedSet.size >= 3) {
      this.callbacks.onAchievement?.('ability_user');
    }
    this.callbacks.onAbility?.(ab.id);
    return true;
  }

  triggerChainReaction() {
    this.addPopup(0.5, 0.3, 'CHAIN REACTION!', '#38bdf8', 1.45);
    this.triggerShake(0.35, 10);
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      n.progress = Math.min(n.required, n.progress + 22);
      n.pulse = 1;
      this.chainArcs.push({
        x1: 0.5,
        y1: 0.22,
        x2: n.x,
        y2: n.y,
        life: 0.55
      });
      this.spawnParticles(n.x, n.y, 14, '#00f0ff');
    }
    if (this.boss.active && !this.boss.defeated) {
      this.damageBoss(14);
      this.chainArcs.push({ x1: 0.5, y1: 0.22, x2: this.boss.x, y2: this.boss.y, life: 0.55 });
    }
  }

  advanceTutorial() {
    if (!this.config.hasTutorial) return;
    if (this.tutorialStep === 0 && this.hasSlid) this.tutorialStep = 1;
    if (this.tutorialStep === 1 && this.hasRebounded) this.tutorialStep = 2;
    if (this.tutorialStep === 2 && this.hasSynced) this.tutorialStep = 3;
  }

  triggerShake(duration, intensity) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  spawnParticles(x, y, count, color) {
    const mult = this.callbacks.highParticles ? 1 : 0.45;
    const n = Math.max(2, Math.round(count * mult));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.06 + Math.random() * 0.28;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 0.04,
        life: 0.4 + Math.random() * 0.55,
        maxLife: 0.95,
        size: 2 + Math.random() * 3.5,
        color
      });
    }
  }

  addPopup(x, y, text, color = '#00f0ff', scale = 1) {
    this.popups.push({ x, y, text, color, scale, life: 1.05, maxLife: 1.05 });
  }

  spawnPulseFromPendulum(p) {
    // Launch velocity combines pendulum tangential velocity + downward hydro-gravity
    const tangentX = Math.cos(p.angle) * p.angularVel * p.length * 0.68;
    const vx = Math.max(-0.55, Math.min(0.55, tangentX));
    const vy = 0.36;
    this.pulses.push({
      x: p.bobX,
      y: p.bobY,
      vx,
      vy,
      radius: 0.013,
      rebounded: false,
      bounces: 0,
      life: 4.5,
      trail: []
    });
    this.spawnParticles(p.bobX, p.bobY, 6, '#00f0ff');
  }

  update(rawDt) {
    if (this.ended) return;
    const dt = Math.min(0.05, rawDt);

    // Smooth cinematic camera zoom settle
    if (this.cameraZoom > 1.0) {
      this.cameraZoom = Math.max(1.0, this.cameraZoom - dt * 0.28);
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    const timeScale = this.getTimeScale();
    const simDt = dt * timeScale;
    this.time += simDt;

    // Ability timers & cooldowns
    for (const key of Object.keys(this.abilityTimers)) {
      if (this.abilityTimers[key] > 0) {
        this.abilityTimers[key] = Math.max(0, this.abilityTimers[key] - dt);
      }
    }
    for (let i = 0; i < this.abilityCooldowns.length; i++) {
      if (this.abilityCooldowns[i] > 0) {
        this.abilityCooldowns[i] = Math.max(0, this.abilityCooldowns[i] - dt);
      }
    }

    // Metronome beat
    const beatPeriod = 60 / this.bpm;
    this.beatTimer += simDt;
    if (this.beatTimer >= beatPeriod) {
      this.beatTimer -= beatPeriod;
      for (const p of this.pendulums) {
        this.spawnPulseFromPendulum(p);
      }
    }
    this.beatPhase = this.beatTimer / beatPeriod;

    // Update pendulums
    const omega = (Math.PI * 2) / (beatPeriod * 2);
    for (let i = 0; i < this.pendulums.length; i++) {
      const p = this.pendulums[i];
      const targetAmp = 0.56;
      const spring = -omega * omega * Math.sin(p.angle);
      p.angularVel += spring * simDt;
      // Gentle energy-preserving drive so pendulum keeps swinging smoothly
      const energyNow = 0.5 * p.angularVel * p.angularVel + omega * omega * (1 - Math.cos(p.angle));
      const targetEnergy = omega * omega * (1 - Math.cos(targetAmp));
      if (energyNow < targetEnergy) {
        p.angularVel *= 1 + 0.45 * simDt;
      } else {
        p.angularVel *= 1 - 0.35 * simDt;
      }
      p.angle += p.angularVel * simDt;
      p.bobX = p.x + Math.sin(p.angle) * p.length;
      p.bobY = p.y + Math.cos(p.angle) * p.length;
    }

    // Update bumpers flash
    for (const b of this.bumpers) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 3);
    }

    // Update turbines
    for (const t of this.turbines) {
      t.angle += t.speed * simDt;
    }

    // Update floodgates
    for (const fg of this.floodgates) {
      if (fg.hitFlash > 0) fg.hitFlash = Math.max(0, fg.hitFlash - dt * 3);
      fg.timer += simDt;
      if (fg.timer >= fg.cycle) {
        fg.timer = 0;
        fg.silted = !fg.silted;
      }
      const targetOpen = fg.silted ? 0 : 1;
      fg.openAmount += (targetOpen - fg.openAmount) * Math.min(1, simDt * 4);
    }

    // Pressure surges
    if (this.pressureTimer > 0) {
      this.pressureTimer -= simDt;
      if (this.pressureTimer <= 0) {
        this.pressureTimer = this.config.pressureInterval || 18;
        this.pressureWave = { active: true, x: 0.05, dir: 1 };
        this.addPopup(0.5, 0.25, 'PRESSURE SURGE!', '#ff9933', 1.2);
        this.callbacks.onHazard?.();
      }
    }
    if (this.pressureWave.active) {
      this.pressureWave.x += this.pressureWave.dir * 0.48 * simDt;
      if (this.pressureWave.x > 1.05) {
        this.pressureWave.active = false;
      } else if (this.abilityTimers.shield <= 0) {
        this.waterFlow = Math.max(0, this.waterFlow - 2.2 * simDt);
      }
    }

    // Update moving platforms (indirectly driven by rebounds + gravity return)
    for (const pl of this.platforms) {
      if (pl.glow > 0) pl.glow = Math.max(0, pl.glow - dt * 2.5);
      // Natural downward hydro-settling toward baseY
      pl.vy += 0.14 * simDt;
      pl.y += pl.vy * simDt;
      if (pl.y > pl.maxY) {
        pl.y = pl.maxY;
        pl.vy = 0;
      }
      if (pl.y < pl.minY) {
        pl.y = pl.minY;
        pl.vy = Math.max(0, pl.vy);
      }
      pl.vy *= 1 - Math.min(0.9, 1.8 * simDt);

      // Check if platform is aligned inside its canal node
      const node = this.nodes[pl.nodeIdx];
      if (node) {
        if (node.pulse > 0) node.pulse = Math.max(0, node.pulse - dt * 2.5);
        const aligned = Math.abs(pl.y - node.y) < 0.055;
        if (aligned && !node.synced) {
          node.progress = Math.min(node.required, node.progress + 10 * simDt);
          if (node.progress >= node.required) {
            node.synced = true;
            this.spawnParticles(node.x, node.y, 24, '#00ffa6');
            this.addPopup(node.x, node.y - 0.06, 'NODE LOCKED!', '#00ffa6', 1.3);
            this.callbacks.onAchievement?.('first_sync');
          }
        }
      }
    }

    // Update pulses & collisions
    this.updatePulses(simDt);

    // Update boss
    if (this.boss.active && !this.boss.defeated) {
      this.updateBoss(simDt);
    }

    // Update particles, popups, arcs
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 0.18 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pp = this.popups[i];
      pp.y -= 0.055 * dt;
      pp.life -= dt;
      if (pp.life <= 0) this.popups.splice(i, 1);
    }

    for (let i = this.chainArcs.length - 1; i >= 0; i--) {
      this.chainArcs[i].life -= dt;
      if (this.chainArcs[i].life <= 0) this.chainArcs.splice(i, 1);
    }

    // Water flow drain & passive energy regen
    const drain = this.abilityTimers.flowBoost > 0 ? 0 : this.config.flowDrain;
    this.waterFlow = Math.max(0, this.waterFlow - drain * simDt);
    this.energy = Math.min(100, this.energy + 3.2 * simDt);

    // Compute Sync %
    const totalProg = this.nodes.reduce((acc, n) => acc + n.progress, 0);
    const totalReq = this.nodes.reduce((acc, n) => acc + n.required, 0);
    this.syncPercent = totalReq > 0 ? Math.min(100, (totalProg / totalReq) * 100) : 0;

    // Check Boss Trigger / Level Win / Endless Wave / Defeat
    this.evaluateState();
  }

  updatePulses(dt) {
    const currentDrift = Math.sin(this.time * 0.9) * this.config.currentStrength;

    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i];
      p.life -= dt;
      p.vx += currentDrift * dt;
      p.vy += 0.24 * dt; // Hydro gravity
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 10) p.trail.shift();

      // Side wall bounce
      if (p.x < 0.06) {
        p.x = 0.06;
        p.vx = Math.abs(p.vx) * 0.9;
      } else if (p.x > 0.94) {
        p.x = 0.94;
        p.vx = -Math.abs(p.vx) * 0.9;
      }

      // Angled bumper wall collisions (INDIRECT REBOUND)
      for (const b of this.bumpers) {
        const cos = Math.cos(b.angle);
        const sin = Math.sin(b.angle);
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        const localX = dx * cos + dy * sin;
        const localY = -dx * sin + dy * cos;

        if (Math.abs(localX) <= b.w * 0.55 && Math.abs(localY) <= 0.024) {
          // Reflect across bumper normal (-sin, cos)
          const nx = -sin;
          const ny = cos;
          const dot = p.vx * nx + p.vy * ny;
          if (dot < 0 || Math.abs(localY) < 0.024) {
            const sign = localY >= 0 ? 1 : -1;
            const rnx = nx * sign;
            const rny = ny * sign;
            const d2 = p.vx * rnx + p.vy * rny;
            if (d2 < 0) {
              p.vx -= 2 * d2 * rnx;
              p.vy -= 2 * d2 * rny;
              p.vx *= 0.85;
              p.vy *= 0.85;
              p.x += rnx * 0.018;
              p.y += rny * 0.018;
              p.rebounded = true;
              p.bounces++;
              b.hitFlash = 1;
              this.hasRebounded = true;
              this.advanceTutorial();
              this.spawnParticles(p.x, p.y, 10, '#00f0ff');
              this.callbacks.onRebound?.(this.combo);
            }
          }
        }
      }

      // Rotating turbine collisions
      for (const t of this.turbines) {
        const dx = p.x - t.x;
        const dy = p.y - t.y;
        const dist = Math.hypot(dx, dy);
        if (dist < t.radius + p.radius && dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const dot = p.vx * nx + p.vy * ny;
          if (dot < 0) {
            p.vx -= 2 * dot * nx;
            p.vy -= 2 * dot * ny;
            p.vx += -ny * 0.14;
            p.vy += nx * 0.14;
            p.x = t.x + nx * (t.radius + p.radius + 0.005);
            p.y = t.y + ny * (t.radius + p.radius + 0.005);
            this.spawnParticles(p.x, p.y, 8, '#38bdf8');
          }
        }
      }

      // Silted floodgate collisions
      for (const fg of this.floodgates) {
        if (fg.silted && Math.abs(p.x - fg.x) < fg.w * 0.55 && Math.abs(p.y - fg.y) < 0.022) {
          fg.hitFlash = 1;
          if (p.rebounded) {
            // Rebounded pulse clears silted lock!
            fg.silted = false;
            fg.timer = 0;
            this.score += 150 * this.combo;
            this.addPopup(fg.x, fg.y - 0.04, 'LOCK CLEARED!', '#00ffa6', 1.15);
            this.spawnParticles(fg.x, fg.y, 16, '#00ffa6');
            this.callbacks.onRebound?.(this.combo);
          } else {
            // Direct hit on silted lock hurts flow unless shielded
            if (this.abilityTimers.shield <= 0) {
              this.waterFlow = Math.max(0, this.waterFlow - 3.5);
              this.combo = 1;
              this.perfectStreak = 0;
              this.addPopup(fg.x, fg.y - 0.03, 'SILTED LOCK!', '#ff3366', 0.95);
              this.callbacks.onHazard?.();
            }
          }
          this.pulses.splice(i, 1);
          p.life = -1;
          break;
        }
      }
      if (p.life < 0) continue;

      // Boss collision (must be rebounded!)
      if (this.boss.active && !this.boss.defeated && p.rebounded) {
        const dx = p.x - this.boss.x;
        const dy = p.y - this.boss.y;
        const dist = Math.hypot(dx, dy);
        if (dist < this.boss.radius + p.radius) {
          this.damageBoss(9 + Math.min(6, this.combo));
          this.spawnParticles(p.x, p.y, 18, '#ffd166');
          this.pulses.splice(i, 1);
          continue;
        }
      }

      // Moving platform collision (ONLY rebounded pulses lift platforms!)
      let consumed = false;
      for (const pl of this.platforms) {
        if (Math.abs(p.x - pl.x) < pl.w * 0.54 && Math.abs(p.y - pl.y) < 0.025) {
          if (p.rebounded) {
            pl.vy -= 0.34;
            pl.glow = 1;
            const node = this.nodes[pl.nodeIdx];
            this.registerSynchronizationHit(node, pl.x, pl.y);
          } else {
            // Direct non-rebounded hit only gives tiny splash, reminding player to use bumpers
            this.spawnParticles(p.x, p.y, 4, '#7aa6c2');
          }
          consumed = true;
          break;
        }
      }

      if (consumed || p.y > 0.94 || p.y < 0.04 || p.life <= 0) {
        this.pulses.splice(i, 1);
      }
    }
  }

  registerSynchronizationHit(node, x, y) {
    if (!node) return;
    const acc = this.getBeatAccuracy();
    let tier = 'GREAT';
    let multPts = 100;
    let progGain = 14;
    let color = '#00f0ff';

    if (acc >= 0.72) {
      tier = 'PERFECT';
      multPts = 240;
      progGain = 26;
      color = '#ffd166';
      this.perfectStreak++;
      this.perfectCount++;
      this.combo = Math.min(16, this.combo + 1);
      if (this.perfectStreak >= 3) this.callbacks.onAchievement?.('perfect_3');
    } else if (acc >= 0.42) {
      tier = 'EXCELLENT';
      multPts = 160;
      progGain = 19;
      color = '#00ffa6';
      this.perfectStreak = 0;
      this.combo = Math.min(16, this.combo + 1);
    } else {
      this.perfectStreak = 0;
    }

    this.maxCombo = Math.max(this.maxCombo, this.combo);
    if (this.combo >= 8) {
      this.callbacks.onAchievement?.('mega_combo');
    }

    const gained = multPts * this.combo;
    this.baseScore += multPts;
    this.score += gained;
    this.energy = Math.min(100, this.energy + (tier === 'PERFECT' ? 11 : 6));
    this.waterFlow = Math.min(100, this.waterFlow + (tier === 'PERFECT' ? 6.5 : 3.5));

    node.progress = Math.min(node.required, node.progress + progGain);
    node.pulse = 1;
    if (node.progress >= node.required && !node.synced) {
      node.synced = true;
      this.callbacks.onAchievement?.('first_sync');
    }

    this.hasSynced = true;
    this.advanceTutorial();

    const label = this.combo >= 4 ? `${tier}! ${this.combo}x MEGA` : `${tier}! +${gained}`;
    this.addPopup(x, y - 0.05, label, color, tier === 'PERFECT' ? 1.3 : 1.05);
    this.spawnParticles(x, y, tier === 'PERFECT' ? 20 : 12, color);

    if (this.combo >= 6 && this.callbacks.screenShake) {
      this.triggerShake(0.22, Math.min(11, 3 + this.combo * 0.5));
    }

    this.callbacks.onSync?.(tier, this.combo);
  }

  damageBoss(amount) {
    this.boss.hp = Math.max(0, this.boss.hp - amount);
    this.boss.hitFlash = 1;
    this.score += Math.round(amount * 25 * this.combo);
    this.triggerShake(0.18, 6);

    if (this.boss.hp <= 66 && this.boss.phase === 1) {
      this.boss.phase = 2;
      this.bpm += 10;
      this.addPopup(this.boss.x, this.boss.y - 0.1, 'BOSS PHASE 2 — TEMPO UP!', '#ff6b8f', 1.35);
      this.callbacks.onBossWarning?.();
    }
    if (this.boss.hp <= 33 && this.boss.phase === 2) {
      this.boss.phase = 3;
      this.bpm += 10;
      this.addPopup(this.boss.x, this.boss.y - 0.1, 'FINAL CORE OVERLOAD!', '#ff3366', 1.4);
      this.callbacks.onBossWarning?.();
    }
    if (this.boss.hp <= 0 && !this.boss.defeated) {
      this.boss.defeated = true;
      this.score += 2500;
      this.spawnParticles(this.boss.x, this.boss.y, 48, '#ffd166');
      this.triggerShake(0.6, 14);
      this.callbacks.onAchievement?.('boss_slayer');
    }
  }

  updateBoss(dt) {
    this.boss.shieldAngle += (1.2 + this.boss.phase * 0.6) * dt;
    if (this.boss.hitFlash > 0) this.boss.hitFlash = Math.max(0, this.boss.hitFlash - dt * 3);

    this.boss.attackTimer -= dt;
    if (this.boss.attackTimer <= 0) {
      this.boss.attackTimer = Math.max(3.5, 7.5 - this.boss.phase * 1.2);
      // Boss silts a floodgate or drains flow unless shielded
      if (this.abilityTimers.shield <= 0) {
        this.waterFlow = Math.max(0, this.waterFlow - 7);
        this.addPopup(this.boss.x, this.boss.y + 0.09, 'HYDRO-LOCK DRAIN!', '#ff3366', 1.1);
        this.callbacks.onHazard?.();
      } else {
        this.addPopup(this.boss.x, this.boss.y + 0.09, 'SHIELD BLOCKED!', '#00ffa6', 1.1);
      }
    }
  }

  evaluateState() {
    if (this.waterFlow <= 0) {
      this.lives--;
      if (this.lives <= 0) {
        this.ended = true;
        this.won = false;
        this.failReason = 'Water flow collapsed below critical threshold.';
        this.callbacks.onGameOver?.();
        return;
      }
      this.waterFlow = 45;
      this.combo = 1;
      this.addPopup(0.5, 0.5, 'EMERGENCY RESERVE!', '#ff6b8f', 1.3);
      this.callbacks.onHazard?.();
    }

    const allNodesSynced = this.nodes.every((n) => n.progress >= n.required);

    if (this.config.isEndless) {
      if (allNodesSynced) {
        this.wave++;
        this.bpm = Math.min(148, this.bpm + 6);
        this.waterFlow = Math.min(100, this.waterFlow + 28);
        this.score += 1000 * this.wave;
        this.addPopup(0.5, 0.4, `WAVE ${this.wave} — TEMPO ${this.bpm} BPM`, '#ffd166', 1.4);
        for (const n of this.nodes) {
          n.progress = 0;
          n.synced = false;
        }
        if (this.wave >= 5) {
          this.callbacks.onAchievement?.('endless_wave5');
        }
      }
      return;
    }

    if (allNodesSynced) {
      if (this.config.hasBoss && !this.boss.active) {
        this.boss.active = true;
        this.addPopup(0.5, 0.25, 'BOSS: AEGIS-IX HYDRO-LOCK!', '#ff3366', 1.5);
        this.callbacks.onBossWarning?.();
        return;
      }
      if (!this.config.hasBoss || this.boss.defeated) {
        this.ended = true;
        this.won = true;
        this.callbacks.onVictory?.();
      }
    }
  }
}

Hydra.GameSimulation = GameSimulation;
})(window.Hydra = window.Hydra || {});
