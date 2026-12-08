import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

export type PageTransitionKind = 'forward' | 'back' | 'content' | 'none';

export interface PageTransitionOptions {
  /** Arah bawaan jika belum ada intent navigasi eksplisit (misal saat subpage baru mount) */
  defaultKind?: Exclude<PageTransitionKind, 'none'>;
  /** Nonaktifkan seluruh transisi pada layar tertentu */
  disabled?: boolean;
  /**
   * Mode aman untuk halaman root ber-header penuh (seperti Beranda):
   * mematikan geser vertikal (forward) agar header menempel rapat di y=0,
   * namun tetap menjalankan animasi kembali (horizontal) & pergantian konten (fade).
   */
  rootSafeMode?: boolean;
  /** Aktifkan penyimpanan & pemulihan posisi scroll otomatis per kunci layar */
  preserveScroll?: boolean;
}

export interface PageTransitionResult {
  kind: PageTransitionKind;
  className: string;
  style: CSSProperties | undefined;
  animationKey: string;
}

export interface ContentTransitionResult {
  className: string;
  style: CSSProperties | undefined;
  animationKey: string;
}

/** Token durasi & kurva tenang standar MyKas Global Transition System */
export const PAGE_TRANSITION_DURATION_MS = 440;
export const CONTENT_TRANSITION_DURATION_MS = 320;
export const PAGE_TRANSITION_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

export const SHEET_TRANSITION_CONFIG = {
  enterDurationMs: 420,
  exitDurationMs: 400,
  unmountDelayMs: 440,
  enterEasing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  exitEasing: 'cubic-bezier(0.32, 0.72, 0, 1)'
} as const;

const RAPID_NAVIGATION_GUARD_MS = 120;
const INTENT_EXPIRY_MS = 900;

interface PendingTransitionIntent {
  id: number;
  kind: Exclude<PageTransitionKind, 'none'>;
  timestamp: number;
}

let intentSequence = 0;
let pendingIntent: PendingTransitionIntent | null = null;
let lastConsumedIntentId = 0;
let popstateListenerAttached = false;
const scrollPositionStore = new Map<string, number>();

function ensurePopstateTransitionListener(): void {
  if (popstateListenerAttached || typeof window === 'undefined') return;
  popstateListenerAttached = true;

  window.addEventListener(
    'popstate',
    () => {
      const now = Date.now();
      if (!pendingIntent || now - pendingIntent.timestamp > INTENT_EXPIRY_MS) {
        pendingIntent = {
          id: ++intentSequence,
          kind: 'back',
          timestamp: now
        };
      }
    },
    { capture: true }
  );
}

/** Tandai navigasi masuk ke halaman/subpage baru (Fade In + Slide Up 18px, 440ms tenang) */
export function markForwardTransition(): void {
  pendingIntent = {
    id: ++intentSequence,
    kind: 'forward',
    timestamp: Date.now()
  };
}

/** Tandai navigasi kembali / mundur layar (Slide Right 20px + Fade In, 440ms tenang) */
export function markBackTransition(): void {
  pendingIntent = {
    id: ++intentSequence,
    kind: 'back',
    timestamp: Date.now()
  };
}

/** Tandai perpindahan konten dalam halaman / tab yang sama (Fade murni 320ms tanpa geser) */
export function markContentTransition(): void {
  pendingIntent = {
    id: ++intentSequence,
    kind: 'content',
    timestamp: Date.now()
  };
}

function readAndConsumeIntent(): Exclude<PageTransitionKind, 'none'> | null {
  if (!pendingIntent) return null;
  if (pendingIntent.id === lastConsumedIntentId) {
    return pendingIntent.kind;
  }
  if (Date.now() - pendingIntent.timestamp > INTENT_EXPIRY_MS) {
    pendingIntent = null;
    return null;
  }
  lastConsumedIntentId = pendingIntent.id;
  return pendingIntent.kind;
}

/** Simpan posisi scroll vertikal untuk kunci halaman/tab tertentu */
export function saveRouteScroll(routeKey: string): void {
  if (typeof window === 'undefined' || !routeKey) return;
  scrollPositionStore.set(routeKey, window.scrollY || 0);
}

/** Pulihkan posisi scroll vertikal yang tersimpan untuk kunci halaman/tab tertentu */
export function restoreRouteScroll(routeKey: string, fallbackTop = 0): void {
  if (typeof window === 'undefined' || !routeKey) return;
  const savedY = scrollPositionStore.has(routeKey)
    ? (scrollPositionStore.get(routeKey) as number)
    : fallbackTop;

  window.requestAnimationFrame(() => {
    window.scrollTo({ top: savedY, behavior: 'auto' });
  });
}

/** Deteksi preferensi aksesibilitas prefers-reduced-motion secara reaktif */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setReduced(event.matches);
    };

    setReduced(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return reduced;
}

