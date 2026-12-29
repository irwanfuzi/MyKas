import React, { Component, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { preloadMyKasImages } from './lib/context';

declare const __APP_BUILD_ID__: string;

interface MyKasBootWindow extends Window {
  __MYKAS_BOOTED__?: boolean;
}

const BUILD_VERSION_KEY = 'mykas_active_build_id';
const CHUNK_RECOVERY_KEY = 'mykas_chunk_recovery_build_v1';
const USER_ASSET_CACHE_PREFIXES = [
  'mykas-static-images-',
  'mykas-google-fonts-'
];
const NORMAL_SYNC_PRESERVED_PREFIXES = [
  ...USER_ASSET_CACHE_PREFIXES,
  'workbox-precache'
];

function getBuildId(): string {
  if (typeof __APP_BUILD_ID__ === 'undefined') return 'dev';
  const trimmed = __APP_BUILD_ID__.trim();
  return trimmed || 'dev';
}

function cleanUpdateQueryParams(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    let mutated = false;
    if (url.searchParams.has('_mk_upd')) {
      url.searchParams.delete('_mk_upd');
      mutated = true;
    }
    if (url.searchParams.has('_mk_recover')) {
      url.searchParams.delete('_mk_recover');
      mutated = true;
    }
    if (mutated) {
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(null, '', next || '/');
    }
  } catch {
    // Abaikan jika URL tidak mendukung history.replaceState
  }
}

/**
 * Pastikan Service Worker langsung terdaftar sejak boot (tanpa menunggu window.load)
 * agar runtimeCaching CacheFirst (mykas-static-images-v1) langsung aktif.
 * Jika SW sudah terdaftar, tidak memanggil reg.update() agar update tetap 100% manual.
 */
async function ensureServiceWorkerRegistered(): Promise<void> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !import.meta.env.PROD
  ) {
    return;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing) {
      await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'none'
      });
    }
  } catch {
    // Abaikan jika WebView membatasi registrasi SW
  }
}

async function clearStaleCodeCachesOnly(preserveWorkboxPrecache: boolean): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  const keepPrefixes = preserveWorkboxPrecache
    ? NORMAL_SYNC_PRESERVED_PREFIXES
    : USER_ASSET_CACHE_PREFIXES;

  try {
    const cacheNames = await window.caches.keys();
    await Promise.all(
      cacheNames
        .filter((name) => !keepPrefixes.some((prefix) => name.startsWith(prefix)))
        .map((name) => window.caches.delete(name))
    );
  } catch {
    // Abaikan jika browser membatasi Cache API
  }
}

async function syncBuildCacheMetadata(): Promise<void> {
  if (typeof window === 'undefined') return;

  const currentBuildId = getBuildId();
  const storedBuildId = window.localStorage.getItem(BUILD_VERSION_KEY);

  if (!storedBuildId) {
    window.localStorage.setItem(BUILD_VERSION_KEY, currentBuildId);
    return;
  }

  // Bersihkan HANYA cache runtime non-precache saat build berubah;
  // workbox-precache, cache gambar & font, serta sesi akun tetap dipertahankan.
  if (storedBuildId !== currentBuildId) {
    window.localStorage.setItem(BUILD_VERSION_KEY, currentBuildId);
    await clearStaleCodeCachesOnly(true);
  }

  try {
    if (window.sessionStorage.getItem(CHUNK_RECOVERY_KEY) === currentBuildId) {
      window.sessionStorage.removeItem(CHUNK_RECOVERY_KEY);
    }
  } catch {
    // Abaikan
  }
}

function reloadCleanRoot(withCacheBuster = false): void {
  try {
    const target = withCacheBuster
      ? `${window.location.origin}/?_mk_recover=${Date.now()}`
      : `${window.location.origin}/`;
    if (window.location.href !== target) {
      window.location.replace(target);
    } else {
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
}

function isChunkLoadErrorMessage(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('loading css chunk')
  );
}

let isRecoveringChunk = false;

function triggerChunkRecoveryOnce(): void {
  if (typeof window === 'undefined' || isRecoveringChunk) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const buildId = getBuildId();
  try {
    if (window.sessionStorage.getItem(CHUNK_RECOVERY_KEY) === buildId) {
      return;
    }
    window.sessionStorage.setItem(CHUNK_RECOVERY_KEY, buildId);
  } catch {
    // Lanjut coba pemulihan satu kali
  }

  isRecoveringChunk = true;

  const tasks: Promise<unknown>[] = [clearStaleCodeCachesOnly(false)];
  if ('serviceWorker' in navigator) {
    tasks.push(
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) =>
          Promise.all(regs.map((reg) => reg.unregister().catch(() => {})))
        )
        .catch(() => {})
    );
  }

  let finished = false;
  const goFresh = () => {
    if (finished) return;
    finished = true;
    reloadCleanRoot(true);
  };

  void Promise.all(tasks).then(goFresh, goFresh);
  window.setTimeout(goFresh, 1200);
}

if (typeof window !== 'undefined') {
  (window as MyKasBootWindow).__MYKAS_BOOTED__ = true;
  cleanUpdateQueryParams();

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerChunkRecoveryOnce();
  });

  window.addEventListener('error', (event) => {
    const msg = String(event?.message || '');
    if (isChunkLoadErrorMessage(msg)) {
      triggerChunkRecoveryOnce();
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg = String(
      typeof reason === 'string' ? reason : reason?.message || ''
    );
    if (isChunkLoadErrorMessage(msg)) {
      event.preventDefault();
      triggerChunkRecoveryOnce();
    }
  });
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class MyKasErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  private handleReload = () => {
    void clearStaleCodeCachesOnly(false).finally(() => {
      reloadCleanRoot(true);
    });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full bg-[#FAFAFA] dark:bg-[#111216] flex items-center justify-center px-[calc(20*var(--u))] select-none">
          <div className="w-full max-w-[360px] bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(20*var(--u))] text-center space-y-[calc(12*var(--u))]">
            <h1 className="text-[calc(16*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC]">
              Tampilan perlu dimuat ulang
            </h1>
            <p className="text-[calc(12.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] leading-relaxed">
              Data akun dan catatanmu tetap aman. Muat ulang aplikasi untuk
              menyelaraskan versi terbaru MyKas.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

void ensureServiceWorkerRegistered();
void syncBuildCacheMetadata();

preloadMyKasImages([
  '/images/mykas/logo/logo_mykas.png',
  '/images/mykas/logo/icon-192.png',
  '/images/mykas/bahasa/bahasa-indonesia.png',
  '/images/mykas/bahasa/bahasa-inggris.png'
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MyKasErrorBoundary>
      <App />
    </MyKasErrorBoundary>
  </StrictMode>
);
