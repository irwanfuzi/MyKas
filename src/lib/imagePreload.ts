import { useEffect, useMemo, useRef, useState } from 'react';

export const MYKAS_CORE_IMAGE_ASSETS: ReadonlyArray<string> = [
  // Prioritas 1: Splash, Header & Ilustrasi yang langsung terlihat di Beranda
  '/images/mykas/mascot/mascot-full.png',
  '/images/mykas/logo/logo-putih-tulisan.svg',
  '/images/mykas/beranda/kalender-anggaran.png',
  '/images/mykas/beranda/aksicepat-scan-struk.png',
  '/images/mykas/beranda/aksicepat-transaksi-berulang.png',
  '/images/mykas/beranda/aksicepat-kelola-kategori.png',
  '/images/mykas/beranda/aksicepat-laporan-keuangan.png',
  '/images/mykas/beranda/transaksi-terbaru.png',
  '/images/mykas/mascot/mascot-head.png',
  '/images/mykas/logo/logo_mykas.png',

  // Prioritas 2: Aset Beranda lanjutan & Logo Wallet Utama
  '/images/mykas/beranda/kelola-wallet.png',
  '/images/mykas/beranda/kelola-budget.png',
  '/images/mykas/beranda/catat-transaksi.png',
  '/images/mykas/beranda/budget-clipboard.png',
  '/images/mykas/wallets/wallet-tunai.png',
  '/images/mykas/wallets/bank-bca.svg',
  '/images/mykas/wallets/bank-mandiri.svg',
  '/images/mykas/wallets/bank-bri.svg',
  '/images/mykas/wallets/bank-bni.svg',
  '/images/mykas/wallets/bank-bsi.svg',
  '/images/mykas/wallets/gopay.svg',
  '/images/mykas/wallets/ovo.svg',
  '/images/mykas/wallets/dana.svg',
  '/images/mykas/wallets/shopee-pay.svg',

  // Prioritas 3: Pemilih Bahasa, Scan & Banner Subpage
  '/images/mykas/bahasa/bahasa-indonesia.png',
  '/images/mykas/bahasa/bahasa-inggris.png',
  '/images/mykas/Scan/tips-scan.png',
  '/images/mykas/wallets/banner-wallet.png',
  '/images/mykas/wallets/banner-transfer-dana.png'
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

export const MYKAS_WALLET_CATEGORY_ASSETS: ReadonlyArray<string> = [
  '/images/mykas/kategori wallet/dana-penghasilan.png',
  '/images/mykas/kategori wallet/dana-harian.png',
  '/images/mykas/kategori wallet/tagihan-rutin.png',
  '/images/mykas/kategori wallet/tabungan.png',
  '/images/mykas/kategori wallet/dana-darurat.png',
  '/images/mykas/kategori wallet/investasi.png',
  '/images/mykas/kategori wallet/target.png',
  '/images/mykas/kategori wallet/gaya-hidup.png',
  '/images/mykas/kategori wallet/bisnis.png',
  '/images/mykas/kategori wallet/dana-keluarga.png',
  '/images/mykas/kategori wallet/lainnya.png'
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
  // Pengeluaran Utama (12 Kategori)
  '/images/mykas/transaksi/pengeluaran/konsumsi.png',
  '/images/mykas/transaksi/pengeluaran/rumah-tangga.png',
  '/images/mykas/transaksi/pengeluaran/belanja.png',
  '/images/mykas/transaksi/pengeluaran/transportasi.png',
  '/images/mykas/transaksi/pengeluaran/tagihan.png',
  '/images/mykas/transaksi/pengeluaran/hunian.png',
  '/images/mykas/transaksi/pengeluaran/kesehatan.png',
  '/images/mykas/transaksi/pengeluaran/hiburan.png',
  '/images/mykas/transaksi/pengeluaran/travel.png',
  '/images/mykas/transaksi/pengeluaran/pendidikan.png',
  '/images/mykas/transaksi/pengeluaran/sosial.png',
  '/images/mykas/transaksi/pengeluaran/lainnya.png',

  // Pemasukan Utama (6 Kategori)
  '/images/mykas/transaksi/pemasukan/gaji.png',
  '/images/mykas/transaksi/pemasukan/bonus.png',
  '/images/mykas/transaksi/pemasukan/usaha.png',
  '/images/mykas/transaksi/pemasukan/investasi.png',
  '/images/mykas/transaksi/pemasukan/hadiah.png',
  '/images/mykas/transaksi/pemasukan/lainnya.png',

  // Banner Kelola Kategori & Ilustrasi Konfirmasi Batal Transaksi
  '/images/mykas/transaksi/kelola-kategori.png',
  '/images/mykas/transaksi/konfirmasi-batal-transaksi.png'
];

export const MYKAS_CUSTOM_CATEGORY_ASSETS: ReadonlyArray<string> = [
  // Kategori Kustom Pengeluaran (12 Aset PNG)
  '/images/mykas/transaksi/pengeluaran/perbaikan.png',
  '/images/mykas/transaksi/pengeluaran/perawatan.png',
  '/images/mykas/transaksi/pengeluaran/pakaian.png',
  '/images/mykas/transaksi/pengeluaran/olahraga.png',
  '/images/mykas/transaksi/pengeluaran/laundry.png',
  '/images/mykas/transaksi/pengeluaran/langganan.png',
  '/images/mykas/transaksi/pengeluaran/kebersihan.png',
  '/images/mykas/transaksi/pengeluaran/hewan.png',
  '/images/mykas/transaksi/pengeluaran/gadget.png',
  '/images/mykas/transaksi/pengeluaran/elektronik.png',
  '/images/mykas/transaksi/pengeluaran/anak.png',
  '/images/mykas/transaksi/pengeluaran/aksesori.png',

  // Kategori Kustom Pemasukan (10 Aset PNG)
  '/images/mykas/transaksi/pemasukan/cashback.png',
  '/images/mykas/transaksi/pemasukan/tunjangan.png',
  '/images/mykas/transaksi/pemasukan/tip.png',
  '/images/mykas/transaksi/pemasukan/sewa.png',
  '/images/mykas/transaksi/pemasukan/pengembalian-dana.png',
  '/images/mykas/transaksi/pemasukan/lembur.png',
  '/images/mykas/transaksi/pemasukan/komisi.png',
  '/images/mykas/transaksi/pemasukan/insentif.png',
  '/images/mykas/transaksi/pemasukan/honor.png',
  '/images/mykas/transaksi/pemasukan/freelance.png'
];

export const MYKAS_ROUTINE_ASSETS: ReadonlyArray<string> = [
  '/images/mykas/rutin/estimasi-bulanan.png'
];

export const MYKAS_ANALISIS_ASSETS: ReadonlyArray<string> = [
  '/images/mykas/analisis/analisis-budget.png',
  '/images/mykas/tujuan finansial/insight-tujuan.png'
];

const EMPTY_EXTRA_URLS: ReadonlyArray<string> = [];
const WARMED_ASSETS_STORAGE_KEY = 'mykas_warmed_assets_v1';
const STATIC_IMAGES_CACHE_NAME = 'mykas-static-images-v1';
const MAX_HIGH_PRIORITY_CONCURRENT = 4;
const MAX_LOW_PRIORITY_CONCURRENT = 2;
const SINGLE_IMAGE_TIMEOUT_MS = 4500;
const SECONDARY_WARM_DELAY_MS = 1600;

const decodedImageSet = new Set<string>();
const failedImageSet = new Set<string>();
const inFlightImageMap = new Map<string, Promise<void>>();
// Simpan referensi kuat HTMLImageElement agar bitmap tetap hangat di memori (anti GC & anti render ulang)
const retainedImageMap = new Map<string, HTMLImageElement>();
const cachePersistedSet = new Set<string>();

let secondaryWarmStarted = false;
let staticImageCachePromise: Promise<Cache | null> | null = null;

function getStaticImageCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return Promise.resolve(null);
  if (!staticImageCachePromise) {
    staticImageCachePromise = caches
      .open(STATIC_IMAGES_CACHE_NAME)
      .catch(() => null);
  }
  return staticImageCachePromise;
}

