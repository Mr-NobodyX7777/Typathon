import { useEffect, useRef, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface GpuInfo {
  backend: 'WebGPU' | 'WebGL 2' | 'WebGL 1' | 'Canvas 2D';
  renderer: string;
  webGpuSupported: boolean;
  webGl2Supported: boolean;
}

export interface PlatformInfo {
  os: string;
  browser: string;
  cores: number;
  memoryGb: number | null;
  pointerLockSupported: boolean;
  gamepadSupported: boolean;
  webRtcSupported: boolean;
  serviceWorkerSupported: boolean;
  wasmSupported: boolean;
  indexedDbSupported: boolean;
  secureContext: boolean;
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handlePrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useGpuInfo(): GpuInfo {
  const [info, setInfo] = useState<GpuInfo>({
    backend: 'Canvas 2D',
    renderer: 'Detecting…',
    webGpuSupported: false,
    webGl2Supported: false,
  });

  useEffect(() => {
    let active = true;
    (async () => {
      let webGpuSupported = false;
      const nav = navigator as Navigator & {
        gpu?: { requestAdapter: () => Promise<{ info?: { description?: string; vendor?: string } } | null> };
      };
      let gpuRenderer = '';
      if (nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
        try {
          const adapter = await nav.gpu.requestAdapter();
          if (adapter) {
            webGpuSupported = true;
            gpuRenderer = adapter.info?.description || adapter.info?.vendor || 'WebGPU Adapter';
          }
        } catch {
          // Ignore adapter probe failures
        }
      }

      const canvas = document.createElement('canvas');
      const gl2 = canvas.getContext('webgl2');
      const gl1 = gl2 || canvas.getContext('webgl');
      let renderer = gpuRenderer;
      if (!renderer && gl1) {
        const ext = gl1.getExtension('WEBGL_debug_renderer_info');
        if (ext) {
          renderer = String(gl1.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
        }
        if (!renderer) {
          renderer = String(gl1.getParameter(gl1.RENDERER) || 'Hardware GPU');
        }
      }

      if (!active) return;
      if (webGpuSupported) {
        setInfo({
          backend: 'WebGPU',
          renderer: renderer || 'WebGPU Compatible GPU',
          webGpuSupported: true,
          webGl2Supported: Boolean(gl2),
        });
      } else if (gl2) {
        setInfo({
          backend: 'WebGL 2',
          renderer: renderer || 'WebGL 2 GPU',
          webGpuSupported: false,
          webGl2Supported: true,
        });
      } else if (gl1) {
        setInfo({
          backend: 'WebGL 1',
          renderer: renderer || 'WebGL 1 GPU',
          webGpuSupported: false,
          webGl2Supported: false,
        });
      } else {
        setInfo({
          backend: 'Canvas 2D',
          renderer: 'Software 2D Fallback',
          webGpuSupported: false,
          webGl2Supported: false,
        });
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  return info;
}

export function detectPlatformInfo(): PlatformInfo {
  if (typeof navigator === 'undefined') {
    return {
      os: 'Unknown',
      browser: 'Unknown',
      cores: 1,
      memoryGb: null,
      pointerLockSupported: false,
      gamepadSupported: false,
      webRtcSupported: false,
      serviceWorkerSupported: false,
      wasmSupported: false,
      indexedDbSupported: false,
      secureContext: false,
    };
  }
  const ua = navigator.userAgent;
  let os = 'Desktop OS';
  if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Win/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Google Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  const navMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null;

  return {
    os,
    browser,
    cores: navigator.hardwareConcurrency || 1,
    memoryGb: navMem,
    pointerLockSupported: 'pointerLockElement' in document,
    gamepadSupported: typeof navigator.getGamepads === 'function',
    webRtcSupported: typeof RTCPeerConnection !== 'undefined',
    serviceWorkerSupported: 'serviceWorker' in navigator,
    wasmSupported: typeof WebAssembly === 'object',
    indexedDbSupported: typeof indexedDB !== 'undefined',
    secureContext: Boolean(window.isSecureContext),
  };
}

export function useGamepad(onButtonPress?: (buttonIndex: number) => void) {
  const [connectedName, setConnectedName] = useState<string | null>(null);
  const prevPressedRef = useRef<Record<number, boolean>>({});
  const callbackRef = useRef(onButtonPress);
  callbackRef.current = onButtonPress;

  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;

    const handleConnect = (e: GamepadEvent) => setConnectedName(e.gamepad.id);
    const handleDisconnect = () => setConnectedName(null);
    window.addEventListener('gamepadconnected', handleConnect);
    window.addEventListener('gamepaddisconnected', handleDisconnect);

    let raf = 0;
    const poll = () => {
      const pads = navigator.getGamepads();
      const pad = pads.find((p) => p && p.connected);
      if (pad) {
        if (connectedName !== pad.id) setConnectedName(pad.id);
        pad.buttons.forEach((btn, idx) => {
          const wasPressed = Boolean(prevPressedRef.current[idx]);
          if (btn.pressed && !wasPressed) {
            callbackRef.current?.(idx);
          }
          prevPressedRef.current[idx] = btn.pressed;
        });
      }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('gamepadconnected', handleConnect);
      window.removeEventListener('gamepaddisconnected', handleDisconnect);
    };
  }, [connectedName]);

  return { connectedName };
}
