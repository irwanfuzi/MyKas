import { useEffect, useRef } from 'react';
import { triggerHaptic } from './context';

type BackEntry = {
  id: symbol;
  onBack: () => void;
};

const BACK_COOLDOWN_MS = 280;
const CLEANUP_DEBOUNCE_MS = 140;
const IGNORE_POPSTATE_TTL_MS = 300;
const HASH_PREFIX = '#mk-';

const actionStack: BackEntry[] = [];
const screenStack: BackEntry[] = [];

let isGlobalListenerAttached = false;
let edgeSwipeStart: { x: number; y: number } | null = null;
let lastBackExecutedAt = 0;
let historyGuardDepth = 0;
let guardSequence = 0;
let ignoredPopStateCount = 0;
let ignorePopStateResetTimer: ReturnType<typeof setTimeout> | null = null;
let cleanupTimer: ReturnType<typeof setTimeout> | null = null;

function getTotalLayers(): number {
  return actionStack.length + screenStack.length;
}

function hasAnyBackLayer(): boolean {
  return getTotalLayers() > 0;
}

function isDesktopViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: fine)').matches && window.innerWidth >= 1024
  );
}

function isInCooldown(): boolean {
  return Date.now() - lastBackExecutedAt < BACK_COOLDOWN_MS;
}

function markBackExecuted() {
  lastBackExecutedAt = Date.now();
}

function cancelPendingCleanup() {
  if (cleanupTimer !== null) {
    clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }
}

function markIgnoreNextPopState() {
  ignoredPopStateCount += 1;
  if (ignorePopStateResetTimer !== null) {
    clearTimeout(ignorePopStateResetTimer);
  }
  ignorePopStateResetTimer = setTimeout(() => {
    ignorePopStateResetTimer = null;
    ignoredPopStateCount = 0;
  }, IGNORE_POPSTATE_TTL_MS);
}

function buildCleanBaseUrl(): string {
  const { pathname, search } = window.location;
  return `${pathname}${search}`;
}

/**
 * Mendorong entri history dengan fragment hash unik (#mk-N).
 * Chromium / Android WebAPK memperlakukan perubahan hash sebagai navigasi
 * dokumen tersendiri sehingga TIDAK PERNAH ditandai "skippable" oleh
 * History Manipulation Intervention meskipun swipe-back dilakukan beruntun.
 */
function pushHashGuard() {
  if (typeof window === 'undefined') return;
  cancelPendingCleanup();

  guardSequence += 1;
  const base = buildCleanBaseUrl();
  window.history.pushState(
    { mykasBackGuard: true, seq: guardSequence },
    '',
    `${base}${HASH_PREFIX}${guardSequence}`
  );
  historyGuardDepth += 1;
}

function ensureMinimumOneGuard() {
  if (typeof window === 'undefined') return;
  if (!hasAnyBackLayer()) return;

  if (
    historyGuardDepth <= 0 ||
    !window.location.hash.startsWith(HASH_PREFIX)
  ) {
    pushHashGuard();
  }
}

function scheduleGuardCleanupIfEmpty() {
  if (typeof window === 'undefined') return;
  cancelPendingCleanup();

  if (hasAnyBackLayer()) return;

  cleanupTimer = setTimeout(() => {
    cleanupTimer = null;
    if (hasAnyBackLayer()) return;

    if (historyGuardDepth > 0) {
      const stepsToUnwind = historyGuardDepth;
      historyGuardDepth = 0;
      markIgnoreNextPopState();
      window.history.go(-stepsToUnwind);
    } else if (window.location.hash.startsWith(HASH_PREFIX)) {
      window.history.replaceState(null, '', buildCleanBaseUrl());
    }
  }, CLEANUP_DEBOUNCE_MS);
}

export function executeSingleStepBack(fromPopState = false): boolean {
  if (isInCooldown()) {
    if (fromPopState && hasAnyBackLayer()) {
      ensureMinimumOneGuard();
    }
    return true;
  }

  // Prioritas 1: Tutup / batalkan aksi atau overlay paling atas (BottomSheet, fokus input, dll.)
  if (actionStack.length > 0) {
    const topAction = actionStack.pop();
    if (!topAction) return false;

    markBackExecuted();
    triggerHaptic(10);
    topAction.onBack();

    if (hasAnyBackLayer()) {
      ensureMinimumOneGuard();
    } else {
      scheduleGuardCleanupIfEmpty();
    }
    return true;
  }

  // Prioritas 2: Mundur tepat 1 layar sebelumnya
  if (screenStack.length > 0) {
    const topScreen = screenStack[screenStack.length - 1];
    if (!topScreen) return false;

    markBackExecuted();
    triggerHaptic(10);
    topScreen.onBack();

    if (hasAnyBackLayer()) {
      ensureMinimumOneGuard();
    } else {
      scheduleGuardCleanupIfEmpty();
    }
    return true;
  }

  return false;
}

