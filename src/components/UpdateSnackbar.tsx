import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CloudDownload, FileDown, Settings, X } from 'lucide-react';
import { triggerHaptic } from '../lib/context';
import { useAppLanguage } from '../lib/language';

declare const __APP_BUILD_ID__: string;

export interface UpdateSnackbarProps {
  /**
   * Beri nilai true saat MkBottomNavBar sedang tampil agar snackbar
   * naik rapi di atas bottom navbar (Mobile + PWA).
   */
  hasBottomNav?: boolean;
  /**
   * Interval pengecekan ketersediaan update di latar belakang dalam milidetik (default: 5 menit).
   * Pembaruan hanya diunduh & diterapkan secara manual saat pengguna menekan tombol Perbarui.
   */
  checkIntervalMs?: number;
}

type UpdateStage =
  | 'available'
  | 'preparing'
  | 'downloading'
  | 'installing'
  | 'completed';

const PRESERVED_CACHE_PREFIXES = [
  'mykas-static-images-',
  'mykas-google-fonts-'
];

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

function formatBytesMB(bytes: number, language: 'id' | 'en'): string {
  const mb = Math.max(0.1, bytes / (1024 * 1024));
  const formatted = mb.toFixed(1);
  return `${language === 'id' ? formatted.replace('.', ',') : formatted} MB`;
}

function formatSpeedMBps(
  bytesPerSec: number,
  language: 'id' | 'en'
): string {
  const mbps = Math.max(0.1, bytesPerSec / (1024 * 1024));
  const formatted = mbps.toFixed(1);
  const unit = language === 'id' ? 'MB/detik' : 'MB/s';
  return `${language === 'id' ? formatted.replace('.', ',') : formatted} ${unit}`;
}

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function waitForWaitingWorker(
  reg: ServiceWorkerRegistration,
  timeoutMs = 4500
): Promise<ServiceWorker | null> {
  if (reg.waiting) return Promise.resolve(reg.waiting);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (worker: ServiceWorker | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reg.removeEventListener('updatefound', onUpdateFound);
      resolve(worker);
    };

    const watchInstalling = (installing: ServiceWorker | null) => {
      if (!installing) return;
      const onStateChange = () => {
        if (installing.state === 'installed') {
          installing.removeEventListener('statechange', onStateChange);
          finish(reg.waiting || installing);
        } else if (installing.state === 'redundant') {
          installing.removeEventListener('statechange', onStateChange);
          finish(reg.waiting || null);
        }
      };
      installing.addEventListener('statechange', onStateChange);
    };

    const onUpdateFound = () => {
      watchInstalling(reg.installing);
    };

    const timer = window.setTimeout(() => {
      finish(reg.waiting || null);
    }, timeoutMs);

    reg.addEventListener('updatefound', onUpdateFound);
    if (reg.installing) {
      watchInstalling(reg.installing);
    }
  });
}

