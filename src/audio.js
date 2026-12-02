(function (Hydra) {
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.waterNode = null;
    this.ambientInterval = null;
    this.initialized = false;
    this.settings = {
      masterVol: 0.8,
      musicVol: 0.65,
      sfxVol: 0.85,
      muted: false
    };
    this.stepIndex = 0;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applySettings(this.settings);
    this.startAmbientWater();
    this.startAmbientMusic();
    this.initialized = true;
  }

  applySettings(settings) {
    this.settings = { ...this.settings, ...settings };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVol;
    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVol * 0.45, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVol, now, 0.04);
  }

  startAmbientWater() {
    if (!this.ctx || this.waterNode) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.2;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.08;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    noise.start();
    this.waterNode = noise;
  }

  startAmbientMusic() {
    if (!this.ctx || this.ambientInterval) return;
    // Deep aquatic pentatonic synth progression
    const scale = [130.81, 155.56, 174.61, 196.0, 233.08, 261.63]; // C minor pentatonic
    this.ambientInterval = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = scale[this.stepIndex % scale.length];
      this.stepIndex++;

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.07, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 1.45);
    }, 850);
  }

  playTone({ freq = 440, endFreq = null, type = 'sine', duration = 0.15, volume = 0.25, delay = 0 }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playRebound(combo = 1) {
    const base = 340 + Math.min(combo, 12) * 38;
    this.playTone({ freq: base, endFreq: base * 1.45, type: 'triangle', duration: 0.14, volume: 0.28 });
  }

  playSync(tier = 'GREAT') {
    if (tier === 'PERFECT') {
      this.playTone({ freq: 523.25, type: 'sine', duration: 0.22, volume: 0.26 });
      this.playTone({ freq: 659.25, type: 'sine', duration: 0.26, volume: 0.24, delay: 0.05 });
      this.playTone({ freq: 783.99, type: 'triangle', duration: 0.34, volume: 0.22, delay: 0.1 });
    } else if (tier === 'EXCELLENT') {
      this.playTone({ freq: 440, type: 'sine', duration: 0.2, volume: 0.24 });
      this.playTone({ freq: 587.33, type: 'triangle', duration: 0.26, volume: 0.2, delay: 0.06 });
    } else {
      this.playTone({ freq: 392, type: 'sine', duration: 0.18, volume: 0.2 });
    }
  }

  playMechanical() {
    this.playTone({ freq: 140, endFreq: 75, type: 'sawtooth', duration: 0.09, volume: 0.14 });
  }

  playHazard() {
    this.playTone({ freq: 180, endFreq: 65, type: 'sawtooth', duration: 0.28, volume: 0.3 });
  }

  playAbility() {
    this.playTone({ freq: 300, endFreq: 880, type: 'sine', duration: 0.24, volume: 0.25 });
  }

  playBossWarning() {
    for (let i = 0; i < 3; i++) {
      this.playTone({ freq: 220, endFreq: 165, type: 'sawtooth', duration: 0.22, volume: 0.28, delay: i * 0.28 });
    }
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone({ freq: n, type: 'triangle', duration: 0.38, volume: 0.26, delay: idx * 0.11 });
    });
  }

  playDefeat() {
    const notes = [329.63, 277.18, 220, 146.83];
    notes.forEach((n, idx) => {
      this.playTone({ freq: n, type: 'sawtooth', duration: 0.32, volume: 0.2, delay: idx * 0.14 });
    });
  }
}

Hydra.AudioEngine = AudioEngine;
})(window.Hydra = window.Hydra || {});
