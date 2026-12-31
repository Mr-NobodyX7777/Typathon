import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type Difficulty = 'easy' | 'medium' | 'hard';
type MultiMode = 'survival' | 'time_attack' | 'speed_challenge';
type RoomStatus = 'waiting' | 'countdown' | 'playing' | 'finished';

interface RoomPlayer {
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
  ws?: WebSocket;
}

interface Room {
  code: string;
  hostId: string;
  mode: MultiMode;
  difficulty: Difficulty;
  durationSec: number;
  status: RoomStatus;
  seed: number;
  createdAt: number;
  startedAt: number | null;
  countdownTimer?: NodeJS.Timeout;
  matchTimer?: NodeJS.Timeout;
  players: Map<string, RoomPlayer>;
}

interface LeaderboardEntry {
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

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, '.data');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');

const rooms = new Map<string, Room>();
const clientRoomMap = new Map<WebSocket, { roomCode: string; playerId: string }>();

function loadLeaderboard(): LeaderboardEntry[] {
  try {
    if (fs.existsSync(LEADERBOARD_FILE)) {
      const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore corrupt file
  }
  return [];
}

let leaderboard: LeaderboardEntry[] = loadLeaderboard();

function saveLeaderboard() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(leaderboard.slice(0, 200), null, 2));
  } catch {
    // Read-only filesystem fallback
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function serializeRoom(room: Room) {
  return {
    code: room.code,
    hostId: room.hostId,
    mode: room.mode,
    difficulty: room.difficulty,
    durationSec: room.durationSec,
    status: room.status,
    seed: room.seed,
    startedAt: room.startedAt,
    players: Array.from(room.players.values()).map(({ ws: _ws, ...p }) => p),
  };
}

function broadcast(room: Room, payload: Record<string, unknown>) {
  const encoded = JSON.stringify(payload);
  for (const player of room.players.values()) {
    if (player.ws && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(encoded);
    }
  }
}

function finishRoomIfNeeded(room: Room) {
  if (room.status !== 'playing') return;
  const players = Array.from(room.players.values());
  if (players.length === 0) return;

  const allDone = players.every((p) => !p.alive || p.finished);
  if (allDone) {
    room.status = 'finished';
    if (room.matchTimer) {
      clearTimeout(room.matchTimer);
      room.matchTimer = undefined;
    }
    broadcast(room, {
      type: 'room:finished',
      room: serializeRoom(room),
      rankings: players
        .map(({ ws: _ws, ...p }) => p)
        .sort((a, b) => b.score - a.score || b.wpm - a.wpm),
    });
  }
}

function cleanupPlayer(ws: WebSocket) {
  const meta = clientRoomMap.get(ws);
  if (!meta) return;
  clientRoomMap.delete(ws);
  const room = rooms.get(meta.roomCode);
  if (!room) return;

  room.players.delete(meta.playerId);
  if (room.players.size === 0) {
    if (room.countdownTimer) clearTimeout(room.countdownTimer);
    if (room.matchTimer) clearTimeout(room.matchTimer);
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === meta.playerId) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      nextHost.isHost = true;
      room.hostId = nextHost.id;
    }
  }

  broadcast(room, { type: 'room:updated', room: serializeRoom(room) });
  finishRoomIfNeeded(room);
}