export const UpdateSnackbar: React.FC<UpdateSnackbarProps> = ({
  hasBottomNav = false,
  checkIntervalMs = 5 * 60 * 1000
}) => {
  const { language } = useAppLanguage();

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [stage, setStage] = useState<UpdateStage>('available');
  const [progress, setProgress] = useState(0);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [speedBytesPerSec, setSpeedBytesPerSec] = useState(0);
  const [mounted, setMounted] = useState(false);

  const latestScriptUrlsRef = useRef<string[]>([]);
  const initialSignatureRef = useRef<string | null>(null);
  const checkingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isBusyRef = useRef(false);

  const isFlowActive =
    stage === 'preparing' ||
    stage === 'downloading' ||
    stage === 'installing';
  const shouldShowSnackbar =
    updateAvailable && (!dismissed || isFlowActive);

  useEffect(() => {
    if (shouldShowSnackbar) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, 340);
    return () => window.clearTimeout(timer);
  }, [shouldShowSnackbar]);

  const checkForNewBuild = useCallback(async () => {
    if (
      typeof window === 'undefined' ||
      checkingRef.current ||
      isBusyRef.current
    ) {
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    checkingRef.current = true;
    try {
      const currentBuildId =
        typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : null;

      // 1. Cek ringan via /version.json tanpa memanggil reg.update()
      // agar Service Worker baru tidak ikut terunduh/aktif otomatis saat aplikasi ditutup total.
      if (currentBuildId && currentBuildId !== 'dev') {
        const versionRes = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache'
          }
        });

        if (versionRes.ok) {
          const data = (await versionRes.json()) as { buildId?: string };
          if (data?.buildId && data.buildId !== currentBuildId) {
            setUpdateAvailable(true);
            return;
          }
          return;
        }
      }

      // 2. Fallback: cek signature bundle JS terbaru di index.html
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
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    initialSignatureRef.current = getCurrentPageScriptSignature();

    const initialCheckTimer = window.setTimeout(() => {
      void checkForNewBuild();
    }, 3000);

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
      abortControllerRef.current?.abort();
    };
  }, [checkForNewBuild, checkIntervalMs]);

  const handleCancelDownload = () => {
    if (stage !== 'downloading') return;
    triggerHaptic(8);
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    isBusyRef.current = false;
    setStage('available');
    setProgress(0);
    setDownloadedBytes(0);
    setTotalBytes(0);
    setSpeedBytesPerSec(0);
  };

  const handleStartUpdate = async () => {
    if (isBusyRef.current) return;
    triggerHaptic([10, 24, 12]);
    isBusyRef.current = true;
    setDismissed(false);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const { signal } = controller;

    try {
      // Proses 1: Persiapan (memeriksa daftar aset & versi terbaru)
      setStage('preparing');
      setProgress(0);

      let urlsToDownload = latestScriptUrlsRef.current;
      if (urlsToDownload.length === 0) {
        const htmlRes = await fetch(`/index.html?t=${Date.now()}`, {
          cache: 'no-store',
          signal
        });
        if (htmlRes.ok) {
          const html = await htmlRes.text();
          urlsToDownload = extractEntryScriptUrls(html);
          latestScriptUrlsRef.current = urlsToDownload;
        }
      }
      await waitMs(450, signal);

      // Proses 2: Unduh (dapat dibatalkan via tombol X)
      setStage('downloading');
      const fallbackTotal = Math.max(1, urlsToDownload.length) * 650 * 1024;
      setTotalBytes(fallbackTotal);
      setDownloadedBytes(0);
      setSpeedBytesPerSec(0);
      setProgress(8);

      const startedAt = performance.now();
      let accumulatedBytes = 0;
      let knownTotalBytes = 0;

      if (urlsToDownload.length > 0) {
        for (let i = 0; i < urlsToDownload.length; i++) {
          if (signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }
          const url = urlsToDownload[i];
          const res = await fetch(url, { cache: 'reload', signal });
          const headerLen = Number(res.headers.get('content-length') || 0);
          if (headerLen > 0) {
            knownTotalBytes += headerLen;
          }

          if (res.body && typeof res.body.getReader === 'function') {
            const reader = res.body.getReader();
            let doneReading = false;
            while (!doneReading) {
              if (signal.aborted) {
                await reader.cancel().catch(() => {});
                throw new DOMException('Aborted', 'AbortError');
              }
              const { done, value } = await reader.read();
              if (done) {
                doneReading = true;
                break;
              }
              if (value) {
                accumulatedBytes += value.byteLength;
                const elapsedSec = Math.max(
                  0.15,
                  (performance.now() - startedAt) / 1000
                );
                const effectiveTotal = Math.max(
                  knownTotalBytes || fallbackTotal,
                  accumulatedBytes
                );
                setDownloadedBytes(accumulatedBytes);
                setTotalBytes(effectiveTotal);
                setSpeedBytesPerSec(accumulatedBytes / elapsedSec);
                const pct = Math.min(
                  60,
                  Math.max(
                    12,
                    Math.round((accumulatedBytes / effectiveTotal) * 60)
                  )
                );
                setProgress(pct);
              }
            }
          } else {
            const blob = await res.blob();
            accumulatedBytes += blob.size;
            const elapsedSec = Math.max(
              0.15,
              (performance.now() - startedAt) / 1000
            );
            const effectiveTotal = Math.max(
              knownTotalBytes || fallbackTotal,
              accumulatedBytes
            );
            setDownloadedBytes(accumulatedBytes);
            setTotalBytes(effectiveTotal);
            setSpeedBytesPerSec(accumulatedBytes / elapsedSec);
            const pct = Math.min(
              60,
              Math.round(((i + 1) / urlsToDownload.length) * 60)
            );
            setProgress(pct);
          }
        }
      } else {
        await waitMs(380, signal);
        setDownloadedBytes(fallbackTotal * 0.5);
        setSpeedBytesPerSec(fallbackTotal * 1.4);
        setProgress(35);
        await waitMs(360, signal);
        setDownloadedBytes(fallbackTotal);
        setProgress(60);
      }

      if (signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      // Proses 3: Pasang (tanpa tombol tutup / pembatalan)
      abortControllerRef.current = null;
      setStage('installing');
      setProgress(68);

      let waitingWorker: ServiceWorker | null = null;
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          const waitPromise = waitForWaitingWorker(reg, 4000);
          await reg.update().catch(() => {});
          waitingWorker = await waitPromise;
        }
      }

      setProgress(82);

      // Bersihkan HANYA cache kode/bundle lama (pertahankan localStorage & cache gambar/font)
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter(
              (key) =>
                !PRESERVED_CACHE_PREFIXES.some((prefix) =>
                  key.startsWith(prefix)
                )
            )
            .map((key) => caches.delete(key))
        );
      }

      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      }

      await waitMs(420);
      setProgress(100);
      await waitMs(260);

      // Proses 4: Selesai
      triggerHaptic([12, 26, 14]);
      isBusyRef.current = false;
      setStage('completed');
    } catch (err) {
      const isAbort =
        err instanceof DOMException && err.name === 'AbortError';
      isBusyRef.current = false;
      abortControllerRef.current = null;
      if (isAbort) {
        setStage('available');
        setProgress(0);
        return;
      }
      // Jika gagal jaringan di tengah jalan, kembalikan ke status tersedia agar bisa dicoba ulang
      setStage('available');
      setProgress(0);
    }
  };

  const handleStartUsing = () => {
    triggerHaptic(10);
    window.location.reload();
  };

  const handleDismiss = () => {
    if (stage === 'installing' || stage === 'preparing') return;
    if (stage === 'downloading') {
      handleCancelDownload();
      return;
    }
    triggerHaptic(6);
    setDismissed(true);
  };

  if (!mounted) return null;

  const downloadSubtitle =
    totalBytes > 0
      ? `${formatBytesMB(downloadedBytes, language)} / ${formatBytesMB(totalBytes, language)}${
          speedBytesPerSec > 0
            ? `  •  ${formatSpeedMBps(speedBytesPerSec, language)}`
            : ''
        }`
      : language === 'id'
        ? 'Mengunduh berkas terbaru...'
        : 'Downloading latest files...';

  return (
    <>
      <style>{`
        @keyframes mykasCloudFloat {
          0%, 100% {
            transform: translate3d(0, 0, 0);
          }
          50% {
            transform: translate3d(0, 1.5px, 0);
          }
        }
        @keyframes mykasSpinSlow {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
        .mykas-cloud-float {
          animation: mykasCloudFloat 2.2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .mykas-spin-ring {
          animation: mykasSpinSlow 0.9s linear infinite;
        }
        .mykas-spin-gear {
          animation: mykasSpinSlow 2.6s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .mykas-cloud-float,
          .mykas-spin-ring,
          .mykas-spin-gear {
            animation: none;
            transform: none;
          }
        }
      `}</style>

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
          } w-full max-w-[calc(420*var(--u))] rounded-[calc(10*var(--u))] bg-[#730217] text-white px-[calc(13*var(--u))] py-[calc(11*var(--u))] shadow-[0_8px_24px_rgba(115,2,23,0.28)] flex items-center gap-[calc(10*var(--u))] will-change-[transform,opacity]`}
        >
          {/* Ikon Kiri per Tahap */}
          <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(9*var(--u))] bg-white/[0.14] text-white flex items-center justify-center shrink-0">
            {stage === 'available' || stage === 'preparing' ? (
              <CloudDownload
                className="mykas-cloud-float w-[calc(19*var(--u))] h-[calc(19*var(--u))] will-change-transform"
                strokeWidth={2.2}
              />
            ) : stage === 'downloading' ? (
              <FileDown
                className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                strokeWidth={2.1}
              />
            ) : stage === 'installing' ? (
              <Settings
                className="mykas-spin-gear w-[calc(19*var(--u))] h-[calc(19*var(--u))] will-change-transform"
                strokeWidth={2.1}
              />
            ) : (
              <Check
                className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                strokeWidth={2.6}
              />
            )}
          </span>

          {/* Garis Pemisah Vertikal */}
          <span
            aria-hidden="true"
            className="w-[1px] self-stretch my-[calc(2*var(--u))] bg-white/25 shrink-0"
          />

          {/* Konten Tengah */}
          <div className="min-w-0 flex-1">
            {stage === 'available' && (
              <>
                <p className="text-[calc(13*var(--u))] font-bold tracking-[-0.01em] text-white leading-tight truncate">
                  {language === 'id'
                    ? 'Pembaruan MyKas tersedia'
                    : 'MyKas update available'}
                </p>
                <p className="text-[calc(11*var(--u))] font-normal text-white/90 leading-tight mt-[calc(2.5*var(--u))] truncate">
                  {language === 'id'
                    ? 'Versi terbaru sudah siap diunduh.'
                    : 'The latest version is ready to download.'}
                </p>
              </>
            )}

            {stage === 'preparing' && (
              <>
                <p className="text-[calc(13*var(--u))] font-bold tracking-[-0.01em] text-white leading-tight truncate">
                  {language === 'id'
                    ? 'Menyiapkan pembaruan...'
                    : 'Preparing update...'}
                </p>
                <p className="text-[calc(11*var(--u))] font-normal text-white/90 leading-tight mt-[calc(2.5*var(--u))] truncate">
                  {language === 'id'
                    ? 'Sedang memeriksa versi terbaru MyKas.'
                    : 'Checking the latest MyKas version.'}
                </p>
              </>
            )}

            {stage === 'downloading' && (
              <div className="space-y-[calc(6*var(--u))]">
                <div className="flex items-start justify-between gap-[calc(8*var(--u))]">
                  <div className="min-w-0">
                    <p className="text-[calc(13*var(--u))] font-bold tracking-[-0.01em] text-white leading-tight truncate">
                      {language === 'id'
                        ? 'Mengunduh pembaruan...'
                        : 'Downloading update...'}
                    </p>
                    <p className="text-[calc(10.5*var(--u))] font-normal text-white/90 tabular-nums leading-tight mt-[calc(2*var(--u))] truncate">
                      {downloadSubtitle}
                    </p>
                  </div>
                  <span className="text-[calc(12.5*var(--u))] font-bold text-white tabular-nums leading-tight shrink-0 pt-[calc(1*var(--u))]">
                    {progress}%
                  </span>
                </div>

                <div className="h-[calc(4.5*var(--u))] w-full rounded-full bg-white/25 overflow-hidden">
                  <div
                    style={{
                      transform: `scaleX(${Math.max(0.05, progress / 100)})`
                    }}
                    className="h-full w-full origin-left rounded-full bg-white transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                  />
                </div>
              </div>
            )}

            {stage === 'installing' && (
              <div className="space-y-[calc(6*var(--u))]">
                <div className="flex items-start justify-between gap-[calc(8*var(--u))]">
                  <div className="min-w-0">
                    <p className="text-[calc(13*var(--u))] font-bold tracking-[-0.01em] text-white leading-tight truncate">
                      {language === 'id'
                        ? 'Memasang pembaruan...'
                        : 'Installing update...'}
                    </p>
                    <p className="text-[calc(10.5*var(--u))] font-normal text-white/90 leading-tight mt-[calc(2*var(--u))] truncate">
                      {language === 'id'
                        ? 'Sedang menerapkan versi terbaru MyKas.'
                        : 'Applying the latest version of MyKas.'}
                    </p>
                  </div>
                  <span className="text-[calc(12.5*var(--u))] font-bold text-white tabular-nums leading-tight shrink-0 pt-[calc(1*var(--u))]">
                    {progress}%
                  </span>
                </div>

                <div className="h-[calc(4.5*var(--u))] w-full rounded-full bg-white/25 overflow-hidden">
                  <div
                    style={{
                      transform: `scaleX(${Math.max(0.08, progress / 100)})`
                    }}
                    className="h-full w-full origin-left rounded-full bg-gradient-to-r from-white via-[#FDE68A] to-[#F28C0F] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                  />
                </div>
              </div>
            )}

            {stage === 'completed' && (
              <>
                <p className="text-[calc(13*var(--u))] font-bold tracking-[-0.01em] text-white leading-tight truncate">
                  {language === 'id'
                    ? 'Pembaruan berhasil!'
                    : 'Update complete!'}
                </p>
                <p className="text-[calc(11*var(--u))] font-normal text-white/90 leading-tight mt-[calc(2.5*var(--u))] truncate">
                  {language === 'id'
                    ? 'MyKas telah diperbarui ke versi terbaru.'
                    : 'MyKas has been updated to the latest version.'}
                </p>
              </>
            )}
          </div>

          {/* Aksi / Indikator Kanan */}
          {stage === 'available' && (
            <div className="flex items-center gap-[calc(8*var(--u))] shrink-0">
              <button
                type="button"
                onClick={() => void handleStartUpdate()}
                className="h-[calc(32*var(--u))] px-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-white active:bg-[#F1F5F9] text-[#730217] text-[calc(12*var(--u))] font-bold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
              >
                {language === 'id' ? 'Perbarui' : 'Update'}
              </button>

              <button
                type="button"
                onClick={handleDismiss}
                aria-label={language === 'id' ? 'Tutup' : 'Dismiss'}
                className="p-[calc(3*var(--u))] -mr-[calc(2*var(--u))] text-white/90 active:text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75"
              >
                <X
                  className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                  strokeWidth={2.2}
                />
              </button>
            </div>
          )}

          {stage === 'preparing' && (
            <span
              aria-hidden="true"
              className="mykas-spin-ring w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-full border-[2.5px] border-white/25 border-t-white shrink-0 will-change-transform"
            />
          )}

          {stage === 'downloading' && (
            <button
              type="button"
              onClick={handleCancelDownload}
              aria-label={
                language === 'id' ? 'Batalkan unduhan' : 'Cancel download'
              }
              className="p-[calc(3*var(--u))] -mr-[calc(2*var(--u))] text-white/90 active:text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
            >
              <X
                className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                strokeWidth={2.2}
              />
            </button>
          )}

          {/* Proses 3 (installing): sengaja tanpa tombol tutup/pembatalan */}

          {stage === 'completed' && (
            <div className="flex items-center gap-[calc(8*var(--u))] shrink-0">
              <button
                type="button"
                onClick={handleStartUsing}
                className="h-[calc(32*var(--u))] px-[calc(13*var(--u))] rounded-full bg-white active:bg-[#F1F5F9] text-[#730217] text-[calc(11.5*var(--u))] font-bold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
              >
                {language === 'id' ? 'Mulai Gunakan' : 'Start Using'}
              </button>

              <button
                type="button"
                onClick={handleDismiss}
                aria-label={language === 'id' ? 'Tutup' : 'Dismiss'}
                className="p-[calc(3*var(--u))] -mr-[calc(2*var(--u))] text-white/90 active:text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75"
              >
                <X
                  className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                  strokeWidth={2.2}
                />
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default UpdateSnackbar;