// Pastikan setiap gambar yang sukses dimuat tersimpan di mykas-static-images-v1
// memakai force-cache (tanpa unduh ulang dari jaringan) agar 100% siap saat offline.
function persistImageToOfflineCache(url: string): void {
  if (
    typeof window === 'undefined' ||
    typeof caches === 'undefined' ||
    !url.startsWith('/images/mykas/') ||
    cachePersistedSet.has(url)
  ) {
    return;
  }
  cachePersistedSet.add(url);

  void getStaticImageCache().then(async (cache) => {
    if (!cache) return;
    try {
      const existing = await cache.match(url);
      if (existing) return;
      const res = await fetch(url, { cache: 'force-cache' });
      if (res.ok || res.type === 'opaque') {
        await cache.put(url, res.clone());
      }
    } catch {
      cachePersistedSet.delete(url);
    }
  });
}

function readPersistedWarmedSet(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(WARMED_ASSETS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((item): item is string => typeof item === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

const persistedReadySet = readPersistedWarmedSet();
let persistTimer: number | null = null;

function schedulePersistWarmedSet(): void {
  if (typeof window === 'undefined' || persistTimer !== null) return;
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    try {
      window.localStorage.setItem(
        WARMED_ASSETS_STORAGE_KEY,
        JSON.stringify(Array.from(persistedReadySet))
      );
    } catch {
      // Abaikan jika kuota storage penuh
    }
  }, 600);
}

// Reset daftar gagal sementara saat koneksi kembali online agar gambar bisa dimuat ulang
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    failedImageSet.clear();
  });
}

