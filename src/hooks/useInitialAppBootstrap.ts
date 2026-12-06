import { useEffect, useRef, useState } from 'react';

export interface InitialAppBootstrapOptions {
  /**
   * Fungsi inisialisasi awal aplikasi (cek sesi pengguna Firebase Auth,
   * muat konfigurasi awal, dan kesiapan konteks tampilan).
   */
  runBootstrap: () => Promise<void>;
  /**
   * Path aset maskot untuk pre-decode agar tampil instan tanpa flicker.
   */
  mascotSrc?: string;
}

export interface InitialAppBootstrapResult {
  /** True hanya selama inisialisasi awal pertama kali berjalan */
  isInitializing: boolean;
}

const DEFAULT_MASCOT_SRC = '/images/mykas/mascot/mykas-mascot-friendly.png';

/**
 * Pre-decode gambar maskot dengan batas waktu singkat agar tidak memblokir startup
 * saat jaringan sangat lambat atau offline.
 */
function preloadMascotImage(src: string, timeoutMs = 450): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };

    const timer = window.setTimeout(finish, timeoutMs);

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    };
    img.onerror = finish;
    img.src = src;
  });
}

/**
 * Business logic inisialisasi awal MyKas.
 * Menjamin full-screen loading hanya berjalan SEKALI saat cold start,
 * tidak pernah muncul kembali saat perpindahan halaman, dan langsung hilang
 * begitu proses inisialisasi selesai.
 */
export function useInitialAppBootstrap({
  runBootstrap,
  mascotSrc = DEFAULT_MASCOT_SRC,
}: InitialAppBootstrapOptions): InitialAppBootstrapResult {
  const [isInitializing, setIsInitializing] = useState(true);
  const hasBootstrappedRef = useRef(false);

  useEffect(() => {
    if (hasBootstrappedRef.current) return;
    hasBootstrappedRef.current = true;

    let isMounted = true;

    const execute = async () => {
      try {
        await Promise.all([
          runBootstrap(),
          preloadMascotImage(mascotSrc),
        ]);
      } finally {
        if (isMounted) {
          setIsInitializing(false);
        }
      }
    };

    void execute();

    return () => {
      isMounted = false;
    };
  }, [runBootstrap, mascotSrc]);

  return { isInitializing };
}
