import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { wasmEngine } from './utils/wasmEngine';

// Pre-warm WebAssembly scoring module immediately in memory
wasmEngine.init().catch(() => undefined);

// Register Service Worker for offline execution & instant repeat loads
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(<App />);
