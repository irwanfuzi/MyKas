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

const decodedImageSet = new Set<string>();
const failedImageSet = new Set<string>();
const inFlightImageMap = new Map<string, Promise<void>>();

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
    img.decoding = 'async';

    const finishSuccess = () => {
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
