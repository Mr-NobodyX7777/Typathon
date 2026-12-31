import { GameSettings, PlayerProfile, SessionResult } from '../types';

const DB_NAME = 'pulsetype_db';
const DB_VERSION = 1;

export interface StorageStats {
  indexedDbAvailable: boolean;
  usageBytes: number;
  quotaBytes: number;
  sessionCount: number;
  cachedAssetsCount: number;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv');
        }
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('assets')) {
          db.createObjectStore('assets', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function kvGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('kv', 'readonly');
      const req = tx.objectStore('kv').get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbSaveProfile(profile: PlayerProfile): Promise<void> {
  await kvSet('profile', profile);
}

export async function idbLoadProfile(): Promise<PlayerProfile | null> {
  return kvGet<PlayerProfile>('profile');
}

export async function idbSaveSettings(settings: GameSettings): Promise<void> {
  await kvSet('settings', settings);
}

export async function idbLoadSettings(): Promise<GameSettings | null> {
  return kvGet<GameSettings>('settings');
}

export async function idbSaveSession(session: SessionResult): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('sessions', 'readwrite');
      tx.objectStore('sessions').put(session);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbCacheAsset(key: string, payload: unknown): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('assets', 'readwrite');
      tx.objectStore('assets').put({ key, payload, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbClearAll(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(['kv', 'sessions', 'assets'], 'readwrite');
      tx.objectStore('kv').clear();
      tx.objectStore('sessions').clear();
      tx.objectStore('assets').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getStorageStats(): Promise<StorageStats> {
  const db = await openDb();
  let sessionCount = 0;
  let cachedAssetsCount = 0;

  if (db) {
    sessionCount = await new Promise<number>((resolve) => {
      try {
        const req = db.transaction('sessions', 'readonly').objectStore('sessions').count();
        req.onsuccess = () => resolve(req.result || 0);
        req.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
    cachedAssetsCount = await new Promise<number>((resolve) => {
      try {
        const req = db.transaction('assets', 'readonly').objectStore('assets').count();
        req.onsuccess = () => resolve(req.result || 0);
        req.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
  }

  let usageBytes = 0;
  let quotaBytes = 0;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage || 0;
      quotaBytes = est.quota || 0;
    } catch {
      // Ignore estimate errors
    }
  }

  return {
    indexedDbAvailable: Boolean(db),
    usageBytes,
    quotaBytes,
    sessionCount,
    cachedAssetsCount,
  };
}
