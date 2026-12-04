import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { preloadMyKasImages } from './lib/context';

declare const __APP_BUILD_ID__: string;

const BUILD_VERSION_KEY = 'mykas_active_build_id';
const PRESERVED_CACHE_PREFIXES = [
  'mykas-static-images-',
  'mykas-google-fonts-'
];

async function enforceBuildCacheBuster(): Promise<void> {
  if (typeof window === 'undefined') return;

  const currentBuildId =
    typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
  const storedBuildId = window.localStorage.getItem(BUILD_VERSION_KEY);

  // Simpan build ID pertama kali tanpa reload
  if (!storedBuildId) {
    window.localStorage.setItem(BUILD_VERSION_KEY, currentBuildId);
    return;
  }

  // Jika ada deployment/commit baru di Vercel
  if (storedBuildId !== currentBuildId) {
    window.localStorage.setItem(BUILD_VERSION_KEY, currentBuildId);

    // Bersihkan HANYA cache bundle/kode lama, pertahankan cache aset gambar & font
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

    // Paksa Service Worker memeriksa & mengaktifkan versi baru
    if ('serviceWorker' in navigator) {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((reg) => reg.update()));
      } catch {
        // Abaikan error SW
      }
    }

    window.location.reload();
  }
}

// Cek pembaruan saat startup maupun saat pengguna kembali membuka tab/PWA (resume)
void enforceBuildCacheBuster();

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void enforceBuildCacheBuster();
    }
  });
}

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
}

preloadMyKasImages([
  '/images/mykas/logo/logo_mykas.png',
  '/images/mykas/logo/icon-192.png',
  '/images/mykas/bahasa/bahasa-indonesia.png',
  '/images/mykas/bahasa/bahasa-inggris.png'
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
