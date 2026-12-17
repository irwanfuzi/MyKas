import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Media } from '@capacitor-community/media';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  ChevronUp,
  Contrast,
  Crop,
  Droplets,
  FileText,
  Film,
  Fuel,
  GraduationCap,
  Heart,
  HeartPulse,
  HelpCircle,
  Home,
  Image as ImageIcon,
  ImagePlus,
  Info,
  Landmark,
  MoreHorizontal,
  Plane,
  Receipt,
  ReceiptText,
  RotateCcw,
  RotateCw,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Tag,
  Trash2,
  Triangle,
  Utensils,
  Wallet,
  X,
  Zap,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useBackAction } from '../../lib/back';
import { triggerHaptic } from '../../lib/context';
import {
  MYKAS_TRANSACTION_CATEGORY_ASSETS,
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { AppLanguage, useAppLanguage } from '../../lib/language';
import {
  ReceiptCategoryKey,
  ScannedReceiptResult,
  rememberMerchant,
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
  source: File | Blob | HTMLCanvasElement | string;
  previewUrl: string;
}

interface ScanCategoryOption {
  key: ReceiptCategoryKey;
  label: Record<AppLanguage, string>;
  imageSrc: string;
  iconBg: string;
  iconText: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

type AdjustMetricKey = 'brightness' | 'contrast' | 'saturation' | 'sharpness';
type ZoomPreset = 0.5 | 1 | 1.5 | 2;
type ResultEditSheetType = 'wallet' | 'category' | 'date' | 'note' | null;
type CropAspectPreset = 'free' | '3:4' | '4:5' | '1:1';
type CropDragHandle =
  | 'move'
  | 'nw'
  | 'ne'
  | 'sw'
  | 'se'
  | 'n'
  | 's'
  | 'e'
  | 'w';

interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PhotoAdjustmentValues {
  brightness: number;
  contrast: number;
  saturation: number;
  sharpness: number;
}

interface DeviceGalleryItem {
  id: string;
  fileName: string;
  albumId: string;
  dataUrl: string;
  pickedAt: number;
  isNativeAndroid?: boolean;
}

interface GalleryAlbumChip {
  id: string;
  label: string;
}

interface MyKasGalleryPlugin {
  getAlbums: () => Promise<{
    albums: Array<{ identifier: string; name: string }>;
  }>;
  getPhotos: (options: {
    albumId?: string;
    limit?: number;
    maxSize?: number;
  }) => Promise<{
    photos: Array<{
      id: string;
      fileName: string;
      albumId: string;
      dataUrl: string;
    }>;
  }>;
  getFullPhoto: (options: { id: string }) => Promise<{ dataUrl: string }>;
}

const MyKasGallery = registerPlugin<MyKasGalleryPlugin>('MyKasGallery');

interface MyKasCameraBoundsOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
  zoom?: number;
}

interface MyKasCameraPlugin {
  start: (options: MyKasCameraBoundsOptions) => Promise<{
    minZoom?: number;
    maxZoom?: number;
    torchSupported?: boolean;
  }>;
  updateBounds: (options: MyKasCameraBoundsOptions) => Promise<void>;
  setZoom: (options: { zoom: number }) => Promise<{ appliedZoom: number }>;
  setTorch: (options: { enabled: boolean }) => Promise<{ enabled: boolean }>;
  focusAt: (options: {
    x: number;
    y: number;
    lock: boolean;
  }) => Promise<{ locked: boolean }>;
  capturePhoto: () => Promise<{ dataUrl: string }>;
  stop: () => Promise<void>;
}

const MyKasCamera = registerPlugin<MyKasCameraPlugin>('MyKasCamera');

interface ExtendedMediaTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  focusMode?: string[];
  zoom?: {
    min: number;
    max: number;
    step?: number;
  };
}

interface ExtendedMediaTrackConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
  focusMode?: string;
  zoom?: number;
  pointsOfInterest?: Array<{ x: number; y: number }>;
}

const TIPS_SCAN_MASCOT_URL = '/images/mykas/Scan/tips-scan.png';
const CASH_WALLET_LOGO_SRC = '/images/mykas/wallets/wallet-tunai.png';
const DEVICE_GALLERY_STORAGE_KEY = 'mykas_device_gallery_items_v1';

const DEFAULT_CROP_RECT: CropRect = {
  x: 0.06,
  y: 0.04,
  width: 0.88,
  height: 0.92
};

const MIN_CROP_FRACTION = 0.16;
const RESULT_SHEET_SLIDE_THRESHOLD_PX = 88;

const CROP_ASPECT_CHIPS: Array<{
  key: CropAspectPreset;
  labelId: string;
  labelEn: string;
}> = [
  { key: 'free', labelId: 'Bebas', labelEn: 'Free' },
  { key: '3:4', labelId: '3:4', labelEn: '3:4' },
  { key: '4:5', labelId: '4:5', labelEn: '4:5' },
  { key: '1:1', labelId: '1:1', labelEn: '1:1' }
];

const WIDE_ZOOM_PRESETS: Array<{ value: ZoomPreset; label: string }> = [
  { value: 0.5, label: '0.5x' },
  { value: 1, label: '1x' },
  { value: 2, label: '2x' }
];

const STANDARD_ZOOM_PRESETS: Array<{ value: ZoomPreset; label: string }> = [
  { value: 1, label: '1x' },
  { value: 1.5, label: '1.5x' },
  { value: 2, label: '2x' }
];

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

