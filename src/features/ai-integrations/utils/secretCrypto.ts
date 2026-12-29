/**
 * secretCrypto.ts — Web Crypto AES-GCM encryption for BYOK API keys at rest.
 * Stores a non-extractable CryptoKey in IndexedDB when available so plaintext
 * API keys are never persisted in localStorage.
 */

const ENC_PREFIX = 'enc:v1:';
const KEY_DB_NAME = 'avni-studio-keystore';
const KEY_STORE_NAME = 'keys';
const KEY_ID = 'byok-aes-gcm-v1';

let cachedKeyPromise: Promise<CryptoKey> | null = null;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(KEY_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEY_STORE_NAME)) {
        db.createObjectStore(KEY_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open keystore'));
  });
}

async function getOrCreateAesKey(): Promise<CryptoKey> {
  if (cachedKeyPromise) return cachedKeyPromise;

  cachedKeyPromise = (async () => {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) throw new Error('Web Crypto subtle API unavailable');

    try {
      const db = await openKeyDb();
      const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
        const tx = db.transaction(KEY_STORE_NAME, 'readonly');
        const req = tx.objectStore(KEY_STORE_NAME).get(KEY_ID);
        req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      });
      if (existing) return existing;

      const generated = await subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        false, // non-extractable
        ['encrypt', 'decrypt']
      );

      const dbWrite = await openKeyDb();
      await new Promise<void>((resolve, reject) => {
        const tx = dbWrite.transaction(KEY_STORE_NAME, 'readwrite');
        tx.objectStore(KEY_STORE_NAME).put(generated, KEY_ID);
        tx.oncomplete = () => { dbWrite.close(); resolve(); };
        tx.onerror = () => { dbWrite.close(); reject(tx.error); };
      });
      return generated;
    } catch {
      // Fallback in-memory session key (e.g., Node/Vitest or restricted IndexedDB)
      return subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
  })();

  return cachedKeyPromise;
}

export function isEncryptedSecret(value: string): boolean {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

export async function encryptSecret(plaintext: string): Promise<string> {
  if (!plaintext || isEncryptedSecret(plaintext)) return plaintext;
  if (!globalThis.crypto?.subtle) return plaintext;

  const key = await getOrCreateAesKey();
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuf = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return `${ENC_PREFIX}${toBase64(iv)}:${toBase64(new Uint8Array(cipherBuf))}`;
}

export async function decryptSecret(stored: string): Promise<string> {
  if (!stored || !isEncryptedSecret(stored)) return stored;
  if (!globalThis.crypto?.subtle) return '';

  try {
    const payload = stored.slice(ENC_PREFIX.length);
    const [ivB64, cipherB64] = payload.split(':');
    if (!ivB64 || !cipherB64) return '';
    const key = await getOrCreateAesKey();
    const iv = fromBase64(ivB64);
    const cipher = fromBase64(cipherB64);
    const plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipher as BufferSource
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return '';
  }
}
