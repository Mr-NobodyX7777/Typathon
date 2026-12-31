import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  Snowflake,
  Timer,
  Flame,
  Zap,
  Shield,
  Heart,
  Volume2,
  VolumeX,
  LogOut,
  Award,
  Users,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  ReferenceLine,
  Tooltip,
} from 'recharts';
import {
  Difficulty,
  FallingWord,
  GameMode,
  GameSettings,
  GameStatus,
  MultiplayerRoom,
  PowerUpState,
  PowerUpType,
  SessionResult,
  ThemeConfig,
  WpmSample,
} from '../types';
import { BOSS_PHRASES, createSeededRandom, getWordPool } from '../data/words';
import { arcadeAudio } from '../utils/audio';
import { wasmEngine } from '../utils/wasmEngine';
import { GpuBackground } from './GpuBackground';
import { useGamepad } from '../hooks/useHardware';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'dot' | 'shard' | 'ring';
}

interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

interface GameArenaProps {
  mode: GameMode;
  difficulty: Difficulty;
  settings: GameSettings;
  theme: ThemeConfig;
  playerName: string;
  bestScore: number;
  onModeChange: (mode: GameMode) => void;
  onDifficultyChange: (d: Difficulty) => void;
  onToggleSfx: () => void;
  onSessionComplete: (
    result: SessionResult,
    letterErrors: Record<string, number>,
    letterTotal: Record<string, number>,
    bigramTimeMs: Record<string, { total: number; count: number }>
  ) => void;
  multiplayerRoom?: MultiplayerRoom | null;
  myPlayerId?: string | null;
  incomingAttack?: { id: number; word: string; fromName: string } | null;
  onMultiplayerState?: (payload: {
    score: number;
    wpm: number;
    accuracy: number;
    lives: number;
    wordsDestroyed: number;
    combo: number;
    alive: boolean;
    finished: boolean;
    progress: number;
  }) => void;
  onMultiplayerAttack?: (word: string) => void;
  onLeaveMultiplayer?: () => void;
  autoStartKey?: number;
  externalResultsTrigger?: boolean;
  onBackToMenu?: () => void;
}

const MODE_LABELS: Record<GameMode, string> = {
  survival: 'Survival',
  time_attack: 'Time Attack',
  endless: 'Endless',
  practice: 'Practice',
  speed_challenge: 'Speed Challenge',
};

const DIFF_CONFIG: Record<
  Difficulty,
  { baseSpeed: number; spawnInterval: number; maxWords: number; maxCap: number; lives: number; targetWpm: number }
> = {
  easy: { baseSpeed: 40, spawnInterval: 2900, maxWords: 2, maxCap: 6, lives: 6, targetWpm: 35 },
  medium: { baseSpeed: 54, spawnInterval: 2350, maxWords: 3, maxCap: 8, lives: 5, targetWpm: 55 },
  hard: { baseSpeed: 70, spawnInterval: 1850, maxWords: 4, maxCap: 10, lives: 4, targetWpm: 75 },
};

const POWERUP_META: Record<PowerUpType, { label: string; key: string; color: string }> = {
  slow: { label: 'Slow', key: '1', color: '#38BDF8' },
  freeze: { label: 'Freeze', key: '2', color: '#67E8F9' },
  blast: { label: 'Clear', key: '3', color: '#F59E0B' },
  double: { label: '2x Score', key: '4', color: '#10B981' },
};

function computeGrade(wpm: number, accuracy: number, wordsDestroyed: number, mode: GameMode): 'S' | 'A' | 'B' | 'C' | 'D' {
  if (mode === 'practice' && wordsDestroyed < 5) return 'B';
  const index = wpm * (accuracy / 100);
  if (index >= 68 && accuracy >= 94) return 'S';
  if (index >= 50 && accuracy >= 90) return 'A';
  if (index >= 34 && accuracy >= 84) return 'B';
  if (index >= 20 && accuracy >= 74) return 'C';
  return 'D';
}

