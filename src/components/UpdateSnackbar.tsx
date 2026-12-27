import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Check, CloudDownload, FileDown, Settings, X } from 'lucide-react';
import { triggerHaptic, useDisplayContext } from '../lib/context';
import { useAppLanguage } from '../lib/language';
import {
  cancelAppUpdateNotification,
  dispatchAppUpdateNotification
} from '../lib/localNotifications';
import {
  clearDeliveredUpdatePushNotifications,
  clearPendingUpdatePushSignal,
  MYKAS_UPDATE_PUSH_EVENT,
  readPendingUpdatePushSignal,
  UpdatePushSignal
} from '../lib/pushNotifications';

declare const __APP_BUILD_ID__: string;

export interface UpdateSnackbarProps {
  /**
   * Beri nilai true saat MkBottomNavBar sedang tampil agar snackbar
   * naik rapi di atas puncak Docked FAB (Mobile + PWA).
   */
  hasBottomNav?: boolean;
  /**
   * Interval pengecekan ketersediaan update saat layar aktif dalam milidetik (default: 30 detik).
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

interface PendingUpdateRecord {
  versionKey: string;
  buildId?: string;
  totalBytes?: number;
  scriptUrls?: string[];
  detectedAt: number;
}

const PENDING_UPDATE_STORAGE_KEY = 'mykas_pending_update_v1';
const CONFIRMED_BUILD_ID_STORAGE_KEY = 'mykas_confirmed_build_id_v1';
const DISPATCHED_UPDATE_KEY_STORAGE_KEY = 'mykas_dispatched_update_key_v1';

// Aset gambar, font, dan workbox-precache wajib dipertahankan agar SW aktif tidak crash (net::ERR_FAILED).
// Pembersihan workbox-precache lama ditangani aman oleh cleanupOutdatedCaches: true di vite.config.ts.
const ALWAYS_PRESERVED_CACHE_PREFIXES = [
  'mykas-static-images-',
  'mykas-google-fonts-',
  'workbox-precache'
];

const NO_CACHE_INIT: RequestInit = {
  cache: 'no-store',
  headers: {
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache'
  }
};

const METRIC_THROTTLE_MS = 120;
const PREPARE_FETCH_TIMEOUT_MS = 5000;
const SW_UPDATE_TIMEOUT_MS = 5000;
const SW_WAITING_TIMEOUT_MS = 6500;
const FINAL_HTML_REFRESH_TIMEOUT_MS = 3500;

const CLOSE_BTN_CLS =
  'p-[calc(3*var(--u))] -mr-[calc(2*var(--u))] text-white/90 active:text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75';

function getCurrentBuildId(): string | null {
  if (typeof __APP_BUILD_ID__ === 'undefined') return null;
  const trimmed = __APP_BUILD_ID__.trim();
  return trimmed && trimmed !== 'dev' ? trimmed : null;
}

function extractBuildIdFromKey(versionKey?: string | null): string | null {
  if (!versionKey) return null;
  const trimmed = versionKey.trim();
  for (const prefix of ['build:', 'mykas_update:', 'update:']) {
    if (trimmed.startsWith(prefix)) {
      const clean = trimmed.slice(prefix.length).trim();
      return clean || null;
    }
  }
  return null;
}

function normalizeUpdateVersionKey(versionKey: string): string {
  const trimmed = versionKey.trim();
  const buildId = extractBuildIdFromKey(trimmed);
  if (buildId) return `update:${buildId}`;
  return trimmed;
}

function readDispatchedUpdateKey(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DISPATCHED_UPDATE_KEY_STORAGE_KEY);
    return raw && raw.trim() ? normalizeUpdateVersionKey(raw) : null;
  } catch {
    return null;
  }
}

function writeDispatchedUpdateKey(versionKey: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (versionKey && versionKey.trim()) {
      window.localStorage.setItem(
        DISPATCHED_UPDATE_KEY_STORAGE_KEY,
        normalizeUpdateVersionKey(versionKey)
      );
    } else {
      window.localStorage.removeItem(DISPATCHED_UPDATE_KEY_STORAGE_KEY);
    }
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

function readConfirmedBuildId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CONFIRMED_BUILD_ID_STORAGE_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

function writeConfirmedBuildId(buildId: string | null | undefined): void {
  if (typeof window === 'undefined' || !buildId || !buildId.trim()) return;
  try {
    window.localStorage.setItem(
      CONFIRMED_BUILD_ID_STORAGE_KEY,
      buildId.trim()
    );
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

function readPendingUpdate(): PendingUpdateRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PENDING_UPDATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingUpdateRecord>;
    if (typeof parsed?.versionKey !== 'string' || !parsed.versionKey.trim()) {
      return null;
    }
    return {
      versionKey: parsed.versionKey.trim(),
      buildId:
        typeof parsed.buildId === 'string' && parsed.buildId.trim()
          ? parsed.buildId.trim()
          : extractBuildIdFromKey(parsed.versionKey) || undefined,
      totalBytes:
        typeof parsed.totalBytes === 'number' && parsed.totalBytes > 0
          ? parsed.totalBytes
          : undefined,
      scriptUrls: Array.isArray(parsed.scriptUrls)
        ? parsed.scriptUrls.filter((u): u is string => typeof u === 'string')
        : undefined,
      detectedAt:
        typeof parsed.detectedAt === 'number' ? parsed.detectedAt : Date.now()
    };
  } catch {
    return null;
  }
}

function writePendingUpdate(record: PendingUpdateRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PENDING_UPDATE_STORAGE_KEY,
      JSON.stringify(record)
    );
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

function clearPendingUpdate(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_UPDATE_STORAGE_KEY);
  } catch {
    // Abaikan
  }
}

function resolveInitialPendingRecord(
  isMobileOrPwa: boolean
): PendingUpdateRecord | null {
  if (!isMobileOrPwa) return null;

  const currentBuildId = getCurrentBuildId();
  const confirmedBuildId = readConfirmedBuildId();
  const savedPending = readPendingUpdate();
  const pushSignal = readPendingUpdatePushSignal();

  if (pushSignal) {
    const signalBuildId = extractBuildIdFromKey(pushSignal.versionKey);
    if (
      confirmedBuildId &&
      signalBuildId &&
      confirmedBuildId === signalBuildId &&
      (!currentBuildId || currentBuildId === signalBuildId)
    ) {
      clearPendingUpdatePushSignal();
    } else {
      const record: PendingUpdateRecord = {
        versionKey: pushSignal.versionKey,
        buildId: signalBuildId || currentBuildId || undefined,
        totalBytes: savedPending?.totalBytes,
        scriptUrls: savedPending?.scriptUrls,
        detectedAt: pushSignal.receivedAt
      };
      writePendingUpdate(record);
      return record;
    }
  }

  if (savedPending) {
    const savedBuildId =
      savedPending.buildId || extractBuildIdFromKey(savedPending.versionKey);
    if (
      confirmedBuildId &&
      savedBuildId &&
      confirmedBuildId === savedBuildId &&
      (!currentBuildId || currentBuildId === savedBuildId)
    ) {
      clearPendingUpdate();
    } else {
      return savedPending;
    }
  }

  if (currentBuildId) {
    if (!confirmedBuildId) {
      writeConfirmedBuildId(currentBuildId);
    } else if (confirmedBuildId !== currentBuildId) {
      const coldStartRecord: PendingUpdateRecord = {
        versionKey: `build:${currentBuildId}`,
        buildId: currentBuildId,
        detectedAt: Date.now()
      };
      writePendingUpdate(coldStartRecord);
      return coldStartRecord;
    }
  }

  return null;
}

function extractEntryScriptUrls(html: string): string[] {
  const matches = html.match(/\/assets\/[^"'\s>]+\.js/g);
  return matches?.length ? Array.from(new Set(matches)).sort() : [];
}

function getCurrentPageScriptSignature(): string | null {
  if (typeof document === 'undefined') return null;
  const scripts = Array.from(document.querySelectorAll('script[src]'))
    .map((el) => el.getAttribute('src') || '')
    .filter((src) => src.includes('/assets/') && src.endsWith('.js'));
  return scripts.length ? Array.from(new Set(scripts)).sort().join('|') : null;
}

function formatMB(bytes: number, lang: 'id' | 'en', perSec = false): string {
  const raw = Math.max(0.1, bytes / (1024 * 1024)).toFixed(1);
  const num = lang === 'id' ? raw.replace('.', ',') : raw;
  const unit = perSec ? (lang === 'id' ? 'MB/detik' : 'MB/s') : 'MB';
  return `${num} ${unit}`;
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

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  fallback: T
): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(fallback);
    }, timeoutMs);

    promise
      .then((val) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(fallback);
      });
  });
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  parentSignal?: AbortSignal
): Promise<Response> {
  const timeoutController = new AbortController();
  let timedOut = false;

  const onParentAbort = () => timeoutController.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, timeoutMs);

  try {
    return await fetch(url, { ...init, signal: timeoutController.signal });
  } catch (err) {
    if (timedOut && !parentSignal?.aborted) {
      throw new Error('Request timeout');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }
}

function waitForWaitingWorker(
  reg: ServiceWorkerRegistration,
  timeoutMs = SW_WAITING_TIMEOUT_MS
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

    const onUpdateFound = () => watchInstalling(reg.installing);
    const timer = window.setTimeout(() => finish(reg.waiting || null), timeoutMs);

    reg.addEventListener('updatefound', onUpdateFound);
    if (reg.installing) watchInstalling(reg.installing);
  });
}

function waitForControllerChange(timeoutMs = 2500): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    let done = false;
    const finish = (switched: boolean) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        onControllerChange
      );
      resolve(switched);
    };
    const onControllerChange = () => finish(true);
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      onControllerChange,
      { once: true }
    );
  });
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export const UpdateSnackbar: React.FC<UpdateSnackbarProps> = ({
  hasBottomNav = false,
  checkIntervalMs = 30 * 1000
}) => {
  const { language } = useAppLanguage();
  const { context } = useDisplayContext();
  const isID = language === 'id';
  const languageRef = useRef(language);
  languageRef.current = language;

  // Pembaruan permanen berlaku khusus untuk konteks Mobile + PWA
  const isMobileOrPwa =
    Capacitor.isNativePlatform() ||
    context === 'pwa' ||
    context === 'mobile-web';
  const isMobileOrPwaRef = useRef(isMobileOrPwa);
  isMobileOrPwaRef.current = isMobileOrPwa;

  const initialPendingRef = useRef<PendingUpdateRecord | null>(
    resolveInitialPendingRecord(isMobileOrPwa)
  );

  const [updateAvailable, setUpdateAvailable] = useState<boolean>(() =>
    Boolean(initialPendingRef.current)
  );
  const [dismissed, setDismissed] = useState(false);
  const [stage, setStage] = useState<UpdateStage>('available');
  const [progress, setProgress] = useState(0);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [speedBytesPerSec, setSpeedBytesPerSec] = useState(0);
  const [mounted, setMounted] = useState<boolean>(() =>
    Boolean(initialPendingRef.current)
  );

  const latestScriptUrlsRef = useRef<string[]>(
    initialPendingRef.current?.scriptUrls ?? []
  );
  const versionTotalBytesRef = useRef<number>(
    initialPendingRef.current?.totalBytes ?? 0
  );
  const latestBuildIdRef = useRef<string | null>(
    initialPendingRef.current?.buildId ??
      extractBuildIdFromKey(initialPendingRef.current?.versionKey) ??
      getCurrentBuildId()
  );
  const initialSignatureRef = useRef<string | null>(null);
  const detectedVersionRef = useRef<string | null>(
    initialPendingRef.current?.versionKey ?? null
  );
  const lastDispatchedKeyRef = useRef<string | null>(readDispatchedUpdateKey());
  const dismissedVersionRef = useRef<string | null>(null);
  const lastSuccessCheckAtRef = useRef<number>(0);
  const retryTimerRef = useRef<number | null>(null);
  const checkingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isBusyRef = useRef(false);
  const swSwitchedRef = useRef(false);

  const isFlowActive =
    stage === 'preparing' || stage === 'downloading' || stage === 'installing';
  const effectiveDismissed = isMobileOrPwa ? false : dismissed;
  const shouldShowSnackbar =
    updateAvailable && (!effectiveDismissed || isFlowActive);

  // Bersihkan parameter ?_mk_upd=... dari URL setelah reload pembaruan selesai
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_mk_upd')) {
        url.searchParams.delete('_mk_upd');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // Abaikan
    }
  }, []);

  useEffect(() => {
    if (shouldShowSnackbar) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), 340);
    return () => window.clearTimeout(timer);
  }, [shouldShowSnackbar]);

  const markUpdateDetected = useCallback(
    (
      versionKey: string,
      options?: { buildId?: string | null; skipLocalNotif?: boolean }
    ) => {
      const resolvedBuildId =
        options?.buildId || extractBuildIdFromKey(versionKey) || undefined;
      if (resolvedBuildId) {
        latestBuildIdRef.current = resolvedBuildId;
      }

      const normalizedKey = normalizeUpdateVersionKey(versionKey);
      detectedVersionRef.current = versionKey;
      setUpdateAvailable(true);

      if (isMobileOrPwaRef.current) {
        setDismissed(false);
        writePendingUpdate({
          versionKey,
          buildId: resolvedBuildId,
          totalBytes:
            versionTotalBytesRef.current > 0
              ? versionTotalBytesRef.current
              : undefined,
          scriptUrls:
            latestScriptUrlsRef.current.length > 0
              ? latestScriptUrlsRef.current
              : undefined,
          detectedAt: Date.now()
        });
      } else if (dismissedVersionRef.current !== versionKey) {
        setDismissed(false);
      }

      if (options?.skipLocalNotif) {
        lastDispatchedKeyRef.current = normalizedKey;
        writeDispatchedUpdateKey(normalizedKey);
        return;
      }

      const alreadyDispatched =
        lastDispatchedKeyRef.current === normalizedKey ||
        readDispatchedUpdateKey() === normalizedKey;

      if (!alreadyDispatched) {
        lastDispatchedKeyRef.current = normalizedKey;
        writeDispatchedUpdateKey(normalizedKey);
        void dispatchAppUpdateNotification(normalizedKey, languageRef.current);
      }
    },
    []
  );

  const checkForNewBuild = useCallback(
    async (force = false): Promise<boolean> => {
      if (
        typeof window === 'undefined' ||
        checkingRef.current ||
        isBusyRef.current
      ) {
        return false;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
      if (!force && Date.now() - lastSuccessCheckAtRef.current < 1500) {
        return true;
      }

      checkingRef.current = true;
      let checkedOk = false;

      try {
        const currentBuildId = getCurrentBuildId();
        const confirmedBuildId = readConfirmedBuildId();

        // 1. Cek ringan via /version.json tanpa memanggil reg.update()
        // agar Service Worker baru tidak terunduh/aktif otomatis saat aplikasi ditutup total.
        if (currentBuildId) {
          try {
            const versionRes = await fetchWithTimeout(
              `/version.json?t=${Date.now()}`,
              NO_CACHE_INIT,
              PREPARE_FETCH_TIMEOUT_MS
            );
            const contentType = versionRes.headers.get('content-type') || '';
            if (versionRes.ok && contentType.includes('json')) {
              const data = (await versionRes.json()) as {
                buildId?: string;
                totalBytes?: number;
              };
              if (typeof data?.totalBytes === 'number' && data.totalBytes > 0) {
                versionTotalBytesRef.current = data.totalBytes;
              }
              if (typeof data?.buildId === 'string' && data.buildId.trim()) {
                const remoteBuildId = data.buildId.trim();
                latestBuildIdRef.current = remoteBuildId;
                checkedOk = true;
                lastSuccessCheckAtRef.current = Date.now();

                const differsFromRunning = remoteBuildId !== currentBuildId;
                const differsFromConfirmed =
                  isMobileOrPwaRef.current &&
                  Boolean(confirmedBuildId) &&
                  remoteBuildId !== confirmedBuildId;

                if (differsFromRunning || differsFromConfirmed) {
                  markUpdateDetected(`build:${remoteBuildId}`, {
                    buildId: remoteBuildId
                  });
                }
                return true;
              }
            }
          } catch {
            // Lanjut ke fallback index.html jika /version.json gagal/terblokir sementara
          }
        }

        // 2. Fallback: cek signature bundle JS terbaru di index.html
        if (!initialSignatureRef.current) {
          initialSignatureRef.current = getCurrentPageScriptSignature();
        }
        const currentSig = initialSignatureRef.current;

        if (currentSig) {
          try {
            const res = await fetchWithTimeout(
              `/index.html?t=${Date.now()}`,
              NO_CACHE_INIT,
              PREPARE_FETCH_TIMEOUT_MS
            );
            if (res.ok) {
              const html = await res.text();
              const latestUrls = extractEntryScriptUrls(html);
              const latestSig = latestUrls.length ? latestUrls.join('|') : null;
              if (latestSig) {
                checkedOk = true;
                lastSuccessCheckAtRef.current = Date.now();
                if (latestSig !== currentSig) {
                  latestScriptUrlsRef.current = latestUrls;
                  markUpdateDetected(`sig:${latestSig}`);
                }
                return true;
              }
            }
          } catch {
            // Lanjut ke pengecekan read-only waiting worker
          }
        }

        // 3. Fallback pasif (read-only, tanpa reg.update): deteksi waiting worker yang sudah ada
        if ('serviceWorker' in navigator) {
          try {
            const reg = await withTimeout(
              navigator.serviceWorker.getRegistration(),
              2000,
              undefined
            );
            if (reg?.waiting) {
              markUpdateDetected(`sw:${reg.waiting.scriptURL}`);
              return true;
            }
          } catch {
            // Abaikan
          }
        }

        return checkedOk;
      } finally {
        checkingRef.current = false;
      }
    },
    [markUpdateDetected]
  );

  // Pulihkan pembaruan tertunda saat berpindah ke konteks Mobile + PWA
  useEffect(() => {
    if (!isMobileOrPwa) return;
    const resolved = resolveInitialPendingRecord(true);
    if (!resolved) return;

    detectedVersionRef.current = resolved.versionKey;
    if (resolved.buildId) {
      latestBuildIdRef.current = resolved.buildId;
    }
    if (resolved.totalBytes && versionTotalBytesRef.current <= 0) {
      versionTotalBytesRef.current = resolved.totalBytes;
    }
    if (resolved.scriptUrls?.length && latestScriptUrlsRef.current.length === 0) {
      latestScriptUrlsRef.current = resolved.scriptUrls;
    }
    setUpdateAvailable(true);
    setDismissed(false);
  }, [isMobileOrPwa]);

  // Tangkap sinyal FCM pembaruan (terima di foreground / ketuk dari Notification Center)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const applyPushSignal = (signal: UpdatePushSignal) => {
      if (isBusyRef.current) return;
      const currentBuildId = getCurrentBuildId();
      const confirmedBuildId = readConfirmedBuildId();
      const signalBuildId = extractBuildIdFromKey(signal.versionKey);

      if (
        confirmedBuildId &&
        signalBuildId &&
        confirmedBuildId === signalBuildId &&
        (!currentBuildId || currentBuildId === signalBuildId)
      ) {
        clearPendingUpdatePushSignal();
        return;
      }

      markUpdateDetected(signal.versionKey, {
        buildId: signalBuildId || currentBuildId,
        skipLocalNotif: true
      });
      void checkForNewBuild(true);
    };

    const existingSignal = readPendingUpdatePushSignal();
    if (existingSignal) {
      applyPushSignal(existingSignal);
    }

    const onPushUpdateEvent = (event: Event) => {
      const detail = (event as CustomEvent<UpdatePushSignal>).detail;
      if (detail?.versionKey) {
        applyPushSignal(detail);
      }
    };

    window.addEventListener(MYKAS_UPDATE_PUSH_EVENT, onPushUpdateEvent);
    return () => {
      window.removeEventListener(MYKAS_UPDATE_PUSH_EVENT, onPushUpdateEvent);
    };
  }, [markUpdateDetected, checkForNewBuild]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    initialSignatureRef.current = getCurrentPageScriptSignature();

    const triggerCheckWithRetry = (force = false) => {
      void checkForNewBuild(force).then((ok) => {
        if (!ok && retryTimerRef.current === null) {
          retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            void checkForNewBuild(true);
          }, 5000);
        }
      });
    };

    const initialCheckTimer = window.setTimeout(
      () => triggerCheckWithRetry(true),
      300
    );
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForNewBuild(true);
      }
    }, checkIntervalMs);

    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        triggerCheckWithRetry(false);
      }
    };
    const handleOnline = () => triggerCheckWithRetry(true);

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('pageshow', handleResume);
    window.addEventListener('online', handleOnline);

    return () => {
      window.clearTimeout(initialCheckTimer);
      window.clearInterval(intervalId);
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pageshow', handleResume);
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
    void cancelAppUpdateNotification();
    void clearDeliveredUpdatePushNotifications();
    isBusyRef.current = true;
    swSwitchedRef.current = false;
    setDismissed(false);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const { signal } = controller;

    try {
      // Proses 1: Persiapan — segarkan metadata & daftar script dengan timeout ketat
      setStage('preparing');
      setProgress(0);

      try {
        const versionRes = await fetchWithTimeout(
          `/version.json?t=${Date.now()}`,
          NO_CACHE_INIT,
          PREPARE_FETCH_TIMEOUT_MS,
          signal
        );
        const contentType = versionRes.headers.get('content-type') || '';
        if (versionRes.ok && contentType.includes('json')) {
          const data = (await versionRes.json()) as {
            buildId?: string;
            totalBytes?: number;
          };
          if (typeof data?.buildId === 'string' && data.buildId.trim()) {
            latestBuildIdRef.current = data.buildId.trim();
          }
          if (typeof data?.totalBytes === 'number' && data.totalBytes > 0) {
            versionTotalBytesRef.current = data.totalBytes;
          }
        }
      } catch (err) {
        if (isAbortError(err)) throw err;
      }

      let urlsToDownload: string[] = [];
      try {
        const htmlRes = await fetchWithTimeout(
          `/index.html?t=${Date.now()}`,
          NO_CACHE_INIT,
          PREPARE_FETCH_TIMEOUT_MS,
          signal
        );
        if (htmlRes.ok) {
          urlsToDownload = extractEntryScriptUrls(await htmlRes.text());
          latestScriptUrlsRef.current = urlsToDownload;
        }
      } catch (err) {
        if (isAbortError(err)) throw err;
        urlsToDownload = latestScriptUrlsRef.current;
      }

      await waitMs(400, signal);

      // Proses 2: Unduh (dapat dibatalkan via tombol X, throttled agar scroll tetap 60fps)
      setStage('downloading');
      const versionTotal = versionTotalBytesRef.current;
      const fallbackTotal =
        versionTotal > 0
          ? versionTotal
          : Math.max(1, urlsToDownload.length) * 650 * 1024;
      setTotalBytes(fallbackTotal);
      setDownloadedBytes(0);
      setSpeedBytesPerSec(0);
      setProgress(8);

      const startedAt = performance.now();
      let lastMetricEmitAt = 0;
      let accumulatedBytes = 0;
      let headerTotalBytes = 0;

      const pushDownloadMetrics = (pctOverride?: number, force = false) => {
        const now = performance.now();
        if (!force && now - lastMetricEmitAt < METRIC_THROTTLE_MS) {
          return;
        }
        lastMetricEmitAt = now;

        const elapsedSec = Math.max(0.15, (now - startedAt) / 1000);
        const effectiveTotal = Math.max(
          versionTotal || headerTotalBytes || fallbackTotal,
          accumulatedBytes
        );
        setDownloadedBytes(accumulatedBytes);
        setTotalBytes(effectiveTotal);
        setSpeedBytesPerSec(accumulatedBytes / elapsedSec);
        setProgress(
          pctOverride ??
            Math.min(
              60,
              Math.max(12, Math.round((accumulatedBytes / effectiveTotal) * 60))
            )
        );
      };

      if (urlsToDownload.length > 0) {
        for (let i = 0; i < urlsToDownload.length; i++) {
          if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
          try {
            const res = await fetch(urlsToDownload[i], {
              cache: 'reload',
              signal
            });
            if (!res.ok) continue;

            const headerLen = Number(res.headers.get('content-length') || 0);
            if (headerLen > 0) headerTotalBytes += headerLen;

            if (res.body && typeof res.body.getReader === 'function') {
              const reader = res.body.getReader();
              while (true) {
                if (signal.aborted) {
                  await reader.cancel().catch(() => {});
                  throw new DOMException('Aborted', 'AbortError');
                }
                const { done, value } = await reader.read();
                if (done) break;
                if (value) {
                  accumulatedBytes += value.byteLength;
                  pushDownloadMetrics();
                }
              }
              pushDownloadMetrics(undefined, true);
            } else {
              const blob = await res.blob();
              accumulatedBytes += blob.size;
              pushDownloadMetrics(
                Math.min(
                  60,
                  Math.round(((i + 1) / urlsToDownload.length) * 60)
                ),
                true
              );
            }
          } catch (err) {
            if (isAbortError(err)) throw err;
            // Lanjutkan ke tahap pasang jika 1 berkas gagal di-prefetch
          }
        }
      } else {
        await waitMs(350, signal);
        setDownloadedBytes(fallbackTotal * 0.5);
        setSpeedBytesPerSec(fallbackTotal * 1.4);
        setProgress(35);
        await waitMs(320, signal);
        setDownloadedBytes(fallbackTotal);
        setProgress(60);
      }

      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

      // Proses 3: Pasang (anti-stuck & anti net::ERR_FAILED)
      abortControllerRef.current = null;
      setStage('installing');
      setProgress(68);

      let controllerSwitched = false;

      if ('serviceWorker' in navigator) {
        try {
          const reg = await withTimeout(
            navigator.serviceWorker.getRegistration(),
            2000,
            undefined
          );
          if (reg) {
            const waitPromise = waitForWaitingWorker(
              reg,
              SW_WAITING_TIMEOUT_MS
            );
            await withTimeout(reg.update(), SW_UPDATE_TIMEOUT_MS, undefined);
            const waitingWorker = await waitPromise;
            if (waitingWorker) {
              const controllerReady = waitForControllerChange(2500);
              waitingWorker.postMessage({ type: 'SKIP_WAITING' });
              controllerSwitched = await controllerReady;
            }
          }
        } catch {
          controllerSwitched = false;
        }
      }

      setProgress(80);

      // Jika SW baru belum mengambil alih, unregister SW lama agar navigasi berikutnya memuat versi segar,
      // namun JANGAN hapus workbox-precache agar SW yang masih mengontrol tab tidak memicu net::ERR_FAILED.
      if (!controllerSwitched && 'serviceWorker' in navigator) {
        try {
          const regs = await withTimeout(
            navigator.serviceWorker.getRegistrations(),
            2000,
            []
          );
          await withTimeout(
            Promise.all(regs.map((r) => r.unregister().catch(() => false))),
            2000,
            []
          );
        } catch {
          // Abaikan
        }
      }

      swSwitchedRef.current = controllerSwitched;

      if (typeof caches !== 'undefined') {
        try {
          const keys = await withTimeout(caches.keys(), 2000, []);
          await withTimeout(
            Promise.all(
              keys
                .filter(
                  (key) =>
                    !ALWAYS_PRESERVED_CACHE_PREFIXES.some((prefix) =>
                      key.startsWith(prefix)
                    )
                )
                .map((key) => caches.delete(key).catch(() => false))
            ),
            2500,
            []
          );
        } catch {
          // Abaikan
        }
      }

      setProgress(92);

      // Segarkan cache HTTP /index.html di WebView dengan timeout agar tidak pernah menggantung
      await fetchWithTimeout(
        '/index.html',
        { cache: 'reload' },
        FINAL_HTML_REFRESH_TIMEOUT_MS
      ).catch(() => {});

      await waitMs(260);
      setProgress(100);
      await waitMs(200);

      // Proses 4: Selesai — kunci versi terkonfirmasi & bersihkan status pembaruan tertunda
      const appliedBuildId = latestBuildIdRef.current || getCurrentBuildId();
      writeConfirmedBuildId(appliedBuildId);
      if (appliedBuildId) {
        lastDispatchedKeyRef.current = normalizeUpdateVersionKey(
          `build:${appliedBuildId}`
        );
        writeDispatchedUpdateKey(lastDispatchedKeyRef.current);
      }
      clearPendingUpdate();
      clearPendingUpdatePushSignal();
      triggerHaptic([12, 26, 14]);
      isBusyRef.current = false;
      setStage('completed');
    } catch {
      isBusyRef.current = false;
      abortControllerRef.current = null;
      setStage('available');
      setProgress(0);
    }
  };

  const handleStartUsing = () => {
    triggerHaptic(10);
    const appliedBuildId = latestBuildIdRef.current || getCurrentBuildId();
    writeConfirmedBuildId(appliedBuildId);
    if (appliedBuildId) {
      lastDispatchedKeyRef.current = normalizeUpdateVersionKey(
        `build:${appliedBuildId}`
      );
      writeDispatchedUpdateKey(lastDispatchedKeyRef.current);
    }
    clearPendingUpdate();
    clearPendingUpdatePushSignal();

    try {
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (swSwitchedRef.current || !online) {
        const cleanRoot = `${window.location.origin}/`;
        if (window.location.href !== cleanRoot) {
          window.location.replace(cleanRoot);
        } else {
          window.location.reload();
        }
      } else {
        // Bypass cache HTTP Android WebView dengan parameter sementara yang dibersihkan saat mount
        const bustToken = encodeURIComponent(
          latestBuildIdRef.current || String(Date.now())
        );
        window.location.replace(`${window.location.origin}/?_mk_upd=${bustToken}`);
      }
    } catch {
      window.location.reload();
    }
  };

  const handleDismiss = () => {
    if (stage === 'installing' || stage === 'preparing') return;
    if (stage === 'downloading') return handleCancelDownload();
    if (isMobileOrPwa) return;
    triggerHaptic(6);
    dismissedVersionRef.current = detectedVersionRef.current;
    setDismissed(true);
  };

  if (!mounted) return null;

  const downloadSubtitle =
    totalBytes > 0
      ? `${formatMB(downloadedBytes, language)} / ${formatMB(totalBytes, language)}${
          speedBytesPerSec > 0
            ? `  •  ${formatMB(speedBytesPerSec, language, true)}`
            : ''
        }`
      : isID
        ? 'Mengunduh berkas terbaru...'
        : 'Downloading latest files...';

  const renderProgressBlock = (
    title: string,
    subtitle: string,
    barClass: string,
    minScale: number,
    tabularSubtitle = false
  ) => (
    <div className="space-y-[calc(6*var(--u))]">
      <div className="flex items-start justify-between gap-[calc(8*var(--u))]">
        <div className="min-w-0">
          <p className="text-[calc(13*var(--u))] font-bold tracking-[-0.01em] text-white leading-tight truncate">
            {title}
          </p>
          <p
            className={`text-[calc(10.5*var(--u))] font-normal text-white/90 leading-tight mt-[calc(2*var(--u))] truncate ${
              tabularSubtitle ? 'tabular-nums' : ''
            }`}
          >
            {subtitle}
          </p>
        </div>
        <span className="text-[calc(12.5*var(--u))] font-bold text-white tabular-nums leading-tight shrink-0 pt-[calc(1*var(--u))]">
          {progress}%
        </span>
      </div>
      <div className="h-[calc(4.5*var(--u))] w-full rounded-full bg-white/25 overflow-hidden">
        <div
          style={{ transform: `scaleX(${Math.max(minScale, progress / 100)})` }}
          className={`h-full w-full origin-left rounded-full ${barClass} transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform`}
        />
      </div>
    </div>
  );

  const renderTextBlock = (title: string, subtitle: string) => (
    <>
      <p className="text-[calc(13*var(--u))] font-bold tracking-[-0.01em] text-white leading-tight truncate">
        {title}
      </p>
      <p className="text-[calc(11*var(--u))] font-normal text-white/90 leading-tight mt-[calc(2.5*var(--u))] truncate">
        {subtitle}
      </p>
    </>
  );

  const renderLeftIcon = () => {
    if (stage === 'available' || stage === 'preparing') {
      return (
        <CloudDownload
          className="mykas-cloud-float w-[calc(19*var(--u))] h-[calc(19*var(--u))] will-change-transform"
          strokeWidth={2.2}
        />
      );
    }
    if (stage === 'downloading') {
      return (
        <FileDown
          className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
          strokeWidth={2.1}
        />
      );
    }
    if (stage === 'installing') {
      return (
        <Settings
          className="mykas-spin-gear w-[calc(19*var(--u))] h-[calc(19*var(--u))] will-change-transform"
          strokeWidth={2.1}
        />
      );
    }
    return (
      <Check
        className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
        strokeWidth={2.6}
      />
    );
  };

  const renderCloseButton = (label: string, onClick: () => void, extra = '') => (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`${CLOSE_BTN_CLS} ${extra}`.trim()}
    >
      <X
        className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
        strokeWidth={2.2}
      />
    </button>
  );

  return (
    <>
      <style>{`
        @keyframes mykasCloudFloat {
          0%, 100% { transform: translate3d(0, 0, 0); }
          50% { transform: translate3d(0, 1.5px, 0); }
        }
        @keyframes mykasSpinSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .mykas-cloud-float { animation: mykasCloudFloat 2.2s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        .mykas-spin-ring { animation: mykasSpinSlow 0.9s linear infinite; }
        .mykas-spin-gear { animation: mykasSpinSlow 2.6s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .mykas-cloud-float, .mykas-spin-ring, .mykas-spin-gear { animation: none; transform: none; }
        }
      `}</style>

      <div
        onContextMenu={(e) => e.preventDefault()}
        style={{
          bottom: hasBottomNav
            ? 'calc(96 * var(--u) + var(--sab))'
            : 'calc(34 * var(--u) + var(--sab))'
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
            {renderLeftIcon()}
          </span>

          {/* Garis Pemisah Vertikal */}
          <span
            aria-hidden="true"
            className="w-[1px] self-stretch my-[calc(2*var(--u))] bg-white/25 shrink-0"
          />

          {/* Konten Tengah */}
          <div className="min-w-0 flex-1">
            {stage === 'available' &&
              renderTextBlock(
                isID ? 'Pembaruan MyKas tersedia' : 'MyKas update available',
                isID
                  ? 'Versi terbaru sudah siap diunduh.'
                  : 'The latest version is ready to download.'
              )}

            {stage === 'preparing' &&
              renderTextBlock(
                isID ? 'Menyiapkan pembaruan...' : 'Preparing update...',
                isID
                  ? 'Sedang memeriksa versi terbaru MyKas.'
                  : 'Checking the latest MyKas version.'
              )}

            {stage === 'downloading' &&
              renderProgressBlock(
                isID ? 'Mengunduh pembaruan...' : 'Downloading update...',
                downloadSubtitle,
                'bg-white',
                0.05,
                true
              )}

            {stage === 'installing' &&
              renderProgressBlock(
                isID ? 'Memasang pembaruan...' : 'Installing update...',
                isID
                  ? 'Sedang menerapkan versi terbaru MyKas.'
                  : 'Applying the latest version of MyKas.',
                'bg-gradient-to-r from-white via-[#FDE68A] to-[#F28C0F]',
                0.08
              )}

            {stage === 'completed' &&
              renderTextBlock(
                isID ? 'Pembaruan berhasil' : 'Update complete',
                isID
                  ? 'Versi terbaru siap dipakai.'
                  : 'Latest version is ready.'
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
                {isID ? 'Perbarui' : 'Update'}
              </button>
              {!isMobileOrPwa &&
                renderCloseButton(isID ? 'Tutup' : 'Dismiss', handleDismiss)}
            </div>
          )}

          {stage === 'preparing' && (
            <span
              aria-hidden="true"
              className="mykas-spin-ring w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-full border-[2.5px] border-white/25 border-t-white shrink-0 will-change-transform"
            />
          )}

          {stage === 'downloading' &&
            renderCloseButton(
              isID ? 'Batalkan unduhan' : 'Cancel download',
              handleCancelDownload,
              'shrink-0'
            )}

          {stage === 'completed' && (
            <div className="flex items-center gap-[calc(8*var(--u))] shrink-0">
              <button
                type="button"
                onClick={handleStartUsing}
                className="h-[calc(32*var(--u))] px-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-white active:bg-[#F1F5F9] text-[#730217] text-[calc(12*var(--u))] font-bold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
              >
                {isID ? 'Gunakan' : 'Use Now'}
              </button>
              {!isMobileOrPwa &&
                renderCloseButton(isID ? 'Tutup' : 'Dismiss', handleDismiss)}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default UpdateSnackbar;
