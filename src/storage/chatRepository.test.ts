import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatRepository, DEFAULT_USER_PREFERENCES, STORAGE_KEY } from './chatRepository';

function createMemoryWindow(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
    store,
  };
}

test('ChatRepository memigrasikan data lama sk_chat_v3 ke smessaging_chat_v1 dengan aman', () => {
  const legacyPayload = {
    version: 3,
    session: {
      token: 'fb_user123',
      userId: 'user123',
      identityMethod: 'email',
      identityValue: 'nadia@samuderakepri.co.id',
      issuedAt: 1_700_000_000_000,
      expiresAt: 1_800_000_000_000,
      mode: 'firebase',
    },
    profile: {
      id: 'user123',
      displayName: 'Nadia Kusuma',
      bio: 'Redaksi Batam',
      role: 'member',
      status: 'active',
    },
    threads: [
      {
        id: 'chat_1',
        type: 'private',
        title: 'Tim Kepri',
        isOnline: true,
        lastSeenLabel: 'Online',
        unreadCount: 0,
        lastMessageAt: 1_700_000_001_000,
      },
    ],
    messages: [],
    contacts: {
      peer_1: { contactUid: 'peer_1', nickname: 'Raka Batam' },
    },
    activeThreadId: 'chat_1',
    networkState: 'online',
    preferences: {
      notificationsAndSound: false,
      showOnlineStatus: true,
      dataSaverMode: true,
      language: 'en',
    },
  };

  const mockWindow = createMemoryWindow({
    sk_chat_v3: JSON.stringify(legacyPayload),
  });
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = mockWindow;

  try {
    const repo = new ChatRepository();
    const state = repo.loadState();

    assert.equal(STORAGE_KEY, 'smessaging_chat_v1');
    assert.equal(state.session?.userId, 'user123');
    assert.equal(state.profile?.displayName, 'Nadia Kusuma');
    assert.equal(state.contacts?.peer_1?.nickname, 'Raka Batam');
    assert.equal(state.preferences?.notificationsAndSound, false);
    assert.equal(state.preferences?.dataSaverMode, true);
    assert.equal(state.preferences?.language, 'en');
    assert.ok(mockWindow.store.has('smessaging_chat_v1'));
    assert.equal(mockWindow.store.has('sk_chat_v3'), false);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('ChatRepository menggunakan fallback preferensi bahasa id saat JSON baru atau rusak', () => {
  const mockWindow = createMemoryWindow({
    smessaging_chat_v1: '{broken-json',
  });
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = mockWindow;

  try {
    const repo = new ChatRepository();
    const state = repo.loadState();
    assert.equal(state.session, null);
    assert.equal(state.preferences?.language, DEFAULT_USER_PREFERENCES.language);
    assert.ok(state.threads.length > 0);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('ChatRepository membersihkan sesi demo sk_autostart_demo_token atau simulasi_lokal secara otomatis saat mode Firebase aktif', () => {
  const staleDemoPayload = {
    version: 3,
    session: {
      token: 'sk_autostart_demo_token',
      userId: 'usr_demo_sk',
      identityMethod: 'anonymous',
      identityValue: 'ardiansyah@smessaging.app',
      issuedAt: 1_700_000_000_000,
      expiresAt: 1_800_000_000_000,
      mode: 'simulasi_lokal',
    },
    profile: {
      id: 'usr_demo_sk',
      displayName: 'Ardiansyah Putra',
      bio: 'Koordinator Produk · SMessaging',
      role: 'admin',
      status: 'active',
    },
    threads: [{ id: 't1', type: 'private', title: 'Demo', isOnline: true, lastSeenLabel: 'Online', unreadCount: 0, lastMessageAt: 1 }],
    messages: [],
    contacts: {},
    serverConfig: { mode: 'simulasi_lokal', firebaseProjectId: 'com-samuderakepri' },
  };

  const mockWindow = createMemoryWindow({
    smessaging_chat_v1: JSON.stringify(staleDemoPayload),
  });
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = mockWindow;

  try {
    const repo = new ChatRepository();
    const state = repo.loadState();
    assert.equal(state.session, null);
    assert.equal(state.profile, null);
    assert.equal(state.serverConfig.mode, 'firebase');
    assert.deepEqual(state.threads, []);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

