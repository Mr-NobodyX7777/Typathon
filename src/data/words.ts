import { Difficulty, PracticePack } from '../types';

export const WORDS_EN: Record<Difficulty, string[]> = {
  easy: [
    'code', 'fast', 'neon', 'grid', 'type', 'play', 'wave', 'glow', 'sync', 'dash',
    'flow', 'node', 'star', 'beam', 'time', 'zero', 'core', 'line', 'fire', 'wind',
    'jump', 'keys', 'loop', 'mind', 'nova', 'pace', 'pulse', 'rain', 'rise', 'safe',
    'ship', 'skip', 'snap', 'solo', 'spark', 'task', 'true', 'view', 'void', 'zoom',
    'arc', 'bit', 'byte', 'chip', 'data', 'echo', 'edge', 'fuel', 'gate', 'halo',
    'icon', 'java', 'lens', 'link', 'lock', 'mark', 'next', 'path', 'peak', 'port',
    'rail', 'ring', 'scan', 'seed', 'slot', 'spin', 'step', 'swap', 'tune', 'unit',
  ],
  medium: [
    'arcade', 'binary', 'bridge', 'buffer', 'canvas', 'chrono', 'cipher', 'cobalt',
    'combo', 'cursor', 'decode', 'deploy', 'design', 'driven', 'dynamic', 'ember',
    'engine', 'factor', 'filter', 'flight', 'flutter', 'freeze', 'future', 'galaxy',
    'glitch', 'growth', 'hazard', 'impact', 'kernel', 'launch', 'layers', 'matrix',
    'memory', 'method', 'mirror', 'mobile', 'module', 'motion', 'neural', 'object',
    'online', 'origin', 'packet', 'photon', 'planet', 'plasma', 'player', 'portal',
    'prism', 'pulsar', 'python', 'quantum', 'quartz', 'radius', 'random', 'render',
    'rocket', 'router', 'rhythm', 'scalar', 'screen', 'script', 'sector', 'sensor',
    'server', 'shadow', 'shield', 'signal', 'socket', 'sprint', 'stream', 'streak',
    'strike', 'string', 'syntax', 'system', 'target', 'thread', 'thrive', 'toggle',
    'turbo', 'update', 'vector', 'vertex', 'vision', 'vortex', 'widget', 'window',
  ],
  hard: [
    'algorithm', 'animation', 'architect', 'benchmark', 'broadcast', 'capacitor',
    'challenge', 'collision', 'component', 'composite', 'condition', 'container',
    'dashboard', 'debugging', 'directive', 'duplicate', 'elevation', 'encrypted',
    'execution', 'frequency', 'framework', 'generator', 'gradient', 'handshake',
    'hierarchy', 'immutable', 'increment', 'interface', 'isolation', 'keystroke',
    'landscape', 'lifecycle', 'lightning', 'mechanism', 'milestone', 'momentum',
    'namespace', 'operation', 'optimizer', 'parameter', 'particles', 'precision',
    'predictor', 'procedure', 'processor', 'prototype', 'radiation', 'reactive',
    'reconnect', 'rendering', 'resilient', 'satellite', 'scheduler', 'secondary',
    'sequence', 'shockwave', 'signature', 'simulator', 'singleton', 'stability',
    'streaming', 'structure', 'synthesis', 'telemetry', 'threshold', 'timestamp',
    'transform', 'universal', 'validator', 'variables', 'velocity', 'websocket',
  ],
};