export const GameArena: React.FC<GameArenaProps> = ({
  mode,
  difficulty,
  settings,
  theme,
  bestScore,
  onModeChange,
  onDifficultyChange,
  onToggleSfx,
  onSessionComplete,
  multiplayerRoom,
  myPlayerId,
  incomingAttack,
  onMultiplayerState,
  onMultiplayerAttack,
  onLeaveMultiplayer,
  autoStartKey,
}) => {
  const isMultiplayer = Boolean(multiplayerRoom && myPlayerId);
  const effectiveMode: GameMode = isMultiplayer ? (multiplayerRoom!.mode as GameMode) : mode;
  const effectiveDiff: Difficulty = isMultiplayer ? multiplayerRoom!.difficulty : difficulty;
  const cfg = DIFF_CONFIG[effectiveDiff];

  const [status, setStatus] = useState<GameStatus>('IDLE');
  const [words, setWords] = useState<FallingWord[]>([]);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [typedErrorFlash, setTypedErrorFlash] = useState(false);
  const [screenShaking, setScreenShaking] = useState(false);
  const [slowMoActive, setSlowMoActive] = useState(false);
  const [floatingTexts, setFloatingTexts] = useState<FloatingText[]>([]);

  // Live HUD stats
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(cfg.lives);
  const [combo, setCombo] = useState(0);
  const [multiplier, setMultiplier] = useState(1);
  const [wave, setWave] = useState(1);
  const [wpm, setWpm] = useState(0);
  const [peakWpm, setPeakWpm] = useState(0);
  const [accuracy, setAccuracy] = useState(100);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timeLeftSec, setTimeLeftSec] = useState<number>(
    effectiveMode === 'time_attack'
      ? isMultiplayer
        ? multiplayerRoom!.durationSec
        : settings.timeAttackDuration
      : 0
  );
  const [destroyedCount, setDestroyedCount] = useState(0);
  const [missedCount, setMissedCount] = useState(0);
  const [adaptiveNote, setAdaptiveNote] = useState<string>('');
  const [adaptiveFactor, setAdaptiveFactor] = useState(1);
  const [wpmHistory, setWpmHistory] = useState<WpmSample[]>([]);
  const [powerUps, setPowerUps] = useState<PowerUpState>({
    slow: 1,
    freeze: 1,
    blast: 1,
    double: 1,
    activeSlowUntil: 0,
    activeFreezeUntil: 0,
    activeDoubleUntil: 0,
  });

  // Mutable refs for 60fps loop
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wordsRef = useRef<FallingWord[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const targetIdRef = useRef<string | null>(null);
  const statusRef = useRef<GameStatus>('IDLE');
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const lastSpawnRef = useRef<number>(0);
  const lastSampleSecRef = useRef<number>(0);
  const lastMpSyncRef = useRef<number>(0);
  const rngRef = useRef<() => number>(Math.random);
  const wordSeqRef = useRef<number>(0);
  const floatSeqRef = useRef<number>(0);
  const slowMoUntilRef = useRef<number>(0);

  // Metrics refs
  const scoreRef = useRef(0);
  const livesRef = useRef(cfg.lives);
  const comboRef = useRef(0);
  const longestComboRef = useRef(0);
  const maxMultRef = useRef(1);
  const waveRef = useRef(1);
  const correctCharsRef = useRef(0);
  const incorrectCharsRef = useRef(0);
  const spawnedRef = useRef(0);
  const destroyedRef = useRef(0);
  const missedRef = useRef(0);
  const bossesDefeatedRef = useRef(0);
  const powerUpsUsedRef = useRef(0);
  const elapsedMsRef = useRef(0);
  const peakWpmRef = useRef(0);
  const adaptiveRef = useRef(1);
  const missedWordsRef = useRef<string[]>([]);
  const wpmHistoryRef = useRef<WpmSample[]>([]);
  const letterErrorsRef = useRef<Record<string, number>>({});
  const letterTotalRef = useRef<Record<string, number>>({});
  const bigramTimeRef = useRef<Record<string, { total: number; count: number }>>({});
  const lastKeyRef = useRef<{ ch: string; ts: number } | null>(null);
  const powerUpsRef = useRef<PowerUpState>(powerUps);
  const recentHitsRef = useRef<boolean[]>([]);
  const lastHandledAttackRef = useRef<number>(0);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    powerUpsRef.current = powerUps;
  }, [powerUps]);

  // Trigger particle burst on canvas
  const spawnBurst = useCallback(
    (xPx: number, yPx: number, color: string, isBoss = false) => {
      const intensityScale =
        settings.animationIntensity === 'low' ? 0.5 : settings.animationIntensity === 'high' ? 1.5 : 1;
      const count = Math.round((isBoss ? 48 : 20) * intensityScale);
      const effect = settings.destructionEffect;

      if (effect === 'shockwave' || isBoss) {
        particlesRef.current.push({
          x: xPx,
          y: yPx,
          vx: 0,
          vy: 0,
          life: 0,
          maxLife: isBoss ? 0.65 : 0.45,
          size: isBoss ? 14 : 10,
          color,
          shape: 'ring',
        });
      }

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = (isBoss ? 130 : 80) + Math.random() * (isBoss ? 220 : 140);
        particlesRef.current.push({
          x: xPx,
          y: yPx,
          vx: Math.cos(angle) * speed,
          vy: effect === 'dissolve' ? -Math.abs(Math.sin(angle) * speed) * 0.7 - 30 : Math.sin(angle) * speed,
          life: 0,
          maxLife: effect === 'dissolve' ? 0.75 + Math.random() * 0.35 : 0.42 + Math.random() * 0.28,
          size: effect === 'shards' ? 4 + Math.random() * 5 : 2.5 + Math.random() * 3.5,
          color: i % 3 === 0 ? '#FFFFFF' : color,
          shape: effect === 'shards' ? 'shard' : 'dot',
        });
      }
    },
    [settings.animationIntensity, settings.destructionEffect]
  );

  const pushFloatingText = useCallback((xPct: number, yPx: number, text: string, color: string) => {
    const id = ++floatSeqRef.current;
    setFloatingTexts((prev) => [...prev.slice(-8), { id, x: xPct, y: yPx, text, color }]);
    window.setTimeout(() => {
      setFloatingTexts((prev) => prev.filter((item) => item.id !== id));
    }, 720);
  }, []);

  const triggerShake = useCallback(() => {
    if (!settings.screenShake) return;
    setScreenShaking(false);
    requestAnimationFrame(() => {
      setScreenShaking(true);
      window.setTimeout(() => setScreenShaking(false), 210);
    });
  }, [settings.screenShake]);

  const computeLiveWpm = useCallback(() => {
    return wasmEngine.calcWpm(correctCharsRef.current, elapsedMsRef.current);
  }, []);

  const computeLiveAccuracy = useCallback(() => {
    const total = correctCharsRef.current + incorrectCharsRef.current;
    if (total === 0) return 100;
    return Math.round((correctCharsRef.current / total) * 100);
  }, []);

  const spawnWord = useCallback(
    (forceBoss = false, forcedAttack?: { word: string; fromName: string }) => {
      const pool = getWordPool(
        effectiveDiff,
        settings.language,
        settings.practicePack,
        settings.customWords,
        effectiveMode
      );
      const rng = rngRef.current;
      const arenaWidth = arenaRef.current?.clientWidth || 720;

      if (!forcedAttack && !forceBoss) {
        const cap =
          effectiveMode === 'practice'
            ? 3
            : Math.min(cfg.maxCap, cfg.maxWords + (waveRef.current - 1));
        if (wordsRef.current.length >= cap) return;
      }

      let text = '';
      let isBoss = false;
      if (forcedAttack) {
        text = forcedAttack.word;
      } else if (forceBoss) {
        const bosses = BOSS_PHRASES[effectiveDiff];
        text = bosses[Math.floor(rng() * bosses.length)];
        isBoss = true;
      } else {
        const existingFirstLetters = new Set(wordsRef.current.map((w) => w.text[0]?.toLowerCase()));
        let pick = pool[Math.floor(rng() * pool.length)];
        // Prefer distinct starting letters for clean targeting
        for (let attempt = 0; attempt < 8; attempt++) {
          const candidate = pool[Math.floor(rng() * pool.length)];
          if (!existingFirstLetters.has(candidate[0]?.toLowerCase())) {
            pick = candidate;
            break;
          }
        }
        text = pick;
      }

      // Pick non-overlapping x percentage
      let xPct = 14 + rng() * 72;
      if (isBoss) {
        xPct = 50;
      } else {
        for (let attempt = 0; attempt < 10; attempt++) {
          const candidate = 12 + rng() * 76;
          const tooClose = wordsRef.current.some(
            (w) => w.y < 90 && Math.abs(((w.x - candidate) / 100) * arenaWidth) < 110
          );
          if (!tooClose) {
            xPct = candidate;
            break;
          }
        }
      }

      const waveSpeedBoost = 1 + (waveRef.current - 1) * (effectiveMode === 'speed_challenge' ? 0.14 : 0.085);
      const speedPx =
        (isBoss ? cfg.baseSpeed * 0.42 : cfg.baseSpeed * (0.86 + rng() * 0.28)) *
        waveSpeedBoost *
        settings.speedMultiplier *
        adaptiveRef.current *
        (forcedAttack ? 1.15 : 1);

      const bonusRoll = rng();
      const powerKinds: PowerUpType[] = ['slow', 'freeze', 'blast', 'double'];
      const bonusPowerUp =
        !isBoss && !forcedAttack && bonusRoll > 0.88
          ? powerKinds[Math.floor(rng() * powerKinds.length)]
          : undefined;

      const word: FallingWord = {
        id: `w_${++wordSeqRef.current}_${Date.now()}`,
        text,
        x: xPct,
        y: isBoss ? -28 : -16,
        speed: speedPx,
        isBoss,
        isAttack: Boolean(forcedAttack),
        attackerName: forcedAttack?.fromName,
        bossHp: isBoss ? text.length : 1,
        bossMaxHp: isBoss ? text.length : 1,
        bonusPowerUp,
        matchedCount: 0,
        spawnedAt: performance.now(),
      };

      wordsRef.current = [...wordsRef.current, word];
      spawnedRef.current += 1;
      setWords(wordsRef.current);

      if (isBoss) {
        arcadeAudio.bossSpawn();
        pushFloatingText(50, 48, 'BOSS INCOMING', '#F59E0B');
      }
    },
    [cfg.baseSpeed, cfg.maxCap, cfg.maxWords, effectiveDiff, effectiveMode, pushFloatingText, settings.customWords, settings.language, settings.practicePack, settings.speedMultiplier]
  );

  const finishSession = useCallback(
    (forcedFinish = false) => {
      if (statusRef.current === 'RESULTS') return;
      statusRef.current = 'RESULTS';
      setStatus('RESULTS');
      arcadeAudio.stopMusic();
      arcadeAudio.gameOver();

      const finalWpm = computeLiveWpm();
      const finalAcc = computeLiveAccuracy();
      const durationSec = Math.max(1, Math.round(elapsedMsRef.current / 1000));
      const grade = computeGrade(finalWpm, finalAcc, destroyedRef.current, effectiveMode);
      const isPersonalBest = effectiveMode !== 'practice' && scoreRef.current > bestScore;
      const xpEarned = Math.max(
        25,
        Math.round(
          destroyedRef.current * 4 +
            bossesDefeatedRef.current * 45 +
            finalWpm * 1.2 +
            (finalAcc >= 92 ? 40 : 0) +
            (grade === 'S' ? 80 : grade === 'A' ? 50 : 20)
        )
      );

      if (isMultiplayer && onMultiplayerState) {
        onMultiplayerState({
          score: scoreRef.current,
          wpm: finalWpm,
          accuracy: finalAcc,
          lives: livesRef.current,
          wordsDestroyed: destroyedRef.current,
          combo: comboRef.current,
          alive: forcedFinish ? true : livesRef.current > 0,
          finished: true,
          progress: 100,
        });
      }

      const result: SessionResult = {
        id: `run_${Date.now()}`,
        mode: effectiveMode,
        difficulty: effectiveDiff,
        grade,
        score: scoreRef.current,
        finalWpm,
        peakWpm: Math.max(peakWpmRef.current, finalWpm),
        accuracy: finalAcc,
        durationSec,
        wordsSpawned: spawnedRef.current,
        wordsDestroyed: destroyedRef.current,
        wordsMissed: missedRef.current,
        correctChars: correctCharsRef.current,
        incorrectChars: incorrectCharsRef.current,
        longestCombo: longestComboRef.current,
        highestMultiplier: maxMultRef.current,
        waveReached: waveRef.current,
        bossesDefeated: bossesDefeatedRef.current,
        powerUpsUsed: powerUpsUsedRef.current,
        xpEarned,
        isPersonalBest,
        wpmHistory: wpmHistoryRef.current,
        missedWords: missedWordsRef.current,
        createdAt: new Date().toISOString(),
      };

      onSessionComplete(result, letterErrorsRef.current, letterTotalRef.current, bigramTimeRef.current);
    },
    [bestScore, computeLiveAccuracy, computeLiveWpm, effectiveDiff, effectiveMode, isMultiplayer, onMultiplayerState, onSessionComplete]
  );

  const startGame = useCallback(() => {
    const seed = isMultiplayer && multiplayerRoom ? multiplayerRoom.seed : Math.floor(Math.random() * 1_000_000);
    rngRef.current = createSeededRandom(seed);

    wordsRef.current = [];
    particlesRef.current = [];
    targetIdRef.current = null;
    scoreRef.current = 0;
    livesRef.current = effectiveMode === 'time_attack' || effectiveMode === 'practice' ? 99 : cfg.lives;
    comboRef.current = 0;
    longestComboRef.current = 0;
    maxMultRef.current = 1;
    waveRef.current = 1;
    correctCharsRef.current = 0;
    incorrectCharsRef.current = 0;
    spawnedRef.current = 0;
    destroyedRef.current = 0;
    missedRef.current = 0;
    bossesDefeatedRef.current = 0;
    powerUpsUsedRef.current = 0;
    elapsedMsRef.current = 0;
    peakWpmRef.current = 0;
    adaptiveRef.current = 1;
    missedWordsRef.current = [];
    wpmHistoryRef.current = [];
    letterErrorsRef.current = {};
    letterTotalRef.current = {};
    bigramTimeRef.current = {};
    lastKeyRef.current = null;
    lastSampleSecRef.current = 0;
    recentHitsRef.current = [];
    slowMoUntilRef.current = 0;

    const freshPowerUps: PowerUpState = {
      slow: 1,
      freeze: 1,
      blast: 1,
      double: 1,
      activeSlowUntil: 0,
      activeFreezeUntil: 0,
      activeDoubleUntil: 0,
    };

    setWords([]);
    setTargetId(null);
    setScore(0);
    setLives(livesRef.current);
    setCombo(0);
    setMultiplier(1);
    setWave(1);
    setWpm(0);
    setPeakWpm(0);
    setAccuracy(100);
    setElapsedSec(0);
    setTimeLeftSec(
      effectiveMode === 'time_attack'
        ? isMultiplayer
          ? multiplayerRoom!.durationSec
          : settings.timeAttackDuration
        : 0
    );
    setDestroyedCount(0);
    setMissedCount(0);
    setAdaptiveNote('');
    setAdaptiveFactor(1);
    setWpmHistory([]);
    setPowerUps(freshPowerUps);
    setFloatingTexts([]);
    setStatus('PLAYING');
    statusRef.current = 'PLAYING';
    lastFrameRef.current = performance.now();
    lastSpawnRef.current = performance.now();

    arcadeAudio.sfxEnabled = settings.sfxEnabled;
    arcadeAudio.musicEnabled = settings.musicEnabled;
    arcadeAudio.soundPack = settings.soundPack;
    arcadeAudio.spatialEnabled = settings.spatialAudioEnabled;
    arcadeAudio.startMusic(1);

    // Start gently with a single word so the opening never feels crowded
    spawnWord();
  }, [cfg.lives, effectiveMode, isMultiplayer, multiplayerRoom, settings.musicEnabled, settings.sfxEnabled, settings.soundPack, settings.timeAttackDuration, spawnWord]);

  // Auto-start when triggered from top bar or multiplayer countdown
  useEffect(() => {
    if (autoStartKey && autoStartKey > 0) {
      startGame();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartKey]);

  // Handle incoming multiplayer attack word
  useEffect(() => {
    if (!incomingAttack || statusRef.current !== 'PLAYING') return;
    if (incomingAttack.id === lastHandledAttackRef.current) return;
    lastHandledAttackRef.current = incomingAttack.id;
    spawnWord(false, { word: incomingAttack.word, fromName: incomingAttack.fromName });
    pushFloatingText(50, 82, `Attack from ${incomingAttack.fromName}`, '#F43F5E');
  }, [incomingAttack, pushFloatingText, spawnWord]);

  const activatePowerUp = useCallback(
    (kind: PowerUpType) => {
      if (statusRef.current !== 'PLAYING') return;
      const cur = powerUpsRef.current;
      if (cur[kind] <= 0) return;

      const now = performance.now();
      const next: PowerUpState = { ...cur, [kind]: cur[kind] - 1 };
      powerUpsUsedRef.current += 1;
      arcadeAudio.powerUp();

      if (kind === 'slow') {
        next.activeSlowUntil = now + 7000;
        pushFloatingText(50, 120, 'SLOW FIELD · 7s', '#38BDF8');
      } else if (kind === 'freeze') {
        next.activeFreezeUntil = now + 4500;
        pushFloatingText(50, 120, 'TIME FREEZE · 4.5s', '#67E8F9');
      } else if (kind === 'double') {
        next.activeDoubleUntil = now + 10000;
        pushFloatingText(50, 120, '2x SCORE · 10s', '#10B981');
      } else if (kind === 'blast') {
        const arenaW = arenaRef.current?.clientWidth || 720;
        const kept: FallingWord[] = [];
        let cleared = 0;
        for (const w of wordsRef.current) {
          if (w.isBoss) {
            kept.push(w);
          } else {
            cleared++;
            spawnBurst((w.x / 100) * arenaW, w.y + 18, '#F59E0B', false);
          }
        }
        wordsRef.current = kept;
        if (targetIdRef.current && !kept.some((w) => w.id === targetIdRef.current)) {
          targetIdRef.current = null;
          setTargetId(null);
        }
        setWords(kept);
        destroyedRef.current += cleared;
        setDestroyedCount(destroyedRef.current);
        scoreRef.current += cleared * 25;
        setScore(scoreRef.current);
        triggerShake();
        pushFloatingText(50, 140, `CLEARED ${cleared} WORDS`, '#F59E0B');
      }

      powerUpsRef.current = next;
      setPowerUps(next);
    },
    [pushFloatingText, spawnBurst, triggerShake]
  );

  // Sync audio preferences live
  useEffect(() => {
    arcadeAudio.sfxEnabled = settings.sfxEnabled;
    arcadeAudio.musicEnabled = settings.musicEnabled;
    arcadeAudio.soundPack = settings.soundPack;
    arcadeAudio.spatialEnabled = settings.spatialAudioEnabled;
    if (status === 'PLAYING' && settings.musicEnabled) {
      arcadeAudio.startMusic(1 + (wave - 1) * 0.1);
    } else {
      arcadeAudio.stopMusic();
    }
    return () => arcadeAudio.stopMusic();
  }, [settings.musicEnabled, settings.sfxEnabled, settings.soundPack, settings.spatialAudioEnabled, status, wave]);

  // Gamepad hardware controls: A/B/X/Y trigger power-ups, Start pauses/resumes
  useGamepad((btnIdx) => {
    if (statusRef.current !== 'PLAYING' && statusRef.current !== 'PAUSED') return;
    if (btnIdx === 0) activatePowerUp('slow');
    else if (btnIdx === 1) activatePowerUp('freeze');
    else if (btnIdx === 2) activatePowerUp('blast');
    else if (btnIdx === 3) activatePowerUp('double');
    else if (btnIdx === 9) {
      if (statusRef.current === 'PLAYING') {
        setStatus('PAUSED');
        statusRef.current = 'PAUSED';
        arcadeAudio.stopMusic();
      } else {
        setStatus('PLAYING');
        statusRef.current = 'PLAYING';
        lastFrameRef.current = performance.now();
      }
    }
  });

  // Main 60fps animation loop (words + canvas particles)
  useEffect(() => {
    if (status !== 'PLAYING') {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const tick = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const slowMoFactor = now < slowMoUntilRef.current ? 0.35 : 1;
      const dt = rawDt * slowMoFactor;
      if (now >= slowMoUntilRef.current && slowMoActive) {
        setSlowMoActive(false);
      }

      const arenaH = arenaRef.current?.clientHeight || 460;
      const arenaW = arenaRef.current?.clientWidth || 720;
      const failLineY = arenaH - 36;

      elapsedMsRef.current += rawDt * 1000;
      const secNow = Math.floor(elapsedMsRef.current / 1000);

      // Update countdown in Time Attack
      if (effectiveMode === 'time_attack') {
        const limit = isMultiplayer ? multiplayerRoom!.durationSec : settings.timeAttackDuration;
        const left = Math.max(0, Math.ceil(limit - elapsedMsRef.current / 1000));
        setTimeLeftSec(left);
        if (elapsedMsRef.current >= limit * 1000) {
          finishSession(true);
          return;
        }
      }

      // Sample WPM every second for live graph
      if (secNow > lastSampleSecRef.current) {
        lastSampleSecRef.current = secNow;
        setElapsedSec(secNow);
        const liveWpm = computeLiveWpm();
        const liveAcc = computeLiveAccuracy();
        setWpm(liveWpm);
        setAccuracy(liveAcc);
        if (liveWpm > peakWpmRef.current) {
          peakWpmRef.current = liveWpm;
          setPeakWpm(liveWpm);
        }
        wpmHistoryRef.current = [
          ...wpmHistoryRef.current.slice(-59),
          { sec: secNow, wpm: liveWpm, accuracy: liveAcc, target: cfg.targetWpm },
        ];
        setWpmHistory(wpmHistoryRef.current);

        // Adaptive difficulty check every 8 seconds
        if (settings.adaptiveDifficulty && secNow > 0 && secNow % 8 === 0 && effectiveMode !== 'practice') {
          const hitRate =
            recentHitsRef.current.length > 0
              ? recentHitsRef.current.filter(Boolean).length / recentHitsRef.current.length
              : 1;
          let delta = 0;
          if (liveWpm >= cfg.targetWpm * 1.1 && hitRate >= 0.92) delta = 0.08;
          else if (liveAcc < 82 || hitRate < 0.7) delta = -0.07;

          if (delta !== 0) {
            const clamped = Math.max(0.75, Math.min(1.45, Number((adaptiveRef.current + delta).toFixed(2))));
            if (clamped !== adaptiveRef.current) {
              adaptiveRef.current = clamped;
              setAdaptiveFactor(clamped);
              const pct = Math.round((clamped - 1) * 100);
              setAdaptiveNote(pct >= 0 ? `Adaptive +${pct}%` : `Adaptive ${pct}%`);
            }
          }
        }
      }

      // Periodic multiplayer telemetry sync
      if (isMultiplayer && onMultiplayerState && now - lastMpSyncRef.current > 280) {
        lastMpSyncRef.current = now;
        const limit = isMultiplayer ? multiplayerRoom!.durationSec : settings.timeAttackDuration;
        const progress =
          effectiveMode === 'time_attack'
            ? Math.min(100, (elapsedMsRef.current / (limit * 1000)) * 100)
            : Math.min(100, destroyedRef.current * 4);
        onMultiplayerState({
          score: scoreRef.current,
          wpm: computeLiveWpm(),
          accuracy: computeLiveAccuracy(),
          lives: livesRef.current,
          wordsDestroyed: destroyedRef.current,
          combo: comboRef.current,
          alive: livesRef.current > 0,
          finished: false,
          progress,
        });
      }

      // Movement modifiers
      const frozen = now < powerUpsRef.current.activeFreezeUntil;
      const slowed = now < powerUpsRef.current.activeSlowUntil;
      const speedMod = frozen ? 0 : slowed ? 0.45 : 1;

      // Spawn words on schedule (ramp faster as waves rise; avoid empty-screen dead air)
      const waveFactor = Math.max(0.48, 1 - (waveRef.current - 1) * 0.08);
      const effectiveSpawnMs =
        (cfg.spawnInterval * waveFactor) / (settings.spawnMultiplier * adaptiveRef.current);
      const screenEmpty = wordsRef.current.length === 0;
      if (!frozen && (screenEmpty || now - lastSpawnRef.current >= effectiveSpawnMs)) {
        lastSpawnRef.current = now;
        const hasBoss = wordsRef.current.some((w) => w.isBoss);
        const shouldSpawnBoss =
          !hasBoss &&
          (effectiveMode === 'survival' || effectiveMode === 'endless') &&
          destroyedRef.current > 0 &&
          destroyedRef.current % 12 === 0;
        spawnWord(shouldSpawnBoss);
      }

      // Advance words & detect missed words
      let missedAny = false;
      const survivors: FallingWord[] = [];
      for (const w of wordsRef.current) {
        const nextY = w.y + w.speed * speedMod * dt;
        if (nextY >= failLineY) {
          missedAny = true;
          missedRef.current += 1;
          missedWordsRef.current.push(w.text);
          recentHitsRef.current = [...recentHitsRef.current.slice(-11), false];
          if (targetIdRef.current === w.id) {
            targetIdRef.current = null;
            setTargetId(null);
          }
          spawnBurst((w.x / 100) * arenaW, failLineY, '#F43F5E', w.isBoss);
          pushFloatingText(w.x, failLineY - 20, w.isBoss ? 'BOSS MISSED' : 'MISSED', '#F43F5E');
          arcadeAudio.miss(w.x);

          if (effectiveMode !== 'practice' && effectiveMode !== 'time_attack') {
            comboRef.current = 0;
            setCombo(0);
            setMultiplier(1);
            livesRef.current = Math.max(0, livesRef.current - (w.isBoss ? 2 : 1));
            setLives(livesRef.current);
          }
        } else {
          survivors.push({ ...w, y: nextY });
        }
      }

      wordsRef.current = survivors;
      setWords(survivors);

      if (missedAny) {
        setMissedCount(missedRef.current);
        triggerShake();
        if (effectiveMode !== 'practice' && effectiveMode !== 'time_attack' && livesRef.current <= 0) {
          finishSession(false);
          return;
        }
      }

      // Render canvas particles
      const canvas = canvasRef.current;
      if (canvas) {
        if (canvas.width !== arenaW || canvas.height !== arenaH) {
          canvas.width = arenaW;
          canvas.height = arenaH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, arenaW, arenaH);
          const aliveParticles: Particle[] = [];
          for (const p of particlesRef.current) {
            p.life += rawDt;
            if (p.life >= p.maxLife) continue;
            const t = p.life / p.maxLife;
            const alpha = Math.max(0, 1 - t);
            p.x += p.vx * rawDt;
            p.y += p.vy * rawDt;
            p.vy += 120 * rawDt;

            ctx.save();
            ctx.globalAlpha = alpha;
            if (p.shape === 'ring') {
              ctx.strokeStyle = p.color;
              ctx.lineWidth = 3 * alpha;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size + t * 90, 0, Math.PI * 2);
              ctx.stroke();
            } else if (p.shape === 'shard') {
              ctx.fillStyle = p.color;
              ctx.translate(p.x, p.y);
              ctx.rotate(t * 6);
              ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
            } else {
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size * (1 - t * 0.4), 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
            aliveParticles.push(p);
          }
          particlesRef.current = aliveParticles;
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    lastFrameRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [
    cfg.spawnInterval,
    cfg.targetWpm,
    computeLiveAccuracy,
    computeLiveWpm,
    effectiveMode,
    finishSession,
    isMultiplayer,
    multiplayerRoom,
    onMultiplayerState,
    pushFloatingText,
    settings.adaptiveDifficulty,
    settings.spawnMultiplier,
    settings.timeAttackDuration,
    slowMoActive,
    spawnBurst,
    spawnWord,
    status,
    triggerShake,
  ]);

  // Global keyboard handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (targetEl && (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA' || targetEl.tagName === 'SELECT')) {
        return;
      }

      if (e.key === 'Escape') {
        if (statusRef.current === 'PLAYING') {
          if (targetIdRef.current) {
            wordsRef.current = wordsRef.current.map((w) =>
              w.id === targetIdRef.current ? { ...w, matchedCount: 0 } : w
            );
            targetIdRef.current = null;
            setTargetId(null);
            setWords(wordsRef.current);
          } else {
            setStatus('PAUSED');
            statusRef.current = 'PAUSED';
            arcadeAudio.stopMusic();
          }
        } else if (statusRef.current === 'PAUSED') {
          setStatus('PLAYING');
          statusRef.current = 'PLAYING';
          lastFrameRef.current = performance.now();
          if (settings.musicEnabled) arcadeAudio.startMusic(1 + (waveRef.current - 1) * 0.1);
        }
        return;
      }

      if (statusRef.current !== 'PLAYING') return;

      // Power-up hotkeys
      if (e.key === '1') {
        e.preventDefault();
        activatePowerUp('slow');
        return;
      }
      if (e.key === '2') {
        e.preventDefault();
        activatePowerUp('freeze');
        return;
      }
      if (e.key === '3') {
        e.preventDefault();
        activatePowerUp('blast');
        return;
      }
      if (e.key === '4') {
        e.preventDefault();
        activatePowerUp('double');
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        if (targetIdRef.current) {
          wordsRef.current = wordsRef.current.map((w) =>
            w.id === targetIdRef.current ? { ...w, matchedCount: 0 } : w
          );
          targetIdRef.current = null;
          setTargetId(null);
          setWords(wordsRef.current);
        }
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        if (!targetIdRef.current) return;
        wordsRef.current = wordsRef.current.map((w) => {
          if (w.id !== targetIdRef.current) return w;
          const nextCount = Math.max(0, w.matchedCount - 1);
          return { ...w, matchedCount: nextCount };
        });
        const still = wordsRef.current.find((w) => w.id === targetIdRef.current);
        if (still && still.matchedCount === 0) {
          targetIdRef.current = null;
          setTargetId(null);
        }
        setWords(wordsRef.current);
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      if (e.key === ' ') e.preventDefault();

      const ch = e.key;
      const now = performance.now();
      const arenaW = arenaRef.current?.clientWidth || 720;

      // Record bigram timing
      if (lastKeyRef.current) {
        const dtMs = now - lastKeyRef.current.ts;
        if (dtMs > 20 && dtMs < 1800) {
          const bg = `${lastKeyRef.current.ch.toLowerCase()}${ch.toLowerCase()}`;
          if (/^[a-z]{2}$/.test(bg)) {
            const prev = bigramTimeRef.current[bg] || { total: 0, count: 0 };
            bigramTimeRef.current[bg] = { total: prev.total + dtMs, count: prev.count + 1 };
          }
        }
      }
      lastKeyRef.current = { ch, ts: now };

      let active = targetIdRef.current
        ? wordsRef.current.find((w) => w.id === targetIdRef.current)
        : undefined;

      // Acquire lock on lowest matching word
      if (!active) {
        const candidates = wordsRef.current
          .filter((w) => w.text[0]?.toLowerCase() === ch.toLowerCase())
          .sort((a, b) => b.y - a.y);
        if (candidates.length > 0) {
          active = candidates[0];
          targetIdRef.current = active.id;
          setTargetId(active.id);
        }
      }

      if (!active) {
        incorrectCharsRef.current += 1;
        const lower = ch.toLowerCase();
        letterErrorsRef.current[lower] = (letterErrorsRef.current[lower] || 0) + 1;
        arcadeAudio.error();
        setTypedErrorFlash(true);
        window.setTimeout(() => setTypedErrorFlash(false), 140);
        if (effectiveMode !== 'practice' && comboRef.current > 0) {
          comboRef.current = 0;
          setCombo(0);
          setMultiplier(1);
        }
        return;
      }

      const expected = active.text[active.matchedCount];
      const expectedLower = expected?.toLowerCase();
      letterTotalRef.current[expectedLower] = (letterTotalRef.current[expectedLower] || 0) + 1;

      if (expectedLower === ch.toLowerCase()) {
        correctCharsRef.current += 1;
        arcadeAudio.keyHit(active.x);
        const nextMatched = active.matchedCount + 1;

        if (nextMatched >= active.text.length) {
          // Word destroyed!
          const remaining = wordsRef.current.filter((w) => w.id !== active!.id);
          wordsRef.current = remaining;
          targetIdRef.current = null;
          setTargetId(null);
          setWords(remaining);

          destroyedRef.current += 1;
          setDestroyedCount(destroyedRef.current);
          comboRef.current += 1;
          longestComboRef.current = Math.max(longestComboRef.current, comboRef.current);
          setCombo(comboRef.current);
          recentHitsRef.current = [...recentHitsRef.current.slice(-11), true];

          const newMult = wasmEngine.calcMultiplier(comboRef.current);
          maxMultRef.current = Math.max(maxMultRef.current, newMult);
          setMultiplier(newMult);

          const isDouble = now < powerUpsRef.current.activeDoubleUntil;
          const earned = wasmEngine.calcScore(active.text.length, newMult, isDouble, active.isBoss);
          scoreRef.current += earned;
          setScore(scoreRef.current);

          const newWave = Math.floor(destroyedRef.current / 10) + 1;
          if (newWave > waveRef.current) {
            waveRef.current = newWave;
            setWave(newWave);
            pushFloatingText(50, 110, `WAVE ${newWave}`, theme.accentHex);
          }

          if (active.isBoss) {
            bossesDefeatedRef.current += 1;
            arcadeAudio.bossDefeat(active.x);
            triggerShake();
            if (settings.slowMotionEvents) {
              slowMoUntilRef.current = now + 1100;
              setSlowMoActive(true);
            }
            const rewardKinds: PowerUpType[] = ['slow', 'freeze', 'blast', 'double'];
            const gift = rewardKinds[Math.floor(Math.random() * rewardKinds.length)];
            const nextPu = { ...powerUpsRef.current, [gift]: Math.min(5, powerUpsRef.current[gift] + 1) };
            powerUpsRef.current = nextPu;
            setPowerUps(nextPu);
            pushFloatingText(active.x, active.y, `BOSS +${earned} · +1 ${POWERUP_META[gift].label}`, '#F59E0B');
            spawnBurst((active.x / 100) * arenaW, active.y + 20, '#F59E0B', true);
          } else {
            arcadeAudio.wordDestroy(active.text.length >= 8, active.x);
            if (comboRef.current % 5 === 0) arcadeAudio.combo(comboRef.current);
            if (active.text.length >= 8) triggerShake();
            spawnBurst(
              (active.x / 100) * arenaW,
              active.y + 18,
              active.isAttack ? '#F43F5E' : theme.accentHex,
              false
            );
            pushFloatingText(active.x, active.y, `+${earned}`, '#10B981');

            if (active.bonusPowerUp) {
              const gift = active.bonusPowerUp;
              const nextPu = { ...powerUpsRef.current, [gift]: Math.min(5, powerUpsRef.current[gift] + 1) };
              powerUpsRef.current = nextPu;
              setPowerUps(nextPu);
              pushFloatingText(active.x, active.y - 24, `+1 ${POWERUP_META[gift].label}`, POWERUP_META[gift].color);
            }

            // Send attack word to rivals in multiplayer on every 8 combo!
            if (isMultiplayer && onMultiplayerAttack && comboRef.current > 0 && comboRef.current % 8 === 0) {
              const pool = getWordPool('medium', 'en', 'standard', '', 'survival');
              onMultiplayerAttack(pool[Math.floor(Math.random() * pool.length)]);
              pushFloatingText(50, 70, 'SENT ATTACK WAVE', '#38BDF8');
            }
          }
        } else {
          wordsRef.current = wordsRef.current.map((w) =>
            w.id === active!.id
              ? { ...w, matchedCount: nextMatched, bossHp: w.isBoss ? w.text.length - nextMatched : 1 }
              : w
          );
          setWords(wordsRef.current);
        }
      } else {
        incorrectCharsRef.current += 1;
        letterErrorsRef.current[expectedLower] = (letterErrorsRef.current[expectedLower] || 0) + 1;
        arcadeAudio.error(active.x);
        setTypedErrorFlash(true);
        window.setTimeout(() => setTypedErrorFlash(false), 140);
        wordsRef.current = wordsRef.current.map((w) =>
          w.id === active!.id ? { ...w, shakeAt: Date.now() } : w
        );
        setWords(wordsRef.current);
        if (effectiveMode !== 'practice' && comboRef.current > 0) {
          comboRef.current = 0;
          setCombo(0);
          setMultiplier(1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activatePowerUp, effectiveMode, isMultiplayer, onMultiplayerAttack, pushFloatingText, settings.musicEnabled, settings.slowMotionEvents, spawnBurst, theme.accentHex, triggerShake]);

  const activeWord = words.find((w) => w.id === targetId) || null;
  const wordSizeClass =
    settings.fontSize === 'lg' ? 'text-xl' : settings.fontSize === 'sm' ? 'text-sm' : 'text-base';

  const nowTs = performance.now();
  const slowActive = nowTs < powerUps.activeSlowUntil;
  const freezeActive = nowTs < powerUps.activeFreezeUntil;
  const doubleActive = nowTs < powerUps.activeDoubleUntil;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
      {/* Main Arena Column */}
      <div className="xl:col-span-8 flex flex-col gap-3 min-w-0">
        {/* Compact Mode & Action Toolbar */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          {!isMultiplayer ? (
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-black/30">
              {(['survival', 'time_attack', 'endless', 'practice', 'speed_challenge'] as GameMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    if (status === 'PLAYING') return;
                    onModeChange(m);
                  }}
                  disabled={status === 'PLAYING'}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                    mode === m
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {MODE_LABELS[m]}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm text-sky-200 font-semibold">
              <Users className="w-4 h-4 text-sky-400" />
              <span>Room {multiplayerRoom?.code}</span>
              <span className="text-slate-500 font-normal">·</span>
              <span className="text-xs text-slate-300 font-normal">
                {MODE_LABELS[effectiveMode]} · {effectiveDiff.charAt(0).toUpperCase() + effectiveDiff.slice(1)}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            {!isMultiplayer && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-black/30">
                {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => status !== 'PLAYING' && onDifficultyChange(d)}
                    disabled={status === 'PLAYING'}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${
                      difficulty === d
                        ? 'bg-slate-700/80 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={onToggleSfx}
              aria-label={settings.sfxEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className="p-2 rounded-lg border text-slate-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              {settings.sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {status === 'PLAYING' && (
              <button
                onClick={() => {
                  setStatus('PAUSED');
                  statusRef.current = 'PAUSED';
                  arcadeAudio.stopMusic();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold text-slate-200 hover:bg-white/5 transition-colors whitespace-nowrap cursor-pointer"
                style={{ borderColor: theme.border }}
              >
                <Pause className="w-3.5 h-3.5" />
                Pause
              </button>
            )}

            {isMultiplayer && onLeaveMultiplayer && (
              <button
                onClick={onLeaveMultiplayer}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/30 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Leave
              </button>
            )}
          </div>
        </div>

        {/* Live Falling-Word Viewport */}
        <div
          ref={arenaRef}
          className={`relative h-[500px] sm:h-[540px] rounded-2xl border overflow-hidden select-none arena-grid-bg ${
            screenShaking ? 'animate-screen-shake' : ''
          }`}
          style={{
            backgroundColor: theme.canvasBg,
            borderColor: typedErrorFlash ? 'rgba(244, 63, 94, 0.7)' : theme.border,
            boxShadow: slowMoActive
              ? 'inset 0 0 80px rgba(245, 158, 11, 0.2)'
              : freezeActive
              ? 'inset 0 0 80px rgba(103, 232, 249, 0.2)'
              : `inset 0 0 90px ${theme.accentGlow.replace('0.28', '0.09')}`,
          }}
        >
          {/* Direct GPU WebGL2/WebGL Shader Layer */}
          {settings.gpuShadersEnabled && (
            <GpuBackground
              accentHex={theme.accentHex}
              intensity={settings.animationIntensity}
              active={status === 'PLAYING'}
            />
          )}

          {/* Particle FX Canvas */}
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 w-full h-full z-20"
          />

          {/* Top subtle HUD strip inside arena */}
          <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 py-2.5 bg-gradient-to-b from-black/65 to-transparent text-xs">
            <div className="flex items-center gap-4 tabular-nums">
              <span className="text-slate-300 font-medium">
                Wave <span className="text-white font-semibold">{wave}</span>
              </span>
              {effectiveMode === 'time_attack' ? (
                <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                  <Timer className="w-3.5 h-3.5" />
                  {timeLeftSec}s
                </span>
              ) : effectiveMode === 'practice' ? (
                <span className="text-emerald-300 font-medium">Zen Practice</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-rose-300 font-semibold">
                  <Heart className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
                  {lives} {lives === 1 ? 'life' : 'lives'}
                </span>
              )}
              {adaptiveNote && settings.adaptiveDifficulty && (
                <span className="text-sky-300 font-medium">{adaptiveNote}</span>
              )}
            </div>

            <div className="flex items-center gap-3 tabular-nums">
              {slowActive && <span className="text-sky-300 font-semibold">Slow Active</span>}
              {freezeActive && <span className="text-cyan-200 font-semibold">Frozen</span>}
              {doubleActive && <span className="text-emerald-300 font-semibold">2x Score</span>}
              {combo >= 2 && (
                <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                  <Flame className="w-3.5 h-3.5" />
                  {combo}x combo · {multiplier}x
                </span>
              )}
            </div>
          </div>

          {/* Falling Words Layer */}
          <div className="relative z-10 w-full h-full">
            {words.map((w) => {
              const isActive = w.id === targetId;
              const matched = w.text.slice(0, w.matchedCount);
              const rest = w.text.slice(w.matchedCount);

              return (
                <div
                  key={w.id}
                  style={{
                    left: `${w.x}%`,
                    top: 0,
                    transform: `translate3d(-50%, ${w.y}px, 0)`,
                  }}
                  className="absolute will-change-transform"
                >
                  {w.isBoss && (
                    <div className="mb-1.5 w-full min-w-[180px]">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-amber-300 mb-1">
                        <span>Boss Challenge</span>
                        <span className="tabular-nums">
                          {w.bossHp}/{w.bossMaxHp} HP
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-black/70 overflow-hidden border border-amber-400/40">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all duration-100"
                          style={{ width: `${Math.max(0, (w.bossHp / w.bossMaxHp) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                  <div
                    className={`font-mono font-semibold px-3 py-1.5 rounded-lg border tracking-wide whitespace-nowrap transition-colors duration-75 ${wordSizeClass}`}
                    style={{
                      backgroundColor: isActive
                        ? 'rgba(14, 165, 233, 0.22)'
                        : w.isBoss
                        ? 'rgba(120, 53, 15, 0.55)'
                        : w.isAttack
                        ? 'rgba(136, 19, 55, 0.45)'
                        : 'rgba(12, 20, 36, 0.88)',
                      borderColor: isActive
                        ? '#38BDF8'
                        : w.isBoss
                        ? '#F59E0B'
                        : w.isAttack
                        ? '#F43F5E'
                        : w.bonusPowerUp
                        ? POWERUP_META[w.bonusPowerUp].color
                        : 'rgba(148, 163, 184, 0.25)',
                      boxShadow: isActive
                        ? '0 0 18px rgba(56, 189, 248, 0.45)'
                        : w.isBoss
                        ? '0 0 24px rgba(245, 158, 11, 0.35)'
                        : 'none',
                    }}
                  >
                    <span className="text-emerald-300">{matched}</span>
                    <span className={w.isBoss ? 'text-amber-100' : isActive ? 'text-white' : 'text-slate-100'}>
                      {rest}
                    </span>
                    {w.bonusPowerUp && !w.isBoss && (
                      <span
                        className="ml-2 text-[10px] font-sans font-semibold uppercase tracking-normal"
                        style={{ color: POWERUP_META[w.bonusPowerUp].color }}
                      >
                        +{POWERUP_META[w.bonusPowerUp].label}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Floating Score Popups */}
            {floatingTexts.map((f) => (
              <div
                key={f.id}
                style={{ left: `${f.x}%`, top: `${f.y}px`, color: f.color }}
                className="pointer-events-none absolute z-30 font-display font-bold text-sm animate-pop-score whitespace-nowrap"
              >
                {f.text}
              </div>
            ))}
          </div>

          {/* Bottom Danger Threshold Line + Active Typing Indicator */}
          <div className="absolute bottom-0 inset-x-0 z-20 border-t border-rose-500/35 bg-[#040811]/90 px-4 py-2.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs text-slate-400 shrink-0">Active word:</span>
              <span className="font-mono text-sm font-semibold truncate">
                {activeWord ? (
                  <>
                    <span className="text-emerald-300">{activeWord.text.slice(0, activeWord.matchedCount)}</span>
                    <span className="text-white">{activeWord.text.slice(activeWord.matchedCount)}</span>
                  </>
                ) : (
                  <span className="text-slate-500 font-sans font-normal">
                    {status === 'PLAYING' ? 'Start typing any falling word…' : 'Press Start Game to begin'}
                  </span>
                )}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-400 shrink-0">
              <span>Tab clear target</span>
              <span aria-hidden="true">·</span>
              <span>Esc pause</span>
              <span aria-hidden="true">·</span>
              <span>1–4 power-ups</span>
            </div>
          </div>

          {/* IDLE Start Overlay */}
          {status === 'IDLE' && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060B14]/82 backdrop-blur-sm p-6">
              <div className="max-w-md w-full text-center space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-sky-300 tracking-wide">
                    {MODE_LABELS[effectiveMode]} · {effectiveDiff.charAt(0).toUpperCase() + effectiveDiff.slice(1)} Difficulty
                  </p>
                  <h2 className="text-3xl font-bold tracking-tight text-white">
                    {isMultiplayer ? `Ready in Room ${multiplayerRoom?.code}` : 'Type before words hit the floor'}
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Match any falling word directly from your keyboard to trigger burst effects, build combo multipliers, defeat boss phrases, and climb the live graph.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={startGame}
                    className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors shadow-lg shadow-emerald-500/20 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    Start Game
                  </button>
                  {effectiveMode === 'practice' && (
                    <span className="text-xs text-slate-400">No lives lost · Unlimited practice</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PAUSED Overlay */}
          {status === 'PAUSED' && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060B14]/85 backdrop-blur-sm p-6">
              <div className="text-center space-y-5">
                <h2 className="text-2xl font-bold text-white">Match Paused</h2>
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => {
                      setStatus('PLAYING');
                      statusRef.current = 'PLAYING';
                      lastFrameRef.current = performance.now();
                      if (settings.musicEnabled) arcadeAudio.startMusic(1 + (waveRef.current - 1) * 0.1);
                    }}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    Resume
                  </button>
                  <button
                    onClick={startGame}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-600 text-slate-200 hover:bg-white/5 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Restart
                  </button>
                  <button
                    onClick={() => finishSession(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    End Run
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Power-Ups Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {([
            { id: 'slow' as PowerUpType, icon: Shield, desc: 'Slow fall 7s' },
            { id: 'freeze' as PowerUpType, icon: Snowflake, desc: 'Freeze 4.5s' },
            { id: 'blast' as PowerUpType, icon: Zap, desc: 'Clear normal' },
            { id: 'double' as PowerUpType, icon: Award, desc: '2x pts 10s' },
          ]).map(({ id, icon: Icon, desc }) => {
            const count = powerUps[id];
            const meta = POWERUP_META[id];
            const isRunning =
              (id === 'slow' && slowActive) ||
              (id === 'freeze' && freezeActive) ||
              (id === 'double' && doubleActive);
            return (
              <button
                key={id}
                onClick={() => activatePowerUp(id)}
                disabled={status !== 'PLAYING' || count <= 0}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed hover:bg-white/5"
                style={{
                  backgroundColor: isRunning ? `${meta.color}1F` : theme.panelBg,
                  borderColor: isRunning ? meta.color : theme.border,
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" style={{ color: meta.color }} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {meta.label} <span className="text-slate-500 font-mono">[{meta.key}]</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{desc}</div>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums text-white">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Live Telemetry & Graph Column */}
      <div className="xl:col-span-4 flex flex-col gap-4 min-w-0">
        {/* Live Rivals Panel during Multiplayer */}
        {isMultiplayer && multiplayerRoom && (
          <div
            className="p-4 rounded-xl border space-y-3"
            style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Live Standings</h3>
              <span className="text-xs text-slate-400 tabular-nums">
                {multiplayerRoom.players.length} players
              </span>
            </div>
            <div className="space-y-2">
              {[...multiplayerRoom.players]
                .sort((a, b) => b.score - a.score)
                .map((p, idx) => (
                  <div key={p.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-100 truncate">
                        {idx + 1}. {p.name}
                        {p.id === myPlayerId && <span className="text-sky-300 ml-1">(you)</span>}
                      </span>
                      <span className="font-mono tabular-nums text-slate-300">
                        {p.score.toLocaleString()} · {p.wpm} WPM
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/40 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${Math.min(100, Math.max(4, p.progress))}%`,
                          backgroundColor: p.alive ? p.avatarColor : '#F43F5E',
                        }}
                      />
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Primary Live Score & Metrics */}
        <div
          className="p-5 rounded-xl border space-y-4"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-xs text-slate-400">Score</p>
              <p className="text-3xl font-bold font-mono tabular-nums text-white tracking-tight">
                {score.toLocaleString()}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Best ({effectiveDiff})</p>
              <p className="text-sm font-mono tabular-nums text-sky-300 font-semibold">
                {Math.max(bestScore, score).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-3 border-t" style={{ borderColor: theme.border }}>
            <div>
              <p className="text-xs text-slate-400">Live Speed</p>
              <p className="text-xl font-bold font-mono tabular-nums text-white">
                {wpm} <span className="text-xs font-normal text-slate-400">WPM</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Accuracy</p>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-300">{accuracy}%</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Destroyed / Missed</p>
              <p className="text-lg font-semibold font-mono tabular-nums text-white">
                {destroyedCount} <span className="text-slate-500">/</span>{' '}
                <span className={missedCount > 0 ? 'text-rose-300' : 'text-slate-300'}>{missedCount}</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Peak WPM</p>
              <p className="text-lg font-semibold font-mono tabular-nums text-sky-300">{peakWpm}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Combo / Multiplier</p>
              <p className="text-lg font-semibold font-mono tabular-nums text-amber-300">
                {combo} <span className="text-slate-500">·</span> {multiplier}x
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Elapsed Time</p>
              <p className="text-lg font-semibold font-mono tabular-nums text-white">
                {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')}
              </p>
            </div>
          </div>

          {settings.adaptiveDifficulty && (
            <div className="pt-3 border-t flex items-center justify-between text-xs" style={{ borderColor: theme.border }}>
              <span className="text-slate-400">Adaptive Scaling</span>
              <span className="font-mono tabular-nums text-sky-300 font-semibold">
                {Math.round(adaptiveFactor * 100)}% speed
              </span>
            </div>
          )}
        </div>

        {/* Live WPM Performance Graph */}
        <div
          className="p-5 rounded-xl border flex-1 flex flex-col min-h-[240px]"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Live WPM Curve</h3>
              <p className="text-xs text-slate-400">Target line: {cfg.targetWpm} WPM</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-sky-300">
              {wpmHistory.length > 0 ? `${wpmHistory[wpmHistory.length - 1].wpm} WPM` : 'Ready'}
            </span>
          </div>

          <div className="flex-1 min-h-[165px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={
                  wpmHistory.length > 0
                    ? wpmHistory
                    : [
                        { sec: 0, wpm: 0, accuracy: 100, target: cfg.targetWpm },
                        { sec: 5, wpm: 0, accuracy: 100, target: cfg.targetWpm },
                      ]
                }
                margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="liveWpmGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={theme.accentHex} stopOpacity={0.38} />
                    <stop offset="95%" stopColor={theme.accentHex} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="sec"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${v}s`}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  domain={[0, Math.max(cfg.targetWpm + 25, peakWpm + 15)]}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C1424',
                    borderColor: theme.border,
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <ReferenceLine y={cfg.targetWpm} stroke="#10B981" strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="wpm"
                  stroke={theme.accentHex}
                  strokeWidth={2.2}
                  fill="url(#liveWpmGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