function handleGlobalPopState(event: PopStateEvent) {
  if (ignoredPopStateCount > 0) {
    ignoredPopStateCount -= 1;
    if (ignoredPopStateCount === 0 && ignorePopStateResetTimer !== null) {
      clearTimeout(ignorePopStateResetTimer);
      ignorePopStateResetTimer = null;
    }
    if (!hasAnyBackLayer() && window.location.hash.startsWith(HASH_PREFIX)) {
      window.history.replaceState(null, '', buildCleanBaseUrl());
    }
    event.stopImmediatePropagation();
    return;
  }

  historyGuardDepth = Math.max(0, historyGuardDepth - 1);

  if (!hasAnyBackLayer()) {
    if (window.location.hash.startsWith(HASH_PREFIX)) {
      window.history.replaceState(null, '', buildCleanBaseUrl());
    }
    return;
  }

  event.stopImmediatePropagation();
  executeSingleStepBack(true);
}

function handleGlobalTouchStart(event: TouchEvent) {
  if (
    isDesktopViewport() ||
    !hasAnyBackLayer() ||
    event.touches.length !== 1
  ) {
    edgeSwipeStart = null;
    return;
  }

  const touch = event.touches[0];
  const vw = window.innerWidth;
  // Mendukung gestur tepi kiri maupun tepi kanan layar
  if (touch.clientX <= 48 || touch.clientX >= vw - 48) {
    edgeSwipeStart = { x: touch.clientX, y: touch.clientY };
  } else {
    edgeSwipeStart = null;
  }
}

function handleGlobalTouchEnd(event: TouchEvent) {
  if (!edgeSwipeStart) return;

  const touch = event.changedTouches[0];
  const dx = Math.abs(touch.clientX - edgeSwipeStart.x);
  const dy = Math.abs(touch.clientY - edgeSwipeStart.y);
  edgeSwipeStart = null;

  if (dx > 54 && dy < 56) {
    executeSingleStepBack(false);
  }
}

function handleGlobalTouchCancel() {
  edgeSwipeStart = null;
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined' || isGlobalListenerAttached) return;

  window.addEventListener('popstate', handleGlobalPopState, true);
  window.addEventListener('touchstart', handleGlobalTouchStart, {
    capture: true,
    passive: true
  });
  window.addEventListener('touchend', handleGlobalTouchEnd, {
    capture: true,
    passive: true
  });
  window.addEventListener('touchcancel', handleGlobalTouchCancel, {
    capture: true,
    passive: true
  });
  isGlobalListenerAttached = true;
}

function removeEntry(stack: BackEntry[], id: symbol) {
  const idx = stack.findIndex((entry) => entry.id === id);
  if (idx !== -1) {
    stack.splice(idx, 1);
  }

  if (!hasAnyBackLayer()) {
    scheduleGuardCleanupIfEmpty();
  }
}

export function registerBackAction(onCancel: () => void): () => void {
  ensureGlobalListeners();
  cancelPendingCleanup();

  const id = Symbol('mykas-back-action');
  actionStack.push({ id, onBack: onCancel });
  pushHashGuard();

  return () => {
    removeEntry(actionStack, id);
  };
}

export function registerScreenBack(onBack: () => void): () => void {
  ensureGlobalListeners();
  cancelPendingCleanup();

  const id = Symbol('mykas-screen-back');
  screenStack.push({ id, onBack });
  pushHashGuard();

  return () => {
    removeEntry(screenStack, id);
  };
}

export function hasActiveBackAction(): boolean {
  return actionStack.length > 0;
}

export function useBackAction(isActive: boolean, onCancel: () => void) {
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useEffect(() => {
    if (!isActive) return;
    return registerBackAction(() => cancelRef.current());
  }, [isActive]);
}

export function useScreenBack(isActive: boolean, onBack: () => void) {
  const backRef = useRef(onBack);
  backRef.current = onBack;

  useEffect(() => {
    if (!isActive) return;
    return registerScreenBack(() => backRef.current());
  }, [isActive]);
}
