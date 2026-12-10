import { useEffect, useRef } from 'react';
import { triggerHaptic } from './context';

type BackEntry = {
  id: symbol;
  onBack: () => void;
};

const BACK_COOLDOWN_MS = 280;
const HASH_CLEAN_DEBOUNCE_MS = 80;
const HASH_PREFIX = '#mk-';

const actionStack: BackEntry[] = [];
const screenStack: BackEntry[] = [];

let isGlobalListenerAttached = false;
let edgeSwipeStart: { x: number; y: number } | null = null;
let lastBackExecutedAt = 0;
let guardSequence = 0;
let hashCleanTimer: ReturnType<typeof setTimeout> | null = null;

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

function cancelPendingHashClean() {
  if (hashCleanTimer !== null) {
    clearTimeout(hashCleanTimer);
    hashCleanTimer = null;
  }
}

function buildCleanBaseUrl(): string {
  const { pathname, search } = window.location;
  return `${pathname}${search}`;
}

function isOnGuardHash(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hash.startsWith(HASH_PREFIX);
}

/**
 * Mendorong entri history dengan fragment hash unik (#mk-N).
 * Hanya dipanggil saat ada gestur pengguna aktif atau ketika belum berada
 * di hash guard agar tidak membuat entri "skippable" di Chrome/Android PWA.
 */
function pushHashGuard() {
  if (typeof window === 'undefined') return;
  cancelPendingHashClean();

  guardSequence += 1;
  const base = buildCleanBaseUrl();
  window.history.pushState(
    { mykasBackGuard: true, seq: guardSequence },
    '',
    `${base}${HASH_PREFIX}${guardSequence}`
  );
}

/**
 * Membersihkan hash di tempat (replaceState) dengan debounce singkat agar tidak
 * menghapus hash saat transisi unmount -> mount antar subpage, dan TIDAK PERNAH
 * memanggil history.go() / history.back() agar PWA tidak pernah keluar ke homescreen.
 */
function scheduleCleanHashInPlace() {
  if (typeof window === 'undefined') return;
  cancelPendingHashClean();

  if (hasAnyBackLayer() || !isOnGuardHash()) return;

  hashCleanTimer = setTimeout(() => {
    hashCleanTimer = null;
    if (!hasAnyBackLayer() && isOnGuardHash()) {
      window.history.replaceState(null, '', buildCleanBaseUrl());
    }
  }, HASH_CLEAN_DEBOUNCE_MS);
}

export function executeSingleStepBack(fromPopState = false): boolean {
  if (isInCooldown()) {
    if (fromPopState && hasAnyBackLayer() && !isOnGuardHash()) {
      pushHashGuard();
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
      if (!isOnGuardHash()) {
        pushHashGuard();
      }
    } else {
      scheduleCleanHashInPlace();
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
      if (!isOnGuardHash()) {
        pushHashGuard();
      }
    } else {
      scheduleCleanHashInPlace();
    }
    return true;
  }

  return false;
}

function handleGlobalPopState(event: PopStateEvent) {
  if (!hasAnyBackLayer()) {
    scheduleCleanHashInPlace();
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
    scheduleCleanHashInPlace();
  }
}

export function registerBackAction(onCancel: () => void): () => void {
  ensureGlobalListeners();
  cancelPendingHashClean();

  const id = Symbol('mykas-back-action');
  actionStack.push({ id, onBack: onCancel });

  if (hasUserActivation() || !isOnGuardHash()) {
    pushHashGuard();
  }

  return () => {
    removeEntry(actionStack, id);
  };
}

export function registerScreenBack(onBack: () => void): () => void {
  ensureGlobalListeners();
  cancelPendingHashClean();

  const id = Symbol('mykas-screen-back');
  screenStack.push({ id, onBack });

  if (hasUserActivation() || !isOnGuardHash()) {
    pushHashGuard();
  }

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
