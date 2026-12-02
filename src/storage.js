const STORAGE_KEY = 'hydra_metronome_save_v2';

export const DEFAULT_SAVE = {
  unlockedLevels: ['level1', 'endless', 'daily'],
  levelStats: {
    level1: { stars: 0, bestScore: 0, completed: false },
    level2: { stars: 0, bestScore: 0, completed: false },
    endless: { stars: 0, bestScore: 0, bestWave: 0 },
    daily: { lastDate: '', bestScore: 0, completed: false }
  },
  achievements: [],
  settings: {
    masterVol: 0.8,
    musicVol: 0.65,
    sfxVol: 0.85,
    muted: false,
    screenShake: true,
    highParticles: true
  }
};

export function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      levelStats: { ...structuredClone(DEFAULT_SAVE.levelStats), ...(parsed.levelStats || {}) },
      settings: { ...structuredClone(DEFAULT_SAVE.settings), ...(parsed.settings || {}) },
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : []
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSave(save) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetSaveData() {
  const fresh = structuredClone(DEFAULT_SAVE);
  persistSave(fresh);
  return fresh;
}

export function unlockAchievement(save, id) {
  if (!save.achievements.includes(id)) {
    save.achievements.push(id);
    persistSave(save);
    return true;
  }
  return false;
}

export function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
