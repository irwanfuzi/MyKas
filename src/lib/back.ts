import { useEffect, useRef } from 'react';
import { triggerHaptic } from './context';

type BackEntry = {
  id: symbol;
  onBack: () => void;
};

const BACK_COOLDOWN_MS = 320;
const SENTINEL_CLEANUP_DELAY_MS = 60;

const actionStack: BackEntry[] = [];
const screenStack: BackEntry[] = [];

let isGlobalListenerAttached = false;
let edgeSwipeStart: { x: number; y: number } | null = null;
let lastBackExecutedAt = 0;
let ignoredPopStateCount = 0;
let hasActiveSentinel = false;
let sentinelCleanupTimer: ReturnType<typeof setTimeout> | null = null;

function hasAnyBackLayer(): boolean {
  return actionStack.length > 0 || screenStack.length > 0;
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

function cancelPendingSentinelCleanup() {
  if (sentinelCleanupTimer !== null) {
    clearTimeout(sentinelCleanupTimer);
    sentinelCleanupTimer = null;
  }
}

function ensureHistorySentinel() {
  if (typeof window === 'undefined') return;
  cancelPendingSentinelCleanup();

  if (!hasActiveSentinel && hasAnyBackLayer()) {
    window.history.pushState({ mykasBackGuard: true }, '');
    hasActiveSentinel = true;
  }
}

function scheduleSentinelCleanupIfEmpty() {
  if (typeof window === 'undefined') return;
  cancelPendingSentinelCleanup();

  if (hasAnyBackLayer() || !hasActiveSentinel) return;

  sentinelCleanupTimer = setTimeout(() => {
    sentinelCleanupTimer = null;
    if (!hasAnyBackLayer() && hasActiveSentinel) {
      hasActiveSentinel = false;
      ignoredPopStateCount += 1;
      window.history.back();
    }
  }, SENTINEL_CLEANUP_DELAY_MS);
}

export function executeSingleStepBack(fromPopState = false): boolean {
  if (isInCooldown()) {
    if (fromPopState && hasAnyBackLayer()) {
      ensureHistorySentinel();
    }
    return true;
  }

  if (actionStack.length > 0) {
    const topAction = actionStack.pop();
    if (!topAction) return false;

    markBackExecuted();
    triggerHaptic(10);
    topAction.onBack();

    if (hasAnyBackLayer()) {
      ensureHistorySentinel();
    } else {
      scheduleSentinelCleanupIfEmpty();
    }
    return true;
  }

  if (screenStack.length > 0) {
    const topScreen = screenStack[screenStack.length - 1];
    if (!topScreen) return false;

    markBackExecuted();
    triggerHaptic(10);
    topScreen.onBack();

    if (hasAnyBackLayer()) {
      ensureHistorySentinel();
    } else {
      scheduleSentinelCleanupIfEmpty();
    }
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

  hasActiveSentinel = false;

  if (!hasAnyBackLayer()) {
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
  window.addEventListener('touchstart', handleGlobalTouchStart, {
    passive: true
  });
  window.addEventListener('touchend', handleGlobalTouchEnd, { passive: true });
  isGlobalListenerAttached = true;
}

function removeEntry(stack: BackEntry[], id: symbol) {
  const idx = stack.findIndex((entry) => entry.id === id);
  if (idx !== -1) {
    stack.splice(idx, 1);
  }

  if (!hasAnyBackLayer()) {
    scheduleSentinelCleanupIfEmpty();
  }
}

export function registerBackAction(onCancel: () => void): () => void {
  ensureGlobalListeners();

  const id = Symbol('mykas-back-action');
  actionStack.push({ id, onBack: onCancel });
  ensureHistorySentinel();

  return () => {
    removeEntry(actionStack, id);
  };
}

export function registerScreenBack(onBack: () => void): () => void {
  ensureGlobalListeners();

  const id = Symbol('mykas-screen-back');
  screenStack.push({ id, onBack });
  ensureHistorySentinel();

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
