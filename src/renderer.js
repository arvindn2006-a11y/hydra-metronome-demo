(function (Hydra) {
class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ambientDrops = Array.from({ length: 70 }, () => ({
      x: Math.random(),
      y: Math.random(),
      speed: 0.05 + Math.random() * 0.14,
      len: 8 + Math.random() * 18,
      alpha: 0.12 + Math.random() * 0.25
    }));
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
  }

  render(sim, dt) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    if (!w || !h) return;

    ctx.save();

    // Screen shake
    if (sim.shakeTime > 0) {
      const sx = (Math.random() - 0.5) * sim.shakeIntensity * 2;
      const sy = (Math.random() - 0.5) * sim.shakeIntensity * 2;
      ctx.translate(sx, sy);
    }

    // Cinematic camera zoom at level start
    if (sim.cameraZoom !== 1.0) {
      ctx.translate(w / 2, h / 2);
      ctx.scale(sim.cameraZoom, sim.cameraZoom);
      ctx.translate(-w / 2, -h / 2);
    }

    this.drawEnvironment(ctx, w, h, sim, dt);
    this.drawCanalChannels(ctx, w, h, sim);
    this.drawMetronomeRing(ctx, w, h, sim);
    this.drawBumpers(ctx, w, h, sim);
    this.drawTurbines(ctx, w, h, sim);
    this.drawFloodgates(ctx, w, h, sim);
    this.drawNodesAndPlatforms(ctx, w, h, sim);

    if (sim.boss.active && !sim.boss.defeated) {
      this.drawBoss(ctx, w, h, sim);
    }

    this.drawPendulums(ctx, w, h, sim);
    this.drawPrecisionGuides(ctx, w, h, sim);
    this.drawPulses(ctx, w, h, sim);
    this.drawChainArcs(ctx, w, h, sim);
    this.drawParticles(ctx, w, h, sim);
    this.drawPressureWave(ctx, w, h, sim);
    this.drawPopups(ctx, w, h, sim);

    // Time-slow or Shield screen tint
    if (sim.abilityTimers.timeSlow > 0) {
      ctx.fillStyle = 'rgba(168, 85, 247, 0.08)';
      ctx.fillRect(0, 0, w, h);
    }
    if (sim.abilityTimers.shield > 0) {
      ctx.strokeStyle = 'rgba(0, 255, 166, 0.45)';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }

    ctx.restore();
  }

  drawEnvironment(ctx, w, h, sim, dt) {
    // Deep aquatic tunnel gradient
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    grad.addColorStop(0, '#092d46');
    grad.addColorStop(0.5, '#041428');
    grad.addColorStop(1, '#020712');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Futuristic perspective tunnel ribs with pulsing depth
    const cx = w * 0.5;
    const cy = h * 0.38;
    for (let i = 1; i <= 7; i++) {
      const pulse = Math.sin(sim.time * 1.6 - i * 0.55) * 0.04 + 1;
      const rx = (w * 0.09) * i * pulse;
      const ry = (h * 0.075) * i * pulse;
      ctx.strokeStyle = `rgba(0, 240, 255, ${0.04 + (8 - i) * 0.014})`;
      ctx.lineWidth = i === 1 ? 2 : 1.3;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Volumetric underwater light shafts
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const sx = w * (0.25 + i * 0.25) + Math.sin(sim.time * 0.4 + i) * 24;
      const shaftGrad = ctx.createLinearGradient(sx, 0, sx + 40, h * 0.78);
      shaftGrad.addColorStop(0, 'rgba(0, 240, 255, 0.08)');
      shaftGrad.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = shaftGrad;
      ctx.beginPath();
      ctx.moveTo(sx - 28, 0);
      ctx.lineTo(sx + 28, 0);
      ctx.lineTo(sx + 95, h * 0.78);
      ctx.lineTo(sx - 55, h * 0.78);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Animated water surface caustic wave at bottom
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 24) {
      const y = h * 0.87 + Math.sin(x * 0.02 + sim.time * 2.4) * 5;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // Side aqueduct walls
    ctx.fillStyle = 'rgba(0, 180, 255, 0.06)';
    ctx.fillRect(0, 0, w * 0.055, h);
    ctx.fillRect(w * 0.945, 0, w * 0.055, h);
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.32)';
    ctx.beginPath();
    ctx.moveTo(w * 0.055, 0);
    ctx.lineTo(w * 0.055, h);
    ctx.moveTo(w * 0.945, 0);
    ctx.lineTo(w * 0.945, h);
    ctx.stroke();

    // Flowing water particles
    for (const d of this.ambientDrops) {
      d.y += d.speed * dt;
      if (d.y > 1.05) {
        d.y = -0.05;
        d.x = Math.random();
      }
      ctx.strokeStyle = `rgba(0, 220, 255, ${d.alpha})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(d.x * w, d.y * h);
      ctx.lineTo(d.x * w, d.y * h + d.len);
      ctx.stroke();
    }
  }

  drawCanalChannels(ctx, w, h, sim) {
    // Horizontal confluent bus pipe connecting all canal nodes
    if (sim.nodes.length > 1) {
      const first = sim.nodes[0];
      const last = sim.nodes[sim.nodes.length - 1];
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(first.x * w, first.y * h);
      ctx.lineTo(last.x * w, last.y * h);
      ctx.stroke();
      ctx.restore();
    }

    for (const n of sim.nodes) {
      const x = n.x * w;
      const topY = 0.45 * h;
      const botY = 0.85 * h;
      const chanGrad = ctx.createLinearGradient(x, topY, x, botY);
      chanGrad.addColorStop(0, 'rgba(0, 240, 255, 0.02)');
      chanGrad.addColorStop(0.5, 'rgba(0, 170, 255, 0.12)');
      chanGrad.addColorStop(1, 'rgba(0, 240, 255, 0.04)');
      ctx.fillStyle = chanGrad;
      ctx.fillRect(x - 28, topY, 56, botY - topY);

      ctx.strokeStyle = 'rgba(0, 240, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 28, topY, 56, botY - topY);
    }
  }

  drawMetronomeRing(ctx, w, h, sim) {
    const cx = w * 0.5;
    const cy = h * 0.86;
    const baseR = 26;
    const pulseR = baseR + (1 - sim.beatPhase) * 24;

    ctx.save();
    ctx.strokeStyle = `rgba(0, 240, 255, ${0.25 + (1 - sim.beatPhase) * 0.55})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0, 240, 255, 0.12)';
    ctx.beginPath();
    ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#00f0ff';
    ctx.font = '700 10px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(sim.bpm)} BPM`, cx, cy + 4);
    ctx.restore();
  }

  drawBumpers(ctx, w, h, sim) {
    for (const b of sim.bumpers) {
      const bx = b.x * w;
      const by = b.y * h;
      const bw = b.w * w;
      const bh = 14;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(b.angle);

      const glow = b.hitFlash > 0 ? 22 : 10;
      ctx.shadowColor = b.hitFlash > 0 ? '#ffd166' : '#00f0ff';
      ctx.shadowBlur = glow;

      const grad = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
      grad.addColorStop(0, '#0066ff');
      grad.addColorStop(0.5, b.hitFlash > 0 ? '#ffd166' : '#00f0ff');
      grad.addColorStop(1, '#0066ff');

      ctx.fillStyle = '#072238';
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.5;

      // Beveled bumper plate
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 5);
      ctx.fill();
      ctx.stroke();

      // Inner neon energy strip
      ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : 'rgba(0, 240, 255, 0.75)';
      ctx.fillRect(-bw * 0.38, -2, bw * 0.76, 4);

      ctx.restore();
    }
  }

  drawTurbines(ctx, w, h, sim) {
    for (const t of sim.turbines) {
      const tx = t.x * w;
      const ty = t.y * h;
      const r = t.radius * Math.min(w, h);

      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(t.angle);

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.fillStyle = 'rgba(7, 36, 54, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 4 turbine blades
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = '#00f0ff';
        ctx.fillRect(-3, -r * 0.85, 6, r * 0.7);
      }

      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawFloodgates(ctx, w, h, sim) {
    for (const fg of sim.floodgates) {
      const fx = fg.x * w;
      const fy = fg.y * h;
      const fw = fg.w * w;
      const gap = fg.openAmount * fw * 0.45;

      ctx.save();
      ctx.translate(fx, fy);

      const color = fg.silted ? '#ff3366' : '#00ffa6';
      ctx.strokeStyle = color;
      ctx.fillStyle = fg.silted ? 'rgba(60, 12, 28, 0.9)' : 'rgba(6, 42, 36, 0.65)';
      ctx.lineWidth = 2;

      // Left & right mechanical jaws
      const jawW = fw * 0.48;
      ctx.fillRect(-fw / 2 - gap, -9, jawW, 18);
      ctx.strokeRect(-fw / 2 - gap, -9, jawW, 18);

      ctx.fillRect(fw / 2 - jawW + gap, -9, jawW, 18);
      ctx.strokeRect(fw / 2 - jawW + gap, -9, jawW, 18);

      ctx.restore();
    }
  }

  drawNodesAndPlatforms(ctx, w, h, sim) {
    // Canal Nodes
    for (const n of sim.nodes) {
      const nx = n.x * w;
      const ny = n.y * h;
      const r = 24 + n.pulse * 6;
      const pct = Math.min(1, n.progress / n.required);

      ctx.save();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(nx, ny, r, 0, Math.PI * 2);
      ctx.stroke();

      // Progress arc
      ctx.strokeStyle = n.synced ? '#00ffa6' : '#00f0ff';
      ctx.shadowColor = n.synced ? '#00ffa6' : '#00f0ff';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(nx, ny, r, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#e6f7ff';
      ctx.font = '700 11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(pct * 100)}%`, nx, ny + 4);
      ctx.restore();
    }

    // Moving Platforms
    for (const pl of sim.platforms) {
      const px = pl.x * w;
      const py = pl.y * h;
      const pw = pl.w * w;
      const ph = 14;

      ctx.save();
      // Hydraulic guide strut
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py + ph / 2);
      ctx.lineTo(px, sim.platforms[0].maxY * h + 16);
      ctx.stroke();

      ctx.shadowColor = pl.glow > 0 ? '#ffd166' : '#00f0ff';
      ctx.shadowBlur = 12 + pl.glow * 14;
      ctx.fillStyle = '#082c4a';
      ctx.strokeStyle = pl.glow > 0 ? '#ffd166' : '#00f0ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(px - pw / 2, py - ph / 2, pw, ph, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawPendulums(ctx, w, h, sim) {
    for (let i = 0; i < sim.pendulums.length; i++) {
      const p = sim.pendulums[i];
      const railY = p.y * h;
      const minX = p.minX * w;
      const maxX = p.maxX * w;
      const cx = p.x * w;
      const bx = p.bobX * w;
      const by = p.bobY * h;
      const selected = i === sim.selectedPendulum;

      // Overhead hydro-rail
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.28)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(minX, railY);
      ctx.lineTo(maxX, railY);
      ctx.stroke();

      // Pendulum arm tether
      ctx.strokeStyle = selected ? '#00f0ff' : '#4da6ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx, railY);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Carriage slider
      ctx.save();
      ctx.fillStyle = selected ? '#00f0ff' : '#0a3a5c';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cx - 22, railY - 10, 44, 20, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = selected ? '#020b18' : '#e6f7ff';
      ctx.font = '700 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.label, cx, railY + 3.5);
      ctx.restore();

      // Custom gyroscopic pendulum weight bob
      ctx.save();
      ctx.translate(bx, by);
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 22;
      ctx.fillStyle = '#04182e';
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating inner gyro ring
      ctx.rotate(sim.time * 2.5 + i);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 1.2);
      ctx.stroke();

      ctx.fillStyle = '#00f0ff';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawPrecisionGuides(ctx, w, h, sim) {
    const isPrecision = sim.abilityTimers.precision > 0;
    ctx.save();
    ctx.setLineDash(isPrecision ? [6, 6] : [4, 8]);
    ctx.strokeStyle = isPrecision ? 'rgba(255, 209, 102, 0.78)' : 'rgba(0, 240, 255, 0.28)';
    ctx.lineWidth = isPrecision ? 2.0 : 1.3;
    const lenScale = isPrecision ? 0.45 : 0.2;
    for (const p of sim.pendulums) {
      const tangentX = Math.cos(p.angle) * p.angularVel * p.length * 0.68;
      const vx = Math.max(-0.55, Math.min(0.55, tangentX));
      const vy = 0.36;
      ctx.beginPath();
      ctx.moveTo(p.bobX * w, p.bobY * h);
      ctx.lineTo((p.bobX + vx * lenScale) * w, (p.bobY + vy * lenScale) * h);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawPulses(ctx, w, h, sim) {
    for (const p of sim.pulses) {
      const px = p.x * w;
      const py = p.y * h;
      const color = p.rebounded ? '#ffd166' : '#00f0ff';

      // Energy trail
      if (p.trail.length > 1) {
        ctx.strokeStyle = p.rebounded ? 'rgba(255, 209, 102, 0.5)' : 'rgba(0, 240, 255, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x * w, p.trail[0].y * h);
        for (let i = 1; i < p.trail.length; i++) {
          ctx.lineTo(p.trail[i].x * w, p.trail[i].y * h);
        }
        ctx.stroke();
      }

      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawBoss(ctx, w, h, sim) {
    const b = sim.boss;
    const bx = b.x * w;
    const by = b.y * h;
    const r = b.radius * Math.min(w, h);

    ctx.save();
    ctx.translate(bx, by);

    // Rotating outer energy shield ring
    ctx.save();
    ctx.rotate(b.shieldAngle);
    ctx.strokeStyle = b.hitFlash > 0 ? '#ffffff' : '#ff3366';
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, i * ((Math.PI * 2) / 3), i * ((Math.PI * 2) / 3) + 1.3);
      ctx.stroke();
    }
    ctx.restore();

    // Mechanical armored core
    ctx.shadowColor = '#ff3366';
    ctx.shadowBlur = 24;
    ctx.fillStyle = b.hitFlash > 0 ? '#ff99aa' : '#1b0a18';
    ctx.strokeStyle = '#ff6b8f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner hydro-core eye
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawChainArcs(ctx, w, h, sim) {
    for (const a of sim.chainArcs) {
      ctx.save();
      ctx.strokeStyle = `rgba(0, 240, 255, ${a.life * 1.8})`;
      ctx.lineWidth = 3;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(a.x1 * w, a.y1 * h);
      const midX = ((a.x1 + a.x2) / 2 + (Math.random() - 0.5) * 0.05) * w;
      const midY = ((a.y1 + a.y2) / 2 + (Math.random() - 0.5) * 0.05) * h;
      ctx.lineTo(midX, midY);
      ctx.lineTo(a.x2 * w, a.y2 * h);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawParticles(ctx, w, h, sim) {
    for (const pt of sim.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(pt.x * w, pt.y * h, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawPressureWave(ctx, w, h, sim) {
    if (!sim.pressureWave.active) return;
    const x = sim.pressureWave.x * w;
    const grad = ctx.createLinearGradient(x - 35, 0, x + 35, 0);
    grad.addColorStop(0, 'rgba(255, 153, 51, 0)');
    grad.addColorStop(0.5, 'rgba(255, 153, 51, 0.38)');
    grad.addColorStop(1, 'rgba(255, 153, 51, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - 35, 0, 70, h);
  }

  drawPopups(ctx, w, h, sim) {
    for (const pp of sim.popups) {
      const alpha = Math.min(1, pp.life / 0.45);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(16 * pp.scale)}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.shadowColor = pp.color;
      ctx.shadowBlur = 12;
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x * w, pp.y * h);
      ctx.restore();
    }
  }
}

Hydra.GameRenderer = GameRenderer;
})(window.Hydra = window.Hydra || {});
