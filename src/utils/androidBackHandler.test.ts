import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACK_EXIT_CONFIRM_WINDOW_MS,
  clearRegisteredBackOverlaysForTest,
  consumeTopBackOverlay,
  hasRegisteredBackOverlay,
  registerBackOverlay,
  resolveBackNavigationDecision,
} from './androidBackHandler';

test('resolveBackNavigationDecision mengikuti urutan prioritas 1-4 dengan tepat', () => {
  // Prioritas 1: Overlay selalu didahulukan meskipun sedang di chat room atau tab lain
  assert.deepEqual(
    resolveBackNavigationDecision({
      hasOverlay: true,
      isAuthenticated: true,
      isDesktopViewport: false,
      mobileView: 'chat',
      activeMainTab: 'contacts',
      lastExitPromptAt: null,
      nowMs: 10_000,
    }),
    { action: 'close_overlay' }
  );

  // Prioritas 2: Ruang obrolan aktif di mobile kembali ke daftar chat
  assert.deepEqual(
    resolveBackNavigationDecision({
      hasOverlay: false,
      isAuthenticated: true,
      isDesktopViewport: false,
      mobileView: 'chat',
      activeMainTab: 'chats',
      lastExitPromptAt: null,
      nowMs: 10_000,
    }),
    { action: 'close_chat_room' }
  );

  // Prioritas 3: Tab selain Chat berpindah ke tab utama Chat
  for (const tab of ['contacts', 'calls', 'status', 'features'] as const) {
    assert.deepEqual(
      resolveBackNavigationDecision({
        hasOverlay: false,
        isAuthenticated: true,
        isDesktopViewport: false,
        mobileView: 'list',
        activeMainTab: tab,
        lastExitPromptAt: null,
        nowMs: 10_000,
      }),
      { action: 'switch_to_chats_tab' }
    );
  }

  // Prioritas 4a: Tekan pertama di layar utama Chat memicu prompt konfirmasi
  assert.deepEqual(
    resolveBackNavigationDecision({
      hasOverlay: false,
      isAuthenticated: true,
      isDesktopViewport: false,
      mobileView: 'list',
      activeMainTab: 'chats',
      lastExitPromptAt: null,
      nowMs: 10_000,
    }),
    { action: 'prompt_exit' }
  );

  // Prioritas 4b: Tekan kedua dalam 2 detik mengizinkan minimize/keluar
  assert.deepEqual(
    resolveBackNavigationDecision({
      hasOverlay: false,
      isAuthenticated: true,
      isDesktopViewport: false,
      mobileView: 'list',
      activeMainTab: 'chats',
      lastExitPromptAt: 10_000,
      nowMs: 10_000 + BACK_EXIT_CONFIRM_WINDOW_MS - 100,
    }),
    { action: 'exit_or_minimize' }
  );

  // Prioritas 4c: Lebih dari 2 detik memicu prompt ulang
  assert.deepEqual(
    resolveBackNavigationDecision({
      hasOverlay: false,
      isAuthenticated: true,
      isDesktopViewport: false,
      mobileView: 'list',
      activeMainTab: 'chats',
      lastExitPromptAt: 10_000,
      nowMs: 10_000 + BACK_EXIT_CONFIRM_WINDOW_MS + 100,
    }),
    { action: 'prompt_exit' }
  );
});

test('tumpukan overlay menutup elemen paling atas secara LIFO', () => {
  clearRegisteredBackOverlaysForTest();
  assert.equal(hasRegisteredBackOverlay(), false);

  const closedOrder: string[] = [];
  const removeFirst = registerBackOverlay(() => closedOrder.push('drawer'));
  const removeSecond = registerBackOverlay(() => closedOrder.push('modal'));

  assert.equal(hasRegisteredBackOverlay(), true);
  assert.equal(consumeTopBackOverlay(), true);
  assert.deepEqual(closedOrder, ['modal']);

  removeSecond();
  assert.equal(consumeTopBackOverlay(), true);
  assert.deepEqual(closedOrder, ['modal', 'drawer']);

  removeFirst();
  assert.equal(hasRegisteredBackOverlay(), false);
  assert.equal(consumeTopBackOverlay(), false);
});
