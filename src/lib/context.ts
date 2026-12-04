import { useEffect, useState } from 'react';

export type DisplayContextType =
  | 'pwa'
  | 'mobile-web'
  | 'mobile-desktop-mode'
  | 'desktop-web';

export type LayoutMode = 'mobile' | 'desktop';

const STORAGE_PREFIX = 'mykas_ctx_v1';

function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    nav.standalone === true
  );
}

function isMobileUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
}

export function detectDisplayContext(): DisplayContextType {
  if (typeof window === 'undefined') return 'mobile-web';

  if (isStandalonePWA()) {
    return 'pwa';
  }

  const mobileUA = isMobileUserAgent();
  const hasTouch = navigator.maxTouchPoints > 1;
  const viewportWidth = window.innerWidth;

  if (mobileUA) {
    return viewportWidth >= 900 ? 'mobile-desktop-mode' : 'mobile-web';
  }

  if (hasTouch && viewportWidth < 768) {
    return 'mobile-web';
  }

  return 'desktop-web';
}

export function getLayoutMode(context: DisplayContextType): LayoutMode {
  return context === 'pwa' || context === 'mobile-web' ? 'mobile' : 'desktop';
}

export function getContextStorageKey(
  settingKey: string,
  context: DisplayContextType = detectDisplayContext()
): string {
  return `${STORAGE_PREFIX}:${context}:${settingKey}`;
}

export function readContextPreference<T>(
  settingKey: string,
  fallback: T,
  context: DisplayContextType = detectDisplayContext()
): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(getContextStorageKey(settingKey, context));
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeContextPreference<T>(
  settingKey: string,
  value: T,
  context: DisplayContextType = detectDisplayContext()
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getContextStorageKey(settingKey, context),
      JSON.stringify(value)
    );
  } catch {
    // Abaikan kuota penyimpanan penuh
  }
}

export function triggerHaptic(pattern: number | number[] = 10): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Abaikan perangkat tanpa dukungan vibrasi
    }
  }
}

/**
 * Memastikan aset gambar statis MyKas di-decode di memori sejak awal
 * agar tampil instan tanpa berkedip saat navigasi atau buka ulang PWA.
 */
export function preloadMyKasImages(paths: string[]): void {
  if (typeof window === 'undefined') return;
  paths.forEach((src) => {
    const img = new Image();
    img.src = src;
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {
        // Abaikan jika gambar belum tersedia di public
      });
    }
  });
}

export function useDisplayContext() {
  const [context, setContext] = useState<DisplayContextType>(() =>
    detectDisplayContext()
  );

  useEffect(() => {
    const handleEvaluate = () => {
      const next = detectDisplayContext();
      setContext((prev) => (prev !== next ? next : prev));
    };

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    window.addEventListener('resize', handleEvaluate);
    standaloneQuery.addEventListener('change', handleEvaluate);

    return () => {
      window.removeEventListener('resize', handleEvaluate);
      standaloneQuery.removeEventListener('change', handleEvaluate);
    };
  }, []);

  const layoutMode = getLayoutMode(context);

  return {
    context,
    layoutMode,
    isMobileLayout: layoutMode === 'mobile',
    isPWA: context === 'pwa'
  };
}
