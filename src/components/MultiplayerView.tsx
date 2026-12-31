import React, { useEffect, useState } from 'react';
import { Copy, Check, Users, RefreshCw, Play, LogOut, Trophy } from 'lucide-react';
import { Difficulty, MultiplayerRoom, RoomPlayer, ThemeConfig } from '../types';

interface OpenRoomSummary {
  code: string;
  mode: string;
  difficulty: Difficulty;
  durationSec: number;
  playerCount: number;
  hostName: string;
}

interface MultiplayerViewProps {
  theme: ThemeConfig;
  wsConnected: boolean;
  room: MultiplayerRoom | null;
  myPlayerId: string | null;
  countdownSec: number | null;
  errorMsg: string;
  rankings: RoomPlayer[] | null;
  playerName: string;
  avatarColor: string;
  onCreateRoom: (mode: 'survival' | 'time_attack' | 'speed_challenge', diff: Difficulty, durationSec: number) => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: (ready: boolean) => void;
  onStartRoom: () => void;
  onRematch: () => void;
}

export const MultiplayerView: React.FC<MultiplayerViewProps> = ({
  theme,
  wsConnected,
  room,
  myPlayerId,
  countdownSec,
  errorMsg,
  rankings,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onStartRoom,
  onRematch,
}) => {
  const [createMode, setCreateMode] = useState<'survival' | 'time_attack' | 'speed_challenge'>('survival');
  const [createDiff, setCreateDiff] = useState<Difficulty>('medium');
  const [durationSec, setDurationSec] = useState<number>(60);
  const [joinCode, setJoinCode] = useState('');
  const [openRooms, setOpenRooms] = useState<OpenRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [copied, setCopied] = useState(false);

  const fetchOpenRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = await res.json();
        setOpenRooms(Array.isArray(data.rooms) ? data.rooms : []);
      }
    } catch {
      // Ignore transient network error
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (!room) {
      fetchOpenRooms();
      const id = window.setInterval(fetchOpenRooms, 5000);
      return () => window.clearInterval(id);
    }
  }, [room]);

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  if (room) {
    const me = room.players.find((p) => p.id === myPlayerId);
    const isHost = Boolean(me?.isHost);

    return (
      <div className="space-y-6">
        <div
          className="p-6 rounded-2xl border flex flex-wrap items-center justify-between gap-4"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="space-y-1">
            <p className="text-xs text-sky-300 font-medium capitalize">
              Multiplayer Lobby · {room.mode.replace('_', ' ')} · {room.difficulty}
              {room.mode === 'time_attack' ? ` · ${room.durationSec}s` : ''}
            </p>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl font-bold font-mono tracking-widest text-white">
                {room.code}
              </h2>
              <button
                onClick={copyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium text-slate-200 hover:bg-white/5 transition-colors cursor-pointer"
                style={{ borderColor: theme.border }}
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Share this 6-character code with another browser tab or friend to race with the exact same falling-word sequence.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {room.status === 'waiting' && !isHost && me && (
              <button
                onClick={() => onToggleReady(!me.ready)}
                className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                  me.ready
                    ? 'border border-emerald-400/50 text-emerald-300 bg-emerald-500/10'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                }`}
              >
                {me.ready ? 'Ready' : 'Mark Ready'}
              </button>
            )}

            {room.status === 'waiting' && isHost && (
              <button
                onClick={onStartRoom}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-bold transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                Start Match
              </button>
            )}

            {room.status === 'finished' && isHost && (
              <button
                onClick={onRematch}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-bold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Back to Lobby
              </button>
            )}

            <button
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-500/30 text-sm font-semibold text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Leave
            </button>
          </div>
        </div>

        {countdownSec !== null && (
          <div
            className="p-8 rounded-2xl border text-center space-y-2"
            style={{ backgroundColor: theme.panelBg, borderColor: theme.accentHex }}
          >
            <p className="text-sm text-sky-300 font-medium">Match starting in</p>
            <p className="text-6xl font-extrabold font-mono text-white tabular-nums">{countdownSec}</p>
          </div>
        )}

        {room.status === 'finished' && rankings && (
          <div
            className="p-6 rounded-2xl border space-y-4"
            style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
          >
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-300" />
              <h3 className="text-lg font-bold text-white">Final Rankings</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-slate-400" style={{ borderColor: theme.border }}>
                    <th className="py-2 pr-4">Rank</th>
                    <th className="py-2 pr-4">Player</th>
                    <th className="py-2 pr-4 text-right">Score</th>
                    <th className="py-2 pr-4 text-right">WPM</th>
                    <th className="py-2 pr-4 text-right">Accuracy</th>
                    <th className="py-2 text-right">Words</th>
                  </tr>
                </thead>
                <tbody>
                  {rankings.map((p, idx) => (
                    <tr key={p.id} className="border-b last:border-b-0" style={{ borderColor: theme.border }}>
                      <td className="py-3 pr-4 font-mono tabular-nums font-bold text-amber-300">#{idx + 1}</td>
                      <td className="py-3 pr-4 font-medium text-white">
                        {p.name}
                        {p.id === myPlayerId && <span className="text-xs text-sky-300 ml-2">(you)</span>}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-white">{p.score.toLocaleString()}</td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-sky-300">{p.wpm}</td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-emerald-300">{p.accuracy}%</td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-300">{p.wordsDestroyed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div
          className="p-6 rounded-2xl border space-y-4"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Connected Players</h3>
            <span className="text-xs text-slate-400 tabular-nums">{room.players.length} / 8</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {room.players.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-xl border flex items-center gap-3"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.border }}
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center font-display font-bold text-slate-950 shrink-0"
                  style={{ backgroundColor: p.avatarColor }}
                >
                  {p.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{p.name}</p>
                  <p className="text-xs text-slate-400">
                    {p.isHost ? 'Host' : p.ready ? 'Ready' : 'Waiting'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-white tracking-tight">Live Multiplayer Rooms</h2>
          <p className="text-sm text-slate-400">
            Real-time WebSocket matches where every player faces the same seeded falling-word stream. Hit an 8x combo to send an attack word to rivals.
          </p>
        </div>
        <div className="text-xs text-slate-300 flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-400' : 'bg-rose-400'}`}
            aria-hidden="true"
          />
          <span>{wsConnected ? 'Multiplayer server connected' : 'Reconnecting to server…'}</span>
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Create Room */}
        <div
          className="p-6 rounded-2xl border space-y-5 flex flex-col justify-between"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-white">Create Private or Open Room</h3>
              <p className="text-xs text-slate-400 mt-0.5">Choose mode, difficulty, and invite up to 8 typists.</p>
            </div>

            <div className="space-y-2">
              <label className="text-xs text-slate-400 font-medium block">Match Mode</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'survival' as const, label: 'Survival' },
                  { id: 'time_attack' as const, label: 'Time Attack' },
                  { id: 'speed_challenge' as const, label: 'Speed' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setCreateMode(opt.id)}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      createMode === opt.id
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                        : 'text-slate-300 border-slate-700/60 hover:bg-white/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs text-slate-400 font-medium block">Difficulty</label>
                <div className="flex gap-1.5">
                  {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => setCreateDiff(d)}
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold capitalize border transition-colors cursor-pointer ${
                        createDiff === d
                          ? 'bg-slate-700 text-white border-slate-500'
                          : 'text-slate-400 border-slate-700/60 hover:bg-white/5'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              {createMode === 'time_attack' && (
                <div className="space-y-2">
                  <label className="text-xs text-slate-400 font-medium block">Duration</label>
                  <div className="flex gap-1.5">
                    {[30, 60, 120].map((s) => (
                      <button
                        key={s}
                        onClick={() => setDurationSec(s)}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold border tabular-nums transition-colors cursor-pointer ${
                          durationSec === s
                            ? 'bg-slate-700 text-white border-slate-500'
                            : 'text-slate-400 border-slate-700/60 hover:bg-white/5'
                        }`}
                      >
                        {s}s
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <button
            onClick={() => onCreateRoom(createMode, createDiff, durationSec)}
            disabled={!wsConnected}
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-50 cursor-pointer"
          >
            Create Room
          </button>
        </div>

        {/* Join Room */}
        <div
          className="p-6 rounded-2xl border space-y-5 flex flex-col justify-between"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-white">Join by Room Code</h3>
              <p className="text-xs text-slate-400 mt-0.5">Enter a 6-character code from a friend’s lobby.</p>
            </div>

            <div className="flex gap-2.5">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="ABC123"
                className="flex-1 px-4 py-3 rounded-xl bg-black/35 border font-mono text-lg tracking-widest text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-400"
                style={{ borderColor: theme.border }}
              />
              <button
                onClick={() => joinCode.length >= 4 && onJoinRoom(joinCode)}
                disabled={!wsConnected || joinCode.length < 4}
                className="px-6 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-45 cursor-pointer"
              >
                Join
              </button>
            </div>
          </div>

          <div className="pt-4 border-t space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Open Lobbies</span>
              <button
                onClick={fetchOpenRooms}
                className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {openRooms.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No waiting rooms right now. Create one and open a second tab to test real-time sync.
              </p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {openRooms.map((r) => (
                  <div
                    key={r.code}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border"
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.border }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-white">{r.code}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-300 capitalize">{r.mode.replace('_', ' ')}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-400 capitalize">{r.difficulty}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <Users className="w-3 h-3" /> {r.playerCount}/8 · Host: {r.hostName}
                      </p>
                    </div>
                    <button
                      onClick={() => onJoinRoom(r.code)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
