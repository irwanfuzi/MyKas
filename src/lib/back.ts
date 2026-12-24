import { useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { triggerHaptic } from './context';

type BackEntry = {
  id: symbol;
  onBack: () => void;
};

type EdgeSwipeState = {
  x: number;
  y: number;
  side: 'left' | 'right';
  startedAt: number;
};

interface CapacitorAppPluginLike {
  addListener?: (
    eventName: 'backButton',
    listenerFunc: (data?: { canGoBack?: boolean }) => void
  ) => Promise<{ remove: () => Promise<void> }> | { remove: () => void };
}

interface WindowWithCapacitor extends Window {
  Capacitor?: {
    Plugins?: {
      App?: CapacitorAppPluginLike;
    };
  };
  MyKasNative?: {
    syncSystemBars?: (statusHex: string, darkTheme: boolean) => void;
  };
  __mykasHandleNativeBack?: () => boolean;
}

const BACK_COOLDOWN_MS = 280;
const HASH_CLEAN_DEBOUNCE_MS = 80;
const HASH_PREFIX = '#mk-';
const EDGE_ZONE_PX = 48;
const SWIPE_MIN_DX_PX = 54;
const SWIPE_MAX_DY_PX = 56;
const SWIPE_MAX_DURATION_MS = 700;

const actionStack: BackEntry[] = [];
const screenStack: BackEntry[] = [];

let isGlobalListenerAttached = false;
let isNativeBackAttached = false;
let edgeSwipeStart: EdgeSwipeState | null = null;
let lastBackExecutedAt = 0;
let guardSequence = 0;
let hashCleanTimer: ReturnType<typeof setTimeout> | null = null;

function getTotalLayers(): number {
  return actionStack.length + screenStack.length;
}

function hasAnyBackLayer(): boolean {
  return getTotalLayers() > 0;
}

function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function hasNativeAndroidBackBridge(): boolean {
  if (typeof window === 'undefined' || !isAndroidNative()) return false;
  const win = window as WindowWithCapacitor;
  return Boolean(win.MyKasNative);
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

function pushHashGuard() {
  if (typeof window === 'undefined' || hasNativeAndroidBackBridge()) return;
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
 * Panggil secara sinkron di dalam handler klik (mis. openSubpage) saat userActivation aktif
 * agar setiap perpindahan subpage punya entri history non-skippable sendiri pada PWA/Mobile Web.
 */
export function pushBackGuardNow() {
  ensureGlobalListeners();
  pushHashGuard();
}

function scheduleCleanHashInPlace() {
  if (typeof window === 'undefined' || hasNativeAndroidBackBridge()) return;
  cancelPendingHashClean();

  if (hasAnyBackLayer() || !isOnGuardHash()) return;

  hashCleanTimer = setTimeout(() => {
    hashCleanTimer = null;
    if (!hasAnyBackLayer() && isOnGuardHash()) {
      window.history.replaceState(null, '', buildCleanBaseUrl());
    }
  }, HASH_CLEAN_DEBOUNCE_MS);
}

function isInteractiveSwipeTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('input[type="range"], [data-no-edge-back="true"]')) {
    return true;
  }
  return false;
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
  if (hasNativeAndroidBackBridge()) return;

  if (!hasAnyBackLayer()) {
    scheduleCleanHashInPlace();
    return;
  }

  event.stopImmediatePropagation();
  executeSingleStepBack(true);
}

function handleGlobalTouchStart(event: TouchEvent) {
  if (
    isAndroidNative() ||
    isDesktopViewport() ||
    !hasAnyBackLayer() ||
    event.touches.length !== 1 ||
    isInteractiveSwipeTarget(event.target)
  ) {
    edgeSwipeStart = null;
    return;
  }

  const touch = event.touches[0];
  const vw = window.innerWidth;

  if (touch.clientX <= EDGE_ZONE_PX) {
    edgeSwipeStart = {
      x: touch.clientX,
      y: touch.clientY,
      side: 'left',
      startedAt: Date.now()
    };
  } else if (touch.clientX >= vw - EDGE_ZONE_PX) {
    edgeSwipeStart = {
      x: touch.clientX,
      y: touch.clientY,
      side: 'right',
      startedAt: Date.now()
    };
  } else {
    edgeSwipeStart = null;
  }
}

function handleGlobalTouchEnd(event: TouchEvent) {
  if (!edgeSwipeStart) return;

  const start = edgeSwipeStart;
  edgeSwipeStart = null;

  if (Date.now() - start.startedAt > SWIPE_MAX_DURATION_MS) return;

  const touch = event.changedTouches[0];
  if (!touch) return;

  const rawDx = touch.clientX - start.x;
  const absDx = Math.abs(rawDx);
  const absDy = Math.abs(touch.clientY - start.y);

  // Pastikan arah swipe mengarah ke dalam layar (kiri -> kanan, atau kanan -> kiri)
  const isValidDirection =
    start.side === 'left' ? rawDx > SWIPE_MIN_DX_PX : rawDx < -SWIPE_MIN_DX_PX;

  if (isValidDirection && absDy < SWIPE_MAX_DY_PX && absDx > absDy * 1.35) {
    executeSingleStepBack(false);
  }
}

function handleGlobalTouchCancel() {
  edgeSwipeStart = null;
}

function attachNativeBackBridge() {
  if (typeof window === 'undefined') return;

  const win = window as WindowWithCapacitor;
  win.__mykasHandleNativeBack = () => {
    if (isInCooldown()) return true;
    if (!hasAnyBackLayer()) return false;
    return executeSingleStepBack(false);
  };

  if (isNativeBackAttached || !Capacitor.isNativePlatform()) {
    return;
  }

  const appPlugin = win.Capacitor?.Plugins?.App;
  if (!appPlugin || typeof appPlugin.addListener !== 'function') {
    return;
  }

  isNativeBackAttached = true;
  try {
    void appPlugin.addListener('backButton', () => {
      if (isInCooldown()) return;
      if (hasAnyBackLayer()) {
        executeSingleStepBack(false);
      }
    });
  } catch {
    isNativeBackAttached = false;
  }
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined') return;

  if (!isGlobalListenerAttached) {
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

  attachNativeBackBridge();
}

// Daftarkan bridge native segera saat modul dimuat
attachNativeBackBridge();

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

  if (!hasNativeAndroidBackBridge() && (hasUserActivation() || !isOnGuardHash())) {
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

  if (!hasNativeAndroidBackBridge() && !isOnGuardHash()) {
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
