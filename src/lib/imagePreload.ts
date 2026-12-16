import { useEffect, useMemo, useState } from 'react';

export const MYKAS_CORE_IMAGE_ASSETS: ReadonlyArray<string> = [
  // Maskot & Brand Logo (diprioritaskan paling awal)
  '/images/mykas/mascot/mascot-full.png',
  '/images/mykas/mascot/mascot-head.png',
  '/images/mykas/logo/logo-putih-tulisan.svg',
  '/images/mykas/logo/logo_mykas.png',

  // Pemilih Bahasa
  '/images/mykas/bahasa/bahasa-indonesia.png',
  '/images/mykas/bahasa/bahasa-inggris.png',

  // Aset Beranda (Aksi Cepat, Anggaran & Empty State)
  '/images/mykas/beranda/aksicepat-scan-struk.png',
  '/images/mykas/beranda/aksicepat-transaksi-berulang.png',
  '/images/mykas/beranda/aksicepat-kelola-kategori.png',
  '/images/mykas/beranda/aksicepat-laporan-keuangan.png',
  '/images/mykas/beranda/kelola-wallet.png',
  '/images/mykas/beranda/kelola-budget.png',
  '/images/mykas/beranda/catat-transaksi.png',
  '/images/mykas/beranda/budget-clipboard.png',
  '/images/mykas/beranda/transaksi-terbaru.png',

  // Aset Pemindai Struk (Scan)
  '/images/mykas/Scan/tips-scan.png',

  // Banner & Logo Wallet Utama
  '/images/mykas/wallets/banner-wallet.png',
  '/images/mykas/wallets/banner-transfer-dana.png',
  '/images/mykas/wallets/wallet-tunai.png',
  '/images/mykas/wallets/bank-bca.svg',
  '/images/mykas/wallets/bank-mandiri.svg',
  '/images/mykas/wallets/bank-bri.svg',
  '/images/mykas/wallets/bank-bni.svg',
  '/images/mykas/wallets/bank-bsi.svg',
  '/images/mykas/wallets/gopay.svg',
  '/images/mykas/wallets/ovo.svg',
  '/images/mykas/wallets/dana.svg',
  '/images/mykas/wallets/shopee-pay.svg'
];

export const MYKAS_SECONDARY_WALLET_LOGOS: ReadonlyArray<string> = [
  '/images/mykas/wallets/seabank.svg',
  '/images/mykas/wallets/jago.svg',
  '/images/mykas/wallets/blu.svg',
  '/images/mykas/wallets/jenius.svg',
  '/images/mykas/wallets/bank-cimb.svg',
  '/images/mykas/wallets/bank-permata.svg',
  '/images/mykas/wallets/bank-btn.svg',
  '/images/mykas/wallets/bank-danamon.svg',
  '/images/mykas/wallets/bank-ocbc.svg',
  '/images/mykas/wallets/bank-maybank.svg',
  '/images/mykas/wallets/bank-mega.svg',
  '/images/mykas/wallets/bank-panin.svg',
  '/images/mykas/wallets/bank-uob.svg',
  '/images/mykas/wallets/bank-bjb.svg',
  '/images/mykas/wallets/bank-bca-syariah.svg',
  '/images/mykas/wallets/bank-bjb-syariah.svg',
  '/images/mykas/wallets/bank-muamalat.svg',
  '/images/mykas/wallets/nanobank-syariah.svg',
  '/images/mykas/wallets/bank-jakarta.svg',
  '/images/mykas/wallets/bank-citibank.svg',
  '/images/mykas/wallets/allo-bank.svg',
  '/images/mykas/wallets/neobank.svg',
  '/images/mykas/wallets/bank-saqu.svg',
  '/images/mykas/wallets/krom.svg',
  '/images/mykas/wallets/link-aja.svg',
  '/images/mykas/wallets/doku.svg'
];

