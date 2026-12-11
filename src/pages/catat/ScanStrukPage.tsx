import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Camera,
  Check,
  CheckCircle2,
  ChevronUp,
  Contrast,
  Crop,
  Droplets,
  HelpCircle,
  Image as ImageIcon,
  Landmark,
  ReceiptText,
  RotateCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Triangle,
  Wallet,
  WifiOff,
  X,
  Zap
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useBackAction } from '../../lib/back';
import { triggerHaptic } from '../../lib/context';
import {
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { useAppLanguage } from '../../lib/language';
import {
  ReceiptCategoryKey,
  ScannedReceiptResult,
  scanReceiptHybrid
} from '../../lib/receiptScanner';
import { MyKasWallet } from '../../types/finance';

export interface PendingReceiptCapture {
  id: number;
  file: File;
}

export interface ScanStrukPageProps {
  wallets?: MyKasWallet[];
  initialSelectedWalletId?: string | null;
  initialCapture?: PendingReceiptCapture | null;
  onConsumeInitialCapture?: () => void;
  onBack?: () => void;
  onApplyReceipt?: (
    result: ScannedReceiptResult,
    selectedWalletId?: string
  ) => void;
}

interface PendingReceiptPhoto {
  source: File | Blob | HTMLCanvasElement;
  previewUrl: string;
}

type GalleryCategoryFilter = 'all' | 'camera' | 'screenshot' | 'downloads';
type AdjustMetricKey = 'brightness' | 'contrast' | 'saturation' | 'sharpness';

interface PhotoAdjustmentValues {
  brightness: number;
  contrast: number;
  saturation: number;
  sharpness: number;
}

interface GallerySampleItem {
  id: string;
  label: string;
  category: Exclude<GalleryCategoryFilter, 'all'>;
  dataUrl: string;
}

interface ExtendedMediaTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  focusMode?: string[];
}

interface ExtendedMediaTrackConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
  focusMode?: string;
  pointsOfInterest?: Array<{ x: number; y: number }>;
}

interface ImageCaptureLike {
  takePhoto: () => Promise<Blob>;
}

interface WindowWithImageCapture extends Window {
  ImageCapture?: new (track: MediaStreamTrack) => ImageCaptureLike;
}

const TIPS_SCAN_MASCOT_URL = '/images/mykas/Scan/tips-scan.png';

const DEFAULT_ADJUSTMENTS: PhotoAdjustmentValues = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  sharpness: 0
};

const ADJUST_METRICS: Array<{
  key: AdjustMetricKey;
  labelId: string;
  labelEn: string;
  min: number;
  max: number;
}> = [
  {
    key: 'brightness',
    labelId: 'Kecerahan',
    labelEn: 'Brightness',
    min: -50,
    max: 50
  },
  {
    key: 'contrast',
    labelId: 'Kontras',
    labelEn: 'Contrast',
    min: -50,
    max: 50
  },
  {
    key: 'saturation',
    labelId: 'Saturasi',
    labelEn: 'Saturation',
    min: -50,
    max: 50
  },
  {
    key: 'sharpness',
    labelId: 'Ketajaman',
    labelEn: 'Sharpness',
    min: 0,
    max: 100
  }
];

const CATEGORY_LABELS: Record<
  ReceiptCategoryKey,
  { id: string; en: string }
> = {
  food_drink: { id: 'Makanan & Minuman', en: 'Food & Beverages' },
  transport: { id: 'Transportasi & BBM', en: 'Transport & Fuel' },
  shopping: { id: 'Belanja Harian', en: 'Daily Shopping' },
  bills: { id: 'Tagihan & Listrik', en: 'Bills & Utilities' },
  health: { id: 'Kesehatan', en: 'Healthcare' }
};

const WALLET_LOGO_RULES: Array<{ pattern: RegExp; path: string }> = [
  {
    pattern: /bca\s*syariah/i,
    path: '/images/mykas/wallets/bank-bca-syariah.svg'
  },
  { pattern: /\bbca\b/i, path: '/images/mykas/wallets/bank-bca.svg' },
  {
    pattern: /bni\s*syariah/i,
    path: '/images/mykas/wallets/bank-bni.svg'
  },
  { pattern: /\bbni\b/i, path: '/images/mykas/wallets/bank-bni.svg' },
  {
    pattern: /bri\s*syariah/i,
    path: '/images/mykas/wallets/bank-bri.svg'
  },
  { pattern: /\bbri\b/i, path: '/images/mykas/wallets/bank-bri.svg' },
  {
    pattern: /mandiri\s*taspen/i,
    path: '/images/mykas/wallets/bank-mandiri-taspen.svg'
  },
  { pattern: /mandiri/i, path: '/images/mykas/wallets/bank-mandiri.svg' },
  {
    pattern: /\bbsi\b|bank\s*syariah\s*indonesia/i,
    path: '/images/mykas/wallets/bank-bsi.svg'
  },
  { pattern: /cimb/i, path: '/images/mykas/wallets/bank-cimb-niaga.svg' },
  { pattern: /danamon/i, path: '/images/mykas/wallets/bank-danamon.svg' },
  { pattern: /permata/i, path: '/images/mykas/wallets/bank-permata.svg' },
  { pattern: /\bbtn\b/i, path: '/images/mykas/wallets/bank-btn.svg' },
  { pattern: /jago/i, path: '/images/mykas/wallets/bank-jago.svg' },
  { pattern: /seabank/i, path: '/images/mykas/wallets/bank-seabank.svg' },
  { pattern: /\bblu\b/i, path: '/images/mykas/wallets/bank-blu.svg' },
  { pattern: /jenius|btpn/i, path: '/images/mykas/wallets/bank-jenius.svg' },
  { pattern: /maybank/i, path: '/images/mykas/wallets/bank-maybank.svg' },
  { pattern: /ocbc/i, path: '/images/mykas/wallets/bank-ocbc.svg' },
  { pattern: /panin/i, path: '/images/mykas/wallets/bank-panin.svg' },
  { pattern: /mega/i, path: '/images/mykas/wallets/bank-mega.svg' },
  { pattern: /sinarmas/i, path: '/images/mykas/wallets/bank-sinarmas.svg' },
  { pattern: /muamalat/i, path: '/images/mykas/wallets/bank-muamalat.svg' },
  { pattern: /gopay/i, path: '/images/mykas/wallets/ewallet-gopay.svg' },
  { pattern: /\bovo\b/i, path: '/images/mykas/wallets/ewallet-ovo.svg' },
  { pattern: /\bdana\b/i, path: '/images/mykas/wallets/ewallet-dana.svg' },
  {
    pattern: /shopeepay|shopee/i,
    path: '/images/mykas/wallets/ewallet-shopeepay.svg'
  },
  { pattern: /linkaja/i, path: '/images/mykas/wallets/ewallet-linkaja.svg' },
  { pattern: /astrapay/i, path: '/images/mykas/wallets/ewallet-astrapay.svg' },
  { pattern: /i\.?saku/i, path: '/images/mykas/wallets/ewallet-isaku.svg' },
  { pattern: /sakuku/i, path: '/images/mykas/wallets/ewallet-sakuku.svg' }
];

function resolveWalletLogoSrc(wallet: MyKasWallet): string | null {
  if (wallet.kind === 'cash') return null;
  const label = `${wallet.providerName || ''} ${wallet.name || ''}`.trim();
  if (!label) return null;
  for (const rule of WALLET_LOGO_RULES) {
    if (rule.pattern.test(label)) {
      return rule.path;
    }
  }
  return null;
}

function formatIDR(amount: number): string {
  return (
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount)
  );
}

function formatSignedNumber(val: number): string {
  return val > 0 ? `+${val}` : `${val}`;
}

function buildPhotoCssFilter(adj: PhotoAdjustmentValues): string {
  const brightnessPct = Math.max(0.45, 1 + adj.brightness * 0.008);
  const contrastPct = Math.max(0.5, 1 + adj.contrast * 0.01);
  const saturatePct = Math.max(0, 1 + adj.saturation * 0.012);
  return `brightness(${brightnessPct.toFixed(3)}) contrast(${contrastPct.toFixed(3)}) saturate(${saturatePct.toFixed(3)})`;
}

function createSampleReceiptDataUrl(opts: {
  storeTitle: string;
  address: string;
  dateText: string;
  items: Array<{ name: string; qty: string; price: string }>;
  totalText: string;
  footerNote: string;
}): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Latar kayu hangat ala meja foto struk
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGrad.addColorStop(0, '#B97843');
  bgGrad.addColorStop(1, '#9E6130');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Kertas struk putih di tengah
  const px = 48;
  const py = 36;
  const pw = canvas.width - px * 2;
  const ph = canvas.height - py * 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(px, py, pw, ph);

  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'center';
  ctx.font = 'italic 700 32px Inter, sans-serif';
  ctx.fillText(opts.storeTitle, canvas.width / 2, py + 62);

  ctx.font = '500 15px Inter, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(opts.address, canvas.width / 2, py + 94);

  ctx.textAlign = 'left';
  ctx.font = '600 14px Inter, sans-serif';
  ctx.fillStyle = '#1E293B';
  ctx.fillText(`Tanggal : ${opts.dateText}`, px + 26, py + 144);

  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(px + 24, py + 166);
  ctx.lineTo(px + pw - 24, py + 166);
  ctx.stroke();
  ctx.setLineDash([]);

  let rowY = py + 202;
  opts.items.forEach((it) => {
    ctx.font = '600 15px Inter, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'left';
    ctx.fillText(it.name, px + 24, rowY);

    ctx.textAlign = 'center';
    ctx.fillText(it.qty, px + pw * 0.58, rowY);

    ctx.textAlign = 'right';
    ctx.fillText(it.price, px + pw - 24, rowY);
    rowY += 32;
  });

  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(px + 24, rowY + 8);
  ctx.lineTo(px + pw - 24, rowY + 8);
  ctx.stroke();
  ctx.setLineDash([]);

  rowY += 46;
  ctx.textAlign = 'left';
  ctx.font = '700 22px Inter, sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.fillText('Total', px + 24, rowY);

  ctx.textAlign = 'right';
  ctx.fillText(opts.totalText, px + pw - 24, rowY);

  rowY += 56;
  ctx.textAlign = 'center';
  ctx.font = '600 15px Inter, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(opts.footerNote, canvas.width / 2, rowY);

  return canvas.toDataURL('image/jpeg', 0.9);
}

