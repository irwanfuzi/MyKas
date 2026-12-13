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

async function syncBuildCacheMetadata(): Promise<void> {
  if (typeof window === 'undefined') return;

  const currentBuildId =
    typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
  const storedBuildId = window.localStorage.getItem(BUILD_VERSION_KEY);

  if (!storedBuildId) {
    window.localStorage.setItem(BUILD_VERSION_KEY, currentBuildId);
    return;
  }

  // Jika build baru sudah aktif (setelah user menekan tombol Perbarui di UpdateSnackbar),
  // bersihkan HANYA cache bundle/kode lama tanpa reload otomatis & tanpa menghapus aset gambar/font.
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
    <App />
  </StrictMode>
);
