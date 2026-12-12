import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { triggerHaptic } from '../lib/context';
import { useAppLanguage } from '../lib/language';

export interface UpdateSnackbarProps {
  /**
   * Beri nilai true saat MkBottomNavBar sedang tampil agar snackbar
   * naik rapi di atas bottom navbar (Mobile + PWA).
   */
  hasBottomNav?: boolean;
  /**
   * Interval pengecekan update otomatis dalam milidetik (default: 5 menit).
   */
  checkIntervalMs?: number;
}

function extractEntryScriptSignature(html: string): string | null {
  const matches = html.match(/\/assets\/[^"'\s>]+\.js/g);
  if (!matches || matches.length === 0) return null;
  return Array.from(new Set(matches)).sort().join('|');
}

function getCurrentPageScriptSignature(): string | null {
  if (typeof document === 'undefined') return null;
  const scripts = Array.from(document.querySelectorAll('script[src]'))
    .map((el) => el.getAttribute('src') || '')
    .filter((src) => src.includes('/assets/') && src.endsWith('.js'));
  if (scripts.length === 0) return null;
  return Array.from(new Set(scripts)).sort().join('|');
}

export const UpdateSnackbar: React.FC<UpdateSnackbarProps> = ({
  hasBottomNav = false,
  checkIntervalMs = 5 * 60 * 1000
}) => {
  const { language } = useAppLanguage();

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [mounted, setMounted] = useState(false);

  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const initialSignatureRef = useRef<string | null>(null);
  const checkingRef = useRef(false);

  const shouldShow = updateAvailable && !dismissed;

  useEffect(() => {
    if (shouldShow) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, 340);
    return () => window.clearTimeout(timer);
  }, [shouldShow]);

  const checkForNewBuild = useCallback(async () => {
    if (typeof window === 'undefined' || checkingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    checkingRef.current = true;
    try {
      // 1. Cek pembaruan via Service Worker (PWA & Capacitor)
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          if (reg.waiting) {
            waitingWorkerRef.current = reg.waiting;
            setUpdateAvailable(true);
            return;
          }
          await reg.update().catch(() => {});
          if (reg.waiting) {
            waitingWorkerRef.current = reg.waiting;
            setUpdateAvailable(true);
            return;
          }
        }
      }

      // 2. Cek pembaruan via signature bundle JS terbaru di index.html
      if (!initialSignatureRef.current) {
        initialSignatureRef.current = getCurrentPageScriptSignature();
      }
      const currentSig = initialSignatureRef.current;
      if (!currentSig) return;

      const res = await fetch(`/index.html?t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache'
        }
      });
      if (!res.ok) return;

      const html = await res.text();
      const latestSig = extractEntryScriptSignature(html);
      if (latestSig && latestSig !== currentSig) {
        setUpdateAvailable(true);
      }
    } catch {
      // Abaikan jika jaringan sedang tidak stabil
    } finally {
      checkingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    initialSignatureRef.current = getCurrentPageScriptSignature();

    let regRef: ServiceWorkerRegistration | null = null;
    let handleUpdateFound: (() => void) | null = null;

    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.getRegistration().then((reg) => {
        if (!reg) return;
        regRef = reg;

        if (reg.waiting) {
          waitingWorkerRef.current = reg.waiting;
          setUpdateAvailable(true);
        }

        handleUpdateFound = () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              waitingWorkerRef.current = installing;
              setUpdateAvailable(true);
            }
          });
        };

        reg.addEventListener('updatefound', handleUpdateFound);
      });
    }

    const initialCheckTimer = window.setTimeout(() => {
      void checkForNewBuild();
    }, 3500);

    const intervalId = window.setInterval(() => {
      void checkForNewBuild();
    }, checkIntervalMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForNewBuild();
      }
    };

    const handleOnline = () => {
      void checkForNewBuild();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    return () => {
      window.clearTimeout(initialCheckTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      if (regRef && handleUpdateFound) {
        regRef.removeEventListener('updatefound', handleUpdateFound);
      }
    };
  }, [checkForNewBuild, checkIntervalMs]);

  const handleApplyUpdate = async () => {
    if (isUpdating) return;
    triggerHaptic([10, 24, 12]);
    setIsUpdating(true);

    try {
      // Aktifkan Service Worker baru jika sedang menunggu
      const waiting = waitingWorkerRef.current;
      if (waiting) {
        waiting.postMessage({ type: 'SKIP_WAITING' });
      }

      // Bersihkan hanya cache kode/bundle lama (jangan sentuh localStorage & aset gambar statis)
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((key) => !/image|img|mykas-assets/i.test(key))
            .map((key) => caches.delete(key))
        );
      }
    } catch {
      // Tetap lanjutkan reload meskipun pembersihan cache gagal
    }

    window.setTimeout(() => {
      window.location.reload();
    }, 180);
  };

  const handleDismiss = () => {
    triggerHaptic(6);
    setDismissed(true);
  };

  if (!mounted) return null;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      style={{
        bottom: hasBottomNav
          ? 'calc(70 * var(--u) + var(--sab))'
          : 'calc(16 * var(--u) + var(--sab))'
      }}
      className="fixed inset-x-0 z-[70] px-[calc(16*var(--u))] flex justify-center pointer-events-none select-none"
    >
      <div
        role="status"
        aria-live="polite"
        style={{
          transform: shouldShow
            ? 'translate3d(0, 0, 0) scale(1)'
            : 'translate3d(0, 18px, 0) scale(0.97)',
          opacity: shouldShow ? 1 : 0,
          transition: shouldShow
            ? 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out'
            : 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1), opacity 200ms ease-in'
        }}
        className="pointer-events-auto w-full max-w-[calc(420*var(--u))] rounded-[calc(10*var(--u))] bg-[#0F172A] text-white px-[calc(14*var(--u))] py-[calc(11*var(--u))] shadow-[0_8px_24px_rgba(15,23,42,0.22)] flex items-center justify-between gap-[calc(10*var(--u))] will-change-[transform,opacity]"
      >
        <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
          <span className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-full bg-[#F28C0F]/20 text-[#F28C0F] flex items-center justify-center shrink-0">
            <RefreshCw
              className={`w-[calc(15*var(--u))] h-[calc(15*var(--u))] ${
                isUpdating ? 'animate-spin' : ''
              }`}
              strokeWidth={2.2}
            />
          </span>

          <div className="min-w-0">
            <p className="text-[calc(12.5*var(--u))] font-semibold text-white leading-tight truncate">
              {language === 'id'
                ? 'Pembaruan MyKas tersedia'
                : 'MyKas update available'}
            </p>
            <p className="text-[calc(11*var(--u))] text-white/75 leading-tight mt-[calc(2*var(--u))] truncate">
              {language === 'id'
                ? 'Muat ulang untuk memakai versi terbaru.'
                : 'Reload to use the latest version.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => void handleApplyUpdate()}
            className="h-[calc(32*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(11.5*var(--u))] font-semibold disabled:opacity-60 transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
          >
            {isUpdating
              ? language === 'id'
                ? 'Memuat...'
                : 'Updating...'
              : language === 'id'
                ? 'Perbarui'
                : 'Update'}
          </button>

          <button
            type="button"
            disabled={isUpdating}
            onClick={handleDismiss}
            aria-label={language === 'id' ? 'Tutup' : 'Dismiss'}
            className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(6*var(--u))] bg-white/10 active:bg-white/20 text-white/80 flex items-center justify-center disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-90"
          >
            <X className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default UpdateSnackbar;
