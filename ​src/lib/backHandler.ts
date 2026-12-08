import { useEffect, useRef } from 'react';
import { triggerHaptic } from './context';

type BackEntry = {
  id: symbol;
  onBack: () => void;
  hasHistoryGuard: boolean;
};

const BACK_COOLDOWN_MS = 320;

const actionStack: BackEntry[] = [];
const screenStack: BackEntry[] = [];

let isGlobalListenerAttached = false;
let edgeSwipeStart: { x: number; y: number } | null = null;
let lastBackExecutedAt = 0;
let ignoredPopStateCount = 0;

function isDesktopViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(pointer: fine)').matches && window.innerWidth >= 1024;
}

function isInCooldown(): boolean {
  return Date.now() - lastBackExecutedAt < BACK_COOLDOWN_MS;
}

function markBackExecuted() {
  lastBackExecutedAt = Date.now();
}

function popHistoryGuardSilently() {
  if (typeof window === 'undefined') return;
  ignoredPopStateCount += 1;
  window.history.back();
}

/**
 * Menjalankan tepat 1 langkah mundur:
 * 1. Batalkan aksi/overlay paling atas (mode pilih, bottom sheet, modal).
 * 2. Jika tidak ada aksi aktif, mundur 1 layar sesuai tumpukan halaman.
 */
export function executeSingleStepBack(fromPopState = false): boolean {
  if (isInCooldown()) return true;

  // Prioritas 1: Batalkan aksi / overlay aktif paling atas
  if (actionStack.length > 0) {
    const topAction = actionStack.pop();
    if (!topAction) return false;

    markBackExecuted();
    triggerHaptic(10);

    if (!fromPopState && topAction.hasHistoryGuard) {
      topAction.hasHistoryGuard = false;
      popHistoryGuardSilently();
    } else {
      topAction.hasHistoryGuard = false;
    }

    topAction.onBack();
    return true;
  }

  // Prioritas 2: Mundur tepat 1 layar sebelumnya
  if (screenStack.length > 0) {
    const topScreen = screenStack[screenStack.length - 1];
    if (!topScreen) return false;

    markBackExecuted();
    triggerHaptic(10);

    if (!fromPopState && topScreen.hasHistoryGuard) {
      topScreen.hasHistoryGuard = false;
      popHistoryGuardSilently();
    } else {
      topScreen.hasHistoryGuard = false;
    }

    topScreen.onBack();
    return true;
  }

  return false;
}

function handleGlobalPopState(event: PopStateEvent) {
  if (ignoredPopStateCount > 0) {
    ignoredPopStateCount -= 1;
    event.stopImmediatePropagation();
    return;
  }

  if (actionStack.length === 0 && screenStack.length === 0) {
    return;
  }

  event.stopImmediatePropagation();
  executeSingleStepBack(true);
}

function handleGlobalTouchStart(event: TouchEvent) {
  if (
    isDesktopViewport() ||
    (actionStack.length === 0 && screenStack.length === 0) ||
    event.touches.length !== 1
  ) {
    edgeSwipeStart = null;
    return;
  }

  const touch = event.touches[0];
  if (touch.clientX <= 44) {
    edgeSwipeStart = { x: touch.clientX, y: touch.clientY };
  } else {
    edgeSwipeStart = null;
  }
}

function handleGlobalTouchEnd(event: TouchEvent) {
  if (!edgeSwipeStart) return;

  const touch = event.changedTouches[0];
  const dx = touch.clientX - edgeSwipeStart.x;
  const dy = Math.abs(touch.clientY - edgeSwipeStart.y);
  edgeSwipeStart = null;

  if (dx > 54 && dy < 56) {
    executeSingleStepBack(false);
  }
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined' || isGlobalListenerAttached) return;

  window.addEventListener('popstate', handleGlobalPopState, true);
  window.addEventListener('touchstart', handleGlobalTouchStart, { passive: true });
  window.addEventListener('touchend', handleGlobalTouchEnd, { passive: true });
  isGlobalListenerAttached = true;
}

function removeEntry(stack: BackEntry[], id: symbol) {
  const idx = stack.findIndex((entry) => entry.id === id);
  if (idx === -1) return;

  const [removed] = stack.splice(idx, 1);
  if (removed?.hasHistoryGuard) {
    removed.hasHistoryGuard = false;
    popHistoryGuardSilently();
  }
}

export function registerBackAction(onCancel: () => void): () => void {
  ensureGlobalListeners();

  const id = Symbol('mykas-back-action');
  let hasHistoryGuard = false;

  if (typeof window !== 'undefined') {
    window.history.pushState({ mykasBackLayer: 'action' }, '');
    hasHistoryGuard = true;
  }

  actionStack.push({ id, onBack: onCancel, hasHistoryGuard });

  return () => {
    removeEntry(actionStack, id);
  };
}

export function registerScreenBack(onBack: () => void): () => void {
  ensureGlobalListeners();

  const id = Symbol('mykas-screen-back');
  let hasHistoryGuard = false;

  if (typeof window !== 'undefined') {
    window.history.pushState({ mykasBackLayer: 'screen' }, '');
    hasHistoryGuard = true;
  }

  screenStack.push({ id, onBack, hasHistoryGuard });

  return () => {
    removeEntry(screenStack, id);
  };
}

export function hasActiveBackAction(): boolean {
  return actionStack.length > 0;
}

/**
 * Untuk membatalkan aksi/mode aktif (mode pilih, bottom sheet, modal, pencarian)
 * terlebih dahulu sebelum berpindah layar.
 */
export function useBackAction(isActive: boolean, onCancel: () => void) {
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useEffect(() => {
    if (!isActive) return;
    return registerBackAction(() => cancelRef.current());
  }, [isActive]);
}

/**
 * Untuk mendaftarkan langkah mundur 1 tingkat pada setiap subpage/layar
 * agar swipe-back dan tombol back sistem selalu bertahap tanpa melompati layar.
 */
export function useScreenBack(isActive: boolean, onBack: () => void) {
  const backRef = useRef(onBack);
  backRef.current = onBack;

  useEffect(() => {
    if (!isActive) return;
    return registerScreenBack(() => backRef.current());
  }, [isActive]);
}
