import { Achievement, DestructionEffect, ThemeConfig, ThemeId } from '../types';

export const THEMES: Record<ThemeId, ThemeConfig> = {
  cobalt: {
    id: 'cobalt',
    name: 'Cobalt Arena',
    description: 'Deep obsidian canvas with electric sky-blue highlights.',
    unlockLevel: 1,
    canvasBg: '#060B14',
    panelBg: '#0C1424',
    surfaceBg: '#121D33',
    border: 'rgba(56, 189, 248, 0.16)',
    accentHex: '#38BDF8',
    accentText: '#7DD3FC',
    accentGlow: 'rgba(56, 189, 248, 0.28)',
    gridColor: 'rgba(56, 189, 248, 0.06)',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald Grid',
    description: 'High-contrast graphite canvas paired with crisp emerald optics.',
    unlockLevel: 3,
    canvasBg: '#050F0D',
    panelBg: '#0B1A17',
    surfaceBg: '#112521',
    border: 'rgba(16, 185, 129, 0.18)',
    accentHex: '#10B981',
    accentText: '#6EE7B7',
    accentGlow: 'rgba(16, 185, 129, 0.28)',
    gridColor: 'rgba(16, 185, 129, 0.06)',
  },
  amber: {
    id: 'amber',
    name: 'Amber Reactor',
    description: 'Warm tungsten highlights over matte carbon slate.',
    unlockLevel: 5,
    canvasBg: '#0D0A06',
    panelBg: '#17120B',
    surfaceBg: '#221A10',
    border: 'rgba(245, 158, 11, 0.2)',
    accentHex: '#F59E0B',
    accentText: '#FCD34D',
    accentGlow: 'rgba(245, 158, 11, 0.28)',
    gridColor: 'rgba(245, 158, 11, 0.06)',
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson Pulse',
    description: 'High-focus midnight shell with razor coral-red indicators.',
    unlockLevel: 8,
    canvasBg: '#0E0709',
    panelBg: '#1A0E12',
    surfaceBg: '#241419',
    border: 'rgba(244, 63, 94, 0.2)',
    accentHex: '#F43F5E',
    accentText: '#FDA4AF',
    accentGlow: 'rgba(244, 63, 94, 0.28)',
    gridColor: 'rgba(244, 63, 94, 0.06)',
  },
};

export const DESTRUCTION_EFFECTS: Array<{
  id: DestructionEffect;
  name: string;
  description: string;
  unlockLevel: number;
}> = [
  { id: 'nova', name: 'Nova Burst', description: 'Crisp radial spark explosion.', unlockLevel: 1 },
  { id: 'dissolve', name: 'Vapor Dissolve', description: 'Upward drifting ember mist.', unlockLevel: 2 },
  { id: 'shockwave', name: 'Shockwave Ring', description: 'Expanding pulse ring with shards.', unlockLevel: 4 },
  { id: 'shards', name: 'Prism Shards', description: 'High-velocity geometric splinters.', unlockLevel: 6 },
];

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first_run',
    title: 'First Launch',
    description: 'Complete your first typing session.',
    xpReward: 75,
  },
  {
    id: 'speed_50',
    title: 'Cruising Velocity',
    description: 'Finish a match at 50 WPM or faster.',
    xpReward: 120,
  },
  {
    id: 'speed_80',
    title: 'Sonic Fingers',
    description: 'Finish a match at 80 WPM or faster.',
    xpReward: 220,
  },
  {
    id: 'accuracy_95',
    title: 'Surgical Precision',
    description: 'Finish a match with 95% accuracy or higher.',
    xpReward: 150,
  },
  {
    id: 'combo_15',
    title: 'Unbroken Chain',
    description: 'Reach a 15x consecutive word combo.',
    xpReward: 140,
  },
  {
    id: 'boss_slayer',
    title: 'Boss Breaker',
    description: 'Defeat your first falling Boss challenge.',
    xpReward: 180,
  },
  {
    id: 'words_100',
    title: 'Century Clear',
    description: 'Destroy 100 cumulative falling words.',
    xpReward: 160,
  },
  {
    id: 'words_500',
    title: 'Arcade Veteran',
    description: 'Destroy 500 cumulative falling words.',
    xpReward: 320,
  },
  {
    id: 'powerup_user',
    title: 'Tactical Mind',
    description: 'Use 3 or more power-ups in a single run.',
    xpReward: 100,
  },
  {
    id: 'grade_s',
    title: 'Apex Grade',
    description: 'Earn an S grade in any ranked mode.',
    xpReward: 260,
  },
];