export const MYKAS_NOTIFICATION_ASSETS: ReadonlyArray<string> = [
  '/images/mykas/notifikasi/empty-state-notifikasi.png',
  '/images/mykas/notifikasi/anggaran-hampir-habis.png',
  '/images/mykas/notifikasi/anggaran-kritis.png',
  '/images/mykas/notifikasi/anggaran-telah-habis.png',
  '/images/mykas/notifikasi/anggaran-terlampaui.png',
  '/images/mykas/notifikasi/belum-mencatat-pengeluaran.png',
  '/images/mykas/notifikasi/jangan-lupa-sisihkan-dana.png',
  '/images/mykas/notifikasi/laporan-bulanan-tersedia.png',
  '/images/mykas/notifikasi/login-dari-perangkat-baru.png',
  '/images/mykas/notifikasi/pengeluaran-bulan-ini-meningkat.png',
  '/images/mykas/notifikasi/pengingat-evaluasi-anggaran-bulanan.png',
  '/images/mykas/notifikasi/pengingat-pencatatan-pengeluaran.png',
  '/images/mykas/notifikasi/pengingat-transaksi-berulang.png',
  '/images/mykas/notifikasi/peringatan-keamanan-akun.png',
  '/images/mykas/notifikasi/sinkronisasi-berhasil.png',
  '/images/mykas/notifikasi/sinkronisasi-gagal.png',
  '/images/mykas/notifikasi/tagihan-segera-jatuh-tempo.png',
  '/images/mykas/notifikasi/target-berpotensi-terlambat.png',
  '/images/mykas/notifikasi/target-hampir-tercapai.png',
  '/images/mykas/notifikasi/target-keuangan-mendekati.png',
  '/images/mykas/notifikasi/target-keuangan-tercapai.png',
  '/images/mykas/notifikasi/transaksi-berulang-gagal.png'
];

export const MYKAS_TRANSACTION_CATEGORY_ASSETS: ReadonlyArray<string> = [
  // Pengeluaran (12 Kategori)
  '/images/mykas/transaksi/pengeluaran-konsumsi.png',
  '/images/mykas/transaksi/pengeluaran-rumah-tangga.png',
  '/images/mykas/transaksi/pengeluaran-belanja.png',
  '/images/mykas/transaksi/pengeluaran-transportasi.png',
  '/images/mykas/transaksi/pengeluaran-tagihan.png',
  '/images/mykas/transaksi/pengeluaran-hunian.png',
  '/images/mykas/transaksi/pengeluaran-kesehatan.png',
  '/images/mykas/transaksi/pengeluaran-hiburan.png',
  '/images/mykas/transaksi/pengeluaran-travel.png',
  '/images/mykas/transaksi/pengeluaran-pendidikan.png',
  '/images/mykas/transaksi/pengeluaran-sosial.png',
  '/images/mykas/transaksi/pengeluaran-lainnya.png',

  // Pemasukan (6 Kategori)
  '/images/mykas/transaksi/pemasukan-gaji.png',
  '/images/mykas/transaksi/pemasukan-bonus.png',
  '/images/mykas/transaksi/pemasukan-usaha.png',
  '/images/mykas/transaksi/pemasukan-investasi.png',
  '/images/mykas/transaksi/pemasukan-hadiah.png',
  '/images/mykas/transaksi/pemasukan-lainnya.png',

  // Banner Kelola Kategori & Ilustrasi Konfirmasi Batal Transaksi
  '/images/mykas/transaksi/kelola-kategori.png',
  '/images/mykas/transaksi/konfirmasi-batal-transaksi.png'
];

export const MYKAS_ROUTINE_ASSETS: ReadonlyArray<string> = [
  '/images/mykas/rutin/estimasi-bulanan.png'
];

const decodedImageSet = new Set<string>();
const failedImageSet = new Set<string>();
const inFlightImageMap = new Map<string, Promise<void>>();
// Simpan referensi kuat HTMLImageElement agar bitmap tetap hangat di memori (anti GC & anti render ulang)
const retainedImageMap = new Map<string, HTMLImageElement>();

export function isImagePredecoded(url: string): boolean {
  return decodedImageSet.has(url) || failedImageSet.has(url);
}

