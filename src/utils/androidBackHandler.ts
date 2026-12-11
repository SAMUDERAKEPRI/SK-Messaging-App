import { useEffect, useRef } from 'react';
import type { MainNavTab } from '../components/ChatSidebar';

export const BACK_EXIT_CONFIRM_WINDOW_MS = 2000;

export type BackNavigationDecision =
  | { action: 'close_overlay' }
  | { action: 'close_chat_room' }
  | { action: 'switch_to_chats_tab' }
  | { action: 'prompt_exit' }
  | { action: 'exit_or_minimize' };

export interface BackNavigationContext {
  hasOverlay: boolean;
  isAuthenticated: boolean;
  isDesktopViewport: boolean;
  mobileView: 'list' | 'chat';
  activeMainTab: MainNavTab;
  lastExitPromptAt: number | null;
  nowMs: number;
}

interface OverlayEntry {
  id: number;
  close: () => void;
}

let nextOverlayId = 1;
const overlayStack: OverlayEntry[] = [];

export function registerBackOverlay(close: () => void): () => void {
  const id = nextOverlayId++;
  overlayStack.push({ id, close });
  return () => {
    const idx = overlayStack.findIndex((entry) => entry.id === id);
    if (idx >= 0) {
      overlayStack.splice(idx, 1);
    }
  };
}

export function hasRegisteredBackOverlay(): boolean {
  return overlayStack.length > 0;
}

export function consumeTopBackOverlay(): boolean {
  const top = overlayStack[overlayStack.length - 1];
  if (!top) return false;
  top.close();
  return true;
}

export function clearRegisteredBackOverlaysForTest(): void {
  overlayStack.length = 0;
}

export function useRegisterBackOverlay(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    return registerBackOverlay(() => {
      onCloseRef.current();
    });
  }, [isOpen]);
}

export function resolveBackNavigationDecision(
  ctx: BackNavigationContext
): BackNavigationDecision {
  // Prioritas 1: Tutup modal, dialog, viewer, atau drawer yang terbuka
  if (ctx.hasOverlay) {
    return { action: 'close_overlay' };
  }

  // Prioritas 2: Tutup ruang obrolan aktif di layar mobile dan kembali ke daftar Chat
  if (ctx.isAuthenticated && !ctx.isDesktopViewport && ctx.mobileView === 'chat') {
    return { action: 'close_chat_room' };
  }

  // Prioritas 3: Jika berada di tab selain Chat, kembali ke tab utama Chat
  if (ctx.isAuthenticated && ctx.activeMainTab !== 'chats') {
    return { action: 'switch_to_chats_tab' };
  }

  // Prioritas 4: Di layar utama daftar Chat -> konfirmasi keluar 2 detik sebelum minimize/exit
  if (
    ctx.lastExitPromptAt !== null &&
    ctx.nowMs - ctx.lastExitPromptAt <= BACK_EXIT_CONFIRM_WINDOW_MS
  ) {
    return { action: 'exit_or_minimize' };
  }

  return { action: 'prompt_exit' };
}