interface DecodeQueueTask {
  url: string;
  priority: boolean;
  run: () => void;
}

const highPriorityQueue: DecodeQueueTask[] = [];
const lowPriorityQueue: DecodeQueueTask[] = [];
let activeDecodeCount = 0;
let idlePumpScheduled = false;

function runLowPriorityPump(): void {
  idlePumpScheduled = false;
  if (highPriorityQueue.length > 0) {
    pumpDecodeQueue();
    return;
  }
  if (activeDecodeCount >= MAX_LOW_PRIORITY_CONCURRENT) return;
  const nextTask = lowPriorityQueue.shift();
  if (!nextTask) return;
  activeDecodeCount += 1;
  nextTask.run();
}

function pumpDecodeQueue(): void {
  while (
    activeDecodeCount < MAX_HIGH_PRIORITY_CONCURRENT &&
    highPriorityQueue.length > 0
  ) {
    const nextHigh = highPriorityQueue.shift();
    if (!nextHigh) break;
    activeDecodeCount += 1;
    nextHigh.run();
  }

  // Jalankan tugas prioritas rendah hanya setelah antrean prioritas tinggi kosong
  if (
    highPriorityQueue.length === 0 &&
    activeDecodeCount < MAX_LOW_PRIORITY_CONCURRENT &&
    lowPriorityQueue.length > 0 &&
    !idlePumpScheduled
  ) {
    idlePumpScheduled = true;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(runLowPriorityPump, { timeout: 350 });
    } else {
      window.setTimeout(runLowPriorityPump, 48);
    }
  }
}

