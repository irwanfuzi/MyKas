import React, { Component, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { preloadMyKasImages } from './lib/context';

declare const __APP_BUILD_ID__: string;

const BUILD_VERSION_KEY = 'mykas_active_build_id';
const CHUNK_RECOVERY_KEY = 'mykas_chunk_recovery_build_v1';
const PRESERVED_CACHE_PREFIXES = [
  'mykas-static-images-',
  'mykas-google-fonts-'
];

function getBuildId(): string {
  if (typeof __APP_BUILD_ID__ === 'undefined') return 'dev';
  const trimmed = __APP_BUILD_ID__.trim();
  return trimmed || 'dev';
}

function cleanUpdateQueryParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_mk_upd')) {
      url.searchParams.delete('_mk_upd');
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(null, '', next || '/');
    }
  } catch {
    // Abaikan jika URL tidak mendukung history.replaceState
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

  // Bersihkan HANYA cache bundle/kode lama saat build berubah;
  // cache gambar & font serta sesi akun tetap dipertahankan.
  if (storedBuildId !== currentBuildId) {
    window.localStorage.setItem(BUILD_VERSION_KEY, currentBuildId);

    if ('caches' in window) {
      try {
        const cacheNames = await window.caches.keys();
        await Promise.all(
          cacheNames
            .filter(
              (name) =>
                !PRESERVED_CACHE_PREFIXES.some((prefix) =>
                  name.startsWith(prefix)
                )
            )
            .map((name) => window.caches.delete(name))
        );
      } catch {
        // Abaikan jika browser membatasi Cache API
      }
    }
  }

  try {
    if (window.sessionStorage.getItem(CHUNK_RECOVERY_KEY) === currentBuildId) {
      window.sessionStorage.removeItem(CHUNK_RECOVERY_KEY);
    }
  } catch {
    // Abaikan
  }
}

function triggerChunkRecoveryOnce(): void {
  if (typeof window === 'undefined') return;
  const buildId = getBuildId();
  try {
    if (window.sessionStorage.getItem(CHUNK_RECOVERY_KEY) === buildId) {
      return;
    }
    window.sessionStorage.setItem(CHUNK_RECOVERY_KEY, buildId);
  } catch {
    // Lanjut coba reload satu kali
  }

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_mk_upd', String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

if (typeof window !== 'undefined') {
  cleanUpdateQueryParam();

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerChunkRecoveryOnce();
  });

  window.addEventListener('error', (event) => {
    const msg = String(event?.message || '');
    if (
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed')
    ) {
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
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('_mk_upd', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full bg-[#FAFAFA] flex items-center justify-center px-[calc(20*var(--u))] select-none">
          <div className="w-full max-w-[360px] bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(20*var(--u))] text-center space-y-[calc(12*var(--u))]">
            <h1 className="text-[calc(16*var(--u))] font-bold text-[#0F172A]">
              Tampilan perlu dimuat ulang
            </h1>
            <p className="text-[calc(12.5*var(--u))] text-[#64748B] leading-relaxed">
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
