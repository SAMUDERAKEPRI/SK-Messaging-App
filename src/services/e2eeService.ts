import type { ChatMessage, MessageE2eePayload } from '../types/messaging';

const E2EE_DB_NAME = 'smessaging_e2ee_v1';
const E2EE_STORE_NAME = 'device_keys';
const E2EE_LOCAL_STORAGE_PREFIX = 'smessaging_e2ee_key_v1_';
const E2EE_MAX_PUBLIC_KEY_LEN = 1024;
const E2EE_MAX_CIPHERTEXT_LEN = 8000;

export const ENCRYPTED_THREAD_PREVIEW_TEXT = 'Pesan terenkripsi';

export interface StoredDeviceE2eeKeyRecord {
  uid: string;
  publicKey: string;
  privateKeyJwk: JsonWebKey;
  createdAt: string;
}

export interface DecryptionResult {
  ok: boolean;
  text: string;
  reason?: 'unsupported' | 'missing_key' | 'invalid_payload' | 'decrypt_failed';
}

const memoryKeyStore = new Map<string, StoredDeviceE2eeKeyRecord>();
const derivedAesKeyCache = new Map<string, CryptoKey>();
const decryptedTextCache = new Map<string, string>();
const optimisticPlaintextCache = new Map<string, string>();
const pendingKeyGenerationByUid = new Map<string, Promise<StoredDeviceE2eeKeyRecord | null>>();

function getSubtleCrypto(): SubtleCrypto | null {
  try {
    const subtle = globalThis.crypto?.subtle;
    return subtle ?? null;
  } catch {
    return null;
  }
}

export function hasWebCryptoE2eeSupport(): boolean {
  return Boolean(getSubtleCrypto() && typeof globalThis.crypto?.getRandomValues === 'function');
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function isValidE2eePublicKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > E2EE_MAX_PUBLIC_KEY_LEN) return false;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    return (
      parsed.kty === 'EC' &&
      parsed.crv === 'P-256' &&
      typeof parsed.x === 'string' &&
      parsed.x.length >= 16 &&
      typeof parsed.y === 'string' &&
      parsed.y.length >= 16
    );
  } catch {
    return false;
  }
}

export function isValidE2eePayload(value: unknown): value is MessageE2eePayload {
  if (!value || typeof value !== 'object') return false;
  const raw = value as Record<string, unknown>;
  if (raw.v !== 1) return false;
  if (typeof raw.iv !== 'string' || !raw.iv || raw.iv.length > 64) return false;
  if (typeof raw.ct !== 'string' || !raw.ct || raw.ct.length > E2EE_MAX_CIPHERTEXT_LEN) {
    return false;
  }
  if (!isValidE2eePublicKey(raw.senderPublicKey)) return false;
  if (
    raw.recipientPublicKey !== undefined &&
    !isValidE2eePublicKey(raw.recipientPublicKey)
  ) {
    return false;
  }
  return true;
}

