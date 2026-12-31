import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Cpu,
  Monitor,
  Download,
  Globe,
  Database,
  WifiOff,
  Gamepad2,
  Volume2,
  RefreshCw,
  FileArchive,
  MousePointer2,
  Upload,
} from 'lucide-react';
import { GameSettings, PlayerProfile, ThemeConfig } from '../types';
import { wasmEngine, WasmRuntimeStatus } from '../utils/wasmEngine';
import {
  getStorageStats,
  idbCacheAsset,
  idbClearAll,
  StorageStats,
} from '../utils/indexedDb';
import { detectPlatformInfo, useGpuInfo, useOnlineStatus } from '../hooks/useHardware';
import { arcadeAudio } from '../utils/audio';
import { WORDS_EN } from '../data/words';
import { PWAInstallButton } from './PWAInstallButton';
import { downloadProjectZip } from '../utils/downloadZip';

interface WebRuntimeViewProps {
  theme: ThemeConfig;
  settings: GameSettings;
  profile: PlayerProfile;
  wsConnected: boolean;
  wsPingMs: number | null;
  gamepadName: string | null;
  onMeasurePing: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onImportProfile: (next: PlayerProfile) => void;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const WebRuntimeView: React.FC<WebRuntimeViewProps> = ({
  theme,
  settings,
  profile,
  wsConnected,
  wsPingMs,
  gamepadName,
  onMeasurePing,
  onUpdateSettings,
  onImportProfile,
}) => {
  const gpu = useGpuInfo();
  const isOnline = useOnlineStatus();
  const platform = detectPlatformInfo();

  const [wasmStatus, setWasmStatus] = useState<WasmRuntimeStatus>(() => wasmEngine.getStatus());
  const [storageStats, setStorageStats] = useState<StorageStats>({
    indexedDbAvailable: false,
    usageBytes: 0,
    quotaBytes: 0,
    sessionCount: 0,
    cachedAssetsCount: 0,
  });
  const [swState, setSwState] = useState<string>('Checking…');
  const [cacheNotice, setCacheNotice] = useState<string>('');
  const [zipLoading, setZipLoading] = useState(false);
  const pointerAreaRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshStats = async () => {
    const s = await getStorageStats();
    setStorageStats(s);
  };

  useEffect(() => {
    wasmEngine.init().then(setWasmStatus);
    refreshStats();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg?.active) setSwState('Active (Offline Ready)');
          else if (reg?.installing) setSwState('Installing…');
          else setSwState('Not registered yet');
        })
        .catch(() => setSwState('Unavailable'));
    } else {
      setSwState('Unsupported in browser');
    }
  }, []);

  const handleBenchmark = () => {
    wasmEngine.runBenchmark(200000);
    setWasmStatus({ ...wasmEngine.getStatus() });
  };

  const handleWarmAssetCache = async () => {
    await idbCacheAsset('word_banks_en', WORDS_EN);
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'REFRESH_CACHE' });
    }
    await refreshStats();
    setCacheNotice('Word banks & app shell refreshed in local cache.');
    window.setTimeout(() => setCacheNotice(''), 2600);
  };

  const handleClearCache = async () => {
    await idbClearAll();
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    await refreshStats();
    setCacheNotice('IndexedDB asset store & offline caches cleared.');
    window.setTimeout(() => setCacheNotice(''), 2600);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ profile, settings }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulsetype-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (parsed.profile && typeof parsed.profile.xp === 'number') {
          onImportProfile(parsed.profile as PlayerProfile);
          setCacheNotice('Save file restored from backup.');
        }
        if (parsed.settings) {
          onUpdateSettings(parsed.settings as Partial<GameSettings>);
        }
      } catch {
        setCacheNotice('Invalid save JSON file.');
      }
      window.setTimeout(() => setCacheNotice(''), 2600);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadZip = async () => {
    setZipLoading(true);
    try {
      const res = await downloadProjectZip();
      setCacheNotice(res.message);
    } finally {
      setZipLoading(false);
      window.setTimeout(() => setCacheNotice(''), 4000);
    }
  };

  const handleTestPointerLock = () => {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    } else {
      pointerAreaRef.current?.requestPointerLock?.();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-white tracking-tight">Local Web Runtime & Export</h2>
          <p className="text-sm text-slate-400">
            Live browser capabilities powering PulseType: sandboxed execution, WebAssembly, GPU shaders, IndexedDB, offline Service Worker, and hardware APIs.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <PWAInstallButton />
          <button
            onClick={handleDownloadZip}
            disabled={zipLoading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <FileArchive className="w-4 h-4" />
            {zipLoading ? 'Preparing ZIP…' : 'Download Game ZIP'}
          </button>
        </div>
      </div>

      {cacheNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-xs text-emerald-200">
          {cacheNotice}
        </div>
      )}

      {/* Downloadable ZIP Package Highlight */}
      <div
        className="p-6 rounded-2xl border flex flex-wrap items-center justify-between gap-4"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <div className="space-y-1 max-w-2xl">
          <h3 className="text-base font-bold text-white">Portable Local Web Bundle (pulsetype-game.zip)</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Includes the full React + Vite + WebAssembly + GPU Shader + IndexedDB + Service Worker + Express WebSocket source, PWA icons, and Flutter VS Code blueprint. Unzip anywhere and run <span className="font-mono text-sky-300">npm install && npm run dev</span>.
          </p>
        </div>
        <button
          onClick={handleDownloadZip}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-400/45 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          pulsetype-game.zip
        </button>
      </div>

      {/* 8-Feature Capabilities Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        {/* 1. Sandboxed Security */}
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <h3 className="text-sm font-bold text-white">1. Sandboxed Security</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Executes strictly inside the browser sandbox with zero access to local files, OS processes, or other tabs. Served with <span className="font-mono text-slate-200">nosniff</span>, <span className="font-mono text-slate-200">no-referrer</span>, and restricted Permissions-Policy headers.
          </p>
          <div className="pt-2 border-t flex items-center justify-between text-xs" style={{ borderColor: theme.border }}>
            <span className="text-slate-400">Secure Context (HTTPS / localhost)</span>
            <span className="font-mono font-semibold text-emerald-300">
              {platform.secureContext ? 'Active' : 'Standard'}
            </span>
          </div>
        </div>

        {/* 2. Near-Native Speed (WebAssembly) */}
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Cpu className="w-5 h-5 text-sky-400 shrink-0" />
              <h3 className="text-sm font-bold text-white">2. WebAssembly Scoring Engine</h3>
            </div>
            <button
              onClick={handleBenchmark}
              className="px-3 py-1 rounded-lg border text-xs font-semibold text-sky-200 hover:bg-sky-500/10 cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              Run Benchmark
            </button>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Live scoring, combo multipliers, and WPM math run through a compiled {wasmStatus.byteLength || 195}-byte binary Wasm module instantiated directly in memory.
          </p>
          <div className="pt-2 border-t grid grid-cols-3 gap-2 text-xs tabular-nums" style={{ borderColor: theme.border }}>
            <div>
              <span className="text-slate-500 block">Status</span>
              <span className="font-mono text-emerald-300 font-semibold">
                {wasmStatus.ready ? 'Compiled' : wasmStatus.supported ? 'Loading' : 'Fallback'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Compile</span>
              <span className="font-mono text-white">{wasmStatus.compileMs} ms</span>
            </div>
            <div>
              <span className="text-slate-500 block">200k Runs</span>
              <span className="font-mono text-sky-300">
                {wasmStatus.lastBenchmark
                  ? `${wasmStatus.lastBenchmark.wasmMs}ms vs ${wasmStatus.lastBenchmark.jsMs}ms`
                  : 'Click Run'}
              </span>
            </div>
          </div>
        </div>

        {/* 3. Direct GPU Access (WebGL & WebGPU) */}
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Monitor className="w-5 h-5 text-sky-400 shrink-0" />
              <h3 className="text-sm font-bold text-white">3. Direct GPU Access (WebGL / WebGPU)</h3>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <span>Shader</span>
              <input
                type="checkbox"
                checked={settings.gpuShadersEnabled}
                onChange={(e) => onUpdateSettings({ gpuShadersEnabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-400"
              />
            </label>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            The arena backdrop runs a custom GLSL fragment shader directly on your GPU for smooth atmospheric waves and perspective grid lighting.
          </p>
          <div className="pt-2 border-t space-y-1 text-xs" style={{ borderColor: theme.border }}>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Detected Backend</span>
              <span className="font-mono font-semibold text-sky-300">{gpu.backend}</span>
            </div>
            <p className="font-mono text-[11px] text-slate-500 truncate" title={gpu.renderer}>
              {gpu.renderer}
            </p>
          </div>
        </div>

        {/* 4. Cross-Platform Compatibility & Instant Play */}
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-emerald-400 shrink-0" />
            <h3 className="text-sm font-bold text-white">4 & 5. Instant Play & Cross-Platform</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Loads directly into RAM with zero installer required. Runs identically across Windows, macOS, Linux, and Chromebooks inside any modern browser runtime.
          </p>
          <div className="pt-2 border-t grid grid-cols-3 gap-2 text-xs tabular-nums" style={{ borderColor: theme.border }}>
            <div>
              <span className="text-slate-500 block">OS</span>
              <span className="font-mono text-white">{platform.os}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Browser</span>
              <span className="font-mono text-white truncate block">{platform.browser}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Hardware</span>
              <span className="font-mono text-sky-300">
                {platform.cores} cores{platform.memoryGb ? ` · ${platform.memoryGb}GB` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* 6. Client-Side Storage (IndexedDB) */}
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-amber-300 shrink-0" />
            <h3 className="text-sm font-bold text-white">6. Client-Side Storage (IndexedDB)</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Saves your player profile, session history, settings, and cached word banks locally in <span className="font-mono text-slate-200">pulsetype_db</span> inside your browser.
          </p>
          <div className="pt-2 border-t grid grid-cols-3 gap-2 text-xs tabular-nums" style={{ borderColor: theme.border }}>
            <div>
              <span className="text-slate-500 block">Storage Used</span>
              <span className="font-mono text-white">{formatBytes(storageStats.usageBytes)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Saved Runs</span>
              <span className="font-mono text-sky-300">{storageStats.sessionCount}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Cached Packs</span>
              <span className="font-mono text-emerald-300">{storageStats.cachedAssetsCount}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              <Download className="w-3.5 h-3.5" /> Export Save
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              <Upload className="w-3.5 h-3.5" /> Import Save
            </button>
            <input ref={fileInputRef} type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
            <button
              onClick={handleClearCache}
              className="px-3 py-1.5 rounded-lg border border-rose-500/35 text-xs font-medium text-rose-300 hover:bg-rose-500/10 cursor-pointer"
            >
              Clear Cache
            </button>
          </div>
        </div>

        {/* 7. Offline Capability (Service Worker) */}
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <WifiOff className="w-5 h-5 text-emerald-400 shrink-0" />
              <h3 className="text-sm font-bold text-white">7. Offline Capability (Service Worker)</h3>
            </div>
            <button
              onClick={handleWarmAssetCache}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border text-xs font-semibold text-sky-200 hover:bg-sky-500/10 cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              <RefreshCw className="w-3 h-3" /> Refresh Cache
            </button>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            App shell, icons, fonts, and gameplay assets are cached locally so solo modes keep running smoothly even when your internet disconnects.
          </p>
          <div className="pt-2 border-t grid grid-cols-2 gap-2 text-xs" style={{ borderColor: theme.border }}>
            <div>
              <span className="text-slate-500 block">Service Worker</span>
              <span className="font-mono text-emerald-300 font-semibold">{swState}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Network</span>
              <span className={`font-mono font-semibold ${isOnline ? 'text-sky-300' : 'text-amber-300'}`}>
                {isOnline ? 'Online' : 'Offline Mode'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 8. Native Hardware APIs */}
      <div
        className="p-6 rounded-2xl border space-y-4"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.border }}
      >
        <div className="flex items-center gap-2.5">
          <Gamepad2 className="w-5 h-5 text-sky-400" />
          <h3 className="text-base font-bold text-white">8. Native Hardware APIs</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border space-y-2" style={{ backgroundColor: theme.surfaceBg, borderColor: theme.border }}>
            <p className="text-xs font-semibold text-white">Gamepad API</p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {gamepadName ? gamepadName : 'Press any button on a USB/Bluetooth controller to trigger power-ups (A/B/X/Y).'}
            </p>
            <span className="text-[11px] font-mono text-emerald-300 block">
              {gamepadName ? 'Connected' : platform.gamepadSupported ? 'Ready' : 'Unsupported'}
            </span>
          </div>

          <div className="p-4 rounded-xl border space-y-2" style={{ backgroundColor: theme.surfaceBg, borderColor: theme.border }}>
            <p className="text-xs font-semibold text-white">Spatial Audio (Stereo)</p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Words on the left burst in your left ear; words on the right burst in your right ear.
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => arcadeAudio.testSpatialSweep()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold text-sky-200 hover:bg-sky-500/10 cursor-pointer"
                style={{ borderColor: theme.border }}
              >
                <Volume2 className="w-3 h-3" /> Test Sweep
              </button>
              <label className="text-[11px] text-slate-300 inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.spatialAudioEnabled}
                  onChange={(e) => onUpdateSettings({ spatialAudioEnabled: e.target.checked })}
                  className="accent-emerald-400"
                />
                On
              </label>
            </div>
          </div>

          <div className="p-4 rounded-xl border space-y-2" style={{ backgroundColor: theme.surfaceBg, borderColor: theme.border }}>
            <p className="text-xs font-semibold text-white">Pointer Lock</p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Locks cursor focus during intense arcade runs so stray clicks never leave the window. Press Esc to release.
            </p>
            <button
              ref={pointerAreaRef}
              onClick={handleTestPointerLock}
              disabled={!platform.pointerLockSupported}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold text-sky-200 hover:bg-sky-500/10 disabled:opacity-45 cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              <MousePointer2 className="w-3 h-3" /> Test Lock
            </button>
          </div>

          <div className="p-4 rounded-xl border space-y-2" style={{ backgroundColor: theme.surfaceBg, borderColor: theme.border }}>
            <p className="text-xs font-semibold text-white">WebSocket & WebRTC</p>
            <p className="text-[11px] text-slate-400 leading-relaxed tabular-nums">
              WS: {wsConnected ? 'Connected' : 'Offline'} · RTT: {wsPingMs !== null ? `${wsPingMs} ms` : '—'}<br />
              WebRTC: {platform.webRtcSupported ? 'Available' : 'Unavailable'}
            </p>
            <button
              onClick={onMeasurePing}
              disabled={!wsConnected}
              className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold text-sky-200 hover:bg-sky-500/10 disabled:opacity-45 cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              Measure Latency
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
