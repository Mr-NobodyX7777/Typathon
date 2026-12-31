export type NavTab =
  | 'arena'
  | 'multiplayer'
  | 'analytics'
  | 'progress'
  | 'runtime'
  | 'settings'
  | 'flutter';

export type GameMode =
  | 'survival'
  | 'time_attack'
  | 'endless'
  | 'practice'
  | 'speed_challenge';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type GameStatus = 'IDLE' | 'PLAYING' | 'PAUSED' | 'RESULTS';

export type PowerUpType = 'slow' | 'freeze' | 'blast' | 'double';

export type DestructionEffect = 'nova' | 'dissolve' | 'shockwave' | 'shards';

export type ThemeId = 'cobalt' | 'emerald' | 'amber' | 'crimson';

export type SoundPack = 'mechanical' | 'soft' | 'arcade';

export type PracticePack = 'standard' | 'code' | 'numbers' | 'symbols' | 'custom';

export interface FallingWord {
  id: string;
  text: string;
  x: number; // percentage 8..92
  y: number; // pixels from top
  speed: number; // px/sec
  isBoss: boolean;
  isAttack?: boolean;
  attackerName?: string;
  bossHp: number;
  bossMaxHp: number;
  bonusPowerUp?: PowerUpType;
  matchedCount: number;
  spawnedAt: number;
  shakeAt?: number;
}

export interface WpmSample {
  sec: number;
  wpm: number;
  accuracy: number;
  target: number;
}

export interface PowerUpState {
  slow: number; // charges available
  freeze: number;
  blast: number;
  double: number;
  activeSlowUntil: number;
  activeFreezeUntil: number;
  activeDoubleUntil: number;
}

export interface SessionResult {
  id: string;
  mode: GameMode;
  difficulty: Difficulty;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  score: number;
  finalWpm: number;
  peakWpm: number;
  accuracy: number;
  durationSec: number;
  wordsSpawned: number;
  wordsDestroyed: number;
  wordsMissed: number;
  correctChars: number;
  incorrectChars: number;
  longestCombo: number;
  highestMultiplier: number;
  waveReached: number;
  bossesDefeated: number;
  powerUpsUsed: number;
  xpEarned: number;
  isPersonalBest: boolean;
  wpmHistory: WpmSample[];
  missedWords: string[];
  createdAt: string;
  multiplayerRank?: number;
  multiplayerTotal?: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  unlockedAt?: string;
}

export interface DailyChallenge {
  dateKey: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  xpReward: number;
  completed: boolean;
  claimed: boolean;
  kind: 'words' | 'wpm' | 'accuracy' | 'combo' | 'boss';
}

export interface WeakStats {
  letterErrors: Record<string, number>;
  letterTotal: Record<string, number>;
  bigramTimeMs: Record<string, { total: number; count: number }>;
  wordMisses: Record<string, number>;
}

export interface PlayerProfile {
  name: string;
  avatarColor: string;
  xp: number;
  level: number;
  streakDays: number;
  lastLoginDate: string;
  dailyRewardClaimedDate: string;
  totalWordsDestroyed: number;
  totalBossesDefeated: number;
  totalMatches: number;
  bestWpm: number;
  bestScoreByMode: Record<string, number>;
  unlockedThemes: ThemeId[];
  unlockedEffects: DestructionEffect[];
  achievements: Record<string, string>; // id -> iso date
  history: SessionResult[];
  weakStats: WeakStats;
  dailyChallenge: DailyChallenge;
}

export interface GameSettings {
  theme: ThemeId;
  destructionEffect: DestructionEffect;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  soundPack: SoundPack;
  speedMultiplier: number; // 0.6..1.6
  spawnMultiplier: number; // 0.6..1.6
  adaptiveDifficulty: boolean;
  fontSize: 'sm' | 'md' | 'lg';
  animationIntensity: 'low' | 'normal' | 'high';
  screenShake: boolean;
  slowMotionEvents: boolean;
  timeAttackDuration: 30 | 60 | 120;
  practicePack: PracticePack;
  customWords: string;
  language: 'en' | 'es' | 'de' | 'fr';
  gpuShadersEnabled: boolean;
  spatialAudioEnabled: boolean;
}

export interface RoomPlayer {
  id: string;
  name: string;
  avatarColor: string;
  ready: boolean;
  isHost: boolean;
  score: number;
  wpm: number;
  accuracy: number;
  lives: number;
  wordsDestroyed: number;
  combo: number;
  alive: boolean;
  finished: boolean;
  progress: number;
}

export interface MultiplayerRoom {
  code: string;
  hostId: string;
  mode: 'survival' | 'time_attack' | 'speed_challenge';
  difficulty: Difficulty;
  durationSec: number;
  status: 'waiting' | 'countdown' | 'playing' | 'finished';
  seed: number;
  startedAt: number | null;
  players: RoomPlayer[];
}

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  mode: string;
  difficulty: Difficulty;
  score: number;
  wpm: number;
  accuracy: number;
  grade: string;
  wordsDestroyed: number;
  maxCombo: number;
  verified: boolean;
  createdAt: string;
}

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  description: string;
  unlockLevel: number;
  canvasBg: string;
  panelBg: string;
  surfaceBg: string;
  border: string;
  accentHex: string;
  accentText: string;
  accentGlow: string;
  gridColor: string;
}