export const WORDS_BY_LANG: Record<'en' | 'es' | 'de' | 'fr', string[]> = {
  en: WORDS_EN.medium,
  es: [
    'codigo', 'rapido', 'tecla', 'juego', 'nivel', 'pulso', 'fuego', 'nube', 'datos',
    'linea', 'mundo', 'motor', 'nodo', 'onda', 'pixel', 'red', 'ritmo', 'salto', 'señal',
    'tiempo', 'valor', 'vector', 'viento', 'campo', 'clave', 'forma', 'luces', 'marca',
    'meta', 'modo', 'orden', 'paso', 'rango', 'ruta', 'serie', 'torre', 'traza', 'zona',
  ],
  de: [
    'code', 'blitz', 'taste', 'spiel', 'level', 'fokus', 'welle', 'daten', 'licht',
    'fluss', 'kreis', 'kraft', 'linie', 'markt', 'modul', 'musik', 'nebel', 'punkt',
    'rahmen', 'reise', 'schritt', 'seite', 'signal', 'spiegel', 'stern', 'strom', 'suche',
    'tempo', 'turm', 'vogel', 'welt', 'wolke', 'zeichen', 'ziel', 'zukunft', 'zwerg',
  ],
  fr: [
    'action', 'alpha', 'azure', 'boucle', 'cable', 'clavier', 'code', 'cosmos', 'cours',
    'delta', 'ecran', 'eclat', 'effet', 'espace', 'etoile', 'flux', 'force', 'forme',
    'foudre', 'fusée', 'grille', 'horizon', 'impact', 'index', 'lazer', 'ligne', 'lumiere',
    'matrice', 'moteur', 'niveau', 'nuage', 'onde', 'orbite', 'phare', 'pulse', 'rayon',
  ],
};

export const CODE_WORDS = [
  'const', 'return', 'async', 'await', 'Widget', 'State', 'BuildContext', 'Stream',
  'Future', 'Scaffold', 'Ticker', 'Canvas', 'Paint', 'Offset', 'Duration', 'Curves',
  'Animation', 'Listener', 'WebSocket', 'Channel', 'dispose', 'setState', 'final',
  'override', 'extends', 'implements', 'typedef', 'String', 'double', 'ListView',
  'Column', 'Stack', 'Container', 'Padding', 'Expanded', 'Provider', 'Notifier',
];

export const NUMBER_WORDS = [
  '1024', '2048', '4096', '3.1415', '128ms', '60fps', '99.4%', '8080', '3000',
  '256bit', '4200', '7781', '9052', '1337', '512kb', '144hz', '2026', '640x480',
  '0xFF', '192.168', '88.5%', '120s', '300wpm', '4567', '8910', '2468', '1357',
];

export const SYMBOL_WORDS = [
  'a+b=c', 'fn()', 'x=>y', 'i++', 'a&&b', 'x||y', 'arr[0]', '{ok}', '<T>',
  'v2.0', 'k:val', 'sum+=1', 'id!=0', 'p->n', 'r>=3', 'err?', 'a/b', 'x*y',
];

export const BOSS_PHRASES: Record<Difficulty, string[]> = {
  easy: ['hyperdrive', 'thunderbolt', 'speedrunner', 'nightstrike', 'starbreaker'],
  medium: [
    'quantum processor',
    'sync frame engine',
    'kinetic overdrive',
    'zero latency core',
    'neural pulse wave',
  ],
  hard: [
    'multiplayer state sync',
    'adaptive speed protocol',
    'zero frame drop renderer',
    'websocket cluster shield',
    'high velocity precision',
  ],
};

export function createSeededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function getWordPool(
  difficulty: Difficulty,
  language: 'en' | 'es' | 'de' | 'fr',
  practicePack: PracticePack,
  customWords: string,
  mode: string
): string[] {
  if (mode === 'practice') {
    if (practicePack === 'code') return CODE_WORDS;
    if (practicePack === 'numbers') return NUMBER_WORDS;
    if (practicePack === 'symbols') return SYMBOL_WORDS;
    if (practicePack === 'custom') {
      const parsed = customWords
        .split(/[\s,;]+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 2 && w.length <= 24);
      if (parsed.length > 0) return parsed;
    }
  }
  if (language !== 'en') return WORDS_BY_LANG[language];
  return WORDS_EN[difficulty];
}
