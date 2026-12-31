import React from 'react';
import { RotateCcw, BarChart3, ArrowLeft, Trophy } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { SessionResult, ThemeConfig } from '../types';

interface ResultsPanelProps {
  result: SessionResult;
  theme: ThemeConfig;
  newAchievements: string[];
  leveledUp: boolean;
  playerLevel: number;
  onRetry: () => void;
  onViewAnalytics: () => void;
  onClose: () => void;
}

const GRADE_STYLE: Record<SessionResult['grade'], string> = {
  S: 'text-emerald-300 border-emerald-400/50 bg-emerald-500/12',
  A: 'text-sky-300 border-sky-400/50 bg-sky-500/12',
  B: 'text-cyan-200 border-cyan-400/45 bg-cyan-500/10',
  C: 'text-amber-300 border-amber-400/45 bg-amber-500/10',
  D: 'text-rose-300 border-rose-400/45 bg-rose-500/10',
};

export const ResultsPanel: React.FC<ResultsPanelProps> = ({
  result,
  theme,
  newAchievements,
  leveledUp,
  playerLevel,
  onRetry,
  onViewAnalytics,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div
        className="w-full max-w-2xl rounded-2xl border p-6 sm:p-8 space-y-6 animate-float-up my-auto"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-400 capitalize">
              {result.mode.replace('_', ' ')} · {result.difficulty} · {result.durationSec}s
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Session Complete
            </h2>
            {result.isPersonalBest && (
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Trophy className="w-3.5 h-3.5" />
                New Personal Best
              </p>
            )}
          </div>

          <div
            className={`w-16 h-16 rounded-2xl border flex items-center justify-center font-display text-3xl font-extrabold ${
              GRADE_STYLE[result.grade]
            }`}
          >
            {result.grade}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y" style={{ borderColor: theme.border }}>
          <div>
            <p className="text-xs text-slate-400">Score</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-white">
              {result.score.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Final / Peak WPM</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-sky-300">
              {result.finalWpm}
              <span className="text-sm font-normal text-slate-400"> / {result.peakWpm}</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Accuracy</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-300">
              {result.accuracy}%
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">XP Earned</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-300">
              +{result.xpEarned}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="space-y-0.5">
            <span className="text-slate-400">Words Destroyed</span>
            <p className="font-mono text-sm font-semibold tabular-nums text-white">{result.wordsDestroyed}</p>
          </div>
          <div className="space-y-0.5">
            <span className="text-slate-400">Words Missed</span>
            <p className="font-mono text-sm font-semibold tabular-nums text-rose-300">{result.wordsMissed}</p>
          </div>
          <div className="space-y-0.5">
            <span className="text-slate-400">Longest Combo</span>
            <p className="font-mono text-sm font-semibold tabular-nums text-white">
              {result.longestCombo}x · max {result.highestMultiplier}x
            </p>
          </div>
          <div className="space-y-0.5">
            <span className="text-slate-400">Wave / Bosses</span>
            <p className="font-mono text-sm font-semibold tabular-nums text-white">
              W{result.waveReached} · {result.bossesDefeated} defeated
            </p>
          </div>
        </div>

        {result.wpmHistory.length > 1 && (
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={result.wpmHistory} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="resWpm" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={theme.accentHex} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={theme.accentHex} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="sec" tick={{ fill: '#64748B', fontSize: 10 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fill: '#64748B', fontSize: 10 }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C1424',
                    borderColor: theme.border,
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="wpm" stroke={theme.accentHex} strokeWidth={2} fill="url(#resWpm)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {(leveledUp || newAchievements.length > 0) && (
          <div className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200 space-y-1">
            {leveledUp && <p className="font-semibold">Level Up — You reached Level {playerLevel}!</p>}
            {newAchievements.length > 0 && (
              <p>Unlocked {newAchievements.length} new achievement{newAchievements.length > 1 ? 's' : ''}.</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            onClick={onClose}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium text-slate-300 hover:bg-white/5 transition-colors cursor-pointer"
            style={{ borderColor: theme.border }}
          >
            <ArrowLeft className="w-4 h-4" />
            Return
          </button>

          <div className="flex items-center gap-2.5">
            <button
              onClick={onViewAnalytics}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold text-sky-200 hover:bg-sky-500/10 transition-colors cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              <BarChart3 className="w-4 h-4" />
              Analytics
            </button>
            <button
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
