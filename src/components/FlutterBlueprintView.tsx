import React, { useState } from 'react';
import { Copy, Check, Terminal, FileCode2 } from 'lucide-react';
import { ThemeConfig } from '../types';

interface FlutterBlueprintViewProps {
  theme: ThemeConfig;
}

const FILES = [
  {
    id: 'pubspec',
    path: 'pubspec.yaml',
    label: 'Dependencies',
    code: `name: pulsetype_flutter
description: Falling-word neon typing arcade with smooth animations & multiplayer
publish_to: 'none'
version: 1.0.0+1

environment:
  sdk: '>=3.4.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter
  web_socket_channel: ^3.0.1
  shared_preferences: ^2.3.2
  fl_chart: ^0.69.0
  audioplayers: ^6.1.0
  google_fonts: ^6.2.1

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^4.0.0

flutter:
  uses-material-design: true`,
  },
  {
    id: 'engine',
    path: 'lib/game/falling_word_engine.dart',
    label: '60fps Engine & Particles',
    code: `import 'dart:math';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

class FallingWord {
  final String id;
  final String text;
  final bool isBoss;
  double xFraction; // 0.1 .. 0.9
  double y;
  double speed;
  int matchedCount;

  FallingWord({
    required this.id,
    required this.text,
    required this.xFraction,
    required this.y,
    required this.speed,
    this.isBoss = false,
    this.matchedCount = 0,
  });
}

class Particle {
  double x, y, vx, vy, life, maxLife, size;
  Color color;
  Particle({
    required this.x,
    required this.y,
    required this.vx,
    required this.vy,
    required this.life,
    required this.maxLife,
    required this.size,
    required this.color,
  });
}

class FallingWordController extends ChangeNotifier {
  final Random _rng = Random();
  final List<FallingWord> words = [];
  final List<Particle> particles = [];
  String? lockedWordId;

  int score = 0;
  int combo = 0;
  int lives = 5;
  int destroyed = 0;
  int correctChars = 0;
  int incorrectChars = 0;
  double elapsedSeconds = 0;
  double _spawnTimer = 0;

  double get wpm {
    final mins = max(0.05, elapsedSeconds / 60.0);
    return (correctChars / 5.0) / mins;
  }

  double get accuracy {
    final total = correctChars + incorrectChars;
    return total == 0 ? 100.0 : (correctChars / total) * 100.0;
  }

  void tick(double dt, double arenaWidth, double arenaHeight) {
    elapsedSeconds += dt;
    _spawnTimer += dt;

    if (_spawnTimer >= 1.5 && words.length < 8) {
      _spawnTimer = 0;
      const pool = ['flutter', 'widget', 'ticker', 'canvas', 'socket', 'stream', 'pulse'];
      final pick = pool[_rng.nextInt(pool.length)];
      words.add(FallingWord(
        id: 'w_\${DateTime.now().microsecondsSinceEpoch}',
        text: pick,
        xFraction: 0.14 + _rng.nextDouble() * 0.72,
        y: -24,
        speed: 58 + _rng.nextDouble() * 24,
      ));
    }

    final failY = arenaHeight - 40;
    words.removeWhere((w) {
      w.y += w.speed * dt;
      if (w.y >= failY) {
        lives = max(0, lives - 1);
        combo = 0;
        if (lockedWordId == w.id) lockedWordId = null;
        _burst(w.xFraction * arenaWidth, failY, const Color(0xFFF43F5E));
        return true;
      }
      return false;
    });

    for (final p in particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 180 * dt;
    }
    particles.removeWhere((p) => p.life >= p.maxLife);
    notifyListeners();
  }

  void onKeyChar(String ch, double arenaWidth) {
    FallingWord? target = lockedWordId == null
        ? null
        : words.cast<FallingWord?>().firstWhere(
            (w) => w?.id == lockedWordId,
            orElse: () => null,
          );

    if (target == null) {
      final matches = words
          .where((w) => w.text[0].toLowerCase() == ch.toLowerCase())
          .toList()
        ..sort((a, b) => b.y.compareTo(a.y));
      if (matches.isNotEmpty) {
        target = matches.first;
        lockedWordId = target.id;
      }
    }

    if (target == null) {
      incorrectChars++;
      combo = 0;
      notifyListeners();
      return;
    }

    if (target.text[target.matchedCount].toLowerCase() == ch.toLowerCase()) {
      correctChars++;
      target.matchedCount++;
      if (target.matchedCount >= target.text.length) {
        _burst(target.xFraction * arenaWidth, target.y + 18, const Color(0xFF38BDF8));
        words.remove(target);
        lockedWordId = null;
        destroyed++;
        combo++;
        final mult = combo >= 20 ? 4 : combo >= 12 ? 3 : combo >= 5 ? 2 : 1;
        score += target.text.length * 14 * mult;
      }
    } else {
      incorrectChars++;
      combo = 0;
    }
    notifyListeners();
  }

  void _burst(double x, double y, Color color) {
    for (int i = 0; i < 20; i++) {
      final a = (pi * 2 * i) / 20;
      final spd = 90 + _rng.nextDouble() * 140;
      particles.add(Particle(
        x: x,
        y: y,
        vx: cos(a) * spd,
        vy: sin(a) * spd,
        life: 0,
        maxLife: 0.45,
        size: 3.5,
        color: color,
      ));
    }
  }
}`,
  },
  {
    id: 'ws',
    path: 'lib/net/multiplayer_client.dart',
    label: 'WebSocket Multiplayer',
    code: `import 'dart:async';
import 'dart:convert';
import 'package:web_socket_channel/web_socket_channel.dart';

class MultiplayerClient {
  final String serverUrl; // e.g. ws://localhost:3000/ws (same server running here!)
  WebSocketChannel? _channel;
  final _eventsController = StreamController<Map<String, dynamic>>.broadcast();

  Stream<Map<String, dynamic>> get events => _eventsController.stream;

  MultiplayerClient(this.serverUrl);

  void connect() {
    _channel = WebSocketChannel.connect(Uri.parse(serverUrl));
    _channel!.stream.listen(
      (raw) {
        final decoded = jsonDecode(raw as String) as Map<String, dynamic>;
        _eventsController.add(decoded);
      },
      onDone: () => Future.delayed(const Duration(seconds: 2), connect),
      onError: (_) => Future.delayed(const Duration(seconds: 2), connect),
    );
  }

  void createRoom({
    required String playerName,
    String mode = 'survival',
    String difficulty = 'medium',
  }) {
    _send({
      'type': 'room:create',
      'playerName': playerName,
      'mode': mode,
      'difficulty': difficulty,
      'avatarColor': '#38BDF8',
    });
  }

  void joinRoom({required String code, required String playerName}) {
    _send({
      'type': 'room:join',
      'code': code.toUpperCase(),
      'playerName': playerName,
    });
  }

  void startMatch() => _send({'type': 'room:start'});

  void syncState({
    required int score,
    required int wpm,
    required int accuracy,
    required int lives,
    required int wordsDestroyed,
    required int combo,
    required bool alive,
    required bool finished,
    required double progress,
  }) {
    _send({
      'type': 'player:state',
      'score': score,
      'wpm': wpm,
      'accuracy': accuracy,
      'lives': lives,
      'wordsDestroyed': wordsDestroyed,
      'combo': combo,
      'alive': alive,
      'finished': finished,
      'progress': progress,
    });
  }

  void _send(Map<String, dynamic> payload) {
    _channel?.sink.add(jsonEncode(payload));
  }

  void dispose() {
    _channel?.sink.close();
    _eventsController.close();
  }
}`,
  },
  {
    id: 'main',
    path: 'lib/main.dart',
    label: 'Flutter Arena Shell',
    code: `import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'game/falling_word_engine.dart';

void main() => runApp(const PulseTypeApp());

class PulseTypeApp extends StatelessWidget {
  const PulseTypeApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'PulseType',
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark().copyWith(
        scaffoldBackgroundColor: const Color(0xFF060B14),
      ),
      home: const ArenaScreen(),
    );
  }
}

class ArenaScreen extends StatefulWidget {
  const ArenaScreen({super.key});
  @override
  State<ArenaScreen> createState() => _ArenaScreenState();
}

class _ArenaScreenState extends State<ArenaScreen>
    with SingleTickerProviderStateMixin {
  final controller = FallingWordController();
  late final Ticker _ticker;
  Duration _lastElapsed = Duration.zero;
  double _width = 900;
  double _height = 540;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker((elapsed) {
      final dt = (elapsed - _lastElapsed).inMicroseconds / 1e6;
      _lastElapsed = elapsed;
      if (dt > 0 && dt < 0.05) {
        controller.tick(dt, _width, _height);
      }
    })..start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Focus(
      autofocus: true,
      onKeyEvent: (node, event) {
        if (event is KeyDownEvent && event.character != null) {
          controller.onKeyChar(event.character!, _width);
          return KeyEventResult.handled;
        }
        return KeyEventResult.ignored;
      },
      child: Scaffold(
        body: LayoutBuilder(
          builder: (context, constraints) {
            _width = constraints.maxWidth;
            _height = constraints.maxHeight;
            return AnimatedBuilder(
              animation: controller,
              builder: (_, __) => Stack(
                children: [
                  CustomPaint(
                    size: Size(_width, _height),
                    painter: ParticlePainter(controller.particles),
                  ),
                  for (final w in controller.words)
                    Positioned(
                      left: (w.xFraction * _width) - 54,
                      top: w.y,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        decoration: BoxDecoration(
                          color: const Color(0xFF0C1424),
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(
                            color: w.id == controller.lockedWordId
                                ? const Color(0xFF38BDF8)
                                : const Color(0x3394A3B8),
                          ),
                        ),
                        child: RichText(
                          text: TextSpan(
                            style: const TextStyle(fontFamily: 'monospace', fontSize: 16),
                            children: [
                              TextSpan(
                                text: w.text.substring(0, w.matchedCount),
                                style: const TextStyle(color: Color(0xFF6EE7B7)),
                              ),
                              TextSpan(
                                text: w.text.substring(w.matchedCount),
                                style: const TextStyle(color: Colors.white),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}

class ParticlePainter extends CustomPainter {
  final List<Particle> particles;
  ParticlePainter(this.particles);

  @override
  void paint(Canvas canvas, Size size) {
    for (final p in particles) {
      final opacity = (1.0 - p.life / p.maxLife).clamp(0.0, 1.0);
      canvas.drawCircle(
        Offset(p.x, p.y),
        p.size * opacity,
        Paint()..color = p.color.withValues(alpha: opacity),
      );
    }
  }

  @override
  bool shouldRepaint(covariant ParticlePainter oldDelegate) => true;
}`,
  },
];

