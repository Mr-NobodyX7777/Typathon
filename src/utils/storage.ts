import {
  DailyChallenge,
  GameSettings,
  PlayerProfile,
  SessionResult,
  ThemeId,
  DestructionEffect,
} from '../types';
import { ACHIEVEMENTS, DESTRUCTION_EFFECTS, THEMES } from '../data/themes';
import { idbSaveProfile, idbSaveSession, idbSaveSettings } from './indexedDb';

const PROFILE_KEY = 'pulsetype_profile_v1';
const SETTINGS_KEY = 'pulsetype_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  theme: 'cobalt',
  destructionEffect: 'nova',
  sfxEnabled: true,
  musicEnabled: false,
  soundPack: 'mechanical',
  speedMultiplier: 1.0,
  spawnMultiplier: 1.0,
  adaptiveDifficulty: true,
  fontSize: 'md',
  animationIntensity: 'normal',
  screenShake: true,
  slowMotionEvents: true,
  timeAttackDuration: 60,
  practicePack: 'standard',
  customWords: 'flutter dart widget ticker canvas socket multiplayer shader animation',
  language: 'en',
  gpuShadersEnabled: true,
  spatialAudioEnabled: true,
};

export function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function createDailyChallenge(dateKey: string): DailyChallenge {
  const dayNum = parseInt(dateKey.replace(/-/g, ''), 10) || 1;
  const templates: Array<Omit<DailyChallenge, 'dateKey' | 'progress' | 'completed' | 'claimed'>> = [
    {
      title: 'Word Sweeper',
      description: 'Destroy 60 falling words across any arcade modes today.',
      target: 60,
      xpReward: 180,
      kind: 'words',
    },
    {
      title: 'Velocity Check',
      description: 'Reach 55 WPM or higher in a completed session.',
      target: 55,
      xpReward: 200,
      kind: 'wpm',
    },
    {
      title: 'Clean Keystrokes',
      description: 'Complete a session with 94% accuracy or higher.',
      target: 94,
      xpReward: 200,
      kind: 'accuracy',
    },
    {
      title: 'Streak Builder',
      description: 'Chain a 12x word combo in a single run.',
      target: 12,
      xpReward: 190,
      kind: 'combo',
    },
    {
      title: 'Boss Hunter',
      description: 'Defeat 2 boss challenges in Survival or Endless mode.',
      target: 2,
      xpReward: 240,
      kind: 'boss',
    },
  ];
  const pick = templates[dayNum % templates.length];
  return {
    ...pick,
    dateKey,
    progress: 0,
    completed: false,
    claimed: false,
  };
}

export function createDefaultProfile(): PlayerProfile {
  const today = todayKey();
  return {
    name: 'Pilot',
    avatarColor: '#38BDF8',
    xp: 0,
    level: 1,
    streakDays: 1,
    lastLoginDate: today,
    dailyRewardClaimedDate: '',
    totalWordsDestroyed: 0,
    totalBossesDefeated: 0,
    totalMatches: 0,
    bestWpm: 0,
    bestScoreByMode: {},
    unlockedThemes: ['cobalt'],
    unlockedEffects: ['nova'],
    achievements: {},
    history: [],
    weakStats: {
      letterErrors: {},
      letterTotal: {},
      bigramTimeMs: {},
      wordMisses: {},
    },
    dailyChallenge: createDailyChallenge(today),
  };
}

export function xpForLevel(level: number): number {
  return 250 + (level - 1) * 180;
}

export function computeLevelFromXp(xp: number): { level: number; currentXp: number; neededXp: number } {
  let remaining = Math.max(0, Math.floor(xp));
  let level = 1;
  while (remaining >= xpForLevel(level)) {
    remaining -= xpForLevel(level);
    level++;
  }
  return { level, currentXp: remaining, neededXp: xpForLevel(level) };
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota error
  }
  idbSaveSettings(settings).catch(() => undefined);
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    const today = todayKey();
    if (!raw) return createDefaultProfile();
    const parsed = { ...createDefaultProfile(), ...JSON.parse(raw) } as PlayerProfile;

    // Update login streak
    if (parsed.lastLoginDate !== today) {
      const last = new Date(parsed.lastLoginDate);
      const now = new Date(today);
      const diffDays = Math.round((now.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));
      parsed.streakDays = diffDays === 1 ? parsed.streakDays + 1 : 1;
      parsed.lastLoginDate = today;
    }

    // Rotate daily challenge if day changed
    if (!parsed.dailyChallenge || parsed.dailyChallenge.dateKey !== today) {
      parsed.dailyChallenge = createDailyChallenge(today);
    }

    return parsed;
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota error
  }
  idbSaveProfile(profile).catch(() => undefined);
  if (profile.history.length > 0) {
    idbSaveSession(profile.history[0]).catch(() => undefined);
  }
}