function openE2eeDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(E2EE_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(E2EE_STORE_NAME)) {
          db.createObjectStore(E2EE_STORE_NAME, { keyPath: 'uid' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readKeyRecordFromIndexedDb(
  uid: string
): Promise<StoredDeviceE2eeKeyRecord | null> {
  const db = await openE2eeDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(E2EE_STORE_NAME, 'readonly');
      const store = tx.objectStore(E2EE_STORE_NAME);
      const req = store.get(uid);
      req.onsuccess = () => {
        const val = req.result as StoredDeviceE2eeKeyRecord | undefined;
        db.close();
        if (
          val &&
          val.uid === uid &&
          isValidE2eePublicKey(val.publicKey) &&
          val.privateKeyJwk &&
          typeof val.privateKeyJwk === 'object'
        ) {
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeKeyRecordToIndexedDb(
  record: StoredDeviceE2eeKeyRecord
): Promise<void> {
  const db = await openE2eeDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(E2EE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(E2EE_STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function readKeyRecordFromLocalStorage(
  uid: string
): StoredDeviceE2eeKeyRecord | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`${E2EE_LOCAL_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDeviceE2eeKeyRecord;
    if (
      parsed &&
      parsed.uid === uid &&
      isValidE2eePublicKey(parsed.publicKey) &&
      parsed.privateKeyJwk &&
      typeof parsed.privateKeyJwk === 'object'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeKeyRecordToLocalStorage(record: StoredDeviceE2eeKeyRecord): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      `${E2EE_LOCAL_STORAGE_PREFIX}${record.uid}`,
      JSON.stringify(record)
    );
  } catch {
    // Abaikan jika kuota localStorage penuh atau diblokir oleh sandbox.
  }
}

async function persistDeviceKeyRecord(record: StoredDeviceE2eeKeyRecord): Promise<void> {
  memoryKeyStore.set(record.uid, record);
  writeKeyRecordToLocalStorage(record);
  await writeKeyRecordToIndexedDb(record);
}

export async function getDeviceE2eeKeyPair(
  uid: string
): Promise<StoredDeviceE2eeKeyRecord | null> {
  if (!uid) return null;
  const cached = memoryKeyStore.get(uid);
  if (cached && isValidE2eePublicKey(cached.publicKey)) {
    return cached;
  }

  const fromIdb = await readKeyRecordFromIndexedDb(uid);
  if (fromIdb) {
    memoryKeyStore.set(uid, fromIdb);
    writeKeyRecordToLocalStorage(fromIdb);
    return fromIdb;
  }

  const fromLs = readKeyRecordFromLocalStorage(uid);
  if (fromLs) {
    memoryKeyStore.set(uid, fromLs);
    await writeKeyRecordToIndexedDb(fromLs);
    return fromLs;
  }

  return null;
}

export async function ensureDeviceE2eeKeyPair(
  uid: string
): Promise<StoredDeviceE2eeKeyRecord | null> {
  if (!uid) return null;
  const existing = await getDeviceE2eeKeyPair(uid);
  if (existing) return existing;

  const inflight = pendingKeyGenerationByUid.get(uid);
  if (inflight) return inflight;

  const promise = (async (): Promise<StoredDeviceE2eeKeyRecord | null> => {
    const subtle = getSubtleCrypto();
    if (!subtle) return null;

    const generated = (await subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveBits']
    )) as CryptoKeyPair;

    const rawPublicJwk = await subtle.exportKey('jwk', generated.publicKey);
    const privateKeyJwk = await subtle.exportKey('jwk', generated.privateKey);
    const compactPublicKey = JSON.stringify({
      kty: rawPublicJwk.kty,
      crv: rawPublicJwk.crv,
      x: rawPublicJwk.x,
      y: rawPublicJwk.y,
    });

    if (!isValidE2eePublicKey(compactPublicKey)) {
      throw new Error('Gagal membuat kunci publik ECDH P-256 yang valid.');
    }

    const record: StoredDeviceE2eeKeyRecord = {
      uid,
      publicKey: compactPublicKey,
      privateKeyJwk,
      createdAt: new Date().toISOString(),
    };

    await persistDeviceKeyRecord(record);
    return record;
  })();

  pendingKeyGenerationByUid.set(uid, promise);
  try {
    return await promise;
  } catch {
    return null;
  } finally {
    if (pendingKeyGenerationByUid.get(uid) === promise) {
      pendingKeyGenerationByUid.delete(uid);
    }
  }
}

export async function getDevicePublicKey(uid: string): Promise<string | undefined> {
  const record = await ensureDeviceE2eeKeyPair(uid);
  return record?.publicKey;
}

async function deriveSharedAesKey(
  ownPrivateKeyJwk: JsonWebKey,
  ownPublicKeyStr: string,
  peerPublicKeyStr: string
): Promise<CryptoKey> {
  const cacheKey = `${ownPublicKeyStr}|${peerPublicKeyStr}`;
  const cached = derivedAesKeyCache.get(cacheKey);
  if (cached) return cached;

  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error('Web Crypto Subtle API tidak tersedia di perangkat ini.');
  }

  const peerJwk = JSON.parse(peerPublicKeyStr) as JsonWebKey;
  const ownPrivateKey = await subtle.importKey(
    'jwk',
    ownPrivateKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const peerPublicKey = await subtle.importKey(
    'jwk',
    {
      kty: peerJwk.kty,
      crv: peerJwk.crv,
      x: peerJwk.x,
      y: peerJwk.y,
      ext: true,
    },
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedBits = await subtle.deriveBits(
    { name: 'ECDH', public: peerPublicKey },
    ownPrivateKey,
    256
  );
  const hashedKeyMaterial = await subtle.digest('SHA-256', sharedBits);
  const aesKey = await subtle.importKey(
    'raw',
    hashedKeyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  if (derivedAesKeyCache.size > 200) {
    const oldest = derivedAesKeyCache.keys().next().value;
    if (oldest) derivedAesKeyCache.delete(oldest);
  }
  derivedAesKeyCache.set(cacheKey, aesKey);
  return aesKey;
}

export async function encryptPrivateTextMessage(params: {
  uid: string;
  peerPublicKey: string;
  plaintext: string;
}): Promise<MessageE2eePayload | null> {
  const subtle = getSubtleCrypto();
  if (!subtle || !params.plaintext || !isValidE2eePublicKey(params.peerPublicKey)) {
    return null;
  }

  const ownRecord = await ensureDeviceE2eeKeyPair(params.uid);
  if (!ownRecord) return null;

  const aesKey = await deriveSharedAesKey(
    ownRecord.privateKeyJwk,
    ownRecord.publicKey,
    params.peerPublicKey
  );

  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encodedText = new TextEncoder().encode(params.plaintext);
  const encryptedBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    aesKey,
    toArrayBuffer(encodedText)
  );

  const ct = bytesToBase64(new Uint8Array(encryptedBuffer));
  if (ct.length > E2EE_MAX_CIPHERTEXT_LEN) {
    throw new Error('Panjang ciphertext melebihi batas payload pesan.');
  }

  return {
    v: 1,
    iv: bytesToBase64(iv),
    ct,
    senderPublicKey: ownRecord.publicKey,
    recipientPublicKey: params.peerPublicKey,
  };
}

export async function decryptPrivateTextMessage(params: {
  uid: string;
  senderId: string;
  payload: MessageE2eePayload;
}): Promise<DecryptionResult> {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    return { ok: false, text: '', reason: 'unsupported' };
  }
  if (!isValidE2eePayload(params.payload)) {
    return { ok: false, text: '', reason: 'invalid_payload' };
  }

  const ownRecord = await getDeviceE2eeKeyPair(params.uid);
  if (!ownRecord) {
    return { ok: false, text: '', reason: 'missing_key' };
  }

  const cacheKey = `${params.uid}:${params.payload.iv}:${params.payload.ct.slice(0, 48)}`;
  const cachedText = decryptedTextCache.get(cacheKey);
  if (cachedText !== undefined) {
    return { ok: true, text: cachedText };
  }

  const isOwnSentMessage = params.senderId === params.uid;
  const candidatePeerKeys: string[] = [];

  if (isOwnSentMessage) {
    if (
      params.payload.recipientPublicKey &&
      isValidE2eePublicKey(params.payload.recipientPublicKey)
    ) {
      candidatePeerKeys.push(params.payload.recipientPublicKey);
    }
    if (params.payload.senderPublicKey !== params.payload.recipientPublicKey) {
      candidatePeerKeys.push(params.payload.senderPublicKey);
    }
  } else {
    candidatePeerKeys.push(params.payload.senderPublicKey);
    if (
      params.payload.recipientPublicKey &&
      params.payload.recipientPublicKey !== params.payload.senderPublicKey
    ) {
      candidatePeerKeys.push(params.payload.recipientPublicKey);
    }
  }

  const ivBytes = base64ToBytes(params.payload.iv);
  const ctBytes = base64ToBytes(params.payload.ct);

  for (const peerKey of candidatePeerKeys) {
    try {
      const aesKey = await deriveSharedAesKey(
        ownRecord.privateKeyJwk,
        ownRecord.publicKey,
        peerKey
      );
      const decryptedBuffer = await subtle.decrypt(
        { name: 'AES-GCM', iv: toArrayBuffer(ivBytes) },
        aesKey,
        toArrayBuffer(ctBytes)
      );
      const decoded = new TextDecoder().decode(decryptedBuffer);
      if (decryptedTextCache.size > 500) {
        const oldest = decryptedTextCache.keys().next().value;
        if (oldest) decryptedTextCache.delete(oldest);
      }
      decryptedTextCache.set(cacheKey, decoded);
      return { ok: true, text: decoded };
    } catch {
      // Coba kandidat kunci publik berikutnya bila perlu.
    }
  }

  return { ok: false, text: '', reason: 'decrypt_failed' };
}

export function rememberOptimisticPlaintext(
  clientTempId: string,
  plaintext: string
): void {
  if (!clientTempId || !plaintext) return;
  if (optimisticPlaintextCache.size > 200) {
    const oldest = optimisticPlaintextCache.keys().next().value;
    if (oldest) optimisticPlaintextCache.delete(oldest);
  }
  optimisticPlaintextCache.set(clientTempId, plaintext);
}

export function getRememberedOptimisticPlaintext(
  clientTempId: string
): string | undefined {
  return optimisticPlaintextCache.get(clientTempId);
}

export async function decryptMessageListForDisplay(
  uid: string,
  messages: ChatMessage[]
): Promise<ChatMessage[]> {
  if (!uid || messages.length === 0) return messages;
  return Promise.all(
    messages.map(async (msg) => {
      if (!msg.e2ee) return msg;

      const remembered = getRememberedOptimisticPlaintext(msg.clientTempId);
      const result = await decryptPrivateTextMessage({
        uid,
        senderId: msg.senderId,
        payload: msg.e2ee,
      });

      if (result.ok) {
        return {
          ...msg,
          text: result.text,
          e2eeDecryptionFailed: false,
        };
      }

      if (remembered !== undefined) {
        return {
          ...msg,
          text: remembered,
          e2eeDecryptionFailed: false,
        };
      }

      return {
        ...msg,
        text: '',
        e2eeDecryptionFailed: true,
      };
    })
  );
}

/**
 * Helper khusus pengujian unit untuk membersihkan cache kunci di memori.
 */
export function resetE2eeMemoryCachesForTest(): void {
  memoryKeyStore.clear();
  derivedAesKeyCache.clear();
  decryptedTextCache.clear();
  optimisticPlaintextCache.clear();
  pendingKeyGenerationByUid.clear();
}