export const FlutterBlueprintView: React.FC<FlutterBlueprintViewProps> = ({ theme }) => {
  const [selectedId, setSelectedId] = useState('engine');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const current = FILES.find((f) => f.id === selectedId) || FILES[0];

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const setupCommands = `flutter create pulsetype_flutter
cd pulsetype_flutter
flutter pub add web_socket_channel shared_preferences fl_chart audioplayers google_fonts
code .
# In VS Code press F5 to run on Chrome, Windows, macOS, or Android emulator`;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-white tracking-tight">Flutter & VS Code Blueprint</h2>
        <p className="text-sm text-slate-400">
          Copy-ready Dart code to rebuild this exact 60fps falling-word engine in Flutter using VS Code. The WebSocket client connects directly to the same room protocol powering Multiplayer in this app.
        </p>
      </div>

      {/* Quick Start Commands */}
      <div
        className="p-5 rounded-2xl border space-y-3"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <span>VS Code Setup Commands</span>
          </div>
          <button
            onClick={() => copyText('cmds', setupCommands)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
            style={{ borderColor: theme.border }}
          >
            {copiedId === 'cmds' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedId === 'cmds' ? 'Copied' : 'Copy'}
          </button>
        </div>
        <pre className="p-4 rounded-xl bg-black/45 text-xs font-mono text-sky-200 overflow-x-auto leading-relaxed">
          {setupCommands}
        </pre>
      </div>

      {/* File Tabs + Code Viewer */}
      <div
        className="rounded-2xl border overflow-hidden"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b"
          style={{ borderColor: theme.border }}
        >
          <div className="flex flex-wrap gap-1.5">
            {FILES.map((file) => (
              <button
                key={file.id}
                onClick={() => setSelectedId(file.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedId === file.id
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5" />
                {file.path}
              </button>
            ))}
          </div>

          <button
            onClick={() => copyText(current.id, current.code)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
          >
            {copiedId === current.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedId === current.id ? 'Copied File' : 'Copy Code'}
          </button>
        </div>

        <pre className="p-5 bg-[#040811] text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed max-h-[520px]">
          {current.code}
        </pre>
      </div>
    </div>
  );
};
