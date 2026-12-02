(function (Hydra) {
const ABILITIES = [
  { id: 'timeSlow', name: 'TIME SLOW', cost: 25, duration: 5.5, cooldown: 9, color: '#a855f7' },
  { id: 'flowBoost', name: 'FLOW SURGE', cost: 25, duration: 5.0, cooldown: 8, color: '#00f0ff' },
  { id: 'shield', name: 'AEGIS SHIELD', cost: 30, duration: 7.0, cooldown: 11, color: '#00ffa6' },
  { id: 'precision', name: 'PRECISION', cost: 20, duration: 8.0, cooldown: 10, color: '#ffd166' },
  { id: 'chain', name: 'CHAIN ARC', cost: 40, duration: 1.0, cooldown: 12, color: '#38bdf8' }
];

const ACHIEVEMENTS = [
  { id: 'first_sync', title: 'Conduit Initiate', desc: 'Synchronize your first canal node.' },
  { id: 'perfect_3', title: 'Metronome Virtuoso', desc: 'Land 3 PERFECT synchronizations in a row.' },
  { id: 'mega_combo', title: 'Hydro Resonance', desc: 'Reach an 8x or higher MEGA COMBO multiplier.' },
  { id: 'level1_clear', title: 'Delta Awakened', desc: 'Complete Level 1: Delta Awakening.' },
  { id: 'level1_3star', title: 'Master of Calm Waters', desc: 'Earn 3 Stars on Level 1.' },
  { id: 'boss_slayer', title: 'Aegis Breaker', desc: 'Defeat the Aegis-IX Hydro-Lock Boss in Level 2.' },
  { id: 'level2_3star', title: 'Chaos Conductor', desc: 'Earn 3 Stars on Level 2: Floodgate Chaos.' },
  { id: 'ability_user', title: 'Hydro-Tech Tactician', desc: 'Activate 3 different abilities in a single run.' },
  { id: 'endless_wave5', title: 'Tidal Endurance', desc: 'Reach Wave 5 in Endless Survival Mode.' },
  { id: 'daily_clear', title: 'Daily Synchronizer', desc: 'Complete a Daily Challenge run.' }
];

const TUTORIAL_STEPS = [
  {
    id: 'slide',
    badge: 'STEP 1 / 4 — WEIGHT SLIDING',
    text: 'Drag the glowing Pendulum Carriage left/right (or press A / D) to shift its swing arc.'
  },
  {
    id: 'rebound',
    badge: 'STEP 2 / 4 — INDIRECT REBOUNDS',
    text: 'Aim your pendulum pulses into the angled cyan Bumper Walls so they rebound onto Moving Platforms!'
  },
  {
    id: 'sync',
    badge: 'STEP 3 / 4 — TIMING SYNC',
    text: 'When a Moving Platform rises into a Canal Node, keep pulses landing on beat for PERFECT & MEGA COMBO!'
  },
  {
    id: 'flow',
    badge: 'STEP 4 / 4 — WATER FLOW & ABILITIES',
    text: 'Maintain Water Flow above 0%. Use keys 1–5 + Space to trigger hydro-abilities when needed.'
  }
];

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seedStr) {
  let s = hashString(seedStr) || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Coordinates are normalized (0..1) in arena space so the game scales cleanly to any window size.
function getLevelConfig(levelId) {
  if (levelId === 'level1') {
    return {
      id: 'level1',
      name: 'DELTA AWAKENING',
      tag: 'SECTOR 01 // GUIDED TUTORIAL',
      desc: 'Calm neon-blue aqueducts. Master weight sliding, indirect bumper rebounds, and metronome synchronization.',
      bpm: 78,
      flowDrain: 1.9,
      startFlow: 82,
      startEnergy: 75,
      lives: 4,
      hasBoss: false,
      hasTutorial: true,
      currentStrength: 0.015,
      pressureInterval: 0,
      starThresholds: [2200, 3800, 5400],
      pendulums: [
        { x: 0.5, y: 0.14, minX: 0.2, maxX: 0.8, length: 0.22, label: 'W-01' }
      ],
      bumpers: [
        { x: 0.26, y: 0.44, w: 0.17, angle: 0.36 },
        { x: 0.74, y: 0.44, w: 0.17, angle: -0.36 },
        { x: 0.50, y: 0.48, w: 0.16, angle: 0.26 }
      ],
      platforms: [
        { id: 0, x: 0.24, y: 0.72, baseY: 0.75, minY: 0.58, maxY: 0.79, w: 0.15, nodeIdx: 0 },
        { id: 1, x: 0.50, y: 0.72, baseY: 0.75, minY: 0.58, maxY: 0.79, w: 0.15, nodeIdx: 1 },
        { id: 2, x: 0.76, y: 0.72, baseY: 0.75, minY: 0.58, maxY: 0.79, w: 0.15, nodeIdx: 2 }
      ],
      nodes: [
        { id: 0, x: 0.24, y: 0.61, progress: 0, required: 100 },
        { id: 1, x: 0.50, y: 0.61, progress: 0, required: 100 },
        { id: 2, x: 0.76, y: 0.61, progress: 0, required: 100 }
      ],
      floodgates: [
        { x: 0.37, y: 0.57, w: 0.09, silted: false, timer: 0, cycle: 14 }
      ],
      turbines: []
    };
  }

  if (levelId === 'level2') {
    return {
      id: 'level2',
      name: 'FLOODGATE CHAOS',
      tag: 'SECTOR 02 // BOSS ENCOUNTER',
      desc: 'Dual pendulum weights, silted floodgate locks, rotating turbines, pressure surges, and the Aegis-IX Boss.',
      bpm: 104,
      flowDrain: 3.1,
      startFlow: 76,
      startEnergy: 55,
      lives: 3,
      hasBoss: true,
      hasTutorial: false,
      currentStrength: 0.04,
      pressureInterval: 18,
      starThresholds: [5500, 8800, 12500],
      pendulums: [
        { x: 0.34, y: 0.14, minX: 0.15, maxX: 0.48, length: 0.21, label: 'W-01' },
        { x: 0.66, y: 0.14, minX: 0.52, maxX: 0.85, length: 0.21, label: 'W-02' }
      ],
      bumpers: [
        { x: 0.21, y: 0.41, w: 0.13, angle: 0.52 },
        { x: 0.44, y: 0.44, w: 0.12, angle: -0.45 },
        { x: 0.56, y: 0.44, w: 0.12, angle: 0.45 },
        { x: 0.79, y: 0.41, w: 0.13, angle: -0.52 }
      ],
      platforms: [
        { id: 0, x: 0.20, y: 0.73, baseY: 0.77, minY: 0.58, maxY: 0.80, w: 0.13, nodeIdx: 0 },
        { id: 1, x: 0.40, y: 0.73, baseY: 0.77, minY: 0.58, maxY: 0.80, w: 0.13, nodeIdx: 1 },
        { id: 2, x: 0.60, y: 0.73, baseY: 0.77, minY: 0.58, maxY: 0.80, w: 0.13, nodeIdx: 2 },
        { id: 3, x: 0.80, y: 0.73, baseY: 0.77, minY: 0.58, maxY: 0.80, w: 0.13, nodeIdx: 3 }
      ],
      nodes: [
        { id: 0, x: 0.20, y: 0.60, progress: 0, required: 100 },
        { id: 1, x: 0.40, y: 0.60, progress: 0, required: 100 },
        { id: 2, x: 0.60, y: 0.60, progress: 0, required: 100 },
        { id: 3, x: 0.80, y: 0.60, progress: 0, required: 100 }
      ],
      floodgates: [
        { x: 0.30, y: 0.55, w: 0.09, silted: true, timer: 2, cycle: 10 },
        { x: 0.70, y: 0.55, w: 0.09, silted: true, timer: 6, cycle: 10 }
      ],
      turbines: [
        { x: 0.50, y: 0.52, radius: 0.042, angle: 0, speed: 1.9 }
      ]
    };
  }

  if (levelId === 'daily') {
    const today = Hydra.getTodayKey();
    const rng = createSeededRng(`hydra-daily-${today}`);
    const bpm = Math.round(92 + rng() * 24);
    const angleShift = (rng() - 0.5) * 0.18;
    return {
      id: 'daily',
      name: `DAILY TRIAL (${today})`,
      tag: 'SEEDED DAILY CHALLENGE',
      desc: `Daily hydro-configuration: ${bpm} BPM tempo, dynamic cross-currents, and rotating turbine locks.`,
      bpm,
      flowDrain: 2.7,
      startFlow: 78,
      startEnergy: 65,
      lives: 3,
      hasBoss: true,
      hasTutorial: false,
      currentStrength: 0.03 + rng() * 0.03,
      pressureInterval: 16,
      starThresholds: [4500, 7500, 10500],
      pendulums: [
        { x: 0.35, y: 0.14, minX: 0.15, maxX: 0.49, length: 0.21, label: 'W-01' },
        { x: 0.65, y: 0.14, minX: 0.51, maxX: 0.85, length: 0.21, label: 'W-02' }
      ],
      bumpers: [
        { x: 0.24, y: 0.43, w: 0.15, angle: 0.48 + angleShift },
        { x: 0.50, y: 0.47, w: 0.15, angle: 0.32 + angleShift },
        { x: 0.76, y: 0.43, w: 0.15, angle: -0.48 - angleShift }
      ],
      platforms: [
        { id: 0, x: 0.24, y: 0.73, baseY: 0.77, minY: 0.58, maxY: 0.80, w: 0.14, nodeIdx: 0 },
        { id: 1, x: 0.50, y: 0.73, baseY: 0.77, minY: 0.58, maxY: 0.80, w: 0.14, nodeIdx: 1 },
        { id: 2, x: 0.76, y: 0.73, baseY: 0.77, minY: 0.58, maxY: 0.80, w: 0.14, nodeIdx: 2 }
      ],
      nodes: [
        { id: 0, x: 0.24, y: 0.60, progress: 0, required: 100 },
        { id: 1, x: 0.50, y: 0.60, progress: 0, required: 100 },
        { id: 2, x: 0.76, y: 0.60, progress: 0, required: 100 }
      ],
      floodgates: [
        { x: 0.37, y: 0.56, w: 0.09, silted: true, timer: 1, cycle: 11 },
        { x: 0.63, y: 0.56, w: 0.09, silted: true, timer: 5, cycle: 11 }
      ],
      turbines: [
        { x: 0.50, y: 0.54, radius: 0.038, angle: 0, speed: 1.6 }
      ]
    };
  }

  // Endless Survival Mode
  return {
    id: 'endless',
    name: 'ENDLESS SURVIVAL',
    tag: 'INFINITE ESCALATION',
    desc: 'Survive escalating tempo waves, shifting currents, and periodic floodgate surges for maximum score.',
    bpm: 88,
    flowDrain: 2.3,
    startFlow: 85,
    startEnergy: 70,
    lives: 3,
    hasBoss: false,
    isEndless: true,
    hasTutorial: false,
    currentStrength: 0.025,
    pressureInterval: 20,
    starThresholds: [4000, 8000, 14000],
    pendulums: [
      { x: 0.35, y: 0.14, minX: 0.16, maxX: 0.49, length: 0.21, label: 'W-01' },
      { x: 0.65, y: 0.14, minX: 0.51, maxX: 0.84, length: 0.21, label: 'W-02' }
    ],
    bumpers: [
      { x: 0.23, y: 0.43, w: 0.15, angle: 0.50 },
      { x: 0.50, y: 0.47, w: 0.15, angle: 0.32 },
      { id: 2, x: 0.77, y: 0.43, w: 0.15, angle: -0.50 }
    ],
    platforms: [
      { id: 0, x: 0.24, y: 0.73, baseY: 0.77, minY: 0.58, maxY: 0.80, w: 0.14, nodeIdx: 0 },
      { id: 1, x: 0.50, y: 0.73, baseY: 0.77, minY: 0.58, maxY: 0.80, w: 0.14, nodeIdx: 1 },
      { id: 2, x: 0.76, y: 0.73, baseY: 0.77, minY: 0.58, maxY: 0.80, w: 0.14, nodeIdx: 2 }
    ],
    nodes: [
      { id: 0, x: 0.24, y: 0.60, progress: 0, required: 100 },
      { id: 1, x: 0.50, y: 0.60, progress: 0, required: 100 },
      { id: 2, x: 0.76, y: 0.60, progress: 0, required: 100 }
    ],
    floodgates: [
      { x: 0.37, y: 0.56, w: 0.08, silted: false, timer: 0, cycle: 12 },
      { x: 0.63, y: 0.56, w: 0.08, silted: true, timer: 4, cycle: 12 }
    ],
    turbines: [
      { x: 0.50, y: 0.54, radius: 0.035, angle: 0, speed: 1.5 }
    ]
  };
}

Hydra.ABILITIES = ABILITIES;
Hydra.ACHIEVEMENTS = ACHIEVEMENTS;
Hydra.TUTORIAL_STEPS = TUTORIAL_STEPS;
Hydra.createSeededRng = createSeededRng;
Hydra.getLevelConfig = getLevelConfig;
})(window.Hydra = window.Hydra || {});