function sanitizeString(input: unknown, fallback: string, maxLen = 24): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim().replace(/[<>]/g, '');
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function clampNum(input: unknown, min: number, max: number, fallback: number): number {
  const num = Number(input);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  // Sandboxed execution security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size, playersOnline: clientRoomMap.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const publicRooms = Array.from(rooms.values())
      .filter((r) => r.status === 'waiting')
      .map((r) => ({
        code: r.code,
        mode: r.mode,
        difficulty: r.difficulty,
        durationSec: r.durationSec,
        playerCount: r.players.size,
        hostName: r.players.get(r.hostId)?.name || 'Host',
      }));
    res.json({ rooms: publicRooms });
  });

  app.get('/api/leaderboard', (req, res) => {
    const mode = typeof req.query.mode === 'string' ? req.query.mode : 'all';
    const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : 'all';
    const filtered = leaderboard
      .filter((e) => (mode === 'all' ? true : e.mode === mode))
      .filter((e) => (difficulty === 'all' ? true : e.difficulty === difficulty))
      .sort((a, b) => b.score - a.score || b.wpm - a.wpm)
      .slice(0, 50);
    res.json({ entries: filtered });
  });

  app.post('/api/leaderboard', (req, res) => {
    const body = req.body || {};
    const entry: LeaderboardEntry = {
      id: crypto.randomUUID(),
      playerName: sanitizeString(body.playerName, 'Player', 20),
      mode: sanitizeString(body.mode, 'survival', 24),
      difficulty: (['easy', 'medium', 'hard'].includes(body.difficulty) ? body.difficulty : 'medium') as Difficulty,
      score: Math.round(clampNum(body.score, 0, 10_000_000, 0)),
      wpm: Math.round(clampNum(body.wpm, 0, 320, 0)),
      accuracy: Math.round(clampNum(body.accuracy, 0, 100, 0)),
      grade: sanitizeString(body.grade, 'C', 3),
      wordsDestroyed: Math.round(clampNum(body.wordsDestroyed, 0, 10_000, 0)),
      maxCombo: Math.round(clampNum(body.maxCombo, 0, 10_000, 0)),
      verified: Boolean(body.verified),
      createdAt: new Date().toISOString(),
    };

    leaderboard.push(entry);
    leaderboard.sort((a, b) => b.score - a.score || b.wpm - a.wpm);
    leaderboard = leaderboard.slice(0, 200);
    saveLeaderboard();

    res.status(201).json({ entry });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'ws:ready', activeRooms: rooms.size }));

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ws:ping') {
        ws.send(JSON.stringify({ type: 'ws:pong', ts: Number(msg.ts || Date.now()) }));
        return;
      }

      if (type === 'room:create') {
        cleanupPlayer(ws);
        const code = generateRoomCode();
        const playerId = crypto.randomUUID();
        const mode = (['survival', 'time_attack', 'speed_challenge'].includes(String(msg.mode))
          ? String(msg.mode)
          : 'survival') as MultiMode;
        const difficulty = (['easy', 'medium', 'hard'].includes(String(msg.difficulty))
          ? String(msg.difficulty)
          : 'medium') as Difficulty;
        const durationSec = Math.round(clampNum(msg.durationSec, 30, 180, 60));

        const host: RoomPlayer = {
          id: playerId,
          name: sanitizeString(msg.playerName, 'Player', 20),
          avatarColor: sanitizeString(msg.avatarColor, '#38BDF8', 16),
          ready: true,
          isHost: true,
          score: 0,
          wpm: 0,
          accuracy: 100,
          lives: mode === 'time_attack' ? 99 : 5,
          wordsDestroyed: 0,
          combo: 0,
          alive: true,
          finished: false,
          progress: 0,
          ws,
        };

        const room: Room = {
          code,
          hostId: playerId,
          mode,
          difficulty,
          durationSec,
          status: 'waiting',
          seed: Math.floor(Math.random() * 1_000_000),
          createdAt: Date.now(),
          startedAt: null,
          players: new Map([[playerId, host]]),
        };

        rooms.set(code, room);
        clientRoomMap.set(ws, { roomCode: code, playerId });
        ws.send(JSON.stringify({ type: 'room:joined', playerId, room: serializeRoom(room) }));
        return;
      }

      if (type === 'room:join') {
        cleanupPlayer(ws);
        const code = String(msg.code || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room) {
          ws.send(JSON.stringify({ type: 'room:error', message: `Room ${code} was not found.` }));
          return;
        }
        if (room.status !== 'waiting') {
          ws.send(JSON.stringify({ type: 'room:error', message: 'That match has already started.' }));
          return;
        }
        if (room.players.size >= 8) {
          ws.send(JSON.stringify({ type: 'room:error', message: 'Room is full (8 players max).' }));
          return;
        }

        const playerId = crypto.randomUUID();
        const player: RoomPlayer = {
          id: playerId,
          name: sanitizeString(msg.playerName, 'Rival', 20),
          avatarColor: sanitizeString(msg.avatarColor, '#10B981', 16),
          ready: false,
          isHost: false,
          score: 0,
          wpm: 0,
          accuracy: 100,
          lives: room.mode === 'time_attack' ? 99 : 5,
          wordsDestroyed: 0,
          combo: 0,
          alive: true,
          finished: false,
          progress: 0,
          ws,
        };

        room.players.set(playerId, player);
        clientRoomMap.set(ws, { roomCode: code, playerId });
        ws.send(JSON.stringify({ type: 'room:joined', playerId, room: serializeRoom(room) }));
        broadcast(room, { type: 'room:updated', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:leave') {
        cleanupPlayer(ws);
        ws.send(JSON.stringify({ type: 'room:left' }));
        return;
      }

      const meta = clientRoomMap.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const player = room.players.get(meta.playerId);
      if (!player) return;

      if (type === 'room:ready') {
        player.ready = Boolean(msg.ready);
        broadcast(room, { type: 'room:updated', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:start' && player.isHost && room.status === 'waiting') {
        room.status = 'countdown';
        room.seed = Math.floor(Math.random() * 1_000_000);
        for (const p of room.players.values()) {
          p.score = 0;
          p.wpm = 0;
          p.accuracy = 100;
          p.lives = room.mode === 'time_attack' ? 99 : 5;
          p.wordsDestroyed = 0;
          p.combo = 0;
          p.alive = true;
          p.finished = false;
          p.progress = 0;
        }
        broadcast(room, { type: 'room:countdown', seconds: 3, room: serializeRoom(room) });

        room.countdownTimer = setTimeout(() => {
          room.status = 'playing';
          room.startedAt = Date.now();
          broadcast(room, { type: 'room:started', room: serializeRoom(room) });

          if (room.mode === 'time_attack') {
            room.matchTimer = setTimeout(() => {
              for (const p of room.players.values()) p.finished = true;
              finishRoomIfNeeded(room);
            }, (room.durationSec + 2) * 1000);
          }
        }, 3000);
        return;
      }

      if (type === 'player:state' && room.status === 'playing') {
        player.score = Math.round(clampNum(msg.score, 0, 10_000_000, player.score));
        player.wpm = Math.round(clampNum(msg.wpm, 0, 320, player.wpm));
        player.accuracy = Math.round(clampNum(msg.accuracy, 0, 100, player.accuracy));
        player.lives = Math.round(clampNum(msg.lives, 0, 99, player.lives));
        player.wordsDestroyed = Math.round(clampNum(msg.wordsDestroyed, 0, 10_000, player.wordsDestroyed));
        player.combo = Math.round(clampNum(msg.combo, 0, 10_000, player.combo));
        player.alive = Boolean(msg.alive);
        player.finished = Boolean(msg.finished);
        player.progress = clampNum(msg.progress, 0, 100, player.progress);

        broadcast(room, {
          type: 'room:state',
          player: {
            id: player.id,
            name: player.name,
            avatarColor: player.avatarColor,
            isHost: player.isHost,
            ready: player.ready,
            score: player.score,
            wpm: player.wpm,
            accuracy: player.accuracy,
            lives: player.lives,
            wordsDestroyed: player.wordsDestroyed,
            combo: player.combo,
            alive: player.alive,
            finished: player.finished,
            progress: player.progress,
          },
        });

        finishRoomIfNeeded(room);
        return;
      }

      if (type === 'room:attack' && room.status === 'playing') {
        const word = sanitizeString(msg.word, '', 24);
        if (!word) return;
        broadcast(room, {
          type: 'room:attack',
          fromId: player.id,
          fromName: player.name,
          word,
        });
        return;
      }

      if (type === 'room:rematch' && player.isHost && room.status === 'finished') {
        room.status = 'waiting';
        room.startedAt = null;
        for (const p of room.players.values()) {
          p.score = 0;
          p.wpm = 0;
          p.accuracy = 100;
          p.lives = room.mode === 'time_attack' ? 99 : 5;
          p.wordsDestroyed = 0;
          p.combo = 0;
          p.alive = true;
          p.finished = false;
          p.progress = 0;
          p.ready = p.isHost;
        }
        broadcast(room, { type: 'room:updated', room: serializeRoom(room) });
      }
    });

    ws.on('close', () => cleanupPlayer(ws));
    ws.on('error', () => cleanupPlayer(ws));
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PulseType server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
