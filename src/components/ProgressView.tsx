import React from 'react';
import { Award, Check, Lock, Gift } from 'lucide-react';
import { PlayerProfile, ThemeConfig } from '../types';
import { ACHIEVEMENTS, DESTRUCTION_EFFECTS, THEMES } from '../data/themes';
import { computeLevelFromXp, todayKey } from '../utils/storage';

interface ProgressViewProps {
  profile: PlayerProfile;
  theme: ThemeConfig;
  onClaimDailyLogin: () => void;
  onClaimDailyChallenge: () => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  profile,
  theme,
  onClaimDailyLogin,
  onClaimDailyChallenge,
}) => {
  const { level, currentXp, neededXp } = computeLevelFromXp(profile.xp);
  const xpPct = Math.min(100, Math.round((currentXp / neededXp) * 100));
  const loginClaimed = profile.dailyRewardClaimedDate === todayKey();
  const dc = profile.dailyChallenge;
  const dcPct = Math.min(100, Math.round((dc.progress / Math.max(1, dc.target)) * 100));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-white tracking-tight">Progression & Rewards</h2>
        <p className="text-sm text-slate-400">
          Level up by completing runs, chasing daily challenges, and unlocking arcade themes and burst effects.
        </p>
      </div>

      {/* Level Card + Daily Rewards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div
          className="lg:col-span-7 p-6 rounded-2xl border space-y-5"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center font-display text-2xl font-extrabold text-slate-950"
                style={{ backgroundColor: profile.avatarColor }}
              >
                {level}
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">{profile.name}</h3>
                <p className="text-xs text-slate-400 tabular-nums">
                  Level {level} · {profile.streakDays} day streak · {profile.totalWordsDestroyed} words cleared
                </p>
              </div>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-xs text-slate-400">Total XP</p>
              <p className="text-lg font-bold text-sky-300">{profile.xp.toLocaleString()}</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs tabular-nums">
              <span className="text-slate-400">Progress to Level {level + 1}</span>
              <span className="text-white font-mono">
                {currentXp} / {neededXp} XP ({xpPct}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-black/45 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${xpPct}%`, backgroundColor: theme.accentHex }}
              />
            </div>
          </div>
        </div>

        <div
          className="lg:col-span-5 p-6 rounded-2xl border flex flex-col justify-between gap-4"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Daily Login Bonus</h3>
              <Gift className="w-4 h-4 text-amber-300" />
            </div>
            <p className="text-xs text-slate-400">
              Claim +120 XP every day you return. Keep your streak active for bonus momentum.
            </p>
          </div>
          <button
            onClick={onClaimDailyLogin}
            disabled={loginClaimed}
            className={`w-full py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer disabled:cursor-default ${
              loginClaimed
                ? 'border border-emerald-500/30 text-emerald-300 bg-emerald-500/10'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            {loginClaimed ? 'Claimed Today' : 'Claim +120 XP'}
          </button>
        </div>
      </div>

      {/* Daily Challenge */}
      <div
        className="p-6 rounded-2xl border flex flex-wrap items-center justify-between gap-4"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <div className="space-y-2 flex-1 min-w-[240px]">
          <p className="text-xs font-medium text-sky-300">Daily Challenge · +{dc.xpReward} XP</p>
          <h3 className="text-lg font-bold text-white">{dc.title}</h3>
          <p className="text-xs text-slate-400">{dc.description}</p>
          <div className="flex items-center gap-3 pt-1">
            <div className="flex-1 h-2 rounded-full bg-black/45 overflow-hidden max-w-sm">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${dcPct}%` }}
              />
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-200">
              {dc.progress} / {dc.target}
            </span>
          </div>
        </div>

        <button
          onClick={onClaimDailyChallenge}
          disabled={!dc.completed || dc.claimed}
          className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          {dc.claimed ? 'Reward Claimed' : dc.completed ? `Claim +${dc.xpReward} XP` : 'In Progress'}
        </button>
      </div>

      {/* Achievements */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">Achievements</h3>
          <span className="text-xs text-slate-400 tabular-nums">
            {Object.keys(profile.achievements).length} / {ACHIEVEMENTS.length} unlocked
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = Boolean(profile.achievements[ach.id]);
            return (
              <div
                key={ach.id}
                className="p-4 rounded-xl border space-y-1.5"
                style={{
                  backgroundColor: unlocked ? theme.surfaceBg : theme.panelBg,
                  borderColor: unlocked ? theme.accentHex : theme.border,
                  opacity: unlocked ? 1 : 0.72,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {unlocked ? (
                      <Award className="w-4 h-4 text-amber-300 shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                    <h4 className="text-sm font-semibold text-white truncate">{ach.title}</h4>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-sky-300 shrink-0">+{ach.xpReward} XP</span>
                </div>
                <p className="text-xs text-slate-400">{ach.description}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Unlockable Themes & Effects Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <h3 className="text-sm font-semibold text-white">Theme Unlocks</h3>
          <div className="space-y-2.5">
            {Object.values(THEMES).map((t) => {
              const unlocked = level >= t.unlockLevel;
              return (
                <div key={t.id} className="flex items-center justify-between text-xs py-1">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: t.accentHex }} />
                    <span className="font-medium text-white">{t.name}</span>
                  </div>
                  {unlocked ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                      <Check className="w-3.5 h-3.5" /> Unlocked
                    </span>
                  ) : (
                    <span className="text-slate-500 font-mono">Level {t.unlockLevel}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <h3 className="text-sm font-semibold text-white">Destruction Effect Unlocks</h3>
          <div className="space-y-2.5">
            {DESTRUCTION_EFFECTS.map((ef) => {
              const unlocked = level >= ef.unlockLevel;
              return (
                <div key={ef.id} className="flex items-center justify-between text-xs py-1">
                  <div>
                    <span className="font-medium text-white">{ef.name}</span>
                    <span className="text-slate-500 ml-2">{ef.description}</span>
                  </div>
                  {unlocked ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                      <Check className="w-3.5 h-3.5" /> Unlocked
                    </span>
                  ) : (
                    <span className="text-slate-500 font-mono">Level {ef.unlockLevel}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