const CATEGORY_OPTIONS: ReadonlyArray<ScanCategoryOption> = [
  {
    key: 'food_drink',
    label: { id: 'Konsumsi', en: 'Food' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/konsumsi.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: Utensils
  },
  {
    key: 'household',
    label: { id: 'Rumah Tangga', en: 'Household' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/rumah-tangga.png',
    iconBg: 'bg-[#0284C7]/10',
    iconText: 'text-[#0284C7]',
    Icon: ShoppingCart
  },
  {
    key: 'shopping',
    label: { id: 'Belanja', en: 'Shopping' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/belanja.png',
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: ShoppingBag
  },
  {
    key: 'transport',
    label: { id: 'Transportasi', en: 'Transport' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/transportasi.png',
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Fuel
  },
  {
    key: 'bills',
    label: { id: 'Tagihan', en: 'Bills' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/tagihan.png',
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: Receipt
  },
  {
    key: 'housing',
    label: { id: 'Hunian', en: 'Housing' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/hunian.png',
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Home
  },
  {
    key: 'health',
    label: { id: 'Kesehatan', en: 'Healthcare' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/kesehatan.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: HeartPulse
  },
  {
    key: 'entertainment',
    label: { id: 'Hiburan', en: 'Entertainment' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/hiburan.png',
    iconBg: 'bg-[#9333EA]/10',
    iconText: 'text-[#9333EA]',
    Icon: Film
  },
  {
    key: 'travel',
    label: { id: 'Travel', en: 'Travel' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/travel.png',
    iconBg: 'bg-[#0284C7]/10',
    iconText: 'text-[#0284C7]',
    Icon: Plane
  },
  {
    key: 'education',
    label: { id: 'Pendidikan', en: 'Education' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/pendidikan.png',
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: GraduationCap
  },
  {
    key: 'social',
    label: { id: 'Sosial', en: 'Social' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/sosial.png',
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: Heart
  },
  {
    key: 'other_expense',
    label: { id: 'Lainnya', en: 'Others' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/lainnya.png',
    iconBg: 'bg-[#64748B]/10',
    iconText: 'text-[#64748B]',
    Icon: MoreHorizontal
  }
] as const;

const WALLET_LOGO_MATCHERS: Array<{ keywords: string[]; file: string }> = [
  { keywords: ['bca syariah', 'bcasyariah'], file: 'bank-bca-syariah.svg' },
  { keywords: ['bjb syariah', 'bjbsyariah'], file: 'bank-bjb-syariah.svg' },
  { keywords: ['allo bank', 'allobank', 'allo'], file: 'allo-bank.svg' },
  { keywords: ['nanobank', 'nano bank'], file: 'nanobank-syariah.svg' },
  { keywords: ['bank jakarta', 'bank dki', 'dki'], file: 'bank-jakarta.svg' },
  { keywords: ['shopee pay', 'shopeepay', 'spay'], file: 'shopee-pay.svg' },
  { keywords: ['link aja', 'linkaja'], file: 'link-aja.svg' },
  { keywords: ['bank saqu', 'saqu'], file: 'bank-saqu.svg' },
  { keywords: ['neobank', 'neo bank', 'neo', 'bnc'], file: 'neobank.svg' },
  { keywords: ['seabank', 'sea bank'], file: 'seabank.svg' },
  { keywords: ['maybank'], file: 'bank-maybank.svg' },
  { keywords: ['muamalat'], file: 'bank-muamalat.svg' },
  { keywords: ['danamon'], file: 'bank-danamon.svg' },
  { keywords: ['citibank', 'citi'], file: 'bank-citibank.svg' },
  { keywords: ['mandiri', 'livin'], file: 'bank-mandiri.svg' },
  { keywords: ['permata'], file: 'bank-permata.svg' },
  { keywords: ['cimb', 'niaga', 'octo'], file: 'bank-cimb.svg' },
  { keywords: ['ocbc', 'nisp'], file: 'bank-ocbc.svg' },
  { keywords: ['panin'], file: 'bank-panin.svg' },
  { keywords: ['mega'], file: 'bank-mega.svg' },
  { keywords: ['uob', 'tmrw'], file: 'bank-uob.svg' },
  { keywords: ['bca'], file: 'bank-bca.svg' },
  { keywords: ['bjb'], file: 'bank-bjb.svg' },
  { keywords: ['bni', 'wondr'], file: 'bank-bni.svg' },
  { keywords: ['bri', 'brimo'], file: 'bank-bri.svg' },
  { keywords: ['bsi', 'byond'], file: 'bank-bsi.svg' },
  { keywords: ['btn'], file: 'bank-btn.svg' },
  { keywords: ['blu'], file: 'blu.svg' },
  { keywords: ['dana'], file: 'dana.svg' },
  { keywords: ['doku'], file: 'doku.svg' },
  { keywords: ['gopay', 'go-pay', 'go pay'], file: 'gopay.svg' },
  { keywords: ['jago'], file: 'jago.svg' },
  { keywords: ['jenius'], file: 'jenius.svg' },
  { keywords: ['krom'], file: 'krom.svg' },
  { keywords: ['ovo'], file: 'ovo.svg' }
];

function resolveWalletLogoSrc(wallet: MyKasWallet): string | null {
  const normalized = `${wallet.providerName || ''} ${wallet.name || ''}`
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    wallet.kind === 'cash' ||
    normalized.includes('tunai') ||
    normalized.includes('cash')
  ) {
    return CASH_WALLET_LOGO_SRC;
  }

  if (!normalized) return null;

  for (const matcher of WALLET_LOGO_MATCHERS) {
    if (matcher.keywords.some((kw) => normalized.includes(kw))) {
      return `/images/mykas/wallets/${matcher.file}`;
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

function formatNumberID(num: number): string {
  if (!num) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
}

function formatSignedNumber(val: number): string {
  return val > 0 ? `+${val}` : `${val}`;
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getRelativeDateISO(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReceiptDateDisplay(iso: string, lang: AppLanguage): string {
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (!y || !m || !d) return iso || '-';
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function buildPhotoCssFilter(adj: PhotoAdjustmentValues): string {
  const brightnessPct = Math.max(0.45, 1 + adj.brightness * 0.008);
  const contrastPct = Math.max(0.5, 1 + adj.contrast * 0.01);
  const saturatePct = Math.max(0, 1 + adj.saturation * 0.012);
  return `brightness(${brightnessPct.toFixed(3)}) contrast(${contrastPct.toFixed(3)}) saturate(${saturatePct.toFixed(3)})`;
}

function normalizeBase64Image(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) return trimmed;
  return `data:image/jpeg;base64,${trimmed}`;
}

function isUnimplementedMediaError(err: unknown): boolean {
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message ?? '')
        : String(err ?? '');
  return /unimplemented|not implemented/i.test(message);
}

function readStoredDeviceGallery(): DeviceGalleryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DEVICE_GALLERY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (it): it is DeviceGalleryItem =>
        Boolean(it) &&
        typeof (it as DeviceGalleryItem).id === 'string' &&
        typeof (it as DeviceGalleryItem).dataUrl === 'string' &&
        (it as DeviceGalleryItem).dataUrl.startsWith('data:image/')
    );
  } catch {
    return [];
  }
}

function persistDeviceGallery(items: DeviceGalleryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DEVICE_GALLERY_STORAGE_KEY,
      JSON.stringify(items.slice(0, 12))
    );
  } catch {
    try {
      window.localStorage.setItem(
        DEVICE_GALLERY_STORAGE_KEY,
        JSON.stringify(items.slice(0, 5))
      );
    } catch {
      try {
        window.localStorage.setItem(
          DEVICE_GALLERY_STORAGE_KEY,
          JSON.stringify(items.slice(0, 2))
        );
      } catch {
        // Abaikan jika penyimpanan browser penuh
      }
    }
  }
}

function compressFileToDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!rawUrl || typeof document === 'undefined') {
        resolve(rawUrl);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxSide = 1440;
        const w = img.naturalWidth || 800;
        const h = img.naturalHeight || 1060;
        const scale = Math.min(1, maxSide / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function isStreamLive(stream: MediaStream | null): boolean {
  if (!stream || !stream.active) return false;
  const tracks = stream.getVideoTracks();
  return tracks.length > 0 && tracks.some((track) => track.readyState === 'live');
}

function stopMediaStreamTracks(stream: MediaStream | null): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Abaikan
    }
  });
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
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

const NON_PRIMARY_LENS_PATTERN =
  /(ultra|0\.5|0\.6|\bwide\b|macro|tele|depth|bokeh|mono|aux|ir\b)/i;

async function findPrimaryAndroidRearCameraId(): Promise<string | undefined> {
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

    const primary =
      rearCameras.find((d) => /camera2?\s*0\b/i.test(d.label)) ||
      rearCameras.find((d) => !NON_PRIMARY_LENS_PATTERN.test(d.label)) ||
      rearCameras[0];

    return primary?.deviceId || undefined;
  } catch {
    return undefined;
  }
}

interface WalletLogoAvatarProps {
  wallet: MyKasWallet;
  sizeClass?: string;
  bgClass?: string;
}

const WalletLogoAvatar: React.FC<WalletLogoAvatarProps> = ({
  wallet,
  sizeClass = 'w-[calc(32*var(--u))] h-[calc(32*var(--u))]',
  bgClass = 'bg-white'
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const logoSrc = resolveWalletLogoSrc(wallet);

  useEffect(() => {
    setImgFailed(false);
    if (logoSrc && !isImagePredecoded(logoSrc)) {
      void preloadAndDecodeImage(logoSrc);
    }
  }, [logoSrc]);

  if (logoSrc && !imgFailed) {
    return (
      <span
        className={`${sizeClass} rounded-[calc(8*var(--u))] ${bgClass} flex items-center justify-center p-[calc(3.5*var(--u))] shrink-0 overflow-hidden`}
      >
        <img
          src={logoSrc}
          alt={wallet.name}
          draggable={false}
          decoding="sync"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain pointer-events-none select-none"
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
      className={`${sizeClass} rounded-[calc(8*var(--u))] ${bgClass} text-[#730217] flex items-center justify-center shrink-0`}
    >
      <FallbackIcon
        className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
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
  const platform = Capacitor.getPlatform();
  const isNativeAndroid = Capacitor.isNativePlatform() && platform === 'android';
  const isNativeIOS = Capacitor.isNativePlatform() && platform === 'ios';
  const supportsNativeMediaGrid = isNativeAndroid || isNativeIOS;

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
  const cameraBoundsRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const streamRequestIdRef = useRef(0);
  const focusTimerRef = useRef<number | null>(null);
  const continuousRestoreTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const focusLockedRef = useRef(false);
  const nativeCameraActiveRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const consumedCaptureIdRef = useRef<number | null>(null);

  const [nativeCameraActive, setNativeCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [focusLocked, setFocusLocked] = useState(false);
  const [supportsHardwareWideZoom, setSupportsHardwareWideZoom] =
    useState(false);
  const [activeZoomPreset, setActiveZoomPreset] = useState<ZoomPreset>(1);
  const [digitalZoomScale, setDigitalZoomScale] = useState<number>(1);

  useEffect(() => {
    focusLockedRef.current = focusLocked;
  }, [focusLocked]);

  useEffect(() => {
    nativeCameraActiveRef.current = nativeCameraActive;
  }, [nativeCameraActive]);

  const zoomPresets = useMemo(
    () =>
      supportsHardwareWideZoom ? WIDE_ZOOM_PRESETS : STANDARD_ZOOM_PRESETS,
    [supportsHardwareWideZoom]
  );

  const [focusReticle, setFocusReticle] = useState<{
    id: number;
    x: number;
    y: number;
    locked: boolean;
  } | null>(null);

  const [pendingPhoto, setPendingPhoto] = useState<PendingReceiptPhoto | null>(
    null
  );
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [appliedAdjustments, setAppliedAdjustments] =
    useState<PhotoAdjustmentValues>(DEFAULT_ADJUSTMENTS);

  // Mode Potong (Crop) Interaktif
  const [cropModeOpen, setCropModeOpen] = useState(false);
  const [cropAspect, setCropAspect] = useState<CropAspectPreset>('free');
  const [cropRect, setCropRect] = useState<CropRect>(DEFAULT_CROP_RECT);
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number }>({
    w: 900,
    h: 1200
  });
  const [cropStageSize, setCropStageSize] = useState<{ w: number; h: number }>({
    w: 320,
    h: 420
  });
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const cropFrameRef = useRef<HTMLDivElement | null>(null);
  const cropDragRef = useRef<{
    handle: CropDragHandle;
    startClientX: number;
    startClientY: number;
    startRect: CropRect;
  } | null>(null);

  // Mode Sesuaikan (Adjust)
  const [adjustModeOpen, setAdjustModeOpen] = useState(false);
  const [activeAdjustMetric, setActiveAdjustMetric] =
    useState<AdjustMetricKey>('brightness');
  const [draftAdjustments, setDraftAdjustments] =
    useState<PhotoAdjustmentValues>(DEFAULT_ADJUSTMENTS);
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const draggingSplitRef = useRef<boolean>(false);

  // Sheet Galeri
  const [gallerySheetOpen, setGallerySheetOpen] = useState(false);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [confirmingGalleryPhoto, setConfirmingGalleryPhoto] = useState(false);
  const [galleryPermissionDenied, setGalleryPermissionDenied] = useState(false);
  const [albumChips, setAlbumChips] = useState<GalleryAlbumChip[]>([]);
  const [activeAlbumId, setActiveAlbumId] = useState<string>('all');
  const [historyGalleryItems, setHistoryGalleryItems] = useState<
    DeviceGalleryItem[]
  >(() => readStoredDeviceGallery());
  const [deviceGalleryItems, setDeviceGalleryItems] = useState<
    DeviceGalleryItem[]
  >(() => (supportsNativeMediaGrid ? [] : readStoredDeviceGallery()));
  const [selectedGalleryId, setSelectedGalleryId] = useState<string | null>(
    null
  );

  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string>('');
  const [toastHint, setToastHint] = useState<string>('');

  const [helpSheetOpen, setHelpSheetOpen] = useState(false);
  const [tipsMascotReady, setTipsMascotReady] = useState<boolean>(() =>
    isImagePredecoded(TIPS_SCAN_MASCOT_URL)
  );
  const [tipsMascotError, setTipsMascotError] = useState(false);
  const [brokenCategoryIcons, setBrokenCategoryIcons] = useState<
    Record<string, boolean>
  >({});
  const [, setCategoryAssetTick] = useState(0);

  // State Hasil Scan Struk Terpadu (GPU-Only Drag & Lihat Foto 60fps Tanpa Flash)
  const [scanResult, setScanResult] = useState<ScannedReceiptResult | null>(
    null
  );
  const [resultAmount, setResultAmount] = useState<number>(0);
  const [resultCategoryKey, setResultCategoryKey] = useState<
    ReceiptCategoryKey | ''
  >('');
  const [resultDateISO, setResultDateISO] = useState<string>(getTodayISO());
  const [resultNote, setResultNote] = useState<string>('');
  const [resultEditSheet, setResultEditSheet] =
    useState<ResultEditSheetType>(null);
  const [draftNoteText, setDraftNoteText] = useState<string>('');
  const [photoViewerOpen, setPhotoViewerOpen] = useState<boolean>(false);
  const [photoViewerZoomed, setPhotoViewerZoomed] = useState<boolean>(false);
  const [resultSheetDragY, setResultSheetDragY] = useState<number>(0);
  const [resultSheetDragging, setResultSheetDragging] =
    useState<boolean>(false);
  const resultSheetStartYRef = useRef<number | null>(null);
  const resultSheetDragRef = useRef<number>(0);

  // Pengukuran dimensi stage foto, gambar hasil scan & sheet untuk interpolasi GPU 60fps
  const resultPhotoStageRef = useRef<HTMLDivElement | null>(null);
  const resultCollapsedSlotRef = useRef<HTMLDivElement | null>(null);
  const resultSheetContainerRef = useRef<HTMLDivElement | null>(null);
  const [resultPhotoStageSize, setResultPhotoStageSize] = useState<{
    w: number;
    h: number;
  }>({ w: 328, h: 480 });
  const [resultImgDims, setResultImgDims] = useState<{ w: number; h: number }>({
    w: 900,
    h: 1200
  });
  const [resultCollapsedSlotH, setResultCollapsedSlotH] = useState<number>(210);
  const [resultSheetH, setResultSheetH] = useState<number>(460);

  const isPreviewMode = pendingPhoto !== null;
  const isResultMode = scanResult !== null;

  const selectedCategoryObj = useMemo(
    () => CATEGORY_OPTIONS.find((c) => c.key === resultCategoryKey) || null,
    [resultCategoryKey]
  );

  useEffect(() => {
    if (!isResultMode) return;
    const measure = () => {
      const stageRect = resultPhotoStageRef.current?.getBoundingClientRect();
      if (stageRect && stageRect.width > 0 && stageRect.height > 0) {
        setResultPhotoStageSize({ w: stageRect.width, h: stageRect.height });
      }
      const slotRect = resultCollapsedSlotRef.current?.getBoundingClientRect();
      if (slotRect && slotRect.height > 0) {
        setResultCollapsedSlotH(slotRect.height);
      }
      const sheetRect =
        resultSheetContainerRef.current?.getBoundingClientRect();
      if (sheetRect && sheetRect.height > 0) {
        setResultSheetH(sheetRect.height);
      }
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      if (resultPhotoStageRef.current) ro.observe(resultPhotoStageRef.current);
      if (resultCollapsedSlotRef.current)
        ro.observe(resultCollapsedSlotRef.current);
      if (resultSheetContainerRef.current)
        ro.observe(resultSheetContainerRef.current);
      return () => ro.disconnect();
    }
  }, [isResultMode]);

  const effectiveSheetTravel = Math.max(260, resultSheetH);

  // Progress 0 (Hasil Scan Struk) -> 1 (Lihat Foto Penuh), murni GPU-driven
  const photoExpandProgress = useMemo(() => {
    if (resultSheetDragging) {
      return Math.max(0, Math.min(1, resultSheetDragY / effectiveSheetTravel));
    }
    return photoViewerOpen ? 1 : 0;
  }, [
    effectiveSheetTravel,
    photoViewerOpen,
    resultSheetDragY,
    resultSheetDragging
  ]);

  // Kalkulasi GPU transform foto: penuh selebar kartu (object-cover) saat tertutup -> utuh (object-contain) saat dibuka
  const photoStageTransform = useMemo(() => {
    if (photoViewerOpen && photoViewerZoomed && !resultSheetDragging) {
      return 'translate3d(0, 0, 0) scale(1.85)';
    }
    const stageW = Math.max(120, resultPhotoStageSize.w);
    const stageH = Math.max(120, resultPhotoStageSize.h);
    const slotH = Math.max(100, Math.min(stageH, resultCollapsedSlotH));

    const imgAspect =
      Math.max(1, resultImgDims.w) / Math.max(1, resultImgDims.h);
    const stageAspect = stageW / stageH;

    const containedW = imgAspect >= stageAspect ? stageW : stageH * imgAspect;
    const containedH = imgAspect >= stageAspect ? stageW / imgAspect : stageH;

    const collapsedScale = Math.max(
      stageW / Math.max(1, containedW),
      slotH / Math.max(1, containedH)
    );
    const currentScale =
      collapsedScale + (1 - collapsedScale) * photoExpandProgress;
    const collapsedOffsetY = slotH / 2 - stageH / 2;
    const currentOffsetY = collapsedOffsetY * (1 - photoExpandProgress);

    return `translate3d(0, ${currentOffsetY.toFixed(2)}px, 0) scale(${currentScale.toFixed(4)})`;
  }, [
    photoExpandProgress,
    photoViewerOpen,
    photoViewerZoomed,
    resultCollapsedSlotH,
    resultImgDims.h,
    resultImgDims.w,
    resultPhotoStageSize.h,
    resultPhotoStageSize.w,
    resultSheetDragging
  ]);

  // Clip-path inset GPU untuk memotong bingkai foto mulus 1:1 tanpa animasi height
  const photoStageClipPath = useMemo(() => {
    const stageH = Math.max(120, resultPhotoStageSize.h);
    const slotH = Math.max(100, Math.min(stageH, resultCollapsedSlotH));
    const bottomClip = Math.max(
      0,
      (stageH - slotH) * (1 - photoExpandProgress)
    );
    return `inset(0px 0px ${bottomClip.toFixed(1)}px 0px round 12px)`;
  }, [photoExpandProgress, resultCollapsedSlotH, resultPhotoStageSize.h]);

  const sheetTranslateY = useMemo(() => {
    if (resultSheetDragging) return resultSheetDragY;
    return photoViewerOpen ? effectiveSheetTravel + 48 : 0;
  }, [
    effectiveSheetTravel,
    photoViewerOpen,
    resultSheetDragY,
    resultSheetDragging
  ]);

  // Kontrol Lihat Foto hanya tampil setelah sheet benar-benar tertutup penuh (anti tabrakan saat drag)
  const showPhotoViewerControls = photoViewerOpen && !resultSheetDragging;

  const openPhotoViewerSmooth = useCallback(() => {
    triggerHaptic(8);
    setPhotoViewerZoomed(false);
    setResultSheetDragging(false);
    setResultSheetDragY(0);
    setPhotoViewerOpen(true);
  }, []);

  const closePhotoViewerSmooth = useCallback(() => {
    triggerHaptic(8);
    setPhotoViewerZoomed(false);
    setResultSheetDragging(false);
    setResultSheetDragY(0);
    setPhotoViewerOpen(false);
  }, []);

  const handleResultHandlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (photoViewerOpen) return;
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      resultSheetStartYRef.current = e.clientY;
      resultSheetDragRef.current = 0;
      setResultSheetDragging(true);
    },
    [photoViewerOpen]
  );

  const handleResultHandlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!resultSheetDragging || resultSheetStartYRef.current === null) return;
      const delta = Math.max(0, e.clientY - resultSheetStartYRef.current);
      const clamped = Math.min(effectiveSheetTravel, delta);
      resultSheetDragRef.current = clamped;
      setResultSheetDragY(clamped);
    },
    [effectiveSheetTravel, resultSheetDragging]
  );

  const finishResultHandleDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (
        (e.currentTarget as HTMLDivElement).hasPointerCapture(e.pointerId)
      ) {
        (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
      }
      if (!resultSheetDragging) return;
      const dragged = resultSheetDragRef.current;
      resultSheetStartYRef.current = null;
      resultSheetDragRef.current = 0;
      setResultSheetDragging(false);
      setResultSheetDragY(0);

      if (dragged >= RESULT_SHEET_SLIDE_THRESHOLD_PX) {
        triggerHaptic(10);
        setPhotoViewerZoomed(false);
        setPhotoViewerOpen(true);
      }
    },
    [resultSheetDragging]
  );

  useEffect(() => {
    if (!pendingPhoto?.previewUrl) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const w = img.naturalWidth || 900;
      const h = img.naturalHeight || 1200;
      setNaturalDims({ w, h });
    };
    img.src = pendingPhoto.previewUrl;
    return () => {
      cancelled = true;
    };
  }, [pendingPhoto?.previewUrl]);

  useEffect(() => {
    if (!cropModeOpen) return;
    const el = cropStageRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCropStageSize({ w: rect.width, h: rect.height });
      }
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [cropModeOpen]);

  // Pre-decode ikon dompet tunai, maskot tips, dan seluruh ikon kategori PNG agar instan tanpa pop-in
  useEffect(() => {
    let active = true;
    if (!isImagePredecoded(CASH_WALLET_LOGO_SRC)) {
      void preloadAndDecodeImage(CASH_WALLET_LOGO_SRC);
    }
    if (!tipsMascotReady) {
      void preloadAndDecodeImage(TIPS_SCAN_MASCOT_URL).then(() => {
        if (active) setTipsMascotReady(true);
      });
    }
    MYKAS_TRANSACTION_CATEGORY_ASSETS.forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src).then(() => {
          if (active) setCategoryAssetTick((n) => n + 1);
        });
      }
    });
    return () => {
      active = false;
    };
  }, [tipsMascotReady]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', '#730217');
    }

    const rootEl = document.getElementById('root');
    const shouldBeTransparent =
      nativeCameraActive &&
      !isPreviewMode &&
      !isResultMode &&
      !photoViewerOpen;

    if (shouldBeTransparent) {
      document.documentElement.style.backgroundColor = 'transparent';
      document.body.style.backgroundColor = 'transparent';
      if (rootEl) {
        rootEl.style.backgroundColor = 'transparent';
      }
    } else {
      document.documentElement.style.backgroundColor = '#730217';
      document.body.style.backgroundColor =
        isPreviewMode || isResultMode || photoViewerOpen
          ? '#FAFAFA'
          : '#0F172A';
      if (rootEl) {
        rootEl.style.backgroundColor = '';
      }
    }

    return () => {
      if (metaTheme) {
        metaTheme.setAttribute('content', '#FAFAFA');
      }
      document.documentElement.style.backgroundColor = '#FAFAFA';
      document.body.style.backgroundColor = '#FAFAFA';
      if (rootEl) {
        rootEl.style.backgroundColor = '';
      }
    };
  }, [isPreviewMode, isResultMode, nativeCameraActive, photoViewerOpen]);

  const resetPhotoEditState = useCallback(() => {
    setRotationDeg(0);
    setCropModeOpen(false);
    setCropAspect('free');
    setCropRect(DEFAULT_CROP_RECT);
    setAppliedAdjustments(DEFAULT_ADJUSTMENTS);
    setDraftAdjustments(DEFAULT_ADJUSTMENTS);
    setActiveAdjustMetric('brightness');
    setSplitPercent(50);
    setAdjustModeOpen(false);
  }, []);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  const getViewfinderBounds = useCallback(
    (zoom?: number): MyKasCameraBoundsOptions => {
      const el = cameraBoundsRef.current || viewfinderRef.current;
      const rect = el?.getBoundingClientRect();
      return {
        x: Math.max(0, Math.round(rect?.left ?? 0)),
        y: Math.max(0, Math.round(rect?.top ?? 0)),
        width: Math.max(1, Math.round(rect?.width ?? window.innerWidth)),
        height: Math.max(
          1,
          Math.round(rect?.height ?? Math.round(window.innerHeight * 0.72))
        ),
        viewportWidth: Math.max(1, Math.round(window.innerWidth)),
        viewportHeight: Math.max(1, Math.round(window.innerHeight)),
        ...(typeof zoom === 'number' ? { zoom } : {})
      };
    },
    []
  );

  const stopCameraStream = useCallback(() => {
    streamRequestIdRef.current += 1;
    clearLongPressTimer();
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }
    if (continuousRestoreTimerRef.current !== null) {
      window.clearTimeout(continuousRestoreTimerRef.current);
      continuousRestoreTimerRef.current = null;
    }

    if (nativeCameraActiveRef.current) {
      nativeCameraActiveRef.current = false;
      setNativeCameraActive(false);
      void MyKasCamera.stop().catch(() => {});
    }

    stopMediaStreamTracks(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setFlashOn(false);
    setFocusLocked(false);
    setFocusReticle(null);
    setTorchSupported(false);
    setSupportsHardwareWideZoom(false);
  }, [clearLongPressTimer]);
    const configureTrackCapabilities = useCallback(
    async (stream: MediaStream, targetZoom: number = 1) => {
      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack || typeof videoTrack.getCapabilities !== 'function') {
        setTorchSupported(false);
        setSupportsHardwareWideZoom(false);
        return false;
      }

      let appliedHardwareZoom = false;
      try {
        const caps =
          videoTrack.getCapabilities() as ExtendedMediaTrackCapabilities;
        setTorchSupported(Boolean(caps.torch));

        const hasHardwareWide = Boolean(
          caps.zoom &&
            typeof caps.zoom.min === 'number' &&
            typeof caps.zoom.max === 'number' &&
            caps.zoom.min <= 0.6 &&
            caps.zoom.max >= 1
        );
        setSupportsHardwareWideZoom(hasHardwareWide);

        const advancedConstraints: ExtendedMediaTrackConstraintSet[] = [];

        if (
          caps.zoom &&
          typeof caps.zoom.min === 'number' &&
          typeof caps.zoom.max === 'number' &&
          targetZoom >= caps.zoom.min &&
          targetZoom <= caps.zoom.max
        ) {
          advancedConstraints.push({ zoom: targetZoom });
          appliedHardwareZoom = true;
        }

        if (
          Array.isArray(caps.focusMode) &&
          caps.focusMode.includes('continuous')
        ) {
          advancedConstraints.push({ focusMode: 'continuous' });
        }

        if (advancedConstraints.length > 0) {
          await videoTrack
            .applyConstraints({ advanced: advancedConstraints })
            .catch(() => {
              appliedHardwareZoom = false;
            });
        }
      } catch {
        setTorchSupported(false);
        setSupportsHardwareWideZoom(false);
        appliedHardwareZoom = false;
      }
      return appliedHardwareZoom;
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

  const startWebFallbackCamera = useCallback(
    async (currentReqId: number) => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (mountedRef.current && currentReqId === streamRequestIdRef.current) {
          setCameraError(true);
          setCameraReady(false);
        }
        return;
      }

      try {
        const preSelectedId = isNativeAndroid
          ? await findPrimaryAndroidRearCameraId()
          : undefined;

        const videoConstraints: MediaTrackConstraints = preSelectedId
          ? {
              deviceId: { exact: preSelectedId },
              width: { ideal: 1920 },
              height: { ideal: 1080 }
            }
          : {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1920 },
              height: { ideal: 1080 }
            };

        let stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false
        });

        if (
          !mountedRef.current ||
          currentReqId !== streamRequestIdRef.current
        ) {
          stopMediaStreamTracks(stream);
          return;
        }

        if (isNativeAndroid && !preSelectedId) {
          const activeTrack = stream.getVideoTracks()[0];
          const activeDeviceId = activeTrack?.getSettings().deviceId;
          const activeLabel = activeTrack?.label || '';
          const alreadyPrimary = /camera2?\s*0\b/i.test(activeLabel);
          const primaryId = await findPrimaryAndroidRearCameraId();

          if (!alreadyPrimary && primaryId && primaryId !== activeDeviceId) {
            stopMediaStreamTracks(stream);
            await waitMs(80);

            if (
              !mountedRef.current ||
              currentReqId !== streamRequestIdRef.current
            ) {
              return;
            }

            try {
              stream = await navigator.mediaDevices.getUserMedia({
                video: {
                  deviceId: { exact: primaryId },
                  width: { ideal: 1920 },
                  height: { ideal: 1080 }
                },
                audio: false
              });
            } catch {
              stream = await navigator.mediaDevices.getUserMedia({
                video: {
                  facingMode: { ideal: 'environment' },
                  width: { ideal: 1920 },
                  height: { ideal: 1080 }
                },
                audio: false
              });
            }
          }
        }

        if (
          !mountedRef.current ||
          currentReqId !== streamRequestIdRef.current
        ) {
          stopMediaStreamTracks(stream);
          return;
        }

        streamRef.current = stream;
        await configureTrackCapabilities(stream, 1);
        const played = await attachStreamAndPlay(stream);
        if (played && currentReqId === streamRequestIdRef.current) {
          void configureTrackCapabilities(stream, 1);
        }
      } catch {
        if (
          !mountedRef.current ||
          currentReqId !== streamRequestIdRef.current
        ) {
          return;
        }
        setCameraError(true);
        setCameraReady(false);
      }
    },
    [attachStreamAndPlay, configureTrackCapabilities, isNativeAndroid]
  );

  const startCameraStream = useCallback(
    async (settleDelayMs = 40) => {
      stopCameraStream();
      const currentReqId = streamRequestIdRef.current;

      if (mountedRef.current) {
        setCameraError(false);
        setActiveZoomPreset(1);
        setDigitalZoomScale(1);
      }

      if (isNativeAndroid) {
        try {
          await waitMs(settleDelayMs);
          if (
            !mountedRef.current ||
            currentReqId !== streamRequestIdRef.current
          ) {
            return;
          }
          const bounds = getViewfinderBounds(1);
          const nativeRes = await MyKasCamera.start(bounds);
          if (
            !mountedRef.current ||
            currentReqId !== streamRequestIdRef.current
          ) {
            void MyKasCamera.stop().catch(() => {});
            return;
          }

          nativeCameraActiveRef.current = true;
          setNativeCameraActive(true);
          setSupportsHardwareWideZoom((nativeRes?.minZoom ?? 1) <= 0.65);
          setTorchSupported(Boolean(nativeRes?.torchSupported));
          setCameraError(false);
          setCameraReady(true);

          window.setTimeout(() => {
            if (
              mountedRef.current &&
              nativeCameraActiveRef.current &&
              currentReqId === streamRequestIdRef.current
            ) {
              void MyKasCamera.updateBounds(getViewfinderBounds()).catch(
                () => {}
              );
            }
          }, 140);
          return;
        } catch {
          nativeCameraActiveRef.current = false;
          setNativeCameraActive(false);
        }
      }

      await startWebFallbackCamera(currentReqId);
    },
    [
      getViewfinderBounds,
      isNativeAndroid,
      startWebFallbackCamera,
      stopCameraStream
    ]
  );

  useEffect(() => {
    mountedRef.current = true;
    void startCameraStream();
    return () => {
      mountedRef.current = false;
      stopCameraStream();
    };
  }, [startCameraStream, stopCameraStream]);

  useEffect(() => {
    if (!nativeCameraActive || isPreviewMode || isResultMode || photoViewerOpen) {
      return;
    }
    const el = cameraBoundsRef.current || viewfinderRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(() => {
      if (nativeCameraActiveRef.current) {
        void MyKasCamera.updateBounds(getViewfinderBounds()).catch(() => {});
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    getViewfinderBounds,
    isPreviewMode,
    isResultMode,
    nativeCameraActive,
    photoViewerOpen
  ]);

  const scheduleCameraResumeReinit = useCallback(() => {
    if (
      pendingPhoto !== null ||
      scanResult !== null ||
      isScanning ||
      gallerySheetOpen
    ) {
      return;
    }

    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }

    resumeTimerRef.current = window.setTimeout(() => {
      resumeTimerRef.current = null;
      if (
        !mountedRef.current ||
        pendingPhoto !== null ||
        scanResult !== null ||
        isScanning ||
        gallerySheetOpen
      ) {
        return;
      }

      if (isNativeAndroid) {
        void startCameraStream(120);
        return;
      }

      const existingStream = streamRef.current;
      if (isStreamLive(existingStream) && existingStream) {
        void attachStreamAndPlay(existingStream);
      } else {
        void startCameraStream(80);
      }
    }, 140);
  }, [
    attachStreamAndPlay,
    gallerySheetOpen,
    isNativeAndroid,
    isScanning,
    pendingPhoto,
    scanResult,
    startCameraStream
  ]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleCameraResumeReinit();
      }
    };

    const handleWindowFocus = () => {
      scheduleCameraResumeReinit();
    };

    const handlePageShow = () => {
      scheduleCameraResumeReinit();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [scheduleCameraResumeReinit]);

  const showTemporaryHint = useCallback((msg: string) => {
    setToastHint(msg);
    window.setTimeout(() => {
      setToastHint((prev) => (prev === msg ? '' : prev));
    }, 2400);
  }, []);

  const applyFocusAtClientPoint = useCallback(
    async (clientX: number, clientY: number, lockFocus: boolean) => {
      const container = cameraBoundsRef.current || viewfinderRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const localX = Math.max(
        24,
        Math.min(rect.width - 24, clientX - rect.left)
      );
      const localY = Math.max(
        24,
        Math.min(rect.height - 24, clientY - rect.top)
      );

      const normX = Math.max(0.05, Math.min(0.95, localX / rect.width));
      const normY = Math.max(0.05, Math.min(0.95, localY / rect.height));

      setFocusLocked(lockFocus);
      setFocusReticle({
        id: Date.now(),
        x: localX,
        y: localY,
        locked: lockFocus
      });

      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
      if (continuousRestoreTimerRef.current !== null) {
        window.clearTimeout(continuousRestoreTimerRef.current);
        continuousRestoreTimerRef.current = null;
      }

      if (!lockFocus) {
        focusTimerRef.current = window.setTimeout(() => {
          setFocusReticle(null);
          focusTimerRef.current = null;
        }, 1150);
      }

      if (nativeCameraActiveRef.current) {
        void MyKasCamera.focusAt({
          x: normX,
          y: normY,
          lock: lockFocus
        }).catch(() => {});
        return;
      }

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

        if (lockFocus) {
          if (supportedModes.includes('manual')) {
            constraint.focusMode = 'manual';
          } else if (supportedModes.includes('single-shot')) {
            constraint.focusMode = 'single-shot';
          }
        } else if (supportedModes.includes('single-shot')) {
          constraint.focusMode = 'single-shot';
        } else if (supportedModes.includes('continuous')) {
          constraint.focusMode = 'continuous';
        }

        await videoTrack.applyConstraints({ advanced: [constraint] });

        if (
          !lockFocus &&
          constraint.focusMode === 'single-shot' &&
          supportedModes.includes('continuous')
        ) {
          continuousRestoreTimerRef.current = window.setTimeout(() => {
            if (focusLockedRef.current) return;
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
    []
  );

  const handleViewfinderPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (
        walletPickerOpen ||
        !cameraReady ||
        pendingPhoto !== null ||
        isScanning ||
        scanResult ||
        helpSheetOpen ||
        gallerySheetOpen
      ) {
        return;
      }

      clearLongPressTimer();
      longPressTriggeredRef.current = false;
      const startX = e.clientX;
      const startY = e.clientY;
      longPressOriginRef.current = { x: startX, y: startY };

      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        longPressTriggeredRef.current = true;
        triggerHaptic(16);
        void applyFocusAtClientPoint(startX, startY, true);
      }, 450);
    },
    [
      applyFocusAtClientPoint,
      cameraReady,
      clearLongPressTimer,
      gallerySheetOpen,
      helpSheetOpen,
      isScanning,
      pendingPhoto,
      scanResult,
      walletPickerOpen
    ]
  );

  const handleViewfinderPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const origin = longPressOriginRef.current;
      if (!origin) return;
      if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 12) {
        clearLongPressTimer();
      }
    },
    [clearLongPressTimer]
  );

  const handleViewfinderTap = useCallback(
    async (e: React.MouseEvent<HTMLDivElement>) => {
      if (longPressTriggeredRef.current) {
        longPressTriggeredRef.current = false;
        return;
      }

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

      triggerHaptic(8);
      await applyFocusAtClientPoint(e.clientX, e.clientY, false);
    },
    [
      applyFocusAtClientPoint,
      cameraReady,
      gallerySheetOpen,
      helpSheetOpen,
      isScanning,
      pendingPhoto,
      scanResult,
      walletPickerOpen
    ]
  );

  const handleSelectZoomPreset = useCallback(
    async (preset: ZoomPreset) => {
      if (isScanning || !cameraReady || preset === activeZoomPreset) {
        return;
      }
      triggerHaptic(8);
      setWalletPickerOpen(false);

      if (nativeCameraActiveRef.current) {
        try {
          await MyKasCamera.setZoom({ zoom: preset });
          setActiveZoomPreset(preset);
          setDigitalZoomScale(1);
          return;
        } catch {
          // Lanjut ke fallback bila gagal
        }
      }

      const videoTrack = streamRef.current?.getVideoTracks()[0];
      if (!videoTrack) return;

      const caps = (
        typeof videoTrack.getCapabilities === 'function'
          ? videoTrack.getCapabilities()
          : {}
      ) as ExtendedMediaTrackCapabilities;

      if (
        caps.zoom &&
        typeof caps.zoom.min === 'number' &&
        typeof caps.zoom.max === 'number' &&
        preset >= caps.zoom.min &&
        preset <= caps.zoom.max
      ) {
        try {
          const zoomConstraint: ExtendedMediaTrackConstraintSet = {
            zoom: preset
          };
          await videoTrack.applyConstraints({ advanced: [zoomConstraint] });
          setActiveZoomPreset(preset);
          setDigitalZoomScale(1);
          return;
        } catch {
          // Lanjut ke fallback digital zoom
        }
      }

      setActiveZoomPreset(preset);
      setDigitalZoomScale(preset > 1 ? preset : 1);
    },
    [activeZoomPreset, cameraReady, isScanning]
  );

  const triggerSystemPhotoPicker = useCallback(() => {
    if (!galleryInputRef.current) return;
    galleryInputRef.current.value = '';
    galleryInputRef.current.click();
  }, []);

  const savePhotoToHistory = useCallback(
    (item: DeviceGalleryItem, highResDataUrl: string) => {
      const sharpUrl = highResDataUrl || item.dataUrl;
      if (!sharpUrl) return;

      const historyEntry: DeviceGalleryItem = {
        id: item.id.startsWith('hist-') ? item.id : `hist-${item.id}`,
        fileName: item.fileName,
        albumId: 'history',
        dataUrl: sharpUrl,
        pickedAt: Date.now(),
        isNativeAndroid: false
      };

      setHistoryGalleryItems((prev) => {
        const deduped = prev.filter(
          (existing) =>
            existing.id !== historyEntry.id &&
            existing.dataUrl !== historyEntry.dataUrl
        );
        const next = [historyEntry, ...deduped].slice(0, 12);
        persistDeviceGallery(next);
        return next;
      });
    },
    []
  );

  const loadNativeGalleryPhotos = useCallback(
    async (albumIdentifier?: string) => {
      if (!supportsNativeMediaGrid || albumIdentifier === 'history') return;
      setGalleryLoading(true);
      setGalleryPermissionDenied(false);

      try {
        if (isNativeAndroid) {
          if (!albumIdentifier || albumIdentifier === 'all') {
            try {
              const albumsRes = await MyKasGallery.getAlbums();
              const rawAlbums = Array.isArray(albumsRes?.albums)
                ? albumsRes.albums
                : [];
              const mappedAlbums: GalleryAlbumChip[] = rawAlbums
                .filter((a) => Boolean(a?.identifier && a?.name))
                .map((a) => ({
                  id: String(a.identifier),
                  label: String(a.name)
                }));
              if (mountedRef.current) {
                setAlbumChips(mappedAlbums);
              }
            } catch {
              // Tetap lanjutkan memuat daftar foto utama
            }
          }

          const photosRes = await MyKasGallery.getPhotos({
            albumId: albumIdentifier || 'all',
            limit: 42,
            maxSize: 320
          });

          const rawPhotos = Array.isArray(photosRes?.photos)
            ? photosRes.photos
            : [];
          const items: DeviceGalleryItem[] = rawPhotos
            .map((p, idx): DeviceGalleryItem | null => {
              const dataUrl = normalizeBase64Image(p.dataUrl || '');
              if (!dataUrl) return null;
              return {
                id: String(p.id || `android-photo-${idx}`),
                fileName: p.fileName || `Foto_${idx + 1}.jpg`,
                albumId: p.albumId || albumIdentifier || 'all',
                dataUrl,
                pickedAt: Date.now() - idx,
                isNativeAndroid: true
              };
            })
            .filter((it): it is DeviceGalleryItem => it !== null);

          if (mountedRef.current) {
            setDeviceGalleryItems(items);
            setSelectedGalleryId(null);
          }
          return;
        }

        if (!albumIdentifier || albumIdentifier === 'all') {
          try {
            const albumsRes = await Media.getAlbums();
            const rawAlbums = Array.isArray(albumsRes?.albums)
              ? albumsRes.albums
              : [];
            const mappedAlbums: GalleryAlbumChip[] = rawAlbums
              .filter((a) => Boolean(a?.identifier && a?.name))
              .map((a) => ({
                id: String(a.identifier),
                label: String(a.name)
              }));
            if (mountedRef.current) {
              setAlbumChips(mappedAlbums);
            }
          } catch {
            // Abaikan jika daftar album gagal dimuat, tetap muat foto utama
          }
        }

        const mediaRes = await Media.getMedias({
          quantity: 42,
          types: 'photos',
          thumbnailWidth: 360,
          thumbnailHeight: 480,
          thumbnailQuality: 82,
          ...(albumIdentifier && albumIdentifier !== 'all'
            ? { albumIdentifier }
            : {})
        });

        const rawMedias = Array.isArray(mediaRes?.medias)
          ? mediaRes.medias
          : [];
        const items: DeviceGalleryItem[] = rawMedias
          .map((m, idx): DeviceGalleryItem | null => {
            const dataUrl = normalizeBase64Image(m.data || '');
            if (!dataUrl) return null;
            return {
              id: m.identifier || `ios-photo-${idx}`,
              fileName: m.identifier || `Foto_${idx + 1}.jpg`,
              albumId: albumIdentifier || 'all',
              dataUrl,
              pickedAt: Date.now() - idx
            };
          })
          .filter((it): it is DeviceGalleryItem => it !== null);

        if (mountedRef.current) {
          setDeviceGalleryItems(items);
          setSelectedGalleryId(null);
        }
      } catch (err) {
        if (!mountedRef.current) return;
        if (isUnimplementedMediaError(err)) {
          setGalleryPermissionDenied(false);
          setDeviceGalleryItems(readStoredDeviceGallery());
          triggerSystemPhotoPicker();
          return;
        }
        setGalleryPermissionDenied(true);
        setDeviceGalleryItems([]);
      } finally {
        if (mountedRef.current) {
          setGalleryLoading(false);
        }
      }
    },
    [isNativeAndroid, supportsNativeMediaGrid, triggerSystemPhotoPicker]
  );

  const handleToggleFlash = async () => {
    triggerHaptic(10);

    if (!torchSupported) {
      showTemporaryHint(
        language === 'id'
          ? 'Flash tidak didukung pada kamera perangkat ini'
          : 'Flash is not supported on this device camera'
      );
      return;
    }

    const nextFlash = !flashOn;
    if (nativeCameraActiveRef.current) {
      try {
        await MyKasCamera.setTorch({ enabled: nextFlash });
        setFlashOn(nextFlash);
      } catch {
        showTemporaryHint(
          language === 'id'
            ? 'Gagal mengaktifkan lampu flash'
            : 'Failed to toggle camera flash'
        );
      }
      return;
    }

    const videoTrack = streamRef.current?.getVideoTracks()[0];
    if (!videoTrack) return;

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
    setPhotoViewerOpen(false);
    setPhotoViewerZoomed(false);
    setResultSheetDragY(0);
    setResultSheetDragging(false);
    setResultEditSheet(null);
    setScanResult(null);
    setPendingPhoto(null);
    setWalletPickerOpen(false);
    setScanError('');
    setIsScanning(false);
    resetPhotoEditState();
    void startCameraStream();
  }, [isScanning, resetPhotoEditState, startCameraStream]);

  useBackAction(photoViewerOpen, closePhotoViewerSmooth);

  useBackAction(
    scanResult !== null &&
      !photoViewerOpen &&
      resultEditSheet === null &&
      !helpSheetOpen,
    resetToLiveCamera
  );

  useBackAction(
    walletPickerOpen && pendingPhoto === null && !scanResult && !helpSheetOpen,
    () => {
      triggerHaptic(6);
      setWalletPickerOpen(false);
    }
  );

  useBackAction(
    cropModeOpen && pendingPhoto !== null && !isScanning && !scanResult,
    () => {
      triggerHaptic(8);
      setCropModeOpen(false);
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
      !cropModeOpen &&
      !adjustModeOpen &&
      !isScanning &&
      !scanResult &&
      !helpSheetOpen,
    resetToLiveCamera
  );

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
      stopCameraStream();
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
  }, [
    initialCapture,
    onConsumeInitialCapture,
    resetPhotoEditState,
    stopCameraStream
  ]);

  const handleCaptureShutter = async () => {
    if (isScanning) return;
    triggerHaptic(14);
    setWalletPickerOpen(false);

    if (nativeCameraActiveRef.current && cameraReady) {
      try {
        const res = await MyKasCamera.capturePhoto();
        const dataUrl = normalizeBase64Image(res?.dataUrl || '');
        if (dataUrl) {
          stopCameraStream();
          setScanError('');
          setScanResult(null);
          resetPhotoEditState();
          setPendingPhoto({ source: dataUrl, previewUrl: dataUrl });
          return;
        }
      } catch {
        showTemporaryHint(
          language === 'id'
            ? 'Gagal mengambil foto dari kamera, silakan coba lagi'
            : 'Failed to capture photo, please try again'
        );
        return;
      }
    }

    const videoEl = videoRef.current;
    const vfEl = cameraBoundsRef.current || viewfinderRef.current;
    if (
      cameraReady &&
      videoEl &&
      videoEl.videoWidth > 0 &&
      videoEl.videoHeight > 0
    ) {
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      const vfRect = vfEl?.getBoundingClientRect();
      const targetAspect =
        vfRect && vfRect.width > 0 && vfRect.height > 0
          ? vfRect.width / vfRect.height
          : vw / vh;

      let baseW = vw;
      let baseH = vh;
      const videoAspect = vw / vh;
      if (videoAspect > targetAspect) {
        baseW = vh * targetAspect;
      } else {
        baseH = vw / targetAspect;
      }

      const zoomFactor = Math.max(1, digitalZoomScale);
      const srcW = baseW / zoomFactor;
      const srcH = baseH / zoomFactor;
      const sx = (vw - srcW) / 2;
      const sy = (vh - srcH) / 2;

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(srcW));
      canvas.height = Math.max(1, Math.round(srcH));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(
          videoEl,
          sx,
          sy,
          srcW,
          srcH,
          0,
          0,
          canvas.width,
          canvas.height
        );
        const snapUrl = canvas.toDataURL('image/jpeg', 0.92);
        stopCameraStream();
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

  const handleOpenGallerySheet = () => {
    if (isScanning) return;
    triggerHaptic(10);
    setWalletPickerOpen(false);
    setActiveAlbumId('all');
    setGalleryPermissionDenied(false);

    if (supportsNativeMediaGrid) {
      setGallerySheetOpen(true);
      void loadNativeGalleryPhotos('all');
      return;
    }

    if (deviceGalleryItems.length === 0) {
      triggerSystemPhotoPicker();
      return;
    }

    setGallerySheetOpen(true);
  };

  const handleSelectAlbumChip = (albumId: string) => {
    triggerHaptic(6);
    setActiveAlbumId(albumId);
    setSelectedGalleryId(null);
    if (albumId === 'history') {
      setGalleryPermissionDenied(false);
      return;
    }
    if (supportsNativeMediaGrid) {
      void loadNativeGalleryPhotos(albumId);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || isScanning) return;

    triggerHaptic(12);
    const wasSheetOpen = gallerySheetOpen;
    const now = Date.now();
    const addedItems: DeviceGalleryItem[] = [];

    for (let idx = 0; idx < files.length; idx++) {
      const file = files[idx];
      const dataUrl = await compressFileToDataUrl(file);
      if (!dataUrl) continue;
      addedItems.push({
        id: `dev-img-${now}-${idx}`,
        fileName: file.name || `Foto_${idx + 1}.jpg`,
        albumId: 'all',
        dataUrl,
        pickedAt: now - idx
      });
    }

    if (addedItems.length === 0) {
      setScanError(
        language === 'id'
          ? 'Gagal memuat foto dari perangkat. Silakan coba lagi.'
          : 'Failed to load photo from device. Please try again.'
      );
      return;
    }

    setHistoryGalleryItems((prev) => {
      const merged = [...addedItems, ...prev].slice(0, 12);
      persistDeviceGallery(merged);
      return merged;
    });
    setDeviceGalleryItems((prev) => [...addedItems, ...prev].slice(0, 12));

    if (!wasSheetOpen && addedItems.length === 1) {
      stopCameraStream();
      setGallerySheetOpen(false);
      setScanError('');
      setScanResult(null);
      resetPhotoEditState();
      setPendingPhoto({
        source: addedItems[0].dataUrl,
        previewUrl: addedItems[0].dataUrl
      });
      return;
    }

    setSelectedGalleryId(addedItems[0].id);
    setGalleryPermissionDenied(false);
    setGallerySheetOpen(true);
  };

  const displayedGalleryItems = useMemo(() => {
    if (activeAlbumId === 'history') {
      return historyGalleryItems;
    }
    return deviceGalleryItems;
  }, [activeAlbumId, deviceGalleryItems, historyGalleryItems]);

  const selectedGalleryItem = useMemo(
    () =>
      displayedGalleryItems.find((it) => it.id === selectedGalleryId) || null,
    [displayedGalleryItems, selectedGalleryId]
  );

  const handleToggleGalleryItem = (itemId: string) => {
    triggerHaptic(8);
    setSelectedGalleryId((prev) => (prev === itemId ? null : itemId));
  };

  const handleConfirmGalleryPhoto = async () => {
    if (!selectedGalleryItem || isScanning || confirmingGalleryPhoto) return;
    triggerHaptic(12);
    setConfirmingGalleryPhoto(true);

    let finalDataUrl = selectedGalleryItem.dataUrl;
    if (isNativeAndroid && selectedGalleryItem.isNativeAndroid) {
      try {
        const fullRes = await MyKasGallery.getFullPhoto({
          id: selectedGalleryItem.id
        });
        const normalized = normalizeBase64Image(fullRes?.dataUrl || '');
        if (normalized) {
          finalDataUrl = normalized;
        }
      } catch {
        // Fallback aman ke thumbnail jika gagal memuat resolusi penuh
      }
    }

    savePhotoToHistory(selectedGalleryItem, finalDataUrl);

    if (!mountedRef.current) return;
    stopCameraStream();
    setConfirmingGalleryPhoto(false);
    setGallerySheetOpen(false);
    setScanError('');
    setScanResult(null);
    resetPhotoEditState();
    setPendingPhoto({
      source: finalDataUrl,
      previewUrl: finalDataUrl
    });
  };

  const cropFrameDims = useMemo(() => {
    const isQuarter = rotationDeg === 90 || rotationDeg === 270;
    const effW = isQuarter ? naturalDims.h : naturalDims.w;
    const effH = isQuarter ? naturalDims.w : naturalDims.h;
    const imgAspect = effW / Math.max(1, effH);
    const stageW = Math.max(120, cropStageSize.w);
    const stageH = Math.max(120, cropStageSize.h);
    const stageAspect = stageW / stageH;

    if (imgAspect > stageAspect) {
      return {
        w: stageW,
        h: Math.max(80, Math.round(stageW / imgAspect))
      };
    }
    return {
      w: Math.max(80, Math.round(stageH * imgAspect)),
      h: stageH
    };
  }, [cropStageSize.h, cropStageSize.w, naturalDims.h, naturalDims.w, rotationDeg]);

  const applyAspectPresetToCropRect = useCallback(
    (preset: CropAspectPreset) => {
      setCropAspect(preset);
      if (preset === 'free') {
        setCropRect(DEFAULT_CROP_RECT);
        return;
      }

      const targetRatio =
        preset === '3:4' ? 3 / 4 : preset === '4:5' ? 4 / 5 : 1;
      const frameAspect = cropFrameDims.w / Math.max(1, cropFrameDims.h);
      const normRatio = targetRatio / frameAspect;

      let w = 0.86;
      let h = w / normRatio;
      if (h > 0.9) {
        h = 0.9;
        w = h * normRatio;
      }
      if (w > 0.92) {
        w = 0.92;
        h = w / normRatio;
      }
      w = Math.max(MIN_CROP_FRACTION, Math.min(1, w));
      h = Math.max(MIN_CROP_FRACTION, Math.min(1, h));

      setCropRect({
        x: Math.max(0, (1 - w) / 2),
        y: Math.max(0, (1 - h) / 2),
        width: w,
        height: h
      });
    },
    [cropFrameDims.h, cropFrameDims.w]
  );

  const handleOpenCropMode = () => {
    if (isScanning) return;
    triggerHaptic(8);
    setCropAspect('free');
    setCropRect(DEFAULT_CROP_RECT);
    setCropModeOpen(true);
  };

  const handleCropPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    handle: CropDragHandle
  ) => {
    e.stopPropagation();
    const frameEl = cropFrameRef.current;
    if (!frameEl) return;
    frameEl.setPointerCapture(e.pointerId);
    cropDragRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRect: { ...cropRect }
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = cropDragRef.current;
    const frameEl = cropFrameRef.current;
    if (!drag || !frameEl) return;

    const bounds = frameEl.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const dx = (e.clientX - drag.startClientX) / bounds.width;
    const dy = (e.clientY - drag.startClientY) / bounds.height;
    const s = drag.startRect;

    let left = s.x;
    let top = s.y;
    let right = s.x + s.width;
    let bottom = s.y + s.height;

    if (drag.handle === 'move') {
      const nextX = Math.max(0, Math.min(1 - s.width, s.x + dx));
      const nextY = Math.max(0, Math.min(1 - s.height, s.y + dy));
      setCropRect({
        x: nextX,
        y: nextY,
        width: s.width,
        height: s.height
      });
      return;
    }

    if (drag.handle.includes('w')) {
      left = Math.max(0, Math.min(right - MIN_CROP_FRACTION, s.x + dx));
    }
    if (drag.handle.includes('e')) {
      right = Math.min(1, Math.max(left + MIN_CROP_FRACTION, right + dx));
    }
    if (drag.handle.includes('n')) {
      top = Math.max(0, Math.min(bottom - MIN_CROP_FRACTION, s.y + dy));
    }
    if (drag.handle.includes('s')) {
      bottom = Math.min(1, Math.max(top + MIN_CROP_FRACTION, bottom + dy));
    }

    setCropRect({
      x: left,
      y: top,
      width: Math.max(MIN_CROP_FRACTION, right - left),
      height: Math.max(MIN_CROP_FRACTION, bottom - top)
    });
  };

  const handleCropPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    cropDragRef.current = null;
    const frameEl = cropFrameRef.current;
    if (frameEl && frameEl.hasPointerCapture(e.pointerId)) {
      frameEl.releasePointerCapture(e.pointerId);
    }
  };

  const handleApplyCrop = useCallback(async () => {
    if (!pendingPhoto) return;
    triggerHaptic(10);

    const croppedUrl = await new Promise<string>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const natW = img.naturalWidth || 800;
        const natH = img.naturalHeight || 1060;
        const isQuarter = rotationDeg === 90 || rotationDeg === 270;
        const rotW = isQuarter ? natH : natW;
        const rotH = isQuarter ? natW : natH;

        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = rotW;
        rotCanvas.height = rotH;
        const rotCtx = rotCanvas.getContext('2d');
        if (!rotCtx) {
          resolve(pendingPhoto.previewUrl);
          return;
        }
        rotCtx.save();
        rotCtx.translate(rotW / 2, rotH / 2);
        rotCtx.rotate((rotationDeg * Math.PI) / 180);
        rotCtx.drawImage(img, -natW / 2, -natH / 2, natW, natH);
        rotCtx.restore();

        const sx = Math.max(0, Math.round(cropRect.x * rotW));
        const sy = Math.max(0, Math.round(cropRect.y * rotH));
        const sw = Math.max(
          24,
          Math.min(rotW - sx, Math.round(cropRect.width * rotW))
        );
        const sh = Math.max(
          24,
          Math.min(rotH - sy, Math.round(cropRect.height * rotH))
        );

        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(sw, sh));
        const outCanvas = document.createElement('canvas');
        outCanvas.width = Math.max(1, Math.round(sw * scale));
        outCanvas.height = Math.max(1, Math.round(sh * scale));
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          resolve(pendingPhoto.previewUrl);
          return;
        }
        outCtx.drawImage(
          rotCanvas,
          sx,
          sy,
          sw,
          sh,
          0,
          0,
          outCanvas.width,
          outCanvas.height
        );
        resolve(outCanvas.toDataURL('image/jpeg', 0.92));
      };
      img.onerror = () => resolve(pendingPhoto.previewUrl);
      img.src = pendingPhoto.previewUrl;
    });

    setPendingPhoto((prev) =>
      prev ? { ...prev, previewUrl: croppedUrl } : prev
    );
    setRotationDeg(0);
    setCropRect(DEFAULT_CROP_RECT);
    setCropAspect('free');
    setCropModeOpen(false);
  }, [cropRect, pendingPhoto, rotationDeg]);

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

  const renderFinalProcessedImage = useCallback(
    async (photo: PendingReceiptPhoto): Promise<string> => {
      if (typeof document === 'undefined') return photo.previewUrl;

      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const natW = img.naturalWidth || 800;
          const natH = img.naturalHeight || 1060;

          const isQuarterTurn = rotationDeg === 90 || rotationDeg === 270;
          const outW = isQuarterTurn ? natH : natW;
          const outH = isQuarterTurn ? natW : natH;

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
          ctx.drawImage(
            img,
            0,
            0,
            natW,
            natH,
            -drawW / 2,
            -drawH / 2,
            drawW,
            drawH
          );
          ctx.restore();

          resolve(canvas.toDataURL('image/jpeg', 0.92));
        };
        img.onerror = () => resolve(photo.previewUrl);
        img.src = photo.previewUrl;
      });
    },
    [appliedAdjustments, rotationDeg]
  );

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

      const detectedAmt = Math.max(0, Math.round(result.amount || 0));
      const rawMerchant = (result.merchantName || result.note || '').trim();
      const hasMerchant =
        Boolean(rawMerchant) && rawMerchant !== 'Struk Belanja';
      const isNonReceiptPhoto = detectedAmt <= 0 && !hasMerchant;

      setResultAmount(detectedAmt);
      setResultDateISO(result.dateISO || getTodayISO());

      if (isNonReceiptPhoto) {
        setResultCategoryKey('');
        setResultNote('');
      } else {
        setResultCategoryKey(result.categoryKey || 'shopping');
        setResultNote(hasMerchant ? rawMerchant : '');
      }

      setPhotoViewerOpen(false);
      setPhotoViewerZoomed(false);
      setResultSheetDragY(0);
      setResultSheetDragging(false);
      setResultEditSheet(null);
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

  const handleSaveScannedTransaction = () => {
    if (!scanResult || resultAmount <= 0 || !resultCategoryKey) {
      triggerHaptic([24, 34, 24]);
      return;
    }
    triggerHaptic([12, 26, 14]);
    const fallbackMerchant =
      scanResult.merchantName && scanResult.merchantName !== 'Struk Belanja'
        ? scanResult.merchantName
        : '';
    const cleanMerchant = resultNote.trim() || fallbackMerchant;
    if (cleanMerchant && cleanMerchant !== scanResult.merchantName) {
      rememberMerchant(scanResult.merchantKeys, cleanMerchant);
    }
    const finalResult: ScannedReceiptResult = {
      ...scanResult,
      amount: resultAmount,
      categoryKey: resultCategoryKey,
      dateISO: resultDateISO,
      merchantName: cleanMerchant,
      note: cleanMerchant
    };
    const chosenWalletId = selectedWallet?.id;
    setPhotoViewerOpen(false);
    setResultEditSheet(null);
    setScanResult(null);
    stopCameraStream();
    onApplyReceipt?.(finalResult, chosenWalletId);
  };

  const isAmountDetected = Boolean(scanResult && scanResult.amount > 0);
  const canSaveTransaction = resultAmount > 0 && resultCategoryKey !== '';

  const scanTipsList =
    isResultMode && !isAmountDetected
      ? language === 'id'
        ? [
            'Pastikan foto struk terlihat jelas, tajam, dan tidak blur',
            'Gunakan pencahayaan yang cukup agar angka total mudah dikenali',
            'Pastikan seluruh bagian struk masuk utuh di dalam bingkai foto'
          ]
        : [
            'Make sure the receipt photo is clear, sharp, and not blurry',
            'Use sufficient lighting so total numbers are easy to recognize',
            'Ensure the entire receipt fits fully inside the photo frame'
          ]
      : language === 'id'
        ? [
            'Pilih wallet pembayaran terlebih dahulu di bagian bawah layar kamera',
            'Tekan lama pada layar kamera untuk mengunci fokus agar teks struk tajam',
            'Gunakan Potong, Putar, atau Sesuaikan di Pratinjau Foto sebelum Proses Scan'
          ]
        : [
            'Select your payment wallet first at the bottom of the camera screen',
            'Long-press on the camera screen to lock focus for sharper receipt text',
            'Use Crop, Rotate, or Adjust in Photo Preview before running Scan'
          ];

  const activeMetricMeta =
    ADJUST_METRICS.find((m) => m.key === activeAdjustMetric) ||
    ADJUST_METRICS[0];
  const activeDraftVal = draftAdjustments[activeAdjustMetric];

  const renderedAlbumChips: GalleryAlbumChip[] = useMemo(() => {
    const base: GalleryAlbumChip[] = [
      { id: 'all', label: language === 'id' ? 'Semua' : 'All' },
      { id: 'history', label: language === 'id' ? 'Riwayat' : 'History' }
    ];
    return [...base, ...albumChips];
  }, [albumChips, language]);

  const datePresets = useMemo(
    () => [
      { iso: getTodayISO(), label: language === 'id' ? 'Hari Ini' : 'Today' },
      {
        iso: getRelativeDateISO(-1),
        label: language === 'id' ? 'Kemarin' : 'Yesterday'
      },
      {
        iso: getRelativeDateISO(-2),
        label: language === 'id' ? '2 Hari Lalu' : '2 Days Ago'
      },
      {
        iso: getRelativeDateISO(-3),
        label: language === 'id' ? '3 Hari Lalu' : '3 Days Ago'
      },
      {
        iso: getRelativeDateISO(-7),
        label: language === 'id' ? '1 Minggu Lalu' : '1 Week Ago'
      }
    ],
    [language]
  );

  const renderCategoryIcon = (
    cat: ScanCategoryOption,
    sizeClass: string = 'w-[calc(42*var(--u))] h-[calc(42*var(--u))]',
    bgClass: string = 'bg-white',
    fallbackIconClass: string = 'w-[calc(19*var(--u))] h-[calc(19*var(--u))]'
  ) => {
    const showImage =
      !brokenCategoryIcons[cat.key] && isImagePredecoded(cat.imageSrc);
    const IconComp = cat.Icon;

    if (showImage) {
      return (
        <span
          className={`${sizeClass} rounded-[calc(8*var(--u))] ${bgClass} p-0 flex items-center justify-center shrink-0 overflow-hidden`}
        >
          <img
            src={cat.imageSrc}
            alt={cat.label[language]}
            draggable={false}
            decoding="sync"
            onError={() =>
              setBrokenCategoryIcons((prev) => ({
                ...prev,
                [cat.key]: true
              }))
            }
            className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
          />
        </span>
      );
    }

    return (
      <span
        className={`${sizeClass} rounded-[calc(8*var(--u))] ${cat.iconBg} ${cat.iconText} flex items-center justify-center shrink-0`}
      >
        <IconComp className={fallbackIconClass} strokeWidth={2} />
      </span>
    );
  };

  const renderDetailRowsCard = () => (
    <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden divide-y divide-[#F1F5F9]">
      {/* Wallet */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic(8);
          setResultEditSheet('wallet');
        }}
        className="w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:bg-[#FAFAFA]"
      >
        <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
          <Wallet
            className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#730217] shrink-0"
            strokeWidth={2}
          />
          <span className="text-[calc(13*var(--u))] font-medium text-[#0F172A]">
            Wallet
          </span>
        </div>
        <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
          {selectedWallet && (
            <WalletLogoAvatar
              wallet={selectedWallet}
              sizeClass="w-[calc(24*var(--u))] h-[calc(24*var(--u))]"
              bgClass="bg-[#FAFAFA]"
            />
          )}
          <span className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] truncate">
            {selectedWallet ? selectedWallet.name : '-'}
          </span>
          <ChevronRight
            className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0"
            strokeWidth={2}
          />
        </div>
      </button>

      {/* Kategori */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic(8);
          setResultEditSheet('category');
        }}
        className="w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:bg-[#FAFAFA]"
      >
        <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
          <Tag
            className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#730217] shrink-0"
            strokeWidth={2}
          />
          <span className="text-[calc(13*var(--u))] font-medium text-[#0F172A]">
            {language === 'id' ? 'Kategori' : 'Category'}
          </span>
        </div>
        <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
          {selectedCategoryObj &&
            renderCategoryIcon(
              selectedCategoryObj,
              'w-[calc(24*var(--u))] h-[calc(24*var(--u))]',
              'bg-[#FAFAFA]',
              'w-[calc(13*var(--u))] h-[calc(13*var(--u))]'
            )}
          <span
            className={`text-[calc(13*var(--u))] truncate ${
              selectedCategoryObj
                ? 'font-semibold text-[#0F172A]'
                : resultAmount > 0
                  ? 'font-semibold text-[#730217]'
                  : 'font-medium text-[#94A3B8]'
            }`}
          >
            {selectedCategoryObj
              ? selectedCategoryObj.label[language]
              : language === 'id'
                ? 'Pilih kategori'
                : 'Select category'}
          </span>
          <ChevronRight
            className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0"
            strokeWidth={2}
          />
        </div>
      </button>

      {/* Tanggal Transaksi */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic(8);
          setResultEditSheet('date');
        }}
        className="w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:bg-[#FAFAFA]"
      >
        <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
          <Calendar
            className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#730217] shrink-0"
            strokeWidth={2}
          />
          <span className="text-[calc(13*var(--u))] font-medium text-[#0F172A]">
            {language === 'id' ? 'Tanggal Transaksi' : 'Transaction Date'}
          </span>
        </div>
        <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
          <span className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] tabular-nums truncate">
            {formatReceiptDateDisplay(resultDateISO, language)}
          </span>
          <ChevronRight
            className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0"
            strokeWidth={2}
          />
        </div>
      </button>

      {/* Catatan */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic(8);
          setDraftNoteText(resultNote);
          setResultEditSheet('note');
        }}
        className="w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:bg-[#FAFAFA]"
      >
        <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
          <FileText
            className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#730217] shrink-0"
            strokeWidth={2}
          />
          <span className="text-[calc(13*var(--u))] font-medium text-[#0F172A]">
            {language === 'id' ? 'Catatan' : 'Note'}
          </span>
        </div>
        <div className="flex items-center gap-[calc(6*var(--u))] min-w-0 max-w-[56%]">
          <span
            className={`text-[calc(13*var(--u))] truncate ${
              resultNote
                ? 'font-semibold text-[#0F172A]'
                : 'font-medium text-[#94A3B8]'
            }`}
          >
            {resultNote ||
              (language === 'id' ? 'Tambah catatan' : 'Add note')}
          </span>
          <ChevronRight
            className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0"
            strokeWidth={2}
          />
        </div>
      </button>
    </div>
  );
  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={`relative h-dvh w-full flex justify-center select-none overscroll-y-none overflow-hidden ${
        nativeCameraActive &&
        !isPreviewMode &&
        !isResultMode &&
        !photoViewerOpen
          ? 'bg-transparent text-white'
          : 'bg-[#0F172A] text-white'
      }`}
    >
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
        className={`relative w-full max-w-[680px] h-dvh overflow-hidden flex flex-col ${
          isPreviewMode || isResultMode || photoViewerOpen
            ? 'bg-[#FAFAFA] text-[#0F172A]'
            : nativeCameraActive
              ? 'bg-transparent text-white'
              : 'bg-[#161210] text-white'
        }`}
      >
        {/* 1. Header Maroon Solid (#730217) */}
        <header
          style={{ paddingTop: 'calc(11 * var(--u) + var(--sat) + 2px)' }}
          className="relative z-30 shrink-0 bg-[#730217] text-white -mt-[2px] px-[calc(16*var(--u))] pb-[calc(11*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]"
        >
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            <button
              type="button"
              disabled={isScanning}
              onClick={() => {
                if (photoViewerOpen) {
                  closePhotoViewerSmooth();
                  return;
                }
                if (isResultMode) {
                  resetToLiveCamera();
                  return;
                }
                if (cropModeOpen) {
                  triggerHaptic(8);
                  setCropModeOpen(false);
                  return;
                }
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
              {photoViewerOpen
                ? language === 'id'
                  ? 'Lihat Foto'
                  : 'View Photo'
                : isResultMode
                  ? language === 'id'
                    ? 'Hasil Scan Struk'
                    : 'Receipt Scan Result'
                  : cropModeOpen
                    ? language === 'id'
                      ? 'Potong Foto'
                      : 'Crop Photo'
                    : adjustModeOpen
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

          {cropModeOpen && !isResultMode && !photoViewerOpen ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setCropAspect('free');
                setCropRect(DEFAULT_CROP_RECT);
              }}
              className="flex items-center gap-[calc(5*var(--u))] text-white text-[calc(13*var(--u))] font-semibold transition-transform duration-200 active:scale-95 shrink-0"
            >
              <span>Reset</span>
              <RotateCcw
                className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                strokeWidth={2.1}
              />
            </button>
          ) : adjustModeOpen && !isResultMode && !photoViewerOpen ? (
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
          ) : !photoViewerOpen ? (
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
          ) : null}
        </header>

        {/* 2. Layar Terpadu Hasil Scan Struk & Lihat Foto (100% GPU 60fps, Zero Flash) */}
        {isResultMode && scanResult ? (
          <div className="relative flex-1 min-h-0 bg-[#FAFAFA] text-[#0F172A] overflow-hidden">
            {/* Penanda tinggi slot foto atas (invisible, hanya untuk pengukuran responsif) */}
            <div
              ref={resultCollapsedSlotRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[calc(16*var(--u))] top-[calc(12*var(--u))] h-[calc(210*var(--u))]"
            />

            {/* Lapisan 1: Stage Foto Penuh (Selalu Mounted, Murni Transform + Clip-Path GPU) */}
            <div
              style={{ paddingBottom: 'calc(20 * var(--u) + var(--sab))' }}
              className="absolute inset-0 flex flex-col px-[calc(16*var(--u))] pt-[calc(12*var(--u))] gap-[calc(12*var(--u))]"
            >
              <div
                ref={resultPhotoStageRef}
                style={{
                  clipPath: photoStageClipPath,
                  transition: resultSheetDragging
                    ? 'none'
                    : 'clip-path 360ms cubic-bezier(0.22, 1, 0.36, 1)'
                }}
                className="relative flex-1 min-h-0 w-full rounded-[calc(12*var(--u))] bg-[#FAFAFA] overflow-hidden flex items-center justify-center will-change-[clip-path]"
              >
                <div
                  onClick={() => {
                    if (photoViewerOpen) {
                      triggerHaptic(8);
                      setPhotoViewerZoomed((prev) => !prev);
                    } else {
                      openPhotoViewerSmooth();
                    }
                  }}
                  style={{
                    transform: photoStageTransform,
                    transition: resultSheetDragging
                      ? 'none'
                      : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)'
                  }}
                  className="w-full h-full flex items-center justify-center cursor-pointer will-change-transform origin-center"
                >
                  <img
                    src={scanResult.previewDataUrl}
                    alt={scanResult.merchantName || 'Struk'}
                    draggable={false}
                    decoding="sync"
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setResultImgDims({
                          w: img.naturalWidth,
                          h: img.naturalHeight
                        });
                      }
                    }}
                    className="max-w-full max-h-full w-auto h-auto object-contain rounded-[calc(12*var(--u))] pointer-events-none select-none"
                  />
                </div>

                {/* Tombol Perbesar / Perkecil (Hanya Muncul Setelah Sheet Tertutup Penuh) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHaptic(8);
                    setPhotoViewerZoomed((prev) => !prev);
                  }}
                  style={{
                    opacity: showPhotoViewerControls ? 1 : 0,
                    transform: showPhotoViewerControls
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(0, 10px, 0)',
                    transition: showPhotoViewerControls
                      ? 'opacity 240ms cubic-bezier(0.22, 1, 0.36, 1) 140ms, transform 280ms cubic-bezier(0.22, 1, 0.36, 1) 140ms'
                      : 'opacity 140ms ease-out, transform 180ms ease-out'
                  }}
                  className={`absolute bottom-[calc(12*var(--u))] right-[calc(12*var(--u))] z-10 h-[calc(32*var(--u))] px-[calc(12*var(--u))] rounded-full bg-black/68 backdrop-blur-sm text-white text-[calc(11.5*var(--u))] font-semibold flex items-center gap-[calc(6*var(--u))] active:scale-95 ${
                    showPhotoViewerControls ? '' : 'pointer-events-none'
                  }`}
                >
                  {photoViewerZoomed ? (
                    <ZoomOut
                      className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                      strokeWidth={2.2}
                    />
                  ) : (
                    <ZoomIn
                      className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                      strokeWidth={2.2}
                    />
                  )}
                  <span>
                    {photoViewerZoomed
                      ? language === 'id'
                        ? 'Perkecil'
                        : 'Zoom Out'
                      : language === 'id'
                        ? 'Perbesar'
                        : 'Zoom In'}
                  </span>
                </button>
              </div>

              {/* Kontrol Bawah Mode Lihat Foto (Hanya Muncul Setelah Sheet Tertutup Penuh) */}
              <div
                style={{
                  opacity: showPhotoViewerControls ? 1 : 0,
                  transform: showPhotoViewerControls
                    ? 'translate3d(0, 0, 0)'
                    : 'translate3d(0, 18px, 0)',
                  transition: showPhotoViewerControls
                    ? 'opacity 260ms cubic-bezier(0.22, 1, 0.36, 1) 140ms, transform 320ms cubic-bezier(0.22, 1, 0.36, 1) 140ms'
                    : 'opacity 140ms ease-out, transform 180ms ease-out'
                }}
                className={`shrink-0 space-y-[calc(10*var(--u))] will-change-[transform,opacity] ${
                  showPhotoViewerControls ? '' : 'pointer-events-none'
                }`}
              >
                <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center gap-[calc(11*var(--u))]">
                  <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-[#FCECEF] text-[#730217] flex items-center justify-center shrink-0">
                    <ImageIcon
                      className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                      strokeWidth={2}
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] leading-snug">
                      {language === 'id'
                        ? 'Foto struk berhasil diambil'
                        : 'Receipt photo captured'}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] text-[#64748B] leading-snug">
                      {language === 'id'
                        ? 'Klik gambar untuk memperbesar.'
                        : 'Tap image to zoom in.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={closePhotoViewerSmooth}
                  className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold transition-[transform,background-color] duration-200 active:scale-[0.98]"
                >
                  {language === 'id' ? 'Tutup' : 'Close'}
                </button>
              </div>
            </div>

            {/* Tombol Lihat Foto di Pojok Bawah Slot Foto */}
            <button
              type="button"
              onClick={openPhotoViewerSmooth}
              style={{
                opacity: Math.max(0, 1 - photoExpandProgress * 2.4),
                transform: `translate3d(0, ${(photoExpandProgress * 10).toFixed(1)}px, 0)`,
                transition: resultSheetDragging
                  ? 'none'
                  : 'opacity 220ms ease-out, transform 240ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
              className={`absolute top-[calc(182*var(--u))] right-[calc(26*var(--u))] z-20 h-[calc(30*var(--u))] px-[calc(11*var(--u))] rounded-full bg-black/68 backdrop-blur-sm text-white text-[calc(11.5*var(--u))] font-semibold flex items-center gap-[calc(5*var(--u))] active:scale-95 ${
                photoViewerOpen ? 'pointer-events-none' : ''
              }`}
            >
              <ImageIcon
                className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]"
                strokeWidth={2.1}
              />
              <span>{language === 'id' ? 'Lihat Foto' : 'View Photo'}</span>
            </button>

            {/* Lapisan 2: Sheet Hasil Scan Struk (Mengambang di Atas Stage Foto, Murni GPU Translate3d) */}
            <div
              ref={resultSheetContainerRef}
              style={{
                transform: `translate3d(0, ${sheetTranslateY.toFixed(1)}px, 0)`,
                opacity: photoViewerOpen && !resultSheetDragging ? 0 : 1,
                transition: resultSheetDragging
                  ? 'none'
                  : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease-out'
              }}
              className={`absolute inset-x-0 top-[calc(234*var(--u))] bottom-0 z-20 flex flex-col will-change-[transform,opacity] ${
                isAmountDetected
                  ? 'bg-white rounded-t-[calc(18*var(--u))] shadow-[0_-2px_12px_rgba(15,23,42,0.06)]'
                  : 'bg-[#FAFAFA] rounded-t-[calc(18*var(--u))] shadow-[0_-2px_12px_rgba(15,23,42,0.04)]'
              } ${photoViewerOpen && !resultSheetDragging ? 'pointer-events-none' : ''}`}
            >
              {/* Handle Drag ke Bawah */}
              <div
                onPointerDown={handleResultHandlePointerDown}
                onPointerMove={handleResultHandlePointerMove}
                onPointerUp={finishResultHandleDrag}
                onPointerCancel={finishResultHandleDrag}
                className="shrink-0 px-[calc(16*var(--u))] pt-[calc(10*var(--u))] pb-[calc(8*var(--u))] flex flex-col gap-[calc(10*var(--u))] touch-none cursor-grab active:cursor-grabbing"
              >
                <div className="w-[calc(38*var(--u))] h-[calc(4*var(--u))] rounded-full bg-[#CBD5E1] mx-auto" />
                {isAmountDetected && (
                  <h2 className="text-[calc(17*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] leading-tight truncate">
                    {language === 'id'
                      ? 'Hasil Scan Struk'
                      : 'Receipt Scan Result'}
                  </h2>
                )}
              </div>

              {isAmountDetected ? (
                /* 2A. Konten Varian Nominal Terbaca */
                <>
                  <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[calc(16*var(--u))] pt-[calc(2*var(--u))] pb-[calc(12*var(--u))]">
                    <div className="space-y-[calc(14*var(--u))]">
                      {/* Kartu Total Transaksi Compact */}
                      <div className="rounded-[calc(12*var(--u))] bg-[#FDF2F5] px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center gap-[calc(12*var(--u))]">
                        <ReceiptText
                          className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] text-[#730217] shrink-0"
                          strokeWidth={1.6}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                            {language === 'id'
                              ? 'Total Transaksi'
                              : 'Total Transaction'}
                          </p>
                          <p className="text-[calc(22*var(--u))] font-bold tracking-[-0.025em] text-[#730217] leading-tight tabular-nums mt-[calc(3*var(--u))] truncate">
                            {formatIDR(resultAmount)}
                          </p>
                        </div>
                      </div>

                      {renderDetailRowsCard()}

                      <div className="rounded-[calc(10*var(--u))] bg-[#FEF5E7] px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-start gap-[calc(10*var(--u))]">
                        <Info
                          className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#B45309] shrink-0 mt-[calc(1*var(--u))]"
                          strokeWidth={2.1}
                        />
                        <p className="text-[calc(12*var(--u))] text-[#475569] leading-[1.45]">
                          {language === 'id'
                            ? 'Periksa kembali total transaksi dan detail lainnya. Pastikan sudah sesuai sebelum disimpan.'
                            : 'Double-check the total amount and other details before saving.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div
                    style={{ paddingBottom: 'calc(20 * var(--u) + var(--sab))' }}
                    className="shrink-0 bg-white px-[calc(16*var(--u))] pt-[calc(10*var(--u))] grid grid-cols-2 gap-[calc(10*var(--u))]"
                  >
                    <button
                      type="button"
                      onClick={resetToLiveCamera}
                      className="h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-[transform,background-color] duration-200 active:scale-[0.97]"
                    >
                      <RotateCw
                        className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                        strokeWidth={2.2}
                      />
                      <span>
                        {language === 'id' ? 'Scan Ulang' : 'Scan Again'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!canSaveTransaction}
                      onClick={handleSaveScannedTransaction}
                      className={`h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-[transform,background-color] duration-200 ${
                        canSaveTransaction
                          ? 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.97]'
                          : 'bg-[#CBD5E1] text-white cursor-not-allowed'
                      }`}
                    >
                      <CheckCircle2
                        className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]"
                        strokeWidth={2.2}
                      />
                      <span>
                        {language === 'id'
                          ? 'Simpan Transaksi'
                          : 'Save Transaction'}
                      </span>
                    </button>
                  </div>
                </>
              ) : (
                /* 2B. Konten Varian Nominal Belum Terbaca (Tips Dipindah ke Tombol ? Header agar Bebas Overflow & Clipping) */
                <>
                  <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[calc(16*var(--u))] pt-[calc(2*var(--u))] pb-[calc(12*var(--u))]">
                    <div className="space-y-[calc(12*var(--u))]">
                      {/* Kartu Penjelasan Nominal Belum Terbaca */}
                      <div className="rounded-[calc(12*var(--u))] bg-[#FEF5E7] px-[calc(14*var(--u))] py-[calc(13*var(--u))] flex items-center gap-[calc(12*var(--u))]">
                        <div className="w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-full bg-[#FDE6C4]/85 text-[#D97706] flex items-center justify-center shrink-0">
                          <AlertTriangle
                            className="w-[calc(21*var(--u))] h-[calc(21*var(--u))]"
                            strokeWidth={2.1}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[calc(13*var(--u))] font-semibold text-[#9A3412] leading-snug">
                            {language === 'id'
                              ? 'Nominal Belum Terbaca'
                              : 'Amount Not Detected'}
                          </p>
                          <p className="text-[calc(12*var(--u))] text-[#475569] leading-[1.45] mt-[calc(3*var(--u))]">
                            {language === 'id'
                              ? 'Nominal transaksi tidak dapat dikenali dari foto struk ini. Silakan isi nominal secara manual.'
                              : 'The transaction amount could not be recognized from this receipt photo. Please enter it manually.'}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-[calc(12*var(--u))] bg-[#FDF2F5] px-[calc(14*var(--u))] py-[calc(12*var(--u))] space-y-[calc(8*var(--u))]">
                        <label
                          htmlFor="mk-scan-manual-amount"
                          className="block text-[calc(12.5*var(--u))] font-semibold text-[#0F172A]"
                        >
                          {language === 'id'
                            ? 'Total Transaksi'
                            : 'Total Transaction'}
                        </label>

                        <div className="h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E2E8F0] focus-within:border-[#730217] flex items-center overflow-hidden transition-colors duration-200">
                          <span className="h-full px-[calc(14*var(--u))] bg-[#FCECEF] text-[#730217] text-[calc(15*var(--u))] font-bold flex items-center justify-center shrink-0">
                            Rp
                          </span>
                          <input
                            id="mk-scan-manual-amount"
                            type="text"
                            inputMode="numeric"
                            value={formatNumberID(resultAmount)}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '');
                              const num = digits ? Number(digits) : 0;
                              if (num <= 999_999_999_999) {
                                setResultAmount(num);
                              }
                            }}
                            placeholder={
                              language === 'id'
                                ? 'Masukkan nominal transaksi'
                                : 'Enter transaction amount'
                            }
                            className="w-full h-full px-[calc(12*var(--u))] bg-transparent text-[calc(15*var(--u))] font-bold text-[#0F172A] placeholder:text-[#94A3B8] placeholder:font-normal tabular-nums outline-none focus:outline-none select-text"
                          />
                          {resultAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic(8);
                                setResultAmount(0);
                              }}
                              aria-label={
                                language === 'id'
                                  ? 'Hapus nominal'
                                  : 'Clear amount'
                              }
                              className="mr-[calc(8*var(--u))] w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-[#FAFAFA] text-[#64748B] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                            >
                              <X
                                className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]"
                                strokeWidth={2.4}
                              />
                            </button>
                          )}
                        </div>
                      </div>

                      {renderDetailRowsCard()}
                    </div>
                  </div>

                  <div
                    style={{ paddingBottom: 'calc(20 * var(--u) + var(--sab))' }}
                    className="shrink-0 bg-[#FAFAFA] px-[calc(16*var(--u))] pt-[calc(10*var(--u))] grid grid-cols-2 gap-[calc(10*var(--u))]"
                  >
                    <button
                      type="button"
                      onClick={resetToLiveCamera}
                      className="h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-[transform,background-color] duration-200 active:scale-[0.97]"
                    >
                      <RotateCw
                        className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                        strokeWidth={2.2}
                      />
                      <span>
                        {language === 'id' ? 'Scan Ulang' : 'Scan Again'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!canSaveTransaction}
                      onClick={handleSaveScannedTransaction}
                      className={`h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-[transform,background-color] duration-200 ${
                        canSaveTransaction
                          ? 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.97]'
                          : 'bg-[#CBD5E1] text-white cursor-not-allowed'
                      }`}
                    >
                      <CheckCircle2
                        className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]"
                        strokeWidth={2.2}
                      />
                      <span>
                        {language === 'id'
                          ? 'Simpan Transaksi'
                          : 'Save Transaction'}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : cropModeOpen && pendingPhoto ? (
          /* 3. Mode Potong Foto Interaktif */
          <div
            style={{ paddingBottom: 'calc(20 * var(--u) + var(--sab))' }}
            className="flex-1 min-h-0 flex flex-col justify-between bg-[#FAFAFA] text-[#0F172A] px-[calc(16*var(--u))] pt-[calc(12*var(--u))] gap-[calc(12*var(--u))]"
          >
            <div
              ref={cropStageRef}
              className="relative flex-1 min-h-0 w-full rounded-[calc(14*var(--u))] bg-[#161210] overflow-hidden flex items-center justify-center"
            >
              <div
                ref={cropFrameRef}
                onPointerMove={handleCropPointerMove}
                onPointerUp={handleCropPointerUp}
                onPointerCancel={handleCropPointerUp}
                style={{
                  width: `${cropFrameDims.w}px`,
                  height: `${cropFrameDims.h}px`
                }}
                className="relative overflow-hidden touch-none select-none"
              >
                <img
                  src={pendingPhoto.previewUrl}
                  alt={language === 'id' ? 'Potong Foto' : 'Crop Photo'}
                  draggable={false}
                  style={{
                    filter: buildPhotoCssFilter(appliedAdjustments),
                    transform:
                      rotationDeg % 180 !== 0
                        ? `rotate(${rotationDeg}deg) scale(${
                            cropFrameDims.h / Math.max(1, cropFrameDims.w)
                          })`
                        : `rotate(${rotationDeg}deg)`
                  }}
                  className="w-full h-full object-contain pointer-events-none select-none"
                />

                <div
                  onPointerDown={(e) => handleCropPointerDown(e, 'move')}
                  style={{
                    left: `${cropRect.x * 100}%`,
                    top: `${cropRect.y * 100}%`,
                    width: `${cropRect.width * 100}%`,
                    height: `${cropRect.height * 100}%`,
                    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.56)'
                  }}
                  className="absolute border-2 border-white cursor-move"
                >
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/35 pointer-events-none" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/35 pointer-events-none" />
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/35 pointer-events-none" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/35 pointer-events-none" />

                  <div
                    onPointerDown={(e) => handleCropPointerDown(e, 'nw')}
                    className="absolute -top-[12px] -left-[12px] w-[28px] h-[28px] flex items-center justify-center cursor-nwse-resize"
                  >
                    <span className="w-[14px] h-[14px] border-t-[3px] border-l-[3px] border-white" />
                  </div>
                  <div
                    onPointerDown={(e) => handleCropPointerDown(e, 'ne')}
                    className="absolute -top-[12px] -right-[12px] w-[28px] h-[28px] flex items-center justify-center cursor-nesw-resize"
                  >
                    <span className="w-[14px] h-[14px] border-t-[3px] border-r-[3px] border-white" />
                  </div>
                  <div
                    onPointerDown={(e) => handleCropPointerDown(e, 'sw')}
                    className="absolute -bottom-[12px] -left-[12px] w-[28px] h-[28px] flex items-center justify-center cursor-nesw-resize"
                  >
                    <span className="w-[14px] h-[14px] border-b-[3px] border-l-[3px] border-white" />
                  </div>
                  <div
                    onPointerDown={(e) => handleCropPointerDown(e, 'se')}
                    className="absolute -bottom-[12px] -right-[12px] w-[28px] h-[28px] flex items-center justify-center cursor-nwse-resize"
                  >
                    <span className="w-[14px] h-[14px] border-b-[3px] border-r-[3px] border-white" />
                  </div>

                  <div
                    onPointerDown={(e) => handleCropPointerDown(e, 'n')}
                    className="absolute -top-[10px] inset-x-[24px] h-[20px] flex items-center justify-center cursor-ns-resize"
                  >
                    <span className="w-[22px] h-[3px] rounded-full bg-white" />
                  </div>
                  <div
                    onPointerDown={(e) => handleCropPointerDown(e, 's')}
                    className="absolute -bottom-[10px] inset-x-[24px] h-[20px] flex items-center justify-center cursor-ns-resize"
                  >
                    <span className="w-[22px] h-[3px] rounded-full bg-white" />
                  </div>
                  <div
                    onPointerDown={(e) => handleCropPointerDown(e, 'w')}
                    className="absolute inset-y-[24px] -left-[10px] w-[20px] flex items-center justify-center cursor-ew-resize"
                  >
                    <span className="h-[22px] w-[3px] rounded-full bg-white" />
                  </div>
                  <div
                    onPointerDown={(e) => handleCropPointerDown(e, 'e')}
                    className="absolute inset-y-[24px] -right-[10px] w-[20px] flex items-center justify-center cursor-ew-resize"
                  >
                    <span className="h-[22px] w-[3px] rounded-full bg-white" />
                  </div>
                </div>
              </div>
            </div>

            <div className="shrink-0 grid grid-cols-4 gap-[calc(8*var(--u))]">
              {CROP_ASPECT_CHIPS.map((chip) => {
                const active = cropAspect === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      applyAspectPresetToCropRect(chip.key);
                    }}
                    className={`h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] text-[calc(12*var(--u))] font-semibold transition-[transform,background-color,color] duration-200 active:scale-95 ${
                      active
                        ? 'bg-[#730217] text-white'
                        : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    {language === 'id' ? chip.labelId : chip.labelEn}
                  </button>
                );
              })}
            </div>

            <div className="shrink-0 grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setCropModeOpen(false);
                }}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-200 active:scale-[0.97]"
              >
                {language === 'id' ? 'Batal' : 'Cancel'}
              </button>

              <button
                type="button"
                onClick={() => void handleApplyCrop()}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-200 active:scale-[0.97]"
              >
                {language === 'id' ? 'Terapkan' : 'Apply'}
              </button>
            </div>
          </div>
        ) : adjustModeOpen && pendingPhoto ? (
          /* 4. Mode Sesuaikan Foto */
          <div
            style={{ paddingBottom: 'calc(20 * var(--u) + var(--sab))' }}
            className="flex-1 min-h-0 flex flex-col justify-between bg-[#FAFAFA] text-[#0F172A] px-[calc(16*var(--u))] pt-[calc(14*var(--u))] gap-[calc(12*var(--u))]"
          >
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
              className="relative flex-1 min-h-0 w-full rounded-[calc(14*var(--u))] overflow-hidden bg-[#161210] shadow-[0_1px_4px_rgba(15,23,42,0.06)] touch-none"
            >
              <img
                src={pendingPhoto.previewUrl}
                alt={language === 'id' ? 'Sesudah' : 'After'}
                draggable={false}
                style={{
                  filter: buildPhotoCssFilter(draftAdjustments),
                  transform: `rotate(${rotationDeg}deg)`
                }}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              />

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
                  className="w-full h-full object-contain"
                />
              </div>

              <span className="absolute top-[calc(12*var(--u))] left-[calc(12*var(--u))] z-10 px-[calc(11*var(--u))] py-[calc(4*var(--u))] rounded-full bg-black/55 text-white text-[calc(11*var(--u))] font-semibold pointer-events-none">
                {language === 'id' ? 'Sebelum' : 'Before'}
              </span>
              <span className="absolute top-[calc(12*var(--u))] right-[calc(12*var(--u))] z-10 px-[calc(11*var(--u))] py-[calc(4*var(--u))] rounded-full bg-white text-[#0F172A] text-[calc(11*var(--u))] font-semibold shadow-[0_1px_4px_rgba(15,23,42,0.08)] pointer-events-none">
                {language === 'id' ? 'Sesudah' : 'After'}
              </span>

              <div
                style={{ left: `${splitPercent}%` }}
                className="absolute inset-y-0 z-20 -translate-x-1/2 flex items-center justify-center pointer-events-none"
              >
                <div className="w-[2px] h-full bg-white/90" />
                <div className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-white text-[#475569] shadow-[0_2px_8px_rgba(15,23,42,0.16)] flex items-center justify-center text-[calc(10.5*var(--u))] font-bold tracking-tighter">
                  {'< >'}
                </div>
              </div>
            </div>

            <div className="shrink-0 grid grid-cols-4 gap-[calc(8*var(--u))]">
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

            <div className="shrink-0 bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] space-y-[calc(8*var(--u))]">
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

            <div className="shrink-0 grid grid-cols-2 gap-[calc(10*var(--u))]">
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
          /* 5. Mode Pratinjau Foto */
          <div
            style={{ paddingBottom: 'calc(18 * var(--u) + var(--sab))' }}
            className="relative flex-1 min-h-0 flex flex-col justify-between bg-[#FAFAFA] text-[#0F172A] px-[calc(16*var(--u))] pt-[calc(12*var(--u))] gap-[calc(10*var(--u))] overflow-hidden"
          >
            <div className="relative flex-1 min-h-0 w-full rounded-[calc(14*var(--u))] overflow-hidden bg-[#FAFAFA] flex items-center justify-center">
              <img
                src={pendingPhoto.previewUrl}
                alt={language === 'id' ? 'Pratinjau Foto' : 'Photo Preview'}
                draggable={false}
                decoding="sync"
                style={{
                  filter: buildPhotoCssFilter(appliedAdjustments),
                  transform: `rotate(${rotationDeg}deg)`
                }}
                className={`w-full h-full object-contain pointer-events-none transition-[filter,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isScanning ? 'blur-[3px]' : 'blur-0'
                }`}
              />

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
              <div className="shrink-0 px-[calc(12*var(--u))] py-[calc(8*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 text-[#BF0B2C] text-[calc(12*var(--u))] font-medium flex items-center justify-between gap-[calc(8*var(--u))]">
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

            <div className="shrink-0 grid grid-cols-4 gap-[calc(8*var(--u))]">
              <button
                type="button"
                disabled={isScanning}
                onClick={handleOpenCropMode}
                className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] active:bg-[#E2E8F0] py-[calc(9*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] text-[#730217] disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-95"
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
                className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] active:bg-[#E2E8F0] py-[calc(9*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] text-[#730217] disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-95"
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
                className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] active:bg-[#E2E8F0] py-[calc(9*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] text-[#730217] disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-95"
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
                className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] active:bg-[#E2E8F0] py-[calc(9*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] text-[#730217] disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-95"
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

            <button
              type="button"
              disabled={isScanning}
              onClick={() => void handleStartProcessScan()}
              className="shrink-0 w-full h-[calc(48*var(--u))] rounded-[calc(24*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] disabled:opacity-45 disabled:pointer-events-none transition-[transform,background-color,opacity] duration-200 active:scale-[0.98]"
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
          /* 6. Mode Kamera Live — Tinggi Kamera Konstan (Dropup Wallet Mengambang agar Rasio Foto Selalu Sama) */
          <div
            ref={viewfinderRef}
            onPointerDown={handleViewfinderPointerDown}
            onPointerMove={handleViewfinderPointerMove}
            onPointerUp={clearLongPressTimer}
            onPointerCancel={clearLongPressTimer}
            onClick={(e) => void handleViewfinderTap(e)}
            className={`relative flex-1 min-h-0 w-full overflow-hidden flex flex-col justify-between ${
              nativeCameraActive ? 'bg-transparent' : 'bg-[#161210]'
            }`}
          >
            {/* Area Batas Kamera (Konstan, Tidak Ikut Menyusut Saat Dropup Wallet Dibuka) */}
            <div
              ref={cameraBoundsRef}
              className="relative flex-1 min-h-0 w-full overflow-hidden flex flex-col justify-between bg-transparent"
            >
              {!nativeCameraActive && (
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  style={{
                    transform:
                      digitalZoomScale > 1
                        ? `scale(${digitalZoomScale})`
                        : 'scale(1)'
                  }}
                  className={`absolute inset-0 w-full h-full object-cover transition-[opacity,transform] duration-[200ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,opacity] ${
                    cameraReady ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              )}

              {focusReticle && (
                <div
                  key={focusReticle.id}
                  aria-hidden="true"
                  style={{
                    left: `${focusReticle.x}px`,
                    top: `${focusReticle.y}px`
                  }}
                  className={`${
                    focusReticle.locked
                      ? '-translate-x-1/2 -translate-y-1/2 opacity-95'
                      : 'mykas-focus-ring'
                  } pointer-events-none absolute z-[15] w-[calc(62*var(--u))] h-[calc(62*var(--u))] rounded-full border-[calc(2*var(--u))] border-[#F28C0F] shadow-[0_0_14px_rgba(242,140,15,0.55)] will-change-[transform,opacity] flex items-center justify-center`}
                >
                  <span className="w-[calc(6*var(--u))] h-[calc(6*var(--u))] rounded-full bg-[#F28C0F]" />
                  {focusReticle.locked && (
                    <span className="absolute -bottom-[calc(20*var(--u))] px-[calc(7*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#F28C0F] text-[#0F172A] text-[calc(9*var(--u))] font-bold tracking-tight whitespace-nowrap">
                      {language === 'id' ? 'AF Terkunci' : 'AF Locked'}
                    </span>
                  )}
                </div>
              )}

              {cameraError && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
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
                      ? 'Izinkan akses kamera pada perangkat atau pilih foto struk dari Galeri di bawah.'
                      : 'Allow camera access on your device or choose a receipt photo from Gallery below.'}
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

              {/* Toast & Kontrol Zoom di Atas Garis Panel Tombol */}
              <div
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className="relative z-20 mt-auto w-full px-[calc(16*var(--u))] pb-[calc(30*var(--u))] flex flex-col items-center gap-[calc(8*var(--u))]"
              >
                {(toastHint || scanError) && !isScanning && (
                  <div
                    className={`px-[calc(14*var(--u))] py-[calc(8*var(--u))] rounded-[calc(10*var(--u))] text-[calc(11.5*var(--u))] font-medium flex items-center gap-[calc(7*var(--u))] ${
                      scanError
                        ? 'bg-[#BF0B2C]/92 text-white'
                        : 'bg-[#231915]/90 text-white'
                    }`}
                  >
                    <AlertCircle className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] shrink-0" />
                    <span>{scanError || toastHint}</span>
                  </div>
                )}

                {cameraReady && !cameraError && (
                  <div
                    aria-hidden={walletPickerOpen}
                    style={{
                      transform: walletPickerOpen
                        ? 'translate3d(0, 8px, 0) scale(0.95)'
                        : 'translate3d(0, 0, 0) scale(1)',
                      opacity: walletPickerOpen ? 0 : 1
                    }}
                    className={`flex items-center justify-center transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,opacity] ${
                      walletPickerOpen ? 'pointer-events-none' : ''
                    }`}
                  >
                    <div
                      role="group"
                      aria-label={
                        language === 'id' ? 'Zoom Kamera' : 'Camera Zoom'
                      }
                      className="inline-flex items-center gap-[calc(4*var(--u))] p-[calc(4*var(--u))] rounded-full bg-[#231915]/90 shadow-[0_4px_16px_rgba(0,0,0,0.26)]"
                    >
                      {zoomPresets.map((preset) => {
                        const isActive = activeZoomPreset === preset.value;
                        return (
                          <button
                            key={preset.value}
                            type="button"
                            disabled={isScanning}
                            aria-pressed={isActive}
                            onClick={() =>
                              void handleSelectZoomPreset(preset.value)
                            }
                            className={`min-w-[calc(38*var(--u))] h-[calc(28*var(--u))] px-[calc(9*var(--u))] rounded-full text-[calc(11.5*var(--u))] font-semibold tabular-nums flex items-center justify-center transition-[transform,background-color,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 disabled:opacity-60 ${
                              isActive
                                ? 'bg-[#730217] text-white'
                                : 'bg-transparent text-white/80 active:bg-white/15'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Edge-to-Edge Dock Solid (Dropup Wallet Mengambang di Atas Dock agar Tinggi Kamera Tetap Konstan) */}
            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              style={{ paddingBottom: 'calc(20 * var(--u) + var(--sab))' }}
              className="relative z-20 shrink-0 -mt-[calc(20*var(--u))] w-full rounded-t-[calc(20*var(--u))] bg-[#231915] shadow-[0_-4px_24px_rgba(0,0,0,0.28)]"
            >
              {sortedWallets.length > 0 && (
                <>
                  {/* Dropup Wallet Mengambang */}
                  <div
                    aria-hidden={!walletPickerOpen}
                    className={`absolute inset-x-0 bottom-full -mb-[calc(20*var(--u))] z-10 grid transition-[grid-template-rows] ${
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
                        className="w-full rounded-t-[calc(20*var(--u))] bg-[#1B1310] px-[calc(18*var(--u))] pt-[calc(14*var(--u))] pb-[calc(26*var(--u))] shadow-[0_-6px_24px_rgba(0,0,0,0.34)] will-change-[transform,opacity]"
                      >
                        <p className="text-[calc(11.5*var(--u))] font-semibold text-white/70 tracking-[-0.01em] px-[calc(6*var(--u))] pb-[calc(6*var(--u))]">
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

                  {selectedWallet && (
                    <div className="relative z-20 rounded-t-[calc(20*var(--u))] bg-[#231915] px-[calc(18*var(--u))] pt-[calc(12*var(--u))]">
                      <div className="border-b border-white/14 pb-[calc(11*var(--u))] mb-[calc(14*var(--u))]">
                        <button
                          type="button"
                          aria-expanded={walletPickerOpen}
                          onClick={() => {
                            triggerHaptic(8);
                            setWalletPickerOpen((prev) => !prev);
                          }}
                          className="group w-full py-[calc(4*var(--u))] px-[calc(6*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
                        >
                          <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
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

              <div
                className={`relative z-20 mx-auto w-full max-w-[calc(336*var(--u))] flex items-center justify-center gap-[calc(20*var(--u))] px-[calc(16*var(--u))] ${
                  sortedWallets.length === 0 ? 'pt-[calc(16*var(--u))]' : ''
                }`}
              >
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={handleOpenGallerySheet}
                  aria-label={language === 'id' ? 'Galeri' : 'Gallery'}
                  className="group w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-full bg-white/[0.12] active:bg-white/[0.22] flex items-center justify-center text-white shrink-0 disabled:opacity-45 disabled:pointer-events-none transition-[transform,background-color,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.90]"
                >
                  <ImageIcon
                    className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-active:scale-90"
                    strokeWidth={2}
                  />
                </button>

                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void handleCaptureShutter()}
                  className="group h-[calc(46*var(--u))] px-[calc(24*var(--u))] rounded-full bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold flex items-center justify-center gap-[calc(9*var(--u))] shrink-0 disabled:opacity-60 disabled:pointer-events-none transition-[transform,background-color,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94]"
                >
                  <Camera
                    className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-active:scale-90"
                    strokeWidth={2}
                  />
                  <span>
                    {language === 'id' ? 'Ambil Foto' : 'Take Photo'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void handleToggleFlash()}
                  aria-label="Flash"
                  aria-pressed={flashOn}
                  className={`group w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-full flex items-center justify-center shrink-0 disabled:opacity-45 disabled:pointer-events-none transition-[transform,background-color,color,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.90] ${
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
        )}
      </div>

      {/* Fallback Input File untuk Browser / PWA */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
        multiple
        onChange={(e) => void handleFileSelected(e)}
        className="hidden"
      />

      {/* BottomSheet Pilih Foto Galeri */}
      <BottomSheet
        open={gallerySheetOpen}
        onClose={() => setGallerySheetOpen(false)}
        title={language === 'id' ? 'Pilih Foto' : 'Select Photo'}
      >
        <div className="h-[calc(420*var(--u))] flex flex-col gap-[calc(12*var(--u))]">
          <div className="flex items-center gap-[calc(7*var(--u))] overflow-x-auto pb-[calc(2*var(--u))] shrink-0">
            {!supportsNativeMediaGrid && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  triggerSystemPhotoPicker();
                }}
                className="h-[calc(32*var(--u))] px-[calc(12*var(--u))] rounded-full bg-[#730217]/[0.10] text-[#730217] active:bg-[#730217]/[0.16] text-[calc(12*var(--u))] font-semibold shrink-0 flex items-center gap-[calc(5*var(--u))] transition-[transform,background-color] duration-200 active:scale-95"
              >
                <ImagePlus
                  className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                  strokeWidth={2.2}
                />
                <span>
                  {language === 'id' ? 'Galeri HP' : 'Device Gallery'}
                </span>
              </button>
            )}

            {renderedAlbumChips.map((chip) => {
              const active = activeAlbumId === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => handleSelectAlbumChip(chip.id)}
                  className={`h-[calc(32*var(--u))] px-[calc(14*var(--u))] rounded-full text-[calc(12*var(--u))] font-semibold shrink-0 transition-colors ${
                    active
                      ? 'bg-[#730217] text-white'
                      : 'bg-[#FAFAFA] text-[#475569] active:bg-[#F1F5F9]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto">
            {galleryLoading && activeAlbumId !== 'history' ? (
              <div className="grid grid-cols-3 gap-[calc(8*var(--u))]">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="aspect-[3/4] rounded-[calc(8*var(--u))] bg-[#F1F5F9] animate-pulse"
                  />
                ))}
              </div>
            ) : galleryPermissionDenied && activeAlbumId !== 'history' ? (
              <div className="py-[calc(22*var(--u))] px-[calc(14*var(--u))] rounded-[calc(10*var(--u))] bg-[#FAFAFA] text-center space-y-[calc(8*var(--u))]">
                <p className="text-[calc(12.5*var(--u))] font-semibold text-[#0F172A]">
                  {language === 'id'
                    ? 'Izin Galeri Diperlukan'
                    : 'Gallery Permission Required'}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#64748B] leading-relaxed">
                  {language === 'id'
                    ? 'Izinkan akses Foto/Media agar seluruh foto galeri HP langsung tampil di sini.'
                    : 'Allow Photos/Media access so your device gallery photos appear directly here.'}
                </p>
                <div className="flex items-center justify-center gap-[calc(8*var(--u))] pt-[calc(2*var(--u))]">
                  <button
                    type="button"
                    onClick={() => void loadNativeGalleryPhotos(activeAlbumId)}
                    className="h-[calc(36*var(--u))] px-[calc(14*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(12*var(--u))] font-semibold transition-transform duration-200 active:scale-95"
                  >
                    {language === 'id' ? 'Izinkan Galeri' : 'Allow Gallery'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      triggerSystemPhotoPicker();
                    }}
                    className="h-[calc(36*var(--u))] px-[calc(14*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(12*var(--u))] font-semibold transition-transform duration-200 active:scale-95"
                  >
                    {language === 'id' ? 'Pilih Manual' : 'Pick Manually'}
                  </button>
                </div>
              </div>
            ) : displayedGalleryItems.length > 0 ? (
              <div className="grid grid-cols-3 gap-[calc(8*var(--u))]">
                {displayedGalleryItems.map((item) => {
                  const isPicked = item.id === selectedGalleryItem?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleToggleGalleryItem(item.id)}
                      aria-pressed={isPicked}
                      className={`relative aspect-[3/4] rounded-[calc(8*var(--u))] overflow-hidden bg-[#F1F5F9] transition-transform duration-200 active:scale-[0.97] ${
                        isPicked ? 'ring-2 ring-[#BF0B2C]' : ''
                      }`}
                    >
                      <img
                        src={item.dataUrl}
                        alt={item.fileName}
                        draggable={false}
                        decoding="sync"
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
              <div className="py-[calc(28*var(--u))] px-[calc(14*var(--u))] text-center space-y-[calc(10*var(--u))]">
                <p className="text-[calc(12.5*var(--u))] text-[#64748B]">
                  {activeAlbumId === 'history'
                    ? language === 'id'
                      ? 'Belum ada riwayat foto yang pernah digunakan.'
                      : 'No photo history yet.'
                    : language === 'id'
                      ? 'Belum ada foto ditemukan di galeri.'
                      : 'No photos found in gallery.'}
                </p>
                {!supportsNativeMediaGrid && activeAlbumId !== 'history' && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      triggerSystemPhotoPicker();
                    }}
                    className="h-[calc(38*var(--u))] px-[calc(16*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold inline-flex items-center gap-[calc(6*var(--u))] transition-transform duration-200 active:scale-95"
                  >
                    <ImagePlus
                      className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
                      strokeWidth={2}
                    />
                    <span>
                      {language === 'id'
                        ? 'Pilih dari Galeri HP'
                        : 'Pick from Device Gallery'}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="pt-[calc(4*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] shrink-0">
            <div className="flex items-center gap-[calc(9*var(--u))] min-w-0">
              {selectedGalleryItem && (
                <img
                  src={selectedGalleryItem.dataUrl}
                  alt=""
                  draggable={false}
                  decoding="sync"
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
              disabled={!selectedGalleryItem || confirmingGalleryPhoto}
              onClick={() => void handleConfirmGalleryPhoto()}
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

      {/* BottomSheet Edit Detail Hasil Scan (Wallet / Kategori / Tanggal / Catatan) */}
      <BottomSheet
        open={resultEditSheet !== null}
        onClose={() => setResultEditSheet(null)}
        title={
          resultEditSheet === 'wallet'
            ? language === 'id'
              ? 'Pilih Wallet'
              : 'Select Wallet'
            : resultEditSheet === 'category'
              ? language === 'id'
                ? 'Pilih Kategori'
                : 'Select Category'
              : resultEditSheet === 'date'
                ? language === 'id'
                  ? 'Tanggal Transaksi'
                  : 'Transaction Date'
                : language === 'id'
                  ? 'Ubah Catatan'
                  : 'Edit Note'
        }
      >
        {resultEditSheet === 'wallet' && (
          <div className="max-h-[56dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]">
            <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
              {sortedWallets.map((w) => {
                const isSelected = w.id === selectedWallet?.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setSelectedWalletId(w.id);
                      setResultEditSheet(null);
                    }}
                    className={`w-full px-[calc(13*var(--u))] py-[calc(10.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:opacity-80 ${
                      isSelected ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1">
                      <WalletLogoAvatar
                        wallet={w}
                        sizeClass="w-[calc(34*var(--u))] h-[calc(34*var(--u))]"
                        bgClass="bg-white"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[calc(13.5*var(--u))] font-semibold truncate ${
                            isSelected ? 'text-[#730217]' : 'text-[#0F172A]'
                          }`}
                        >
                          {w.name}
                        </p>
                        <p className="text-[calc(11.5*var(--u))] text-[#64748B] tabular-nums">
                          {formatIDR(w.balance)}
                        </p>
                      </div>
                    </div>
                    {isSelected && (
                      <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-[#730217] text-white flex items-center justify-center shrink-0">
                        <Check
                          className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
                          strokeWidth={2.6}
                        />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {resultEditSheet === 'category' && (
          <div className="max-h-[58dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]">
            <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
              {CATEGORY_OPTIONS.map((cat) => {
                const isSelected = cat.key === resultCategoryKey;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setResultCategoryKey(cat.key);
                      setResultEditSheet(null);
                    }}
                    className={`w-full px-[calc(13*var(--u))] py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:opacity-80 ${
                      isSelected ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                      {renderCategoryIcon(
                        cat,
                        'w-[calc(42*var(--u))] h-[calc(42*var(--u))]',
                        'bg-white'
                      )}
                      <span
                        className={`text-[calc(13.5*var(--u))] font-semibold leading-snug truncate ${
                          isSelected ? 'text-[#730217]' : 'text-[#0F172A]'
                        }`}
                      >
                        {cat.label[language]}
                      </span>
                    </div>
                    {isSelected && (
                      <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-[#730217] text-white flex items-center justify-center shrink-0">
                        <Check
                          className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
                          strokeWidth={2.6}
                        />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {resultEditSheet === 'date' && (
          <div className="pb-[calc(4*var(--u))]">
            <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
              {datePresets.map((item) => {
                const isSelected = resultDateISO === item.iso;
                return (
                  <button
                    key={item.iso}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setResultDateISO(item.iso);
                      setResultEditSheet(null);
                    }}
                    className={`w-full px-[calc(14*var(--u))] py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:opacity-80 ${
                      isSelected
                        ? 'bg-[#F1F5F9] text-[#730217] font-semibold'
                        : 'bg-[#FAFAFA] text-[#0F172A] font-medium'
                    }`}
                  >
                    <span className="text-[calc(13.5*var(--u))]">
                      {item.label}
                    </span>
                    <div className="flex items-center gap-[calc(8*var(--u))] shrink-0">
                      <span className="text-[calc(11.5*var(--u))] text-[#64748B] tabular-nums">
                        {formatReceiptDateDisplay(item.iso, language)}
                      </span>
                      {isSelected && (
                        <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-[#730217] text-white flex items-center justify-center shrink-0">
                          <Check
                            className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
                            strokeWidth={2.6}
                          />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {resultEditSheet === 'note' && (
          <div className="space-y-[calc(12*var(--u))]">
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-[#E2E8F0] focus-within:border-[#730217] focus-within:bg-white transition-colors">
              <input
                type="text"
                value={draftNoteText}
                onChange={(e) => setDraftNoteText(e.target.value)}
                placeholder={
                  language === 'id'
                    ? 'Contoh: Alfamart'
                    : 'e.g. Alfamart'
                }
                className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
              />
              {draftNoteText.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setDraftNoteText('');
                  }}
                  aria-label={language === 'id' ? 'Hapus catatan' : 'Clear note'}
                  className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#64748B] flex items-center justify-center shrink-0"
                >
                  <X
                    className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]"
                    strokeWidth={2.4}
                  />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setResultNote(draftNoteText.trim());
                setResultEditSheet(null);
              }}
              className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-200 active:scale-[0.98]"
            >
              {language === 'id' ? 'Simpan Catatan' : 'Save Note'}
            </button>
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
                decoding="sync"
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
            className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold transition-[transform,background-color] duration-200 active:scale-[0.97]"
          >
            {language === 'id' ? 'Mengerti' : 'Got It'}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};

export default ScanStrukPage;