function enqueueImageDecode(
  url: string,
  priority: boolean = true
): Promise<void> {
  if (!url || typeof window === 'undefined') {
    return Promise.resolve();
  }

  if (decodedImageSet.has(url)) {
    return Promise.resolve();
  }

  if (failedImageSet.has(url) && !priority) {
    return Promise.resolve();
  }

  const existing = inFlightImageMap.get(url);
  if (existing) {
    if (priority) {
      const lowIdx = lowPriorityQueue.findIndex((t) => t.url === url);
      if (lowIdx >= 0) {
        const [promoted] = lowPriorityQueue.splice(lowIdx, 1);
        promoted.priority = true;
        highPriorityQueue.push(promoted);
        pumpDecodeQueue();
      }
    }
    return existing;
  }

  const taskPromise = new Promise<void>((resolve) => {
    const startDecode = () => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(imageGuardTimer);
        activeDecodeCount = Math.max(0, activeDecodeCount - 1);
        inFlightImageMap.delete(url);
        resolve();
        pumpDecodeQueue();
      };

      const imageGuardTimer = window.setTimeout(done, SINGLE_IMAGE_TIMEOUT_MS);

      const img = new Image();
      img.decoding = priority ? 'sync' : 'async';

      const finishSuccess = () => {
        retainedImageMap.set(url, img);
        decodedImageSet.add(url);
        failedImageSet.delete(url);
        if (!persistedReadySet.has(url)) {
          persistedReadySet.add(url);
          schedulePersistWarmedSet();
        }
        persistImageToOfflineCache(url);
        done();
      };

      const finishError = () => {
        // Hanya tandai gagal jika sedang online; saat offline biarkan tetap bisa dicoba ulang nanti
        if (typeof navigator === 'undefined' || navigator.onLine) {
          failedImageSet.add(url);
          if (persistedReadySet.delete(url)) {
            schedulePersistWarmedSet();
          }
        }
        done();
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
    };

    const queue = priority ? highPriorityQueue : lowPriorityQueue;
    queue.push({ url, priority, run: startDecode });
    pumpDecodeQueue();
  });

  inFlightImageMap.set(url, taskPromise);
  return taskPromise;
}

export function isImagePredecoded(url: string): boolean {
  return (
    decodedImageSet.has(url) ||
    persistedReadySet.has(url) ||
    failedImageSet.has(url)
  );
}

export function preloadAndDecodeImage(url: string): Promise<void> {
  return enqueueImageDecode(url, true);
}

export function warmSecondaryMyKasAssets(): void {
  if (typeof window === 'undefined' || secondaryWarmStarted) return;
  secondaryWarmStarted = true;

  const secondaryGroups: ReadonlyArray<ReadonlyArray<string>> = [
    MYKAS_ANALISIS_ASSETS,
    MYKAS_TRANSACTION_CATEGORY_ASSETS,
    MYKAS_WALLET_CATEGORY_ASSETS,
    MYKAS_ROUTINE_ASSETS,
    MYKAS_CUSTOM_CATEGORY_ASSETS,
    MYKAS_SECONDARY_WALLET_LOGOS,
    MYKAS_NOTIFICATION_ASSETS
  ];

  // Tunda pemanasan aset sekunder agar aset utama Beranda selesai dulu tanpa rebutan bandwidth
  window.setTimeout(() => {
    secondaryGroups.forEach((group) => {
      group.forEach((url) => {
        void enqueueImageDecode(url, false);
      });
    });
  }, SECONDARY_WARM_DELAY_MS);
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
  const {
    enabled = true,
    extraUrls = EMPTY_EXTRA_URLS,
    timeoutMs = 1500
  } = options;

  const extraKey = extraUrls.length > 0 ? extraUrls.join('|') : '';

  const targetUrls = useMemo(
    () =>
      Array.from(
        new Set([...MYKAS_CORE_IMAGE_ASSETS, ...extraUrls].filter(Boolean))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [extraKey]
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
  const hasStartedCoreWarmRef = useRef(false);

  useEffect(() => {
    if (!enabled) {
      setAssetsReady(true);
      setLoadedCount(targetUrls.length);
      return;
    }

    if (hasStartedCoreWarmRef.current) return;
    hasStartedCoreWarmRef.current = true;

    if (targetUrls.every((url) => isImagePredecoded(url))) {
      setAssetsReady(true);
      setLoadedCount(targetUrls.length);
      // Hangatkan ulang bitmap ke retainedImageMap & pastikan tersimpan di Cache Storage offline
      targetUrls.forEach((url, idx) => {
        void enqueueImageDecode(url, idx < 8);
      });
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
        enqueueImageDecode(url, true).then(() => {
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
