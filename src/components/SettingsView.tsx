import React from 'react';
import { Lock, Maximize2, Volume2, Music } from 'lucide-react';
import {
  DestructionEffect,
  GameSettings,
  PlayerProfile,
  PracticePack,
  SoundPack,
  ThemeConfig,
  ThemeId,
} from '../types';
import { DESTRUCTION_EFFECTS, THEMES } from '../data/themes';
import { computeLevelFromXp } from '../utils/storage';

interface SettingsViewProps {
  settings: GameSettings;
  profile: PlayerProfile;
  theme: ThemeConfig;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onUpdateProfileIdentity: (name: string, avatarColor: string) => void;
  onResetProgress: () => void;
}

const AVATAR_COLORS = ['#38BDF8', '#10B981', '#F59E0B', '#F43F5E', '#A78BFA', '#22D3EE'];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  profile,
  theme,
  onUpdateSettings,
  onUpdateProfileIdentity,
  onResetProgress,
}) => {
  const { level } = computeLevelFromXp(profile.xp);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-white tracking-tight">Settings & Customization</h2>
          <p className="text-sm text-slate-400">
            Tune falling-word speed, audio synthesis, visual effects, language packs, and accessibility options.
          </p>
        </div>

        <button
          onClick={toggleFullscreen}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-semibold text-slate-200 hover:bg-white/5 transition-colors cursor-pointer"
          style={{ borderColor: theme.border }}
        >
          <Maximize2 className="w-3.5 h-3.5" />
          Toggle Fullscreen
        </button>
      </div>

      {/* Profile Identity */}
      <div
        className="p-6 rounded-2xl border grid grid-cols-1 md:grid-cols-2 gap-6"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <div className="space-y-2">
          <label className="text-xs font-medium text-slate-300 block">Player Name</label>
          <input
            type="text"
            maxLength={20}
            value={profile.name}
            onChange={(e) => onUpdateProfileIdentity(e.target.value, profile.avatarColor)}
            className="w-full px-4 py-2.5 rounded-xl bg-black/35 border text-sm text-white focus:outline-none focus:border-sky-400"
            style={{ borderColor: theme.border }}
          />
          <p className="text-[11px] text-slate-500">Shown in multiplayer lobbies and leaderboard entries.</p>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium text-slate-300 block">Avatar Accent</label>
          <div className="flex items-center gap-2.5 pt-1">
            {AVATAR_COLORS.map((hex) => (
              <button
                key={hex}
                onClick={() => onUpdateProfileIdentity(profile.name, hex)}
                aria-label={`Select color ${hex}`}
                className={`w-9 h-9 rounded-xl transition-transform cursor-pointer ${
                  profile.avatarColor === hex ? 'ring-2 ring-white scale-105' : 'opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Visual Themes & Destruction Effects */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          className="p-6 rounded-2xl border space-y-4"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <h3 className="text-base font-semibold text-white">Arena Theme</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(Object.keys(THEMES) as ThemeId[]).map((id) => {
              const t = THEMES[id];
              const unlocked = level >= t.unlockLevel;
              const selected = settings.theme === id;
              return (
                <button
                  key={id}
                  disabled={!unlocked}
                  onClick={() => onUpdateSettings({ theme: id })}
                  className="p-3.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: selected ? `${t.accentHex}1A` : theme.surfaceBg,
                    borderColor: selected ? t.accentHex : theme.border,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: t.accentHex }} />
                      <span className="text-sm font-semibold text-white">{t.name}</span>
                    </div>
                    {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-500" />}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {unlocked ? t.description : `Unlocks at Level ${t.unlockLevel}`}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="p-6 rounded-2xl border space-y-4"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <h3 className="text-base font-semibold text-white">Word Destruction Effect</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {DESTRUCTION_EFFECTS.map((ef) => {
              const unlocked = level >= ef.unlockLevel;
              const selected = settings.destructionEffect === ef.id;
              return (
                <button
                  key={ef.id}
                  disabled={!unlocked}
                  onClick={() => onUpdateSettings({ destructionEffect: ef.id as DestructionEffect })}
                  className="p-3.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: selected ? `${theme.accentHex}1A` : theme.surfaceBg,
                    borderColor: selected ? theme.accentHex : theme.border,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{ef.name}</span>
                    {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-500" />}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {unlocked ? ef.description : `Unlocks at Level ${ef.unlockLevel}`}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Gameplay Physics & Difficulty */}
      <div
        className="p-6 rounded-2xl border space-y-5"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <h3 className="text-base font-semibold text-white">Gameplay & Pacing</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300 font-medium">Falling Speed Multiplier</span>
              <span className="font-mono tabular-nums text-sky-300">{settings.speedMultiplier.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.6"
              step="0.1"
              value={settings.speedMultiplier}
              onChange={(e) => onUpdateSettings({ speedMultiplier: Number(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300 font-medium">Word Spawn Frequency</span>
              <span className="font-mono tabular-nums text-sky-300">{settings.spawnMultiplier.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.6"
              step="0.1"
              value={settings.spawnMultiplier}
              onChange={(e) => onUpdateSettings({ spawnMultiplier: Number(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs text-slate-300 font-medium block">Time Attack Duration</label>
            <div className="flex gap-2">
              {([30, 60, 120] as const).map((sec) => (
                <button
                  key={sec}
                  onClick={() => onUpdateSettings({ timeAttackDuration: sec })}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold border tabular-nums cursor-pointer ${
                    settings.timeAttackDuration === sec
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                      : 'text-slate-400 border-slate-700/60 hover:bg-white/5'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-slate-300 font-medium block">Language Pack</label>
            <div className="flex gap-2">
              {[
                { id: 'en' as const, label: 'English' },
                { id: 'es' as const, label: 'Español' },
                { id: 'de' as const, label: 'Deutsch' },
                { id: 'fr' as const, label: 'Français' },
              ].map((lang) => (
                <button
                  key={lang.id}
                  onClick={() => onUpdateSettings({ language: lang.id })}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                    settings.language === lang.id
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                      : 'text-slate-400 border-slate-700/60 hover:bg-white/5'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-4 border-t grid grid-cols-1 md:grid-cols-2 gap-4" style={{ borderColor: theme.border }}>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">Adaptive Difficulty</p>
              <p className="text-xs text-slate-400">Smoothly scale speed up or down from live accuracy and WPM.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.adaptiveDifficulty}
              onChange={(e) => onUpdateSettings({ adaptiveDifficulty: e.target.checked })}
              className="w-4 h-4 accent-emerald-400"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">Screen Shake on Impact</p>
              <p className="text-xs text-slate-400">Subtle camera shake on long words, bosses, and blasts.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.screenShake}
              onChange={(e) => onUpdateSettings({ screenShake: e.target.checked })}
              className="w-4 h-4 accent-emerald-400"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">Slow-Motion Boss Kills</p>
              <p className="text-xs text-slate-400">Brief cinematic slow-down when defeating a boss challenge.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.slowMotionEvents}
              onChange={(e) => onUpdateSettings({ slowMotionEvents: e.target.checked })}
              className="w-4 h-4 accent-emerald-400"
            />
          </label>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-white">Word Font Size</p>
              <p className="text-xs text-slate-400">Readability preference inside the arena.</p>
            </div>
            <div className="flex gap-1">
              {(['sm', 'md', 'lg'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => onUpdateSettings({ fontSize: s })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase border cursor-pointer ${
                    settings.fontSize === s
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                      : 'text-slate-400 border-slate-700/60'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Audio & Custom Practice Words */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          className="p-6 rounded-2xl border space-y-4"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <h3 className="text-base font-semibold text-white">Audio Controls</h3>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm text-slate-200">
              <Volume2 className="w-4 h-4 text-sky-400" /> Sound Effects
            </span>
            <input
              type="checkbox"
              checked={settings.sfxEnabled}
              onChange={(e) => onUpdateSettings({ sfxEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-400"
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm text-slate-200">
              <Music className="w-4 h-4 text-sky-400" /> Adaptive Background Pulse
            </span>
            <input
              type="checkbox"
              checked={settings.musicEnabled}
              onChange={(e) => onUpdateSettings({ musicEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-400"
            />
          </div>
          <div className="space-y-2 pt-2">
            <label className="text-xs text-slate-400 block">Keyboard Sound Pack</label>
            <div className="flex gap-2">
              {(['mechanical', 'soft', 'arcade'] as SoundPack[]).map((pk) => (
                <button
                  key={pk}
                  onClick={() => onUpdateSettings({ soundPack: pk })}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold capitalize border cursor-pointer ${
                    settings.soundPack === pk
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                      : 'text-slate-400 border-slate-700/60 hover:bg-white/5'
                  }`}
                >
                  {pk}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          className="p-6 rounded-2xl border space-y-4"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <h3 className="text-base font-semibold text-white">Practice Word Pack</h3>
          <div className="flex flex-wrap gap-1.5">
            {(['standard', 'code', 'numbers', 'symbols', 'custom'] as PracticePack[]).map((pk) => (
              <button
                key={pk}
                onClick={() => onUpdateSettings({ practicePack: pk })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border cursor-pointer ${
                  settings.practicePack === pk
                    ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                    : 'text-slate-400 border-slate-700/60 hover:bg-white/5'
                }`}
              >
                {pk}
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            value={settings.customWords}
            onChange={(e) => onUpdateSettings({ customWords: e.target.value })}
            placeholder="Enter space- or comma-separated words for Custom Practice mode…"
            className="w-full px-3.5 py-2.5 rounded-xl bg-black/35 border font-mono text-xs text-slate-100 focus:outline-none focus:border-sky-400"
            style={{ borderColor: theme.border }}
          />
        </div>
      </div>

      <div
        className="p-5 rounded-2xl border flex flex-wrap items-center justify-between gap-4"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <div>
          <h3 className="text-sm font-semibold text-white">Reset Local Progress</h3>
          <p className="text-xs text-slate-400">Clears XP, session history, achievements, and weak-key stats stored in this browser.</p>
        </div>
        <button
          onClick={onResetProgress}
          className="px-4 py-2 rounded-xl border border-rose-500/40 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
        >
          Reset Profile
        </button>
      </div>
    </div>
  );
};