function resolveTransitionDescriptor(
  kind: PageTransitionKind,
  routeKey: string,
  cycle: number
): PageTransitionResult {
  const animationKey = `${routeKey}::${cycle}`;

  switch (kind) {
    case 'forward':
      return {
        kind,
        className: 'mk-page-forward',
        style: {
          animationDuration: `${PAGE_TRANSITION_DURATION_MS}ms`,
          animationTimingFunction: PAGE_TRANSITION_EASING,
          animationFillMode: 'both',
          willChange: 'transform, opacity'
        },
        animationKey
      };
    case 'back':
      return {
        kind,
        className: 'mk-page-back',
        style: {
          animationDuration: `${PAGE_TRANSITION_DURATION_MS}ms`,
          animationTimingFunction: PAGE_TRANSITION_EASING,
          animationFillMode: 'both',
          willChange: 'transform, opacity'
        },
        animationKey
      };
    case 'content':
      return {
        kind,
        className: 'mk-content-fade',
        style: {
          animationDuration: `${CONTENT_TRANSITION_DURATION_MS}ms`,
          animationTimingFunction: PAGE_TRANSITION_EASING,
          animationFillMode: 'both',
          willChange: 'opacity'
        },
        animationKey
      };
    default:
      return {
        kind: 'none',
        className: '',
        style: undefined,
        animationKey
      };
  }
}

/**
 * Hook transisi halaman global terpusat.
 * Otomatis memilih animasi Forward (Slide Up 18px + Fade), Back (Slide Right 20px + Fade),
 * atau Content (Fade murni), serta mencegah animasi ganda saat navigasi cepat.
 */
export function usePageTransition(
  routeKey: string,
  options: PageTransitionOptions = {}
): PageTransitionResult {
  const {
    defaultKind,
    disabled = false,
    rootSafeMode = false,
    preserveScroll = false
  } = options;
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    ensurePopstateTransitionListener();
  }, []);

  const stateRef = useRef<{
    lastKey: string | null;
    lastTimestamp: number;
    cycle: number;
    currentKind: PageTransitionKind;
  }>({
    lastKey: null,
    lastTimestamp: 0,
    cycle: 0,
    currentKind: 'none'
  });

  const computed = useMemo<PageTransitionResult>(() => {
    const now = Date.now();
    const prevKey = stateRef.current.lastKey;

    if (prevKey !== routeKey) {
      if (prevKey !== null && preserveScroll) {
        saveRouteScroll(prevKey);
      }

      const elapsed = now - stateRef.current.lastTimestamp;
      const isRapidDuplicate =
        prevKey !== null && elapsed < RAPID_NAVIGATION_GUARD_MS;

      const intent = readAndConsumeIntent();
      let resolvedKind: PageTransitionKind = 'none';

      if (!disabled && !prefersReducedMotion && !isRapidDuplicate) {
        const candidate = intent ?? defaultKind ?? null;
        if (candidate) {
          if (rootSafeMode && candidate === 'forward') {
            resolvedKind = 'content';
          } else {
            resolvedKind = candidate;
          }
        }
      }

      stateRef.current = {
        lastKey: routeKey,
        lastTimestamp: now,
        cycle: stateRef.current.cycle + 1,
        currentKind: resolvedKind
      };
    } else if (disabled || prefersReducedMotion) {
      stateRef.current.currentKind = 'none';
    }

    return resolveTransitionDescriptor(
      stateRef.current.currentKind,
      routeKey,
      stateRef.current.cycle
    );
  }, [
    routeKey,
    defaultKind,
    disabled,
    rootSafeMode,
    prefersReducedMotion,
    preserveScroll
  ]);

  useEffect(() => {
    if (!preserveScroll) return;
    if (computed.kind === 'back' || computed.kind === 'content') {
      restoreRouteScroll(routeKey, 0);
    } else if (computed.kind === 'forward') {
      restoreRouteScroll(routeKey, 0);
    }
  }, [routeKey, computed.kind, preserveScroll]);

  return computed;
}

/**
 * Hook transisi konten ringan di dalam halaman yang sama (Fade murni 320ms, tanpa layout shift).
 */
export function useContentTransition(
  contentKey: string,
  disabled = false
): ContentTransitionResult {
  const prefersReducedMotion = usePrefersReducedMotion();

  const stateRef = useRef<{
    lastKey: string | null;
    lastTimestamp: number;
    cycle: number;
    active: boolean;
  }>({
    lastKey: null,
    lastTimestamp: 0,
    cycle: 0,
    active: false
  });

  return useMemo<ContentTransitionResult>(() => {
    const now = Date.now();
    const prevKey = stateRef.current.lastKey;

    if (prevKey !== contentKey) {
      const isInitial = prevKey === null;
      const isRapid =
        !isInitial &&
        now - stateRef.current.lastTimestamp < RAPID_NAVIGATION_GUARD_MS;

      stateRef.current = {
        lastKey: contentKey,
        lastTimestamp: now,
        cycle: stateRef.current.cycle + 1,
        active: !isInitial && !disabled && !prefersReducedMotion && !isRapid
      };
    } else if (disabled || prefersReducedMotion) {
      stateRef.current.active = false;
    }

    const animationKey = `${contentKey}::${stateRef.current.cycle}`;

    if (!stateRef.current.active) {
      return {
        className: '',
        style: undefined,
        animationKey
      };
    }

    return {
      className: 'mk-content-fade',
      style: {
        animationDuration: `${CONTENT_TRANSITION_DURATION_MS}ms`,
        animationTimingFunction: PAGE_TRANSITION_EASING,
        animationFillMode: 'both',
        willChange: 'opacity'
      },
      animationKey
    };
  }, [contentKey, disabled, prefersReducedMotion]);
}
