/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Users,
  BarChart3,
  Trophy,
  Settings as SettingsIcon,
  Code2,
  Play,
  Menu,
  X,
  Cpu,
  Download,
} from 'lucide-react';
import {
  Difficulty,
  GameMode,
  GameSettings,
  MultiplayerRoom,
  NavTab,
  PlayerProfile,
  RoomPlayer,
  SessionResult,
} from './types';
import { THEMES } from './data/themes';
import {
  applySessionToProfile,
  computeLevelFromXp,
  createDefaultProfile,
  loadProfile,
  loadSettings,
  saveProfile,
  saveSettings,
  todayKey,
} from './utils/storage';
import { arcadeAudio } from './utils/audio';
import { GameArena } from './components/GameArena';
import { ResultsPanel } from './components/ResultsPanel';
import { MultiplayerView } from './components/MultiplayerView';
import { AnalyticsView } from './components/AnalyticsView';
import { ProgressView } from './components/ProgressView';
import { SettingsView } from './components/SettingsView';
import { FlutterBlueprintView } from './components/FlutterBlueprintView';
import { WebRuntimeView } from './components/WebRuntimeView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { useGamepad } from './hooks/useHardware';
import { idbClearAll } from './utils/indexedDb';
import { downloadProjectZip } from './utils/downloadZip';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'arena', label: 'Play Arena', icon: Keyboard },
  { id: 'multiplayer', label: 'Multiplayer', icon: Users },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'progress', label: 'Progress', icon: Trophy },
  { id: 'runtime', label: 'Web Runtime', icon: Cpu },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
  { id: 'flutter', label: 'Flutter Guide', icon: Code2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('arena');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mode, setMode] = useState<GameMode>('survival');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [autoStartKey, setAutoStartKey] = useState(0);

  // Results overlay state
  const [lastResult, setLastResult] = useState<SessionResult | null>(null);
  const [lastNewAchievements, setLastNewAchievements] = useState<string[]>([]);
  const [lastLeveledUp, setLastLeveledUp] = useState(false);

  // Real-time WebSocket multiplayer state
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [room, setRoom] = useState<MultiplayerRoom | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [mpError, setMpError] = useState('');
  const [mpRankings, setMpRankings] = useState<RoomPlayer[] | null>(null);
  const [incomingAttack, setIncomingAttack] = useState<{ id: number; word: string; fromName: string } | null>(null);
  const [wsPingMs, setWsPingMs] = useState<number | null>(null);
  const attackSeqRef = useRef(0);
  const { connectedName: gamepadName } = useGamepad();

  const theme = THEMES[settings.theme] || THEMES.cobalt;
  const { level } = computeLevelFromXp(profile.xp);

  // Persist settings & sync audio
  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleUpdateProfileIdentity = useCallback((name: string, avatarColor: string) => {
    setProfile((prev) => {
      const next = { ...prev, name, avatarColor };
      saveProfile(next);
      return next;
    });
  }, []);

  // Real WebSocket connection with automatic reconnection
  useEffect(() => {
    let unmounted = false;
    const connect = () => {
      if (unmounted) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!unmounted) setWsConnected(true);
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        const type = String(msg.type || '');

        if (type === 'ws:pong') {
          const sentAt = Number(msg.ts || 0);
          if (sentAt > 0) setWsPingMs(Math.max(1, Date.now() - sentAt));
          return;
        }

        if (type === 'room:joined') {
          setMpError('');
          setMpRankings(null);
          setCountdownSec(null);
          setMyPlayerId(String(msg.playerId));
          setRoom(msg.room as MultiplayerRoom);
        } else if (type === 'room:updated') {
          setRoom(msg.room as MultiplayerRoom);
          setCountdownSec(null);
          if ((msg.room as MultiplayerRoom).status === 'waiting') {
            setMpRankings(null);
          }
        } else if (type === 'room:error') {
          setMpError(String(msg.message || 'Room error'));
        } else if (type === 'room:left') {
          setRoom(null);
          setMyPlayerId(null);
          setCountdownSec(null);
          setMpRankings(null);
        } else if (type === 'room:countdown') {
          const r = msg.room as MultiplayerRoom;
          setRoom(r);
          setMpRankings(null);
          setCountdownSec(Number(msg.seconds || 3));
          // Local visual countdown ticks smoothly to 1
          let s = Number(msg.seconds || 3);
          const interval = window.setInterval(() => {
            s -= 1;
            if (s <= 0) {
              window.clearInterval(interval);
              setCountdownSec(null);
            } else {
              setCountdownSec(s);
            }
          }, 1000);
        } else if (type === 'room:started') {
          const r = msg.room as MultiplayerRoom;
          setRoom(r);
          setCountdownSec(null);
          setLastResult(null);
          setActiveTab('arena');
          setAutoStartKey((k) => k + 1);
        } else if (type === 'room:state') {
          const updatedPlayer = msg.player as RoomPlayer;
          setRoom((prev) => {
            if (!prev) return prev;
            const exists = prev.players.some((p) => p.id === updatedPlayer.id);
            return {
              ...prev,
              players: exists
                ? prev.players.map((p) => (p.id === updatedPlayer.id ? updatedPlayer : p))
                : [...prev.players, updatedPlayer],
            };
          });
        } else if (type === 'room:attack') {
          const fromId = String(msg.fromId || '');
          setMyPlayerId((currId) => {
            if (currId && fromId !== currId) {
              setIncomingAttack({
                id: ++attackSeqRef.current,
                word: String(msg.word || 'pulse'),
                fromName: String(msg.fromName || 'Rival'),
              });
            }
            return currId;
          });
        } else if (type === 'room:finished') {
          setRoom(msg.room as MultiplayerRoom);
          setMpRankings((msg.rankings as RoomPlayer[]) || []);
          setActiveTab('multiplayer');
        }
      };

      ws.onclose = () => {
        if (!unmounted) {
          setWsConnected(false);
          reconnectTimerRef.current = window.setTimeout(connect, 2200);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();
    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const handleSessionComplete = useCallback(
    (
      result: SessionResult,
      letterErrors: Record<string, number>,
      letterTotal: Record<string, number>,
      bigramTimeMs: Record<string, { total: number; count: number }>
    ) => {
      setProfile((prev) => {
        const { updated, newAchievements, leveledUp } = applySessionToProfile(
          prev,
          result,
          letterErrors,
          letterTotal,
          bigramTimeMs
        );
        setLastNewAchievements(newAchievements);
        setLastLeveledUp(leveledUp);
        if (leveledUp) arcadeAudio.levelUp();

        // Submit ranked non-practice runs to server leaderboard
        if (result.mode !== 'practice' && result.wordsDestroyed >= 3) {
          fetch('/api/leaderboard', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              playerName: updated.name || 'Pilot',
              mode: result.mode,
              difficulty: result.difficulty,
              score: result.score,
              wpm: result.finalWpm,
              accuracy: result.accuracy,
              grade: result.grade,
              wordsDestroyed: result.wordsDestroyed,
              maxCombo: result.longestCombo,
              verified: Boolean(room),
            }),
          }).catch(() => undefined);
        }
        return updated;
      });

      if (!room) {
        setLastResult(result);
      }
    },
    [room]
  );

  const handleClaimDailyLogin = () => {
    const today = todayKey();
    if (profile.dailyRewardClaimedDate === today) return;
    setProfile((prev) => {
      const nextXp = prev.xp + 120;
      const next = {
        ...prev,
        xp: nextXp,
        level: computeLevelFromXp(nextXp).level,
        dailyRewardClaimedDate: today,
      };
      saveProfile(next);
      return next;
    });
    arcadeAudio.powerUp();
  };

  const handleClaimDailyChallenge = () => {
    if (!profile.dailyChallenge.completed || profile.dailyChallenge.claimed) return;
    setProfile((prev) => {
      const nextXp = prev.xp + prev.dailyChallenge.xpReward;
      const next = {
        ...prev,
        xp: nextXp,
        level: computeLevelFromXp(nextXp).level,
        dailyChallenge: { ...prev.dailyChallenge, claimed: true },
      };
      saveProfile(next);
      return next;
    });
    arcadeAudio.levelUp();
  };

  const handleResetProgress = () => {
    const fresh = createDefaultProfile();
    saveProfile(fresh);
    setProfile(fresh);
  };

  const bestScoreForCurrent = profile.bestScoreByMode[`${mode}:${difficulty}`] || 0;

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row text-slate-100"
      style={{ backgroundColor: theme.canvasBg }}
    >
      {/* Left Sidebar Navigation (Desktop) */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-60 shrink-0 border-r justify-between sticky top-0 h-screen"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <div className="p-5 space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center font-display font-extrabold text-slate-950 text-sm"
              style={{ backgroundColor: theme.accentHex }}
            >
              P
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
              PulseType
            </span>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                  style={
                    active
                      ? { backgroundColor: `${theme.accentHex}1F`, color: theme.accentText }
                      : undefined
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Profile Footer inside Sidebar */}
        <div className="p-4 border-t space-y-2.5" style={{ borderColor: theme.border }}>
          <div className="flex items-center gap-3 px-1">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center font-display font-bold text-slate-950 text-sm shrink-0"
              style={{ backgroundColor: profile.avatarColor }}
            >
              {profile.name.charAt(0).toUpperCase() || 'P'}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{profile.name || 'Pilot'}</p>
              <p className="text-xs text-slate-400 tabular-nums">
                Level {level} · {profile.bestWpm} WPM best
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean 3-Zone Top Bar */}
        <header
          className="h-16 px-4 sm:px-6 border-b flex items-center justify-between gap-6 sticky top-0 z-30 backdrop-blur-md"
          style={{ backgroundColor: `${theme.panelBg}E6`, borderColor: theme.border }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-white/5 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <span className="font-display text-base font-bold text-white whitespace-nowrap shrink-0 lg:hidden">
              PulseType
            </span>
            <h1 className="hidden lg:block font-display text-base font-semibold text-white whitespace-nowrap truncate">
              {NAV_ITEMS.find((i) => i.id === activeTab)?.label}
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-5 text-xs text-slate-400 tabular-nums">
            <span>
              Best WPM <strong className="text-slate-100 ml-1">{profile.bestWpm}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Streak <strong className="text-slate-100 ml-1">{profile.streakDays}d</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-emerald-400' : 'bg-rose-400'}`}
                aria-hidden="true"
              />
              {room ? `Room ${room.code}` : wsConnected ? 'Online' : 'Offline'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              onClick={async () => {
                const res = await downloadProjectZip();
                if (!res.ok) {
                  setActiveTab('runtime');
                }
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold text-slate-200 hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              <Download className="w-3.5 h-3.5" />
              ZIP
            </button>
            <button
              onClick={() => {
                setActiveTab('arena');
                setLastResult(null);
                if (!room) setAutoStartKey((k) => k + 1);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-slate-950" />
              Quick Play
            </button>
          </div>
        </header>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && (
          <div
            className="lg:hidden border-b px-4 py-3 grid grid-cols-2 sm:grid-cols-3 gap-2"
            style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
          >
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => {
                  setActiveTab(id);
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  activeTab === id ? 'bg-sky-500/20 text-sky-200' : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'arena' && (
            <GameArena
              mode={mode}
              difficulty={difficulty}
              settings={settings}
              theme={theme}
              playerName={profile.name}
              bestScore={bestScoreForCurrent}
              onModeChange={setMode}
              onDifficultyChange={setDifficulty}
              onToggleSfx={() => handleUpdateSettings({ sfxEnabled: !settings.sfxEnabled })}
              onSessionComplete={handleSessionComplete}
              multiplayerRoom={room && room.status === 'playing' ? room : null}
              myPlayerId={myPlayerId}
              incomingAttack={incomingAttack}
              onMultiplayerState={(payload) => sendWs({ type: 'player:state', ...payload })}
              onMultiplayerAttack={(word) => sendWs({ type: 'room:attack', word })}
              onLeaveMultiplayer={() => sendWs({ type: 'room:leave' })}
              autoStartKey={autoStartKey}
            />
          )}

          {activeTab === 'multiplayer' && (
            <MultiplayerView
              theme={theme}
              wsConnected={wsConnected}
              room={room}
              myPlayerId={myPlayerId}
              countdownSec={countdownSec}
              errorMsg={mpError}
              rankings={mpRankings}
              playerName={profile.name}
              avatarColor={profile.avatarColor}
              onCreateRoom={(m, d, durationSec) =>
                sendWs({
                  type: 'room:create',
                  playerName: profile.name || 'Pilot',
                  avatarColor: profile.avatarColor,
                  mode: m,
                  difficulty: d,
                  durationSec,
                })
              }
              onJoinRoom={(code) =>
                sendWs({
                  type: 'room:join',
                  code,
                  playerName: profile.name || 'Rival',
                  avatarColor: profile.avatarColor,
                })
              }
              onLeaveRoom={() => sendWs({ type: 'room:leave' })}
              onToggleReady={(ready) => sendWs({ type: 'room:ready', ready })}
              onStartRoom={() => sendWs({ type: 'room:start' })}
              onRematch={() => sendWs({ type: 'room:rematch' })}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              profile={profile}
              theme={theme}
              onStartWeakPractice={(customWords) => {
                handleUpdateSettings({ practicePack: 'custom', customWords });
                setMode('practice');
                setActiveTab('arena');
                setAutoStartKey((k) => k + 1);
              }}
            />
          )}

          {activeTab === 'progress' && (
            <ProgressView
              profile={profile}
              theme={theme}
              onClaimDailyLogin={handleClaimDailyLogin}
              onClaimDailyChallenge={handleClaimDailyChallenge}
            />
          )}

          {activeTab === 'runtime' && (
            <WebRuntimeView
              theme={theme}
              settings={settings}
              profile={profile}
              wsConnected={wsConnected}
              wsPingMs={wsPingMs}
              gamepadName={gamepadName}
              onMeasurePing={() => sendWs({ type: 'ws:ping', ts: Date.now() })}
              onUpdateSettings={handleUpdateSettings}
              onImportProfile={(next) => {
                saveProfile(next);
                setProfile(next);
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              profile={profile}
              theme={theme}
              onUpdateSettings={handleUpdateSettings}
              onUpdateProfileIdentity={handleUpdateProfileIdentity}
              onResetProgress={() => {
                idbClearAll().catch(() => undefined);
                handleResetProgress();
              }}
            />
          )}

          {activeTab === 'flutter' && <FlutterBlueprintView theme={theme} />}
        </main>
      </div>

      <OfflineIndicator />

      {/* Post-Game Results Modal */}
      {lastResult && (
        <ResultsPanel
          result={lastResult}
          theme={theme}
          newAchievements={lastNewAchievements}
          leveledUp={lastLeveledUp}
          playerLevel={level}
          onRetry={() => {
            setLastResult(null);
            setActiveTab('arena');
            setAutoStartKey((k) => k + 1);
          }}
          onViewAnalytics={() => {
            setLastResult(null);
            setActiveTab('analytics');
          }}
          onClose={() => setLastResult(null)}
        />
      )}
    </div>
  );
}