export function applySessionToProfile(
  profile: PlayerProfile,
  result: SessionResult,
  letterErrors: Record<string, number>,
  letterTotal: Record<string, number>,
  bigramTimeMs: Record<string, { total: number; count: number }>
): { updated: PlayerProfile; newAchievements: string[]; leveledUp: boolean } {
  const prevLevel = computeLevelFromXp(profile.xp).level;
  const next: PlayerProfile = {
    ...profile,
    xp: profile.xp + result.xpEarned,
    totalWordsDestroyed: profile.totalWordsDestroyed + result.wordsDestroyed,
    totalBossesDefeated: profile.totalBossesDefeated + result.bossesDefeated,
    totalMatches: profile.totalMatches + 1,
    bestWpm: Math.max(profile.bestWpm, result.finalWpm),
    bestScoreByMode: { ...profile.bestScoreByMode },
    achievements: { ...profile.achievements },
    history: [result, ...profile.history].slice(0, 60),
    weakStats: {
      letterErrors: { ...profile.weakStats.letterErrors },
      letterTotal: { ...profile.weakStats.letterTotal },
      bigramTimeMs: { ...profile.weakStats.bigramTimeMs },
      wordMisses: { ...profile.weakStats.wordMisses },
    },
    dailyChallenge: { ...profile.dailyChallenge },
  };

  const modeKey = `${result.mode}:${result.difficulty}`;
  next.bestScoreByMode[modeKey] = Math.max(next.bestScoreByMode[modeKey] || 0, result.score);

  // Merge weak stats
  for (const [k, v] of Object.entries(letterErrors)) {
    next.weakStats.letterErrors[k] = (next.weakStats.letterErrors[k] || 0) + v;
  }
  for (const [k, v] of Object.entries(letterTotal)) {
    next.weakStats.letterTotal[k] = (next.weakStats.letterTotal[k] || 0) + v;
  }
  for (const [k, v] of Object.entries(bigramTimeMs)) {
    const prev = next.weakStats.bigramTimeMs[k] || { total: 0, count: 0 };
    next.weakStats.bigramTimeMs[k] = { total: prev.total + v.total, count: prev.count + v.count };
  }
  for (const w of result.missedWords) {
    next.weakStats.wordMisses[w] = (next.weakStats.wordMisses[w] || 0) + 1;
  }

  // Update daily challenge progress
  const dc = next.dailyChallenge;
  if (!dc.completed) {
    if (dc.kind === 'words') dc.progress = Math.min(dc.target, dc.progress + result.wordsDestroyed);
    if (dc.kind === 'boss') dc.progress = Math.min(dc.target, dc.progress + result.bossesDefeated);
    if (dc.kind === 'wpm') dc.progress = Math.max(dc.progress, result.finalWpm);
    if (dc.kind === 'accuracy' && result.wordsDestroyed >= 5) {
      dc.progress = Math.max(dc.progress, result.accuracy);
    }
    if (dc.kind === 'combo') dc.progress = Math.max(dc.progress, result.longestCombo);
    if (dc.progress >= dc.target) dc.completed = true;
  }

  // Check achievements
  const nowIso = new Date().toISOString();
  const newAchievements: string[] = [];
  const unlock = (id: string) => {
    if (!next.achievements[id]) {
      next.achievements[id] = nowIso;
      newAchievements.push(id);
      const ach = ACHIEVEMENTS.find((a) => a.id === id);
      if (ach) next.xp += ach.xpReward;
    }
  };

  unlock('first_run');
  if (result.finalWpm >= 50) unlock('speed_50');
  if (result.finalWpm >= 80) unlock('speed_80');
  if (result.accuracy >= 95 && result.wordsDestroyed >= 5) unlock('accuracy_95');
  if (result.longestCombo >= 15) unlock('combo_15');
  if (next.totalBossesDefeated >= 1) unlock('boss_slayer');
  if (next.totalWordsDestroyed >= 100) unlock('words_100');
  if (next.totalWordsDestroyed >= 500) unlock('words_500');
  if (result.powerUpsUsed >= 3) unlock('powerup_user');
  if (result.grade === 'S' && result.mode !== 'practice') unlock('grade_s');

  const newLevel = computeLevelFromXp(next.xp).level;
  next.level = newLevel;

  // Unlock themes and effects based on level
  next.unlockedThemes = (Object.keys(THEMES) as ThemeId[]).filter(
    (id) => newLevel >= THEMES[id].unlockLevel
  );
  next.unlockedEffects = DESTRUCTION_EFFECTS.filter((e) => newLevel >= e.unlockLevel).map(
    (e) => e.id as DestructionEffect
  );

  saveProfile(next);
  return { updated: next, newAchievements, leveledUp: newLevel > prevLevel };
}