function buildGallerySamples(): GallerySampleItem[] {
  if (typeof document === 'undefined') return [];
  const items: GallerySampleItem[] = [
    {
      id: 'sample-alfamart',
      label: 'Struk Alfamart Belanja',
      category: 'camera',
      dataUrl: createSampleReceiptDataUrl({
        storeTitle: 'Alfamart',
        address: 'Jl. Pahlawan No. 12 Bandung',
        dateText: '08 Des 2026 10:24',
        items: [
          { name: 'Mie Instan Goreng', qty: '2', price: '15.000' },
          { name: 'Minyak Goreng 1L', qty: '1', price: '18.500' },
          { name: 'Gula Pasir 1 Kg', qty: '1', price: '15.000' },
          { name: 'Susu UHT 1L', qty: '1', price: '17.500' }
        ],
        totalText: 'Rp 64.000',
        footerNote: 'Terima Kasih'
      })
    },
    {
      id: 'sample-indomaret',
      label: 'Struk Indomaret Minimarket',
      category: 'camera',
      dataUrl: createSampleReceiptDataUrl({
        storeTitle: 'Indomaret',
        address: 'Jl. Merdeka No. 45',
        dateText: '07 Des 2026 18:10',
        items: [
          { name: 'Air Mineral 600ml', qty: '2', price: '8.000' },
          { name: 'Roti Tawar Gandum', qty: '1', price: '16.000' },
          { name: 'Kopi Susu Kaleng', qty: '2', price: '18.000' }
        ],
        totalText: 'Rp 42.000',
        footerNote: 'Selamat Belanja Kembali'
      })
    },
    {
      id: 'sample-superindo',
      label: 'Struk Superindo Supermarket',
      category: 'screenshot',
      dataUrl: createSampleReceiptDataUrl({
        storeTitle: 'Superindo',
        address: 'Jl. Sudirman No. 88',
        dateText: '06 Des 2026 14:42',
        items: [
          { name: 'Beras Premium 5kg', qty: '1', price: '74.000' },
          { name: 'Telur Ayam 1kg', qty: '1', price: '28.500' },
          { name: 'Sabun Cuci Cair', qty: '1', price: '20.000' }
        ],
        totalText: 'Rp 122.500',
        footerNote: 'Terima Kasih'
      })
    },
    {
      id: 'sample-yogya',
      label: 'Struk Yogya Toserba',
      category: 'downloads',
      dataUrl: createSampleReceiptDataUrl({
        storeTitle: 'YOGYA',
        address: 'Jl. Asia Afrika No. 19',
        dateText: '05 Des 2026 19:05',
        items: [
          { name: 'Teh Botol Kotak', qty: '2', price: '11.000' },
          { name: 'Biskuit Kelapa', qty: '1', price: '14.000' },
          { name: 'Pasta Gigi 160g', qty: '1', price: '19.000' }
        ],
        totalText: 'Rp 44.000',
        footerNote: 'Terima Kasih'
      })
    }
  ];
  return items.filter((it) => Boolean(it.dataUrl));
}

function isStreamLive(stream: MediaStream | null): boolean {
  if (!stream || !stream.active) return false;
  const tracks = stream.getVideoTracks();
  return tracks.length > 0 && tracks.some((track) => track.readyState === 'live');
}

function readBlobPreviewDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

async function selectPrimaryRearCameraId(): Promise<string | undefined> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== 'function'
  ) {
    return undefined;
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = devices.filter((d) => d.kind === 'videoinput');
    if (videoInputs.length <= 1) return undefined;

    const rearCameras = videoInputs.filter((d) =>
      /(back|rear|environment)/i.test(d.label)
    );
    if (rearCameras.length === 0) return undefined;

    const primaryLens =
      rearCameras.find(
        (d) =>
          /camera2?\s*0\b/i.test(d.label) &&
          !/(wide|ultra|macro|tele|depth)/i.test(d.label)
      ) ||
      rearCameras.find(
        (d) => !/(wide|ultra|macro|tele|depth)/i.test(d.label)
      ) ||
      rearCameras[0];

    return primaryLens?.deviceId || undefined;
  } catch {
    return undefined;
  }
}

interface WalletLogoAvatarProps {
  wallet: MyKasWallet;
  sizeClass?: string;
}

