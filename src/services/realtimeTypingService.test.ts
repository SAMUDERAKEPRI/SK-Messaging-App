import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractActiveRtdbTyper,
  getRealtimeTypingPath,
  sanitizeRtdbKey,
  TYPING_IDLE_DEBOUNCE_MS,
  TYPING_STALE_WINDOW_MS,
} from './realtimeTypingService';

test('getRealtimeTypingPath menghasilkan path typing/{chatId}/{userId} yang aman untuk RTDB', () => {
  assert.equal(
    getRealtimeTypingPath('chat_123', 'uid_abc'),
    'typing/chat_123/uid_abc'
  );
  assert.equal(getRealtimeTypingPath('chat.room#1'), 'typing/chat_room_1');
  assert.equal(sanitizeRtdbKey('user[1]/a$b'), 'user_1__a_b');
  assert.equal(TYPING_IDLE_DEBOUNCE_MS, 1500);
});

test('extractActiveRtdbTyper mengabaikan status diri sendiri, false, dan entri kadaluarsa', () => {
  const now = 1_700_000_000_000;

  assert.deepEqual(
    extractActiveRtdbTyper(
      {
        me_uid: { isTyping: true, displayName: 'Saya', updatedAt: now },
        other_uid: false,
      },
      'me_uid',
      now
    ),
    { isTyping: false }
  );

  assert.deepEqual(
    extractActiveRtdbTyper(
      {
        other_uid: {
          isTyping: true,
          displayName: 'Nadia',
          updatedAt: now - TYPING_STALE_WINDOW_MS - 10,
        },
      },
      'me_uid',
      now
    ),
    { isTyping: false }
  );
});

test('extractActiveRtdbTyper mendukung format boolean maupun objek aktif dari pengguna lawan', () => {
  const now = 1_700_000_000_000;

  assert.deepEqual(
    extractActiveRtdbTyper(
      {
        me_uid: false,
        nadia_uid: {
          isTyping: true,
          displayName: 'Nadia Kusuma',
          updatedAt: now - 1000,
        },
      },
      'me_uid',
      now
    ),
    { isTyping: true, typingUserName: 'Nadia Kusuma' }
  );

  assert.deepEqual(
    extractActiveRtdbTyper(
      {
        raka_uid: true,
      },
      'me_uid',
      now
    ),
    { isTyping: true }
  );
});
