import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Difficulty, LeaderboardEntry, PlayerProfile, ThemeConfig } from '../types';

interface AnalyticsViewProps {
  profile: PlayerProfile;
  theme: ThemeConfig;
  onStartWeakPractice: (customWords: string) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  profile,
  theme,
  onStartWeakPractice,
}) => {
  const [boardMode, setBoardMode] = useState<string>('all');
  const [boardDiff, setBoardDiff] = useState<string>('all');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoadingBoard(true);
      try {
        const params = new URLSearchParams();
        if (boardMode !== 'all') params.set('mode', boardMode);
        if (boardDiff !== 'all') params.set('difficulty', boardDiff);
        const res = await fetch(`/api/leaderboard?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setLeaderboard(Array.isArray(data.entries) ? data.entries : []);
        }
      } catch {
        // Offline fallback
      } finally {
        if (!cancelled) setLoadingBoard(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [boardDiff, boardMode]);

  const historyChart = [...profile.history]
    .slice(0, 20)
    .reverse()
    .map((h, i) => ({
      run: `#${i + 1}`,
      wpm: h.finalWpm,
      accuracy: h.accuracy,
      score: h.score,
    }));

  const weakLetters = Object.entries(profile.weakStats.letterErrors)
    .filter(([ch]) => /^[a-z0-9]$/.test(ch))
    .map(([letter, errors]) => {
      const total = profile.weakStats.letterTotal[letter] || errors;
      return {
        letter: letter.toUpperCase(),
        errors,
        errorRate: Math.round((errors / Math.max(1, total)) * 100),
      };
    })
    .sort((a, b) => b.errors - a.errors)
    .slice(0, 10);

  const slowBigrams = Object.entries(profile.weakStats.bigramTimeMs)
    .filter(([, v]) => v.count >= 2)
    .map(([bg, v]) => ({ bigram: bg, avgMs: Math.round(v.total / v.count), count: v.count }))
    .sort((a, b) => b.avgMs - a.avgMs)
    .slice(0, 8);

  const missedWords = Object.entries(profile.weakStats.wordMisses)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  const avgWpm =
    profile.history.length > 0
      ? Math.round(profile.history.reduce((acc, r) => acc + r.finalWpm, 0) / profile.history.length)
      : 0;
  const avgAcc =
    profile.history.length > 0
      ? Math.round(profile.history.reduce((acc, r) => acc + r.accuracy, 0) / profile.history.length)
      : 0;

  const recommendedWords = missedWords.length > 0 ? missedWords.map(([w]) => w).join(' ') : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-white tracking-tight">Performance Analytics & Leaderboards</h2>
          <p className="text-sm text-slate-400">
            Track speed history, diagnose weak keys and slow combinations, and compare verified runs.
          </p>
        </div>

        {recommendedWords && (
          <button
            onClick={() => onStartWeakPractice(recommendedWords)}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
          >
            Practice Weak Words
          </button>
        )}
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Average Speed', value: `${avgWpm} WPM` },
          { label: 'Peak Personal WPM', value: `${profile.bestWpm} WPM` },
          { label: 'Average Accuracy', value: `${avgAcc}%` },
          { label: 'Sessions Recorded', value: `${profile.history.length}` },
        ].map((item) => (
          <div
            key={item.label}
            className="p-4 rounded-xl border"
            style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
          >
            <p className="text-xs text-slate-400">{item.label}</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">{item.value}</p>
          </div>
        ))}
      </div>

      {/* Trends Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div
          className="lg:col-span-7 p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div>
            <h3 className="text-sm font-semibold text-white">WPM & Accuracy History</h3>
            <p className="text-xs text-slate-400">Last {historyChart.length || 0} completed sessions</p>
          </div>

          {historyChart.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-500">
              Complete a match in the Arena to plot your personal speed curve.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={historyChart} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                  <XAxis dataKey="run" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0C1424',
                      borderColor: theme.border,
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Line type="monotone" dataKey="wpm" name="WPM" stroke={theme.accentHex} strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="accuracy" name="Accuracy %" stroke="#10B981" strokeWidth={2} dot={{ r: 2.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div
          className="lg:col-span-5 p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div>
            <h3 className="text-sm font-semibold text-white">Frequently Mistyped Keys</h3>
            <p className="text-xs text-slate-400">Error count recorded across sessions</p>
          </div>
          {weakLetters.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-500">
              No mistyped key data yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weakLetters} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <XAxis dataKey="letter" tick={{ fill: '#CBD5E1', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0C1424',
                      borderColor: theme.border,
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="errors" name="Errors" fill="#F43F5E" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Slow Bigrams & Missed Words */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <h3 className="text-sm font-semibold text-white">Slowest Letter Combinations</h3>
          {slowBigrams.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">Type more words to measure transition latency between keys.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {slowBigrams.map((bg) => (
                <div
                  key={bg.bigram}
                  className="flex items-center justify-between px-3 py-2 rounded-lg border text-xs"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.border }}
                >
                  <span className="font-mono font-bold text-white">{bg.bigram}</span>
                  <span className="font-mono tabular-nums text-amber-300">{bg.avgMs} ms</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <h3 className="text-sm font-semibold text-white">Most Missed Words</h3>
          {missedWords.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No missed words logged yet. Great defense!</p>
          ) : (
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
              {missedWords.map(([word, count]) => (
                <span key={word} className="font-mono text-rose-200">
                  {word} <span className="text-xs text-slate-500 tabular-nums">×{count}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Global Leaderboard */}
      <div
        className="p-6 rounded-2xl border space-y-4"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">Global Leaderboard</h3>
            <p className="text-xs text-slate-400">Ranked scores synced to the server (excludes Practice sessions)</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={boardMode}
              onChange={(e) => setBoardMode(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-black/30 border text-xs text-slate-200 focus:outline-none"
              style={{ borderColor: theme.border }}
            >
              <option value="all">All Modes</option>
              <option value="survival">Survival</option>
              <option value="time_attack">Time Attack</option>
              <option value="endless">Endless</option>
              <option value="speed_challenge">Speed Challenge</option>
            </select>
            <select
              value={boardDiff}
              onChange={(e) => setBoardDiff(e.target.value as Difficulty | 'all')}
              className="px-3 py-1.5 rounded-lg bg-black/30 border text-xs text-slate-200 focus:outline-none"
              style={{ borderColor: theme.border }}
            >
              <option value="all">All Difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
        </div>

        {loadingBoard ? (
          <p className="text-xs text-slate-400 py-4">Loading leaderboard…</p>
        ) : leaderboard.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No ranked runs posted yet. Complete a match to claim #1.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-slate-400" style={{ borderColor: theme.border }}>
                  <th className="py-2 pr-4">Rank</th>
                  <th className="py-2 pr-4">Player</th>
                  <th className="py-2 pr-4">Mode</th>
                  <th className="py-2 pr-4 text-right">Score</th>
                  <th className="py-2 pr-4 text-right">WPM</th>
                  <th className="py-2 pr-4 text-right">Accuracy</th>
                  <th className="py-2 text-right">Grade</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.slice(0, 15).map((entry, idx) => (
                  <tr key={entry.id} className="border-b last:border-b-0" style={{ borderColor: theme.border }}>
                    <td className="py-2.5 pr-4 font-mono tabular-nums font-bold text-slate-300">#{idx + 1}</td>
                    <td className="py-2.5 pr-4 font-medium text-white">{entry.playerName}</td>
                    <td className="py-2.5 pr-4 text-xs text-slate-400 capitalize">
                      {entry.mode.replace('_', ' ')} · {entry.difficulty}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-white">
                      {entry.score.toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-sky-300">{entry.wpm}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-emerald-300">
                      {entry.accuracy}%
                    </td>
                    <td className="py-2.5 text-right font-mono font-bold text-amber-300">{entry.grade}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
