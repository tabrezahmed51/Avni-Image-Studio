import { useState, useEffect, useCallback } from 'react';

export interface HistoryItem {
  id: string;
  imageUrl: string;
  prompt: string;
  style: string;
  aspectRatio: string;
  createdAt: number; // Unix ms timestamp
}

const LEGACY_STORAGE_KEY = 'avni_creation_history';
const DB_NAME = 'avni-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'creation_history';
const RECORD_KEY = 'items';
const MAX_ITEMS = 50;

function openHistoryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function idbGetHistory(): Promise<HistoryItem[]> {
  const db = await openHistoryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(RECORD_KEY);
    req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as HistoryItem[]) : []);
    req.onerror = () => reject(req.error ?? new Error('Failed to read IndexedDB'));
    tx.oncomplete = () => db.close();
  });
}

async function idbSaveHistory(items: HistoryItem[]): Promise<void> {
  const db = await openHistoryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(items, RECORD_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to write IndexedDB'));
    };
  });
}

function loadLegacyStorage(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as HistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function useCreationHistory() {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from IndexedDB (with one-time migration from legacy localStorage)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let items = await idbGetHistory();
        const legacy = loadLegacyStorage();
        if (items.length === 0 && legacy.length > 0) {
          items = legacy.slice(0, MAX_ITEMS);
          await idbSaveHistory(items);
        }
        if (legacy.length > 0) {
          try { localStorage.removeItem(LEGACY_STORAGE_KEY); } catch { /* ignore */ }
        }
        if (!cancelled) {
          setHistory(items);
          setHydrated(true);
        }
      } catch {
        if (!cancelled) {
          setHistory(loadLegacyStorage());
          setHydrated(true);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Persist to IndexedDB whenever history changes after hydration
  useEffect(() => {
    if (!hydrated) return;
    idbSaveHistory(history).catch(() => {
      // Fallback if IndexedDB is blocked in private browsing
      try {
        localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(history.slice(0, 10)));
      } catch { /* quota exceeded */ }
    });
  }, [history, hydrated]);

  const addItem = useCallback(
    (item: Omit<HistoryItem, 'id' | 'createdAt'>) => {
      const newItem: HistoryItem = {
        ...item,
        id: crypto.randomUUID(),
        createdAt: Date.now(),
      };
      setHistory((prev) => [newItem, ...prev].slice(0, MAX_ITEMS));
    },
    []
  );

  const removeItem = useCallback((id: string) => {
    setHistory((prev) => prev.filter((h) => h.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    setHistory([]);
  }, []);

  return { history, addItem, removeItem, clearAll };
}
