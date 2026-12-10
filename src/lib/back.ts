import { useEffect, useRef } from 'react';
import { triggerHaptic } from './context';

type BackEntry = {
  id: symbol;
  onBack: () => void;
};

const BACK_COOLDOWN_MS = 300;
const CLEANUP_DEBOUNCE_MS = 160;
const IGNORE_POPSTATE_TTL_MS = 300;

const actionStack: BackEntry[] = [];
const screenStack: BackEntry[] = [];

let isGlobalListenerAttached = false;
let edgeSwipeStart: { x: number; y: number } | null = null;
let lastBackExecutedAt = 0;
let historyGuardDepth = 0;
let guardSequence = 0;
let hasFreshAnchorSinceLastPop = false;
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

function hasUserActivation(): boolean {
  if (typeof navigator === 'undefined') return true;
  const navWithActivation = navigator as Navigator & {
    userActivation?: { isActive?: boolean };
  };
  if (!navWithActivation.userActivation) return true;
  return Boolean(navWithActivation.userActivation.isActive);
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

/**
 * Dorong TEPAT SATU entri history non-skippable per gestur sentuh/klik aktif.
 * Chromium/Android PWA menandai pushState ke-2+ dalam satu gestur sebagai "skippable",
 * jadi kita selalu mendorong 1 anchor segar setiap kali user menyentuh layar.
 */
function armSingleGestureAnchor(force = false) {
  if (typeof window === 'undefined') return;
  if (!hasAnyBackLayer()) return;
  if (!hasUserActivation()) return;

  cancelPendingCleanup();

  if (hasFreshAnchorSinceLastPop && historyGuardDepth > 0 && !force) {
    return;
  }

  guardSequence += 1;
  window.history.pushState(
    { mykasBackGuard: true, seq: guardSequence },
    ''
  );
  historyGuardDepth += 1;
  hasFreshAnchorSinceLastPop = true;
}

function scheduleGuardCleanupIfEmpty() {
  if (typeof window === 'undefined') return;
  cancelPendingCleanup();

  if (hasAnyBackLayer() || historyGuardDepth <= 0) return;

  cleanupTimer = setTimeout(() => {
    cleanupTimer = null;
    if (!hasAnyBackLayer() && historyGuardDepth > 0) {
      const stepsToUnwind = historyGuardDepth;
      historyGuardDepth = 0;
      hasFreshAnchorSinceLastPop = false;
      markIgnoreNextPopState();
      window.history.go(-stepsToUnwind);
    }
  }, CLEANUP_DEBOUNCE_MS);
}

export function executeSingleStepBack(fromPopState = false): boolean {
  if (isInCooldown()) {
    return true;
  }

  // Prioritas 1: Tutup / batalkan aksi atau overlay paling atas (BottomSheet, fokus input, dll.)
  if (actionStack.length > 0) {
    const topAction = actionStack.pop();
    if (!topAction) return false;

    markBackExecuted();
    triggerHaptic(10);
    topAction.onBack();

    if (!hasAnyBackLayer()) {
      scheduleGuardCleanupIfEmpty();
    } else if (!fromPopState) {
      armSingleGestureAnchor(true);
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

    if (!hasAnyBackLayer()) {
      scheduleGuardCleanupIfEmpty();
    } else if (!fromPopState) {
      armSingleGestureAnchor(true);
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
    event.stopImmediatePropagation();
    return;
  }

  historyGuardDepth = Math.max(0, historyGuardDepth - 1);
  // Tandai bahwa anchor saat ini telah dikonsumsi oleh popstate;
  // sentuhan berikutnya (touchstart) akan langsung memasang 1 anchor non-skippable baru.
  hasFreshAnchorSinceLastPop = false;

  if (!hasAnyBackLayer()) {
    return;
  }

  event.stopImmediatePropagation();
  executeSingleStepBack(true);
}

function handleGlobalPointerOrTouchStart(
  x: number,
  y: number,
  isTouch: boolean,
  touchCount = 1
) {
  // Segera pasang 1 anchor non-skippable saat jari menyentuh layar
  // (berjalan sebelum Android Edge-Back Gesture menyelesaikan swipe dan memicu popstate)
  armSingleGestureAnchor(false);

  if (!isTouch || isDesktopViewport() || !hasAnyBackLayer() || touchCount !== 1) {
    edgeSwipeStart = null;
    return;
  }

  if (x <= 72) {
    edgeSwipeStart = { x, y };
  } else {
    edgeSwipeStart = null;
  }
}

function handleGlobalTouchStart(event: TouchEvent) {
  const touch = event.touches[0];
  handleGlobalPointerOrTouchStart(
    touch?.clientX ?? 999,
    touch?.clientY ?? 0,
    true,
    event.touches.length
  );
}

function handleGlobalPointerDown(event: PointerEvent) {
  if (event.pointerType === 'touch') return;
  handleGlobalPointerOrTouchStart(event.clientX, event.clientY, false, 1);
}

function handleGlobalTouchEnd(event: TouchEvent) {
  armSingleGestureAnchor(false);

  if (!edgeSwipeStart) return;

  const touch = event.changedTouches[0];
  const dx = touch.clientX - edgeSwipeStart.x;
  const dy = Math.abs(touch.clientY - edgeSwipeStart.y);
  edgeSwipeStart = null;

  if (dx > 54 && dy < 56) {
    executeSingleStepBack(false);
  }
}

function handleGlobalClick() {
  armSingleGestureAnchor(false);
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined' || isGlobalListenerAttached) return;

  window.addEventListener('popstate', handleGlobalPopState, true);
  window.addEventListener('touchstart', handleGlobalTouchStart, {
    capture: true,
    passive: true
  });
  window.addEventListener('pointerdown', handleGlobalPointerDown, {
    capture: true,
    passive: true
  });
  window.addEventListener('touchend', handleGlobalTouchEnd, {
    capture: true,
    passive: true
  });
  window.addEventListener('click', handleGlobalClick, {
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
  armSingleGestureAnchor(true);

  return () => {
    removeEntry(actionStack, id);
  };
}

export function registerScreenBack(onBack: () => void): () => void {
  ensureGlobalListeners();
  cancelPendingCleanup();

  const id = Symbol('mykas-screen-back');
  screenStack.push({ id, onBack });
  armSingleGestureAnchor(true);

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