const WalletLogoAvatar: React.FC<WalletLogoAvatarProps> = ({
  wallet,
  sizeClass = 'w-[calc(32*var(--u))] h-[calc(32*var(--u))]'
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const logoSrc = resolveWalletLogoSrc(wallet);

  useEffect(() => {
    setImgFailed(false);
  }, [logoSrc]);

  if (logoSrc && !imgFailed) {
    return (
      <span
        className={`${sizeClass} rounded-[calc(8*var(--u))] bg-white flex items-center justify-center p-[calc(4*var(--u))] shrink-0 overflow-hidden`}
      >
        <img
          src={logoSrc}
          alt={wallet.name}
          draggable={false}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain pointer-events-none"
        />
      </span>
    );
  }

  const FallbackIcon =
    wallet.kind === 'bank'
      ? Landmark
      : wallet.kind === 'ewallet'
        ? Smartphone
        : Banknote;

  return (
    <span
      className={`${sizeClass} rounded-[calc(8*var(--u))] bg-white text-[#730217] flex items-center justify-center shrink-0`}
    >
      <FallbackIcon
        className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
        strokeWidth={2}
      />
    </span>
  );
};

export const ScanStrukPage: React.FC<ScanStrukPageProps> = ({
  wallets = [],
  initialSelectedWalletId = null,
  initialCapture = null,
  onConsumeInitialCapture,
  onBack,
  onApplyReceipt
}) => {
  const { language } = useAppLanguage();

  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [wallets]
  );

  const [selectedWalletId, setSelectedWalletId] = useState<string>(() => {
    if (
      initialSelectedWalletId &&
      sortedWallets.some((w) => w.id === initialSelectedWalletId)
    ) {
      return initialSelectedWalletId;
    }
    return sortedWallets[0]?.id || '';
  });

  useEffect(() => {
    if (sortedWallets.length === 0) return;
    if (!sortedWallets.some((w) => w.id === selectedWalletId)) {
      setSelectedWalletId(sortedWallets[0].id);
    }
  }, [selectedWalletId, sortedWallets]);

  const selectedWallet = useMemo(
    () =>
      sortedWallets.find((w) => w.id === selectedWalletId) ||
      sortedWallets[0] ||
      null,
    [selectedWalletId, sortedWallets]
  );

  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const dropupPanelRef = useRef<HTMLDivElement | null>(null);
  const [dropupHeightPx, setDropupHeightPx] = useState(0);

  // Ukur tinggi alami panel dropup secara presisi agar gerakan meluncur mulus 60fps
  useEffect(() => {
    const el = dropupPanelRef.current;
    if (!el || sortedWallets.length === 0) {
      setDropupHeightPx(0);
      return;
    }

    const measure = () => {
      const h = el.offsetHeight;
      if (h > 0) setDropupHeightPx(h);
    };

    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [sortedWallets.length, language]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const viewfinderRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const streamRequestIdRef = useRef(0);
  const focusTimerRef = useRef<number | null>(null);
  const continuousRestoreTimerRef = useRef<number | null>(null);
  const consumedCaptureIdRef = useRef<number | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [flashOn, setFlashOn] = useState(false);

  const [focusReticle, setFocusReticle] = useState<{
    id: number;
    x: number;
    y: number;
  } | null>(null);

  // Tahap Pratinjau Foto setelah kamera atau galeri
  const [pendingPhoto, setPendingPhoto] = useState<PendingReceiptPhoto | null>(
    null
  );
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [croppedRatio, setCroppedRatio] = useState<
    'full' | '3:4' | '1:1'
  >('full');
  const [appliedAdjustments, setAppliedAdjustments] =
    useState<PhotoAdjustmentValues>(DEFAULT_ADJUSTMENTS);

  // Mode Sesuaikan Foto (Split Before/After + Chip + Slider)
  const [adjustModeOpen, setAdjustModeOpen] = useState(false);
  const [activeAdjustMetric, setActiveAdjustMetric] =
    useState<AdjustMetricKey>('brightness');
  const [draftAdjustments, setDraftAdjustments] = useState<PhotoAdjustmentValues>(
    DEFAULT_ADJUSTMENTS
  );
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const draggingSplitRef = useRef<boolean>(false);

  // Sheet Pilih Foto Galeri
  const [gallerySheetOpen, setGallerySheetOpen] = useState(false);
  const [galleryQuery, setGalleryQuery] = useState('');
  const [galleryCategory, setGalleryCategory] =
    useState<GalleryCategoryFilter>('all');
  const [gallerySamples] = useState<GallerySampleItem[]>(() =>
    buildGallerySamples()
  );
  const [selectedGalleryId, setSelectedGalleryId] = useState<string | null>(
    () => gallerySamples[0]?.id || null
  );

  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string>('');
  const [toastHint, setToastHint] = useState<string>('');

  // BottomSheet bantuan & hasil scan
  const [helpSheetOpen, setHelpSheetOpen] = useState(false);
  const [tipsMascotReady, setTipsMascotReady] = useState<boolean>(() =>
    isImagePredecoded(TIPS_SCAN_MASCOT_URL)
  );
  const [tipsMascotError, setTipsMascotError] = useState(false);
  const [scanResult, setScanResult] = useState<ScannedReceiptResult | null>(
    null
  );

  // Pre-decode ilustrasi maskot Tips Scan Struk agar tampil instan tanpa garis tepi <img>
  useEffect(() => {
    if (tipsMascotReady) return;
    let active = true;
    void preloadAndDecodeImage(TIPS_SCAN_MASCOT_URL).then(() => {
      if (active) setTipsMascotReady(true);
    });
    return () => {
      active = false;
    };
  }, [tipsMascotReady]);

  // Sinkronkan status bar & warna dasar ke #730217 saat layar Scan Struk aktif
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', '#730217');
    }
    document.documentElement.style.backgroundColor = '#730217';
    document.body.style.backgroundColor = '#0F172A';

    return () => {
      if (metaTheme) {
        metaTheme.setAttribute('content', '#FAFAFA');
      }
      document.documentElement.style.backgroundColor = '#FAFAFA';
      document.body.style.backgroundColor = '#FAFAFA';
    };
  }, []);

  const resetPhotoEditState = useCallback(() => {
    setRotationDeg(0);
    setCroppedRatio('full');
    setAppliedAdjustments(DEFAULT_ADJUSTMENTS);
    setDraftAdjustments(DEFAULT_ADJUSTMENTS);
    setActiveAdjustMetric('brightness');
    setSplitPercent(50);
    setAdjustModeOpen(false);
  }, []);

  const stopCameraStream = useCallback(() => {
    streamRequestIdRef.current += 1;
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }
    if (continuousRestoreTimerRef.current !== null) {
      window.clearTimeout(continuousRestoreTimerRef.current);
      continuousRestoreTimerRef.current = null;
    }
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Abaikan error saat menghentikan track
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setFlashOn(false);
    setTorchSupported(false);
  }, []);

  const configureTrackCapabilities = useCallback(
    async (stream: MediaStream) => {
      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack || typeof videoTrack.getCapabilities !== 'function') {
        setTorchSupported(false);
        return;
      }

      try {
        const caps =
          videoTrack.getCapabilities() as ExtendedMediaTrackCapabilities;
        setTorchSupported(Boolean(caps.torch));

        if (
          Array.isArray(caps.focusMode) &&
          caps.focusMode.includes('continuous')
        ) {
          const continuousConstraint: ExtendedMediaTrackConstraintSet = {
            focusMode: 'continuous'
          };
          await videoTrack
            .applyConstraints({ advanced: [continuousConstraint] })
            .catch(() => {});
        }
      } catch {
        setTorchSupported(false);
      }
    },
    []
  );

  const attachStreamAndPlay = useCallback(
    async (stream: MediaStream): Promise<boolean> => {
      const videoEl = videoRef.current;
      if (!videoEl || !isStreamLive(stream)) {
        return false;
      }

      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }

      try {
        await videoEl.play();
      } catch {
        // Tetap lanjutkan pengecekan kesiapan video
      }

      if (!mountedRef.current) return false;
      setCameraError(false);
      setCameraReady(true);
      return true;
    },
    []
  );

  const startCameraStream = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      if (mountedRef.current) {
        setCameraError(true);
        setCameraReady(false);
      }
      return;
    }

    stopCameraStream();
    const currentReqId = streamRequestIdRef.current;
    if (mountedRef.current) {
      setCameraError(false);
    }

    try {
      const preferredDeviceId = await selectPrimaryRearCameraId();
      const videoConstraints: MediaTrackConstraints = preferredDeviceId
        ? {
            deviceId: { exact: preferredDeviceId },
            width: { ideal: 3840, min: 1280 },
            height: { ideal: 2160, min: 720 }
          }
        : {
            facingMode: { ideal: 'environment' },
            width: { ideal: 3840, min: 1280 },
            height: { ideal: 2160, min: 720 }
          };

      let stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false
      });

      if (!mountedRef.current || currentReqId !== streamRequestIdRef.current) {
        stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Abaikan
          }
        });
        return;
      }

      if (!preferredDeviceId) {
        const betterDeviceId = await selectPrimaryRearCameraId();
        const activeDeviceId =
          stream.getVideoTracks()[0]?.getSettings().deviceId;
        if (betterDeviceId && betterDeviceId !== activeDeviceId) {
          try {
            const sharperStream = await navigator.mediaDevices.getUserMedia({
              video: {
                deviceId: { exact: betterDeviceId },
                width: { ideal: 3840, min: 1280 },
                height: { ideal: 2160, min: 720 }
              },
              audio: false
            });
            stream.getTracks().forEach((t) => {
              try {
                t.stop();
              } catch {
                // Abaikan
              }
            });
            stream = sharperStream;
          } catch {
            // Tetap gunakan stream awal jika switch lensa gagal
          }
        }
      }

      if (!mountedRef.current || currentReqId !== streamRequestIdRef.current) {
        stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Abaikan
          }
        });
        return;
      }

      streamRef.current = stream;
      await configureTrackCapabilities(stream);
      await attachStreamAndPlay(stream);
    } catch {
      if (!mountedRef.current || currentReqId !== streamRequestIdRef.current) {
        return;
      }
      setCameraError(true);
      setCameraReady(false);
    }
  }, [attachStreamAndPlay, configureTrackCapabilities, stopCameraStream]);

  useEffect(() => {
    mountedRef.current = true;
    void startCameraStream();
    return () => {
      mountedRef.current = false;
      stopCameraStream();
    };
  }, [startCameraStream, stopCameraStream]);

  const ensureLiveCameraActive = useCallback(async () => {
    const existingStream = streamRef.current;
    if (isStreamLive(existingStream) && existingStream) {
      const ok = await attachStreamAndPlay(existingStream);
      if (ok) return;
    }
    await startCameraStream();
  }, [attachStreamAndPlay, startCameraStream]);

  // Pulihkan kamera otomatis jika PWA kembali aktif
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        !pendingPhoto &&
        !scanResult &&
        !isScanning &&
        !gallerySheetOpen
      ) {
        void ensureLiveCameraActive();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    ensureLiveCameraActive,
    gallerySheetOpen,
    isScanning,
    pendingPhoto,
    scanResult
  ]);

  const showTemporaryHint = useCallback((msg: string) => {
    setToastHint(msg);
    window.setTimeout(() => {
      setToastHint((prev) => (prev === msg ? '' : prev));
    }, 2400);
  }, []);

  // Tap-to-Focus pada area kamera bawaan MyKas (atau tutup dropup Pilih Wallet jika terbuka)
  const handleViewfinderTap = useCallback(
    async (e: React.MouseEvent<HTMLDivElement>) => {
      if (walletPickerOpen) {
        triggerHaptic(6);
        setWalletPickerOpen(false);
        return;
      }

      if (
        !cameraReady ||
        pendingPhoto !== null ||
        isScanning ||
        scanResult ||
        helpSheetOpen ||
        gallerySheetOpen
      ) {
        return;
      }

      const container = viewfinderRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const localX = Math.max(
        24,
        Math.min(rect.width - 24, e.clientX - rect.left)
      );
      const localY = Math.max(
        24,
        Math.min(rect.height - 24, e.clientY - rect.top)
      );

      const normX = Math.max(0.05, Math.min(0.95, localX / rect.width));
      const normY = Math.max(0.05, Math.min(0.95, localY / rect.height));

      triggerHaptic(8);
      setFocusReticle({ id: Date.now(), x: localX, y: localY });

      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
      focusTimerRef.current = window.setTimeout(() => {
        setFocusReticle(null);
        focusTimerRef.current = null;
      }, 1150);

      const videoTrack = streamRef.current?.getVideoTracks()[0];
      if (!videoTrack || typeof videoTrack.applyConstraints !== 'function') {
        return;
      }

      try {
        const caps = (
          typeof videoTrack.getCapabilities === 'function'
            ? videoTrack.getCapabilities()
            : {}
        ) as ExtendedMediaTrackCapabilities;
        const supportedModes = Array.isArray(caps.focusMode)
          ? caps.focusMode
          : [];

        const constraint: ExtendedMediaTrackConstraintSet = {
          pointsOfInterest: [{ x: normX, y: normY }]
        };

        if (supportedModes.includes('single-shot')) {
          constraint.focusMode = 'single-shot';
        } else if (supportedModes.includes('continuous')) {
          constraint.focusMode = 'continuous';
        }

        await videoTrack.applyConstraints({ advanced: [constraint] });

        if (
          constraint.focusMode === 'single-shot' &&
          supportedModes.includes('continuous')
        ) {
          if (continuousRestoreTimerRef.current !== null) {
            window.clearTimeout(continuousRestoreTimerRef.current);
          }
          continuousRestoreTimerRef.current = window.setTimeout(() => {
            const restoreConstraint: ExtendedMediaTrackConstraintSet = {
              focusMode: 'continuous'
            };
            void videoTrack
              .applyConstraints({ advanced: [restoreConstraint] })
              .catch(() => {});
            continuousRestoreTimerRef.current = null;
          }, 1200);
        }
      } catch {
        // Tetap tampilkan umpan balik cincin fokus
      }
    },
    [
      cameraReady,
      gallerySheetOpen,
      helpSheetOpen,
      isScanning,
      pendingPhoto,
      scanResult,
      walletPickerOpen
    ]
  );

  const handleToggleFlash = async () => {
    triggerHaptic(10);
    const stream = streamRef.current;
    const videoTrack = stream?.getVideoTracks()[0];

    if (!videoTrack || !torchSupported) {
      showTemporaryHint(
        language === 'id'
          ? 'Flash tidak didukung pada kamera perangkat ini'
          : 'Flash is not supported on this device camera'
      );
      return;
    }

    const nextFlash = !flashOn;
    try {
      const torchConstraint: ExtendedMediaTrackConstraintSet = {
        torch: nextFlash
      };
      await videoTrack.applyConstraints({
        advanced: [torchConstraint]
      });
      setFlashOn(nextFlash);
    } catch {
      showTemporaryHint(
        language === 'id'
          ? 'Gagal mengaktifkan lampu flash'
          : 'Failed to toggle camera flash'
      );
    }
  };

  const resetToLiveCamera = useCallback(() => {
    if (isScanning) return;
    triggerHaptic(8);
    setScanResult(null);
    setPendingPhoto(null);
    setWalletPickerOpen(false);
    setScanError('');
    setIsScanning(false);
    resetPhotoEditState();
    void ensureLiveCameraActive();
  }, [ensureLiveCameraActive, isScanning, resetPhotoEditState]);

  // Back handler bertahap per lapisan aktif
  useBackAction(
    walletPickerOpen && pendingPhoto === null && !scanResult && !helpSheetOpen,
    () => {
      triggerHaptic(6);
      setWalletPickerOpen(false);
    }
  );

  useBackAction(
    adjustModeOpen && pendingPhoto !== null && !isScanning && !scanResult,
    () => {
      triggerHaptic(8);
      setAdjustModeOpen(false);
    }
  );

  useBackAction(
    pendingPhoto !== null &&
      !adjustModeOpen &&
      !isScanning &&
      !scanResult &&
      !helpSheetOpen,
    resetToLiveCamera
  );

  // Kompatibilitas opsional jika ada initialCapture dari parent
  useEffect(() => {
    if (!initialCapture) return;
    if (consumedCaptureIdRef.current === initialCapture.id) return;

    consumedCaptureIdRef.current = initialCapture.id;
    const captureFile = initialCapture.file;
    onConsumeInitialCapture?.();

    let cancelled = false;
    void (async () => {
      const previewUrl = await readBlobPreviewDataUrl(captureFile);
      if (cancelled || !previewUrl) return;
      setWalletPickerOpen(false);
      setGallerySheetOpen(false);
      setScanError('');
      setScanResult(null);
      resetPhotoEditState();
      setPendingPhoto({ source: captureFile, previewUrl });
    })();

    return () => {
      cancelled = true;
    };
  }, [initialCapture, onConsumeInitialCapture, resetPhotoEditState]);

  // Langkah 1 Pemotretan: Tangkap foto lalu masuk ke layar "Pratinjau Foto"
  const handleCaptureShutter = async () => {
    if (isScanning) return;
    triggerHaptic(14);
    setWalletPickerOpen(false);

    const videoTrack = streamRef.current?.getVideoTracks()[0];
    const ImageCaptureCtor = (window as WindowWithImageCapture).ImageCapture;

    if (
      cameraReady &&
      videoTrack &&
      videoTrack.readyState === 'live' &&
      typeof ImageCaptureCtor === 'function'
    ) {
      try {
        const imageCapture = new ImageCaptureCtor(videoTrack);
        const photoBlob = await imageCapture.takePhoto();
        if (photoBlob && photoBlob.size > 0) {
          const previewUrl = await readBlobPreviewDataUrl(photoBlob);
          if (previewUrl) {
            setScanError('');
            setScanResult(null);
            resetPhotoEditState();
            setPendingPhoto({ source: photoBlob, previewUrl });
            return;
          }
        }
      } catch {
        // Lanjut ke tangkapan frame video resolusi penuh
      }
    }

    const videoEl = videoRef.current;
    if (
      cameraReady &&
      videoEl &&
      videoEl.videoWidth > 0 &&
      videoEl.videoHeight > 0
    ) {
      const canvas = document.createElement('canvas');
      canvas.width = videoEl.videoWidth;
      canvas.height = videoEl.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const snapUrl = canvas.toDataURL('image/jpeg', 0.92);
        setScanError('');
        setScanResult(null);
        resetPhotoEditState();
        setPendingPhoto({ source: canvas, previewUrl: snapUrl });
        return;
      }
    }

    showTemporaryHint(
      language === 'id'
        ? 'Kamera sedang disiapkan, silakan coba sesaat lagi'
        : 'Camera is initializing, please try again in a moment'
    );
  };

  // Buka Sheet Pilih Foto Galeri
  const handleOpenGallerySheet = () => {
    if (isScanning) return;
    triggerHaptic(10);
    setWalletPickerOpen(false);
    setGalleryQuery('');
    setGalleryCategory('all');
    setGallerySheetOpen(true);
  };

  // Unggah file asli dari perangkat (saat tombol "Dari Perangkat" di Sheet Pilih Foto ditekan)
  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isScanning) return;

    triggerHaptic(12);
    const previewUrl = await readBlobPreviewDataUrl(file);
    if (!previewUrl) {
      setScanError(
        language === 'id'
          ? 'Gagal membuka foto dari Galeri. Silakan pilih foto lain.'
          : 'Failed to open photo from Gallery. Please choose another photo.'
      );
      return;
    }

    setGallerySheetOpen(false);
    setScanError('');
    setScanResult(null);
    resetPhotoEditState();
    setPendingPhoto({ source: file, previewUrl });
  };

  const filteredGallerySamples = useMemo(() => {
    const q = galleryQuery.trim().toLowerCase();
    return gallerySamples.filter((item) => {
      const matchCat =
        galleryCategory === 'all' || item.category === galleryCategory;
      const matchQuery = !q || item.label.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [galleryCategory, galleryQuery, gallerySamples]);

  const selectedGalleryItem = useMemo(
    () =>
      gallerySamples.find((it) => it.id === selectedGalleryId) ||
      filteredGallerySamples[0] ||
      null,
    [filteredGallerySamples, gallerySamples, selectedGalleryId]
  );

  const handleConfirmGalleryPhoto = () => {
    if (!selectedGalleryItem || isScanning) return;
    triggerHaptic(12);
    setGallerySheetOpen(false);
    setScanError('');
    setScanResult(null);
    resetPhotoEditState();
    setPendingPhoto({
      source: selectedGalleryItem.dataUrl,
      previewUrl: selectedGalleryItem.dataUrl
    });
  };

  // Aksi Edit pada Pratinjau Foto: Potong, Putar, Sesuaikan, Hapus
  const handleCycleCrop = () => {
    if (isScanning) return;
    triggerHaptic(8);
    setCroppedRatio((prev) =>
      prev === 'full' ? '3:4' : prev === '3:4' ? '1:1' : 'full'
    );
  };

  const handleRotatePhoto = () => {
    if (isScanning) return;
    triggerHaptic(8);
    setRotationDeg((prev) => (prev + 90) % 360);
  };

  const handleOpenAdjustMode = () => {
    if (isScanning) return;
    triggerHaptic(8);
    setDraftAdjustments({ ...appliedAdjustments });
    setActiveAdjustMetric('brightness');
    setSplitPercent(50);
    setAdjustModeOpen(true);
  };

  const updateSplitAtClientX = useCallback((clientX: number) => {
    const el = splitContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(Math.max(8, Math.min(92, Math.round(pct))));
  }, []);

  // Render foto akhir dengan rotasi, crop, dan penyesuaian kecerahan/kontras/saturasi/ketajaman
  const renderFinalProcessedImage = useCallback(
    async (photo: PendingReceiptPhoto): Promise<string> => {
      if (typeof document === 'undefined') return photo.previewUrl;

      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const natW = img.naturalWidth || 800;
          const natH = img.naturalHeight || 1060;

          // Crop rasio
          let cropW = natW;
          let cropH = natH;
          if (croppedRatio === '3:4') {
            if (natW / natH > 3 / 4) {
              cropW = Math.round(natH * (3 / 4));
            } else {
              cropH = Math.round(natW * (4 / 3));
            }
          } else if (croppedRatio === '1:1') {
            const side = Math.min(natW, natH);
            cropW = side;
            cropH = side;
          }
          const sx = Math.max(0, Math.round((natW - cropW) / 2));
          const sy = Math.max(0, Math.round((natH - cropH) / 2));

          const isQuarterTurn = rotationDeg === 90 || rotationDeg === 270;
          const outW = isQuarterTurn ? cropH : cropW;
          const outH = isQuarterTurn ? cropW : cropH;

          const maxDim = 1600;
          const scale = Math.min(1, maxDim / Math.max(outW, outH));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(outW * scale));
          canvas.height = Math.max(1, Math.round(outH * scale));

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(photo.previewUrl);
            return;
          }

          ctx.filter = buildPhotoCssFilter(appliedAdjustments);
          ctx.save();
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate((rotationDeg * Math.PI) / 180);

          const drawW = isQuarterTurn ? canvas.height : canvas.width;
          const drawH = isQuarterTurn ? canvas.width : canvas.height;
          ctx.drawImage(img, sx, sy, cropW, cropH, -drawW / 2, -drawH / 2, drawW, drawH);
          ctx.restore();

          resolve(canvas.toDataURL('image/jpeg', 0.92));
        };
        img.onerror = () => resolve(photo.previewUrl);
        img.src = photo.previewUrl;
      });
    },
    [appliedAdjustments, croppedRatio, rotationDeg]
  );

  // Jalankan "Proses Scan" pada layar Pratinjau Foto
  const handleStartProcessScan = async () => {
    if (!pendingPhoto || isScanning) return;
    triggerHaptic(14);
    setScanError('');
    setScanResult(null);
    setIsScanning(true);

    try {
      const processedUrl = await renderFinalProcessedImage(pendingPhoto);
      setPendingPhoto((prev) =>
        prev ? { ...prev, previewUrl: processedUrl } : prev
      );

      const result = await scanReceiptHybrid(processedUrl);
      setPendingPhoto((prev) =>
        prev ? { ...prev, previewUrl: result.previewDataUrl } : prev
      );
      setIsScanning(false);
      setScanResult(result);
      triggerHaptic([12, 28, 14]);
    } catch {
      setIsScanning(false);
      triggerHaptic([28, 40, 28]);
      setScanError(
        language === 'id'
          ? 'Foto struk gagal diproses. Coba ulangi atau pilih foto lain.'
          : 'Failed to process receipt photo. Try again or pick another photo.'
      );
    }
  };

  const handleApplyAndContinue = () => {
    if (!scanResult) return;
    triggerHaptic([12, 26, 14]);
    const applied = scanResult;
    const chosenWalletId = selectedWallet?.id;
    setScanResult(null);
    stopCameraStream();
    onApplyReceipt?.(applied, chosenWalletId);
  };

  const scanTipsList =
    language === 'id'
      ? [
          'Pilih wallet pembayaran terlebih dahulu di bagian bawah layar kamera',
          'Arahkan kamera agar seluruh bagian struk terlihat jelas tanpa terpotong',
          'Gunakan Potong, Putar, atau Sesuaikan di Pratinjau Foto sebelum Proses Scan'
        ]
      : [
          'Select your payment wallet first at the bottom of the camera screen',
          'Point the camera so the entire receipt is clearly visible without cutoffs',
          'Use Crop, Rotate, or Adjust in Photo Preview before running Scan'
        ];

  const isPreviewMode = pendingPhoto !== null;
  const activeMetricMeta =
    ADJUST_METRICS.find((m) => m.key === activeAdjustMetric) ||
    ADJUST_METRICS[0];
  const activeDraftVal = draftAdjustments[activeAdjustMetric];

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative min-h-dvh w-full bg-[#0F172A] text-white flex justify-center select-none overscroll-y-none overflow-hidden"
    >
      {/* Animasi Tap-to-Focus & Spinner 3 Titik Bergantian 60fps GPU-Only */}
      <style>{`
        @keyframes mykasFocusPulse {
          0% {
            transform: translate3d(-50%, -50%, 0) scale(1.32);
            opacity: 0.2;
          }
          35% {
            transform: translate3d(-50%, -50%, 0) scale(0.95);
            opacity: 1;
          }
          65% {
            transform: translate3d(-50%, -50%, 0) scale(1);
            opacity: 0.95;
          }
          100% {
            transform: translate3d(-50%, -50%, 0) scale(1);
            opacity: 0;
          }
        }
        @keyframes mykasDotWave {
          0%, 80%, 100% {
            transform: translate3d(0, 0, 0) scale(0.88);
            opacity: 0.52;
          }
          40% {
            transform: translate3d(0, -5px, 0) scale(1.15);
            opacity: 1;
          }
        }
        .mykas-focus-ring {
          animation: mykasFocusPulse 1.15s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .mykas-dot-wave {
          animation: mykasDotWave 1.15s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .mykas-focus-ring {
            animation: none;
            transform: translate3d(-50%, -50%, 0) scale(1);
            opacity: 0.9;
          }
          .mykas-dot-wave {
            animation: none;
            transform: none;
            opacity: 0.95;
          }
        }
      `}</style>

      {/* Top Bleed Maroon Solid Anti Garis Putih Status Bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none z-30"
      />

      <div
        className={`relative w-full max-w-[680px] min-h-dvh flex flex-col ${
          isPreviewMode ? 'bg-[#FAFAFA] text-[#0F172A]' : 'bg-[#161210] text-white'
        }`}
      >
        {/* 1. Header Maroon Solid (#730217) — Dinamis "Scan Struk" / "Pratinjau Foto" / "Sesuaikan Foto" */}
        <header
          style={{ paddingTop: 'calc(11 * var(--u) + var(--sat) + 2px)' }}
          className="relative z-30 bg-[#730217] text-white -mt-[2px] px-[calc(16*var(--u))] pb-[calc(11*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]"
        >
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            <button
              type="button"
              disabled={isScanning}
              onClick={() => {
                if (adjustModeOpen) {
                  triggerHaptic(8);
                  setAdjustModeOpen(false);
                  return;
                }
                if (isPreviewMode) {
                  resetToLiveCamera();
                  return;
                }
                triggerHaptic(10);
                stopCameraStream();
                onBack?.();
              }}
              aria-label={language === 'id' ? 'Kembali' : 'Back'}
              className="p-[calc(3*var(--u))] -ml-[calc(3*var(--u))] text-white disabled:opacity-45 transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
            >
              <ArrowLeft
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                strokeWidth={2.2}
              />
            </button>

            <h1 className="text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] text-white truncate">
              {adjustModeOpen
                ? language === 'id'
                  ? 'Sesuaikan Foto'
                  : 'Adjust Photo'
                : isPreviewMode
                  ? language === 'id'
                    ? 'Pratinjau Foto'
                    : 'Photo Preview'
                  : language === 'id'
                    ? 'Scan Struk'
                    : 'Scan Receipt'}
            </h1>
          </div>

          {adjustModeOpen ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setDraftAdjustments(DEFAULT_ADJUSTMENTS);
                setSplitPercent(50);
              }}
              className="flex items-center gap-[calc(5*var(--u))] text-white text-[calc(13*var(--u))] font-semibold transition-transform duration-200 active:scale-95 shrink-0"
            >
              <span>Reset</span>
              <RotateCcw
                className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                strokeWidth={2.1}
              />
            </button>
          ) : (
            <button
              type="button"
              disabled={isScanning}
              onClick={() => {
                triggerHaptic(8);
                setHelpSheetOpen(true);
              }}
              aria-label={
                language === 'id' ? 'Tips Scan Struk' : 'Receipt Scan Tips'
              }
              className="p-[calc(3*var(--u))] -mr-[calc(3*var(--u))] text-white disabled:opacity-45 transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
            >
              <HelpCircle
                className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                strokeWidth={2}
              />
            </button>
          )}
        </header>

        {/* 2. Mode Sesuaikan Foto (Split Before/After + Chip + Slider + Batal/Terapkan) */}
        {adjustModeOpen && pendingPhoto ? (
          <div
            style={{ paddingBottom: 'calc(20 * var(--u) + var(--sab))' }}
            className="flex-1 flex flex-col justify-between bg-[#FAFAFA] text-[#0F172A] px-[calc(16*var(--u))] pt-[calc(14*var(--u))] gap-[calc(12*var(--u))]"
          >
            {/* Area Split Before / After */}
            <div
              ref={splitContainerRef}
              onPointerDown={(e) => {
                draggingSplitRef.current = true;
                (e.currentTarget as HTMLDivElement).setPointerCapture(
                  e.pointerId
                );
                updateSplitAtClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (!draggingSplitRef.current) return;
                updateSplitAtClientX(e.clientX);
              }}
              onPointerUp={(e) => {
                draggingSplitRef.current = false;
                if (
                  (e.currentTarget as HTMLDivElement).hasPointerCapture(
                    e.pointerId
                  )
                ) {
                  (e.currentTarget as HTMLDivElement).releasePointerCapture(
                    e.pointerId
                  );
                }
              }}
              className="relative flex-1 min-h-[calc(240*var(--u))] max-h-[46dvh] w-full rounded-[calc(14*var(--u))] overflow-hidden bg-white shadow-[0_1px_4px_rgba(15,23,42,0.06)] touch-none"
            >
              {/* Sisi Kanan: Sesudah (Dengan Penyesuaian Draft) */}
              <img
                src={pendingPhoto.previewUrl}
                alt={language === 'id' ? 'Sesudah' : 'After'}
                draggable={false}
                style={{
                  filter: buildPhotoCssFilter(draftAdjustments),
                  transform: `rotate(${rotationDeg}deg)`
                }}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />

              {/* Sisi Kiri: Sebelum (Foto Asli Sebelum Penyesuaian Draft) */}
              <div
                style={{
                  clipPath: `inset(0 ${100 - splitPercent}% 0 0)`
                }}
                className="absolute inset-0 pointer-events-none"
              >
                <img
                  src={pendingPhoto.previewUrl}
                  alt={language === 'id' ? 'Sebelum' : 'Before'}
                  draggable={false}
                  style={{
                    filter: buildPhotoCssFilter(appliedAdjustments),
                    transform: `rotate(${rotationDeg}deg)`
                  }}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Badge Sebelum & Sesudah */}
              <span className="absolute top-[calc(12*var(--u))] left-[calc(12*var(--u))] z-10 px-[calc(11*var(--u))] py-[calc(4*var(--u))] rounded-full bg-black/55 text-white text-[calc(11*var(--u))] font-semibold pointer-events-none">
                {language === 'id' ? 'Sebelum' : 'Before'}
              </span>
              <span className="absolute top-[calc(12*var(--u))] right-[calc(12*var(--u))] z-10 px-[calc(11*var(--u))] py-[calc(4*var(--u))] rounded-full bg-white text-[#0F172A] text-[calc(11*var(--u))] font-semibold shadow-[0_1px_4px_rgba(15,23,42,0.08)] pointer-events-none">
                {language === 'id' ? 'Sesudah' : 'After'}
              </span>

              {/* Garis Pemisah Vertikal + Handle < > */}
              <div
                style={{ left: `${splitPercent}%` }}
                className="absolute inset-y-0 z-20 -translate-x-1/2 flex items-center justify-center pointer-events-none"
              >
                <div className="w-[2px] h-full bg-white/90" />
                <div className="absolute w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-white text-[#475569] shadow-[0_2px_8px_rgba(15,23,42,0.16)] flex items-center justify-center text-[calc(11*var(--u))] font-bold tracking-tighter">
                  <>
                </div>
              </div>
            </div>

            {/* 4 Chip Penyesuaian: Kecerahan, Kontras, Saturasi, Ketajaman */}
            <div className="grid grid-cols-4 gap-[calc(8*var(--u))]">
              {ADJUST_METRICS.map((m) => {
                const active = activeAdjustMetric === m.key;
                const IconComp =
                  m.key === 'brightness'
                    ? Sun
                    : m.key === 'contrast'
                      ? Contrast
                      : m.key === 'saturation'
                        ? Droplets
                        : Triangle;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      setActiveAdjustMetric(m.key);
                    }}
                    className={`rounded-[calc(10*var(--u))] py-[calc(9*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] transition-[transform,background-color,color] duration-200 active:scale-95 ${
                      active
                        ? 'bg-[#730217]/[0.08] text-[#730217] ring-1 ring-[#730217]'
                        : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    <IconComp
                      className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                      strokeWidth={2}
                    />
                    <span className="text-[calc(11*var(--u))] font-semibold leading-tight truncate max-w-full">
                      {language === 'id' ? m.labelId : m.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Label Nilai + Slider */}
            <div className="bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] space-y-[calc(8*var(--u))]">
              <div className="flex items-center justify-between text-[calc(12.5*var(--u))] font-semibold">
                <span className="text-[#0F172A]">
                  {language === 'id'
                    ? activeMetricMeta.labelId
                    : activeMetricMeta.labelEn}
                </span>
                <span className="text-[#0F172A] tabular-nums">
                  {formatSignedNumber(activeDraftVal)}
                </span>
              </div>

              <input
                type="range"
                min={activeMetricMeta.min}
                max={activeMetricMeta.max}
                value={activeDraftVal}
                onChange={(e) => {
                  const nextVal = Number(e.target.value);
                  setDraftAdjustments((prev) => ({
                    ...prev,
                    [activeAdjustMetric]: nextVal
                  }));
                }}
                className="w-full accent-[#730217] h-[calc(5*var(--u))] cursor-pointer"
              />
            </div>

            {/* Tombol Batal (Outline Maroon) & Terapkan (Solid Maroon) */}
            <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setAdjustModeOpen(false);
                }}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-200 active:scale-[0.97]"
              >
                {language === 'id' ? 'Batal' : 'Cancel'}
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setAppliedAdjustments({ ...draftAdjustments });
                  setAdjustModeOpen(false);
                }}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-200 active:scale-[0.97]"
              >
                {language === 'id' ? 'Terapkan' : 'Apply'}
              </button>
            </div>
          </div>
        ) : isPreviewMode && pendingPhoto ? (
          /* 3. Mode Pratinjau Foto: Bingkai Foto + 4 Tombol (Potong, Putar, Sesuaikan, Hapus) + Tombol "Proses Scan" + Loading 3 Titik */
          <div
            style={{ paddingBottom: 'calc(20 * var(--u) + var(--sab))' }}
            className="relative flex-1 flex flex-col justify-between bg-[#FAFAFA] text-[#0F172A] px-[calc(16*var(--u))] pt-[calc(14*var(--u))] gap-[calc(12*var(--u))]"
          >
            {/* Wadah Foto Pratinjau */}
            <div className="relative flex-1 min-h-[calc(240*var(--u))] max-h-[54dvh] w-full rounded-[calc(14*var(--u))] overflow-hidden bg-[#F1F5F9] shadow-[0_1px_4px_rgba(15,23,42,0.04)] flex items-center justify-center">
              <div
                className={`relative w-full h-full flex items-center justify-center overflow-hidden ${
                  croppedRatio === '3:4'
                    ? 'max-w-[76%] max-h-[96%] rounded-[calc(10*var(--u))]'
                    : croppedRatio === '1:1'
                      ? 'aspect-square max-w-[84%] max-h-[84%] rounded-[calc(10*var(--u))]'
                      : 'w-full h-full'
                }`}
              >
                <img
                  src={pendingPhoto.previewUrl}
                  alt={language === 'id' ? 'Pratinjau Foto' : 'Photo Preview'}
                  draggable={false}
                  style={{
                    filter: buildPhotoCssFilter(appliedAdjustments),
                    transform: `rotate(${rotationDeg}deg)`
                  }}
                  className={`w-full h-full object-cover pointer-events-none transition-[filter,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isScanning ? 'blur-[3px]' : 'blur-0'
                  }`}
                />
              </div>

              {/* Panel Loading Charcoal Transparan dengan Efek Blur & Spinner 3 Titik Bergantian */}
              {isScanning && (
                <div className="absolute inset-0 z-20 flex items-center justify-center px-[calc(24*var(--u))]">
                  <div
                    role="status"
                    aria-live="polite"
                    className="w-full max-w-[calc(276*var(--u))] rounded-[calc(14*var(--u))] bg-[#18181B]/78 backdrop-blur-md px-[calc(20*var(--u))] py-[calc(18*var(--u))] flex flex-col items-center text-center shadow-[0_8px_28px_rgba(0,0,0,0.28)]"
                  >
                    <div
                      aria-hidden="true"
                      className="flex items-center justify-center gap-[calc(8*var(--u))] h-[calc(20*var(--u))] mb-[calc(10*var(--u))]"
                    >
                      <span
                        style={{ animationDelay: '0ms' }}
                        className="mykas-dot-wave w-[calc(9.5*var(--u))] h-[calc(9.5*var(--u))] rounded-full bg-[#9B0D27] will-change-[transform,opacity]"
                      />
                      <span
                        style={{ animationDelay: '180ms' }}
                        className="mykas-dot-wave w-[calc(9.5*var(--u))] h-[calc(9.5*var(--u))] rounded-full bg-[#BF0B2C] will-change-[transform,opacity]"
                      />
                      <span
                        style={{ animationDelay: '360ms' }}
                        className="mykas-dot-wave w-[calc(9.5*var(--u))] h-[calc(9.5*var(--u))] rounded-full bg-[#94A3B8] will-change-[transform,opacity]"
                      />
                    </div>

                    <p className="text-[calc(14*var(--u))] font-semibold text-white tracking-[-0.01em] leading-snug">
                      {language === 'id'
                        ? 'Memproses Data Struk...'
                        : 'Processing Receipt Data...'}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] font-normal text-white/75 leading-snug mt-[calc(3*var(--u))]">
                      {language === 'id'
                        ? 'Mohon tunggu sebentar.'
                        : 'Please wait a moment.'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {scanError && !isScanning && (
              <div className="px-[calc(12*var(--u))] py-[calc(8*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 text-[#BF0B2C] text-[calc(12*var(--u))] font-medium flex items-center justify-between gap-[calc(8*var(--u))]">
                <span className="flex items-center gap-[calc(6*var(--u))]">
                  <AlertCircle className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] shrink-0" />
                  <span>{scanError}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleStartProcessScan()}
                  className="underline font-semibold shrink-0"
                >
                  {language === 'id' ? 'Ulangi' : 'Retry'}
                </button>
              </div>
            )}

            {/* 4 Tombol Edit: Potong, Putar, Sesuaikan, Hapus */}
            <div className="grid grid-cols-4 gap-[calc(8*var(--u))]">
              <button
                type="button"
                disabled={isScanning}
                onClick={handleCycleCrop}
                className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] active:bg-[#E2E8F0] py-[calc(10*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] text-[#730217] disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-95"
              >
                <Crop
                  className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                  strokeWidth={2}
                />
                <span className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] leading-tight">
                  {language === 'id' ? 'Potong' : 'Crop'}
                </span>
              </button>

              <button
                type="button"
                disabled={isScanning}
                onClick={handleRotatePhoto}
                className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] active:bg-[#E2E8F0] py-[calc(10*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] text-[#730217] disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-95"
              >
                <RotateCw
                  className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                  strokeWidth={2}
                />
                <span className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] leading-tight">
                  {language === 'id' ? 'Putar' : 'Rotate'}
                </span>
              </button>

              <button
                type="button"
                disabled={isScanning}
                onClick={handleOpenAdjustMode}
                className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] active:bg-[#E2E8F0] py-[calc(10*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] text-[#730217] disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-95"
              >
                <SlidersHorizontal
                  className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                  strokeWidth={2}
                />
                <span className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] leading-tight">
                  {language === 'id' ? 'Sesuaikan' : 'Adjust'}
                </span>
              </button>

              <button
                type="button"
                disabled={isScanning}
                onClick={resetToLiveCamera}
                className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] active:bg-[#E2E8F0] py-[calc(10*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] text-[#730217] disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-95"
              >
                <Trash2
                  className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                  strokeWidth={2}
                />
                <span className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] leading-tight">
                  {language === 'id' ? 'Hapus' : 'Delete'}
                </span>
              </button>
            </div>

            {/* Tombol Utama "Proses Scan" */}
            <button
              type="button"
              disabled={isScanning}
              onClick={() => void handleStartProcessScan()}
              className="w-full h-[calc(48*var(--u))] rounded-[calc(24*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] disabled:opacity-45 disabled:pointer-events-none transition-[transform,background-color,opacity] duration-200 active:scale-[0.98]"
            >
              <Camera
                className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                strokeWidth={2}
              />
              <span>
                {language === 'id' ? 'Proses Scan' : 'Process Scan'}
              </span>
            </button>
          </div>
        ) : (
          /* 4. Mode Kamera Live + Dropup Pilih Wallet + Dock Bawah */
          <div
            ref={viewfinderRef}
            onClick={(e) => void handleViewfinderTap(e)}
            className="relative flex-1 w-full overflow-hidden flex flex-col justify-between"
          >
            {/* Elemen Video Langsung Aktif Saat Mode Kamera */}
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
                cameraReady ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Vignet Halus Atas & Bawah agar Elemen Putih Terbaca Jelas */}
            <div
              aria-hidden="true"
              className="absolute inset-0 z-[2] bg-gradient-to-b from-black/20 via-transparent to-black/50 pointer-events-none"
            />

            {/* Cincin Indikator Tap-to-Focus */}
            {focusReticle && (
              <div
                key={focusReticle.id}
                aria-hidden="true"
                style={{
                  left: `${focusReticle.x}px`,
                  top: `${focusReticle.y}px`
                }}
                className="mykas-focus-ring pointer-events-none absolute z-[15] w-[calc(62*var(--u))] h-[calc(62*var(--u))] rounded-full border-[calc(2*var(--u))] border-[#F28C0F] shadow-[0_0_14px_rgba(242,140,15,0.55)] will-change-[transform,opacity]"
              >
                <span className="absolute inset-0 m-auto w-[calc(6*var(--u))] h-[calc(6*var(--u))] rounded-full bg-[#F28C0F]" />
              </div>
            )}

            {/* Status jika Izin Kamera Ditolak / Tidak Tersedia */}
            {cameraError && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative z-10 my-auto mx-auto px-[calc(24*var(--u))] text-center max-w-[calc(310*var(--u))]"
              >
                <div className="w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-full bg-white/12 text-white flex items-center justify-center mx-auto mb-[calc(10*var(--u))]">
                  <Camera
                    className="w-[calc(24*var(--u))] h-[calc(24*var(--u))]"
                    strokeWidth={2}
                  />
                </div>
                <p className="text-[calc(14*var(--u))] font-semibold text-white">
                  {language === 'id'
                    ? 'Izin Kamera Belum Aktif'
                    : 'Camera Access Required'}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-white/75 mt-[calc(4*var(--u))] leading-relaxed">
                  {language === 'id'
                    ? 'Izinkan akses kamera pada browser atau pilih foto struk dari Galeri di bawah.'
                    : 'Allow camera access in your browser or choose a receipt photo from Gallery below.'}
                </p>
                <button
                  type="button"
                  onClick={() => void startCameraStream()}
                  className="mt-[calc(12*var(--u))] h-[calc(38*var(--u))] px-[calc(16*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold transition-transform duration-200 active:scale-95"
                >
                  {language === 'id' ? 'Aktifkan Kamera' : 'Enable Camera'}
                </button>
              </div>
            )}

            {/* Notifikasi Singkat di Atas Dock */}
            {(toastHint || scanError) && !isScanning && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative z-20 mt-auto px-[calc(20*var(--u))] mb-[calc(10*var(--u))] flex justify-center"
              >
                <div
                  className={`px-[calc(14*var(--u))] py-[calc(8*var(--u))] rounded-[calc(10*var(--u))] backdrop-blur-md text-[calc(11.5*var(--u))] font-medium flex items-center gap-[calc(7*var(--u))] ${
                    scanError
                      ? 'bg-[#BF0B2C]/90 text-white'
                      : 'bg-black/65 text-white'
                  }`}
                >
                  <AlertCircle className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] shrink-0" />
                  <span>{scanError || toastHint}</span>
                </div>
              </div>
            )}

            {/* Area Kontrol Bawah (Dinaikkan 5px dari batas bawah) */}
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ paddingBottom: 'calc(23 * var(--u) + var(--sab))' }}
              className="relative z-20 mt-auto px-[calc(16*var(--u))] pt-[calc(4*var(--u))]"
            >
              <div className="mx-auto max-w-[calc(420*var(--u))] rounded-[calc(20*var(--u))] bg-[#231915]/84 backdrop-blur-md overflow-hidden pb-[calc(14*var(--u))] shadow-[0_8px_28px_rgba(0,0,0,0.32)]">
                {sortedWallets.length > 0 && (
                  <>
                    <div
                      aria-hidden={!walletPickerOpen}
                      className={`grid transition-[grid-template-rows] ${
                        walletPickerOpen
                          ? 'grid-rows-[1fr] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
                          : 'grid-rows-[0fr] duration-[240ms] ease-[cubic-bezier(0.32,0.72,0,1)] pointer-events-none'
                      }`}
                    >
                      <div className="min-h-0 overflow-hidden">
                        <div
                          ref={dropupPanelRef}
                          style={{
                            transform: walletPickerOpen
                              ? 'translate3d(0, 0, 0)'
                              : `translate3d(0, ${Math.min(14, Math.round(dropupHeightPx * 0.08))}px, 0)`,
                            opacity: walletPickerOpen ? 1 : 0,
                            transition: walletPickerOpen
                              ? 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out'
                              : 'transform 240ms cubic-bezier(0.32, 0.72, 0, 1), opacity 180ms ease-in'
                          }}
                          className="w-full bg-black/28 px-[calc(16*var(--u))] pt-[calc(12*var(--u))] pb-[calc(10*var(--u))] will-change-[transform,opacity]"
                        >
                          <p className="text-[calc(11.5*var(--u))] font-semibold text-white/70 tracking-[-0.01em] px-[calc(4*var(--u))] pb-[calc(6*var(--u))]">
                            {language === 'id'
                              ? 'Pilih Wallet'
                              : 'Select Wallet'}
                          </p>

                          <div className="max-h-[calc(212*var(--u))] overflow-y-auto space-y-[calc(4*var(--u))]">
                            {sortedWallets.map((w) => {
                              const isSelected = w.id === selectedWallet?.id;
                              return (
                                <button
                                  key={w.id}
                                  type="button"
                                  tabIndex={walletPickerOpen ? 0 : -1}
                                  onClick={() => {
                                    triggerHaptic(10);
                                    setSelectedWalletId(w.id);
                                    setWalletPickerOpen(false);
                                  }}
                                  className={`w-full rounded-[calc(9*var(--u))] px-[calc(10*var(--u))] py-[calc(8*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-[transform,background-color] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                                    isSelected
                                      ? 'bg-[#730217]'
                                      : 'bg-transparent active:bg-white/[0.08]'
                                  }`}
                                >
                                  <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                                    <WalletLogoAvatar
                                      wallet={w}
                                      sizeClass="w-[calc(32*var(--u))] h-[calc(32*var(--u))]"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-[calc(13*var(--u))] font-semibold text-white leading-tight truncate">
                                        {w.name}
                                      </p>
                                      <p className="text-[calc(11.5*var(--u))] font-normal text-white/80 tabular-nums leading-tight mt-[calc(2*var(--u))]">
                                        {formatIDR(w.balance)}
                                      </p>
                                    </div>
                                  </div>

                                  {isSelected && (
                                    <Check
                                      className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-white shrink-0"
                                      strokeWidth={2.4}
                                    />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Tombol Wallet Terpilih — Tanpa Kotak Persegi Panjang saat Pull Up */}
                    {selectedWallet && (
                      <div className="px-[calc(16*var(--u))] pt-[calc(10*var(--u))]">
                        <div className="border-b border-white/14 pb-[calc(10*var(--u))] mb-[calc(12*var(--u))]">
                          <button
                            type="button"
                            aria-expanded={walletPickerOpen}
                            onClick={() => {
                              triggerHaptic(8);
                              setWalletPickerOpen((prev) => !prev);
                            }}
                            className="group w-full py-[calc(4*var(--u))] px-[calc(4*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
                          >
                            <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                              <WalletLogoAvatar
                                wallet={selectedWallet}
                                sizeClass="w-[calc(30*var(--u))] h-[calc(30*var(--u))]"
                              />
                              <p className="text-[calc(13.5*var(--u))] text-white truncate">
                                <span className="font-semibold">
                                  {selectedWallet.name}
                                </span>
                                <span className="text-white/75 tabular-nums">
                                  {' '}
                                  · {formatIDR(selectedWallet.balance)}
                                </span>
                              </p>
                            </div>

                            <ChevronUp
                              className={`w-[calc(19*var(--u))] h-[calc(19*var(--u))] text-white/85 shrink-0 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                walletPickerOpen ? 'rotate-0' : 'rotate-180'
                              }`}
                              strokeWidth={2.2}
                            />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Baris Tombol Bawah Dock: Wadah Lingkaran Galeri | Pill Maroon "Ambil Foto" | Wadah Lingkaran Flash */}
                <div
                  className={`flex items-center justify-between px-[calc(22*var(--u))] ${
                    sortedWallets.length === 0 ? 'pt-[calc(14*var(--u))]' : ''
                  }`}
                >
                  {/* Kiri: Ikon Galeri dalam Wadah Lingkaran */}
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={handleOpenGallerySheet}
                    aria-label={language === 'id' ? 'Galeri' : 'Gallery'}
                    className="group w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-full bg-white/[0.12] active:bg-white/[0.22] flex items-center justify-center text-white disabled:opacity-45 disabled:pointer-events-none transition-[transform,background-color,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.90]"
                  >
                    <ImageIcon
                      className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-active:scale-90"
                      strokeWidth={2}
                    />
                  </button>

                  {/* Tengah: Tombol Pill Maroon (#730217) "Ambil Foto" */}
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => void handleCaptureShutter()}
                    className="group h-[calc(46*var(--u))] px-[calc(24*var(--u))] rounded-full bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold flex items-center justify-center gap-[calc(9*var(--u))] disabled:opacity-60 disabled:pointer-events-none transition-[transform,background-color,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94]"
                  >
                    <Camera
                      className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-active:scale-90"
                      strokeWidth={2}
                    />
                    <span>
                      {language === 'id' ? 'Ambil Foto' : 'Take Photo'}
                    </span>
                  </button>

                  {/* Kanan: Ikon Flash dalam Wadah Lingkaran */}
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => void handleToggleFlash()}
                    aria-label="Flash"
                    aria-pressed={flashOn}
                    className={`group w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-full flex items-center justify-center disabled:opacity-45 disabled:pointer-events-none transition-[transform,background-color,color,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.90] ${
                      flashOn
                        ? 'bg-[#F28C0F]/24 text-[#F28C0F] active:bg-[#F28C0F]/32'
                        : 'bg-white/[0.12] text-white active:bg-white/[0.22]'
                    }`}
                  >
                    <Zap
                      className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-active:scale-90 ${
                        flashOn ? 'scale-110' : 'scale-100'
                      }`}
                      strokeWidth={2}
                      fill={flashOn ? 'currentColor' : 'none'}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Input File Tersembunyi untuk Unggah Foto Asli dari Perangkat */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
        onChange={(e) => void handleFileSelected(e)}
        className="hidden"
      />

      {/* BottomSheet Pilih Foto Galeri */}
      <BottomSheet
        open={gallerySheetOpen}
        onClose={() => setGallerySheetOpen(false)}
        title={language === 'id' ? 'Pilih Foto' : 'Select Photo'}
      >
        <div className="space-y-[calc(12*var(--u))]">
          {/* Kolom Pencarian + Tombol Buka File Perangkat */}
          <div className="flex items-center gap-[calc(8*var(--u))]">
            <div className="flex-1 h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] bg-[#F1F5F9] px-[calc(11*var(--u))] flex items-center gap-[calc(8*var(--u))]">
              <Search className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#64748B] shrink-0" />
              <input
                type="text"
                value={galleryQuery}
                onChange={(e) => setGalleryQuery(e.target.value)}
                placeholder={
                  language === 'id' ? 'Cari di galeri...' : 'Search gallery...'
                }
                className="w-full bg-transparent text-[calc(12.5*var(--u))] text-[#0F172A] placeholder:text-[#64748B] outline-none focus:outline-none"
              />
              {galleryQuery && (
                <button
                  type="button"
                  onClick={() => setGalleryQuery('')}
                  aria-label={language === 'id' ? 'Hapus pencarian' : 'Clear'}
                  className="text-[#64748B]"
                >
                  <X className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                if (galleryInputRef.current) {
                  galleryInputRef.current.value = '';
                  galleryInputRef.current.click();
                }
              }}
              className="h-[calc(38*var(--u))] px-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] active:bg-[#F1F5F9] text-[#730217] text-[calc(11.5*var(--u))] font-semibold shrink-0 transition-colors"
            >
              {language === 'id' ? 'Perangkat' : 'Device'}
            </button>
          </div>

          {/* Chip Kategori Galeri: Semua, Kamera, Screenshot, Unduhan */}
          <div className="flex items-center gap-[calc(7*var(--u))] overflow-x-auto pb-[calc(2*var(--u))]">
            {(
              [
                { key: 'all', id: 'Semua', en: 'All' },
                { key: 'camera', id: 'Kamera', en: 'Camera' },
                { key: 'screenshot', id: 'Screenshot', en: 'Screenshot' },
                { key: 'downloads', id: 'Unduhan', en: 'Downloads' }
              ] as Array<{ key: GalleryCategoryFilter; id: string; en: string }>
            ).map((chip) => {
              const active = galleryCategory === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    setGalleryCategory(chip.key);
                  }}
                  className={`h-[calc(32*var(--u))] px-[calc(14*var(--u))] rounded-full text-[calc(12*var(--u))] font-semibold shrink-0 transition-colors ${
                    active
                      ? 'bg-[#730217] text-white'
                      : 'bg-[#FAFAFA] text-[#475569] active:bg-[#F1F5F9]'
                  }`}
                >
                  {language === 'id' ? chip.id : chip.en}
                </button>
              );
            })}
          </div>

          {/* Grid Foto */}
          {filteredGallerySamples.length > 0 ? (
            <div className="grid grid-cols-3 gap-[calc(8*var(--u))] max-h-[calc(248*var(--u))] overflow-y-auto">
              {filteredGallerySamples.map((item) => {
                const isPicked = item.id === selectedGalleryItem?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setSelectedGalleryId(item.id);
                    }}
                    className={`relative aspect-[3/4] rounded-[calc(8*var(--u))] overflow-hidden bg-[#F1F5F9] transition-transform duration-200 active:scale-[0.97] ${
                      isPicked ? 'ring-2 ring-[#BF0B2C]' : ''
                    }`}
                  >
                    <img
                      src={item.dataUrl}
                      alt={item.label}
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none"
                    />
                    {isPicked && (
                      <span className="absolute top-[calc(6*var(--u))] right-[calc(6*var(--u))] w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-[#BF0B2C] text-white flex items-center justify-center shadow-sm">
                        <Check
                          className="w-[calc(12*var(--u))] h-[calc(12*var(--u))]"
                          strokeWidth={2.6}
                        />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-[calc(28*var(--u))] text-center text-[calc(12.5*var(--u))] text-[#64748B]">
              {language === 'id'
                ? 'Tidak ada foto yang cocok. Tekan "Perangkat" untuk memilih file foto.'
                : 'No matching photos. Tap "Device" to pick a photo file.'}
            </div>
          )}

          {/* Bar Bawah: Thumbnail Terpilih + "1 foto dipilih" + Tombol "✓ Gunakan Foto" */}
          <div className="pt-[calc(4*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
            <div className="flex items-center gap-[calc(9*var(--u))] min-w-0">
              {selectedGalleryItem && (
                <img
                  src={selectedGalleryItem.dataUrl}
                  alt=""
                  draggable={false}
                  className="w-[calc(34*var(--u))] h-[calc(42*var(--u))] rounded-[calc(6*var(--u))] object-cover bg-[#F1F5F9] shrink-0 pointer-events-none"
                />
              )}
              <span className="text-[calc(12.5*var(--u))] font-semibold text-[#0F172A] truncate">
                {selectedGalleryItem
                  ? language === 'id'
                    ? '1 foto dipilih'
                    : '1 photo selected'
                  : language === 'id'
                    ? '0 foto dipilih'
                    : '0 photos selected'}
              </span>
            </div>

            <button
              type="button"
              disabled={!selectedGalleryItem}
              onClick={handleConfirmGalleryPhoto}
              className="h-[calc(40*var(--u))] px-[calc(16*var(--u))] rounded-full bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold flex items-center gap-[calc(6*var(--u))] disabled:opacity-40 shrink-0 transition-[transform,background-color] duration-200 active:scale-[0.96]"
            >
              <Check
                className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
                strokeWidth={2.4}
              />
              <span>
                {language === 'id' ? 'Gunakan Foto' : 'Use Photo'}
              </span>
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* BottomSheet Hasil Pembacaan Struk */}
      <BottomSheet
        open={scanResult !== null}
        onClose={() => setScanResult(null)}
        title={
          language === 'id' ? 'Hasil Scan Struk' : 'Receipt Scan Result'
        }
        subtitle={
          scanResult?.engine === 'gemini'
            ? language === 'id'
              ? 'Dibaca otomatis dengan Gemini Vision AI'
              : 'Extracted automatically with Gemini Vision AI'
            : language === 'id'
              ? 'Dibaca dengan OCR Offline di perangkat'
              : 'Extracted with on-device Offline OCR'
        }
      >
        {scanResult && (
          <div className="space-y-[calc(14*var(--u))]">
            {/* Kartu Ringkasan Hasil */}
            <div className="p-[calc(13*var(--u))] rounded-[calc(10*var(--u))] bg-[#F1F5F9] flex items-center gap-[calc(12*var(--u))]">
              <img
                src={scanResult.previewDataUrl}
                alt={scanResult.merchantName}
                draggable={false}
                className="w-[calc(54*var(--u))] h-[calc(68*var(--u))] rounded-[calc(8*var(--u))] object-cover bg-white shrink-0 pointer-events-none"
              />

              <div className="min-w-0 flex-1 space-y-[calc(4*var(--u))]">
                <div className="flex items-center gap-[calc(6*var(--u))]">
                  <span
                    className={`inline-flex items-center gap-[calc(4*var(--u))] px-[calc(7*var(--u))] py-[calc(2*var(--u))] rounded-full text-[calc(10*var(--u))] font-semibold ${
                      scanResult.engine === 'gemini'
                        ? 'bg-white text-[#730217]'
                        : 'bg-white text-[#475569]'
                    }`}
                  >
                    {scanResult.engine === 'gemini' ? (
                      <Sparkles className="w-[calc(11*var(--u))] h-[calc(11*var(--u))]" />
                    ) : (
                      <WifiOff className="w-[calc(11*var(--u))] h-[calc(11*var(--u))]" />
                    )}
                    <span>
                      {scanResult.engine === 'gemini'
                        ? 'AI Vision'
                        : 'Offline OCR'}
                    </span>
                  </span>
                </div>

                <p className="text-[calc(18*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] tabular-nums truncate">
                  {scanResult.amount > 0
                    ? formatIDR(scanResult.amount)
                    : language === 'id'
                      ? 'Nominal belum terbaca'
                      : 'Amount not detected'}
                </p>

                <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] truncate">
                  {scanResult.merchantName}
                </p>
              </div>
            </div>

            {/* Rincian Otomatis */}
            <div className="p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))]">
              {selectedWallet && (
                <div className="flex justify-between gap-[calc(10*var(--u))]">
                  <span className="text-[#64748B]">Wallet</span>
                  <span className="font-semibold text-[#0F172A] flex items-center gap-[calc(5*var(--u))]">
                    <Wallet className="w-[calc(13*var(--u))] h-[calc(13*var(--u))] text-[#730217]" />
                    <span>{selectedWallet.name}</span>
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-[calc(10*var(--u))]">
                <span className="text-[#64748B]">
                  {language === 'id' ? 'Kategori Otomatis' : 'Auto Category'}
                </span>
                <span className="font-semibold text-[#0F172A]">
                  {CATEGORY_LABELS[scanResult.categoryKey][language]}
                </span>
              </div>
              <div className="flex justify-between gap-[calc(10*var(--u))]">
                <span className="text-[#64748B]">
                  {language === 'id' ? 'Tanggal Struk' : 'Receipt Date'}
                </span>
                <span className="font-semibold text-[#0F172A] tabular-nums">
                  {scanResult.dateISO}
                </span>
              </div>
              <div className="flex justify-between gap-[calc(10*var(--u))]">
                <span className="text-[#64748B]">
                  {language === 'id' ? 'Catatan' : 'Note'}
                </span>
                <span className="font-semibold text-[#0F172A] truncate max-w-[62%] text-right">
                  {scanResult.note}
                </span>
              </div>
            </div>

            {scanResult.amount <= 0 && (
              <p className="text-[calc(11.5*var(--u))] text-[#B45309] bg-[#F28C0F]/15 px-[calc(12*var(--u))] py-[calc(9*var(--u))] rounded-[calc(8*var(--u))]">
                {language === 'id'
                  ? 'Total nominal belum terbaca jelas. Tekan Scan Ulang untuk memotret ulang dengan fokus lebih jelas, atau isi nominal secara manual.'
                  : 'Total amount was not detected clearly. Tap Scan Again to recapture with clearer focus, or enter it manually.'}
              </p>
            )}

            {/* Tombol Sekunder Outline Maroon & Utama Solid Maroon */}
            <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={resetToLiveCamera}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96]"
              >
                {language === 'id' ? 'Scan Ulang' : 'Scan Again'}
              </button>

              <button
                type="button"
                onClick={handleApplyAndContinue}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96]"
              >
                <CheckCircle2 className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]" />
                <span>
                  {language === 'id' ? 'Gunakan Hasil' : 'Use Result'}
                </span>
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* BottomSheet Panduan Scan Struk (?) */}
      <BottomSheet
        open={helpSheetOpen}
        onClose={() => setHelpSheetOpen(false)}
        ariaLabel={language === 'id' ? 'Tips Scan Struk' : 'Receipt Scan Tips'}
        title={
          <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
            {tipsMascotReady && !tipsMascotError ? (
              <img
                src={TIPS_SCAN_MASCOT_URL}
                alt=""
                aria-hidden="true"
                draggable={false}
                decoding="async"
                onError={() => setTipsMascotError(true)}
                className="w-[calc(74*var(--u))] h-[calc(74*var(--u))] object-contain shrink-0 pointer-events-none select-none"
              />
            ) : (
              <div className="w-[calc(46*var(--u))] h-[calc(46*var(--u))] rounded-[calc(10*var(--u))] bg-[#730217]/[0.08] text-[#730217] flex items-center justify-center shrink-0">
                <ReceiptText
                  className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                  strokeWidth={2}
                />
              </div>
            )}

            <span
              aria-hidden="true"
              className="w-[1.5px] h-[calc(30*var(--u))] bg-[#E2E8F0] shrink-0"
            />

            <h2 className="text-[calc(17*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] leading-tight truncate">
              {language === 'id' ? 'Tips Scan Struk' : 'Receipt Scan Tips'}
            </h2>
          </div>
        }
      >
        <div className="space-y-[calc(14*var(--u))] text-[#0F172A]">
          <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] p-[calc(14*var(--u))] space-y-[calc(12*var(--u))]">
            {scanTipsList.map((tipText, idx) => (
              <div
                key={idx}
                className="flex items-start gap-[calc(12*var(--u))]"
              >
                <span className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-full bg-[#730217]/[0.10] text-[#730217] text-[calc(12*var(--u))] font-bold tabular-nums flex items-center justify-center shrink-0 mt-[calc(1*var(--u))]">
                  {idx + 1}
                </span>
                <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] leading-[1.4]">
                  {tipText}
                </p>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setHelpSheetOpen(false);
            }}
            className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
          >
            {language === 'id' ? 'Mengerti' : 'Got It'}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};

export default ScanStrukPage;