export function preloadAndDecodeImage(url: string): Promise<void> {
  if (!url || typeof window === 'undefined') {
    return Promise.resolve();
  }

  if (decodedImageSet.has(url) || failedImageSet.has(url)) {
    return Promise.resolve();
  }

  const existing = inFlightImageMap.get(url);
  if (existing) {
    return existing;
  }

  const task = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'sync';

    const finishSuccess = () => {
      retainedImageMap.set(url, img);
      decodedImageSet.add(url);
      inFlightImageMap.delete(url);
      resolve();
    };

    const finishError = () => {
      failedImageSet.add(url);
      inFlightImageMap.delete(url);
      resolve();
    };

    const decodeAndFinish = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finishSuccess).catch(finishSuccess);
      } else {
        finishSuccess();
      }
    };

    img.onload = decodeAndFinish;
    img.onerror = finishError;
    img.src = url;

    if (img.complete) {
      if (img.naturalWidth > 0) {
        decodeAndFinish();
      } else {
        finishError();
      }
    }
  });

  inFlightImageMap.set(url, task);
  return task;
}

export function warmSecondaryMyKasAssets(): void {
  if (typeof window === 'undefined') return;
  MYKAS_SECONDARY_WALLET_LOGOS.forEach((url) => {
    void preloadAndDecodeImage(url);
  });
  MYKAS_NOTIFICATION_ASSETS.forEach((url) => {
    void preloadAndDecodeImage(url);
  });
  MYKAS_TRANSACTION_CATEGORY_ASSETS.forEach((url) => {
    void preloadAndDecodeImage(url);
  });
  MYKAS_ROUTINE_ASSETS.forEach((url) => {
    void preloadAndDecodeImage(url);
  });
}

export interface UseMyKasAssetsReadyOptions {
  enabled?: boolean;
  extraUrls?: ReadonlyArray<string>;
  timeoutMs?: number;
}

export function useMyKasAssetsReady(
  options: UseMyKasAssetsReadyOptions = {}
): {
  assetsReady: boolean;
  progress: number;
} {
  const { enabled = true, extraUrls = [], timeoutMs = 4500 } = options;

  const targetUrls = useMemo(
    () =>
      Array.from(
        new Set([...MYKAS_CORE_IMAGE_ASSETS, ...extraUrls].filter(Boolean))
      ),
    [extraUrls]
  );

  const initiallyReady = useMemo(
    () => !enabled || targetUrls.every((url) => isImagePredecoded(url)),
    [enabled, targetUrls]
  );

  const [assetsReady, setAssetsReady] = useState<boolean>(initiallyReady);
  const [loadedCount, setLoadedCount] = useState<number>(() =>
    initiallyReady
      ? targetUrls.length
      : targetUrls.filter((url) => isImagePredecoded(url)).length
  );

  useEffect(() => {
    if (!enabled) {
      setAssetsReady(true);
      setLoadedCount(targetUrls.length);
      return;
    }

    if (targetUrls.every((url) => isImagePredecoded(url))) {
      setAssetsReady(true);
      setLoadedCount(targetUrls.length);
      warmSecondaryMyKasAssets();
      return;
    }

    let cancelled = false;
    let completed = 0;

    const safetyTimer = window.setTimeout(() => {
      if (cancelled) return;
      setAssetsReady(true);
      warmSecondaryMyKasAssets();
    }, timeoutMs);

    Promise.all(
      targetUrls.map((url) =>
        preloadAndDecodeImage(url).then(() => {
          if (cancelled) return;
          completed += 1;
          setLoadedCount(completed);
        })
      )
    ).then(() => {
      if (cancelled) return;
      window.clearTimeout(safetyTimer);
      setAssetsReady(true);
      warmSecondaryMyKasAssets();
    });

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
    };
  }, [enabled, targetUrls, timeoutMs]);

  const progress =
    targetUrls.length > 0
      ? Math.min(1, loadedCount / targetUrls.length)
      : 1;

  return { assetsReady, progress };
}
