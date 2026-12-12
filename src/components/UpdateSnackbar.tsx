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
   * Interval pengecekan ketersediaan update di latar belakang dalam milidetik (default: 5 menit).
   * Pembaruan hanya diterapkan secara manual saat pengguna menekan tombol Perbarui.
   */
  checkIntervalMs?: number;
}

type UpdateStage = 'idle' | 'downloading' | 'preparing' | 'applying';

function extractEntryScriptUrls(html: string): string[] {
  const matches = html.match(/\/assets\/[^"'\s>]+\.js/g);
  if (!matches || matches.length === 0) return [];
  return Array.from(new Set(matches)).sort();
}

function getCurrentPageScriptSignature(): string | null {
  if (typeof document === 'undefined') return null;
  const scripts = Array.from(document.querySelectorAll('script[src]'))
    .map((el) => el.getAttribute('src') || '')
    .filter((src) => src.includes('/assets/') && src.endsWith('.js'));
  if (scripts.length === 0) return null;
  return Array.from(new Set(scripts)).sort().join('|');
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export const UpdateSnackbar: React.FC<UpdateSnackbarProps> = ({
  hasBottomNav = false,
  checkIntervalMs = 5 * 60 * 1000
}) => {
  const { language } = useAppLanguage();

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateStage, setUpdateStage] = useState<UpdateStage>('idle');
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [mounted, setMounted] = useState(false);

  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const latestScriptUrlsRef = useRef<string[]>([]);
  const initialSignatureRef = useRef<string | null>(null);
  const checkingRef = useRef(false);

  const shouldShowSnackbar = updateAvailable && !dismissed && !isUpdating;

  useEffect(() => {
    if (shouldShowSnackbar || isUpdating) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, 340);
    return () => window.clearTimeout(timer);
  }, [isUpdating, shouldShowSnackbar]);

  const checkForNewBuild = useCallback(async () => {
    if (typeof window === 'undefined' || checkingRef.current || isUpdating) {
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    checkingRef.current = true;
    try {
      // 1. Cek pembaruan via Service Worker (PWA & Capacitor) tanpa auto-apply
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
      const latestUrls = extractEntryScriptUrls(html);
      const latestSig = latestUrls.length > 0 ? latestUrls.join('|') : null;
      if (latestSig && latestSig !== currentSig) {
        latestScriptUrlsRef.current = latestUrls;
        setUpdateAvailable(true);
      }
    } catch {
      // Abaikan jika jaringan sedang tidak stabil
    } finally {
      checkingRef.current = false;
    }
  }, [isUpdating]);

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
    setUpdateStage('downloading');
    setDownloadProgress(18);

    try {
      // Tahap 1: Pra-unduh bundle JS terbaru agar pemuatan ulang terasa instan
      const urlsToWarm = latestScriptUrlsRef.current;
      if (urlsToWarm.length > 0) {
        await Promise.all(
          urlsToWarm.map((url) =>
            fetch(url, { cache: 'reload' }).catch(() => {})
          )
        );
      }
      await waitMs(420);
      setDownloadProgress(56);
      setUpdateStage('preparing');

      // Tahap 2: Bersihkan hanya cache kode/bundle lama (jangan sentuh localStorage & aset gambar statis)
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((key) => !/image|img|mykas-assets/i.test(key))
            .map((key) => caches.delete(key))
        );
      }
      await waitMs(380);
      setDownloadProgress(86);
      setUpdateStage('applying');

      // Tahap 3: Aktifkan Service Worker baru jika sedang menunggu
      const waiting = waitingWorkerRef.current;
      if (waiting) {
        waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      await waitMs(360);
      setDownloadProgress(100);
      triggerHaptic(10);
    } catch {
      setDownloadProgress(100);
    }

    await waitMs(220);
    window.location.reload();
  };

  const handleDismiss = () => {
    triggerHaptic(6);
    setDismissed(true);
  };

  if (!mounted) return null;

  const stageTitle =
    updateStage === 'downloading'
      ? language === 'id'
        ? 'Mengunduh Pembaruan...'
        : 'Downloading Update...'
      : updateStage === 'preparing'
        ? language === 'id'
          ? 'Menyiapkan Tampilan Baru...'
          : 'Preparing Latest Interface...'
        : language === 'id'
          ? 'Menerapkan Versi Terbaru...'
          : 'Applying Latest Version...';

  const stageSubtitle =
    language === 'id'
      ? 'Data akun & pengaturanmu tetap aman.'
      : 'Your account data & preferences stay safe.';

  return (
    <>
      <style>{`
        @keyframes mykasUpdateDotWave {
          0%, 80%, 100% {
            transform: translate3d(0, 0, 0) scale(0.88);
            opacity: 0.45;
          }
          40% {
            transform: translate3d(0, -5px, 0) scale(1.16);
            opacity: 1;
          }
        }
        .mykas-update-dot {
          animation: mykasUpdateDotWave 1.15s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .mykas-update-dot {
            animation: none;
            transform: none;
            opacity: 0.9;
          }
        }
      `}</style>

      {/* 1. Snackbar Notifikasi Update Manual (Mobile + PWA) */}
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
            transform: shouldShowSnackbar
              ? 'translate3d(0, 0, 0) scale(1)'
              : 'translate3d(0, 18px, 0) scale(0.97)',
            opacity: shouldShowSnackbar ? 1 : 0,
            transition: shouldShowSnackbar
              ? 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out'
              : 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1), opacity 200ms ease-in'
          }}
          className={`${
            shouldShowSnackbar ? 'pointer-events-auto' : 'pointer-events-none'
          } w-full max-w-[calc(420*var(--u))] rounded-[calc(10*var(--u))] bg-[#0F172A] text-white px-[calc(14*var(--u))] py-[calc(11*var(--u))] shadow-[0_8px_24px_rgba(15,23,42,0.22)] flex items-center justify-between gap-[calc(10*var(--u))] will-change-[transform,opacity]`}
        >
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            <span className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-full bg-[#F28C0F]/20 text-[#F28C0F] flex items-center justify-center shrink-0">
              <RefreshCw
                className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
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
                  ? 'Ketuk Perbarui untuk mengunduh versi terbaru.'
                  : 'Tap Update to download the latest version.'}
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
              {language === 'id' ? 'Perbarui' : 'Update'}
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

      {/* 2. Overlay Proses Unduh & Skeleton Spinner saat Pengguna Menekan Perbarui */}
      {isUpdating && (
        <div
          role="dialog"
          aria-modal="true"
          aria-live="assertive"
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-[95] bg-[#0F172A]/48 backdrop-blur-[4px] px-[calc(20*var(--u))] flex items-center justify-center select-none"
        >
          <div className="w-full max-w-[calc(320*var(--u))] rounded-[calc(14*var(--u))] bg-white p-[calc(20*var(--u))] shadow-[0_14px_36px_rgba(15,23,42,0.18)] text-[#0F172A] space-y-[calc(16*var(--u))]">
            {/* Spinner 3 Titik Beridentitas MyKas */}
            <div className="flex flex-col items-center text-center">
              <div
                aria-hidden="true"
                className="flex items-center justify-center gap-[calc(8*var(--u))] h-[calc(22*var(--u))] mb-[calc(10*var(--u))]"
              >
                <span
                  style={{ animationDelay: '0ms' }}
                  className="mykas-update-dot w-[calc(9.5*var(--u))] h-[calc(9.5*var(--u))] rounded-full bg-[#730217] will-change-[transform,opacity]"
                />
                <span
                  style={{ animationDelay: '180ms' }}
                  className="mykas-update-dot w-[calc(9.5*var(--u))] h-[calc(9.5*var(--u))] rounded-full bg-[#BF0B2C] will-change-[transform,opacity]"
                />
                <span
                  style={{ animationDelay: '360ms' }}
                  className="mykas-update-dot w-[calc(9.5*var(--u))] h-[calc(9.5*var(--u))] rounded-full bg-[#F28C0F] will-change-[transform,opacity]"
                />
              </div>

              <h2 className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] leading-snug">
                {stageTitle}
              </h2>
              <p className="text-[calc(11.5*var(--u))] text-[#64748B] leading-snug mt-[calc(3*var(--u))]">
                {stageSubtitle}
              </p>
            </div>

            {/* Skeleton Shimmer Mini Pratinjau Pembaruan */}
            <div
              aria-hidden="true"
              className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] p-[calc(12*var(--u))] space-y-[calc(9*var(--u))]"
            >
              <div className="flex items-center gap-[calc(10*var(--u))]">
                <div className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(8*var(--u))] bg-[#E2E8F0]/80 animate-pulse shrink-0" />
                <div className="flex-1 space-y-[calc(6*var(--u))]">
                  <div className="h-[calc(9*var(--u))] w-[64%] rounded-full bg-[#E2E8F0]/80 animate-pulse" />
                  <div className="h-[calc(7.5*var(--u))] w-[42%] rounded-full bg-[#E2E8F0]/60 animate-pulse" />
                </div>
              </div>
              <div className="h-[calc(8*var(--u))] w-[88%] rounded-full bg-[#E2E8F0]/65 animate-pulse" />
            </div>

            {/* Progress Bar GPU-Only (scaleX) + Persentase Tabular */}
            <div className="space-y-[calc(6*var(--u))]">
              <div className="flex items-center justify-between text-[calc(11*var(--u))] font-semibold text-[#64748B]">
                <span>
                  {language === 'id' ? 'Proses unduhan' : 'Download progress'}
                </span>
                <span className="text-[#730217] tabular-nums">
                  {downloadProgress}%
                </span>
              </div>

              <div className="h-[calc(6*var(--u))] w-full rounded-full bg-[#F1F5F9] overflow-hidden">
                <div
                  style={{
                    transform: `scaleX(${Math.max(0.06, downloadProgress / 100)})`
                  }}
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#730217] to-[#F28C0F] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default UpdateSnackbar;
