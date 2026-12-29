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
  Pencil,
  Plane,
  Receipt,
  ReceiptText,
  Repeat,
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
import { readContextPreference, triggerHaptic } from '../../lib/context';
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
import {
  CustomCategoryItem,
  MYKAS_CUSTOM_CATEGORY_PNG_ASSETS,
  getCustomColorStyle,
  getCustomLegacyIconComponent,
  resolveCustomCategoryImageSrc
} from '../kategori/KelolaKategoriPage';
import { RoutineFrequency, RoutineItem } from '../rutin/PosRutinPage';
import {
  MyKasTransaction,
  MyKasWallet,
  NewTransactionInput
} from '../../types/finance';

export interface PendingReceiptCapture {
  id: number;
  file: File;
}

export interface ScanStrukPageProps {
  wallets?: MyKasWallet[];
  transactions?: MyKasTransaction[];
  routineItems?: RoutineItem[];
  customCategories?: CustomCategoryItem[];
  hiddenCategoryKeys?: string[];
  initialSelectedWalletId?: string | null;
  initialCapture?: PendingReceiptCapture | null;
  onConsumeInitialCapture?: () => void;
  onBack?: () => void;
  onDoneNavigate?: () => void;
  onSubmitTransaction?: (input: NewTransactionInput) => Promise<void>;
  onApplyReceipt?: (
    result: ScannedReceiptResult,
    selectedWalletId?: string
  ) => void;
}

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;
type AdjustMetricKey = 'brightness' | 'contrast' | 'saturation' | 'sharpness';
type ZoomPreset = 0.5 | 1 | 1.5 | 2;
type RoutineChoiceValue = string | 'non_routine' | null;
type ResultEditSheetType =
  | 'amount'
  | 'date'
  | 'wallet'
  | 'category'
  | 'routine'
  | 'note'
  | null;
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

interface PendingReceiptPhoto {
  source: File | Blob | HTMLCanvasElement | string;
  previewUrl: string;
}

interface ScanCategoryOption {
  key: string;
  label: Record<AppLanguage, string>;
  imageSrc: string;
  iconBg: string;
  iconText: string;
  isCustom?: boolean;
  Icon: IconCompType;
}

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

interface ExtendedMediaTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  focusMode?: string[];
  zoom?: { min: number; max: number; step?: number };
}

interface ExtendedMediaTrackConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
  focusMode?: string;
  zoom?: number;
  pointsOfInterest?: Array<{ x: number; y: number }>;
}

const MyKasGallery = registerPlugin<MyKasGalleryPlugin>('MyKasGallery');
const MyKasCamera = registerPlugin<MyKasCameraPlugin>('MyKasCamera');

const TRANSPARENT_PIXEL_POSTER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const NON_ROUTINE_CHOICE = 'non_routine' as const;
const CUSTOM_CATEGORIES_PREF_KEY = 'mykas_custom_categories_v1';
const HIDDEN_CATEGORIES_PREF_KEY = 'mykas_hidden_category_keys_v1';
const TIPS_SCAN_MASCOT_URL = '/images/mykas/Scan/tips-scan.png';
const CASH_WALLET_LOGO_SRC = '/images/mykas/wallets/wallet-tunai.png';
const EXPENSE_ICON_DIR = '/images/mykas/transaksi/pengeluaran/';
const DEVICE_GALLERY_STORAGE_KEY = 'mykas_device_gallery_items_v1';
const MOBILE_TRANSITION_SETTLE_MS = 370;
const MODAL_EXIT_SETTLE_MS = 340;

const DEFAULT_CROP_RECT: CropRect = { x: 0.06, y: 0.04, width: 0.88, height: 0.92 };
const DEFAULT_ADJUSTMENTS: PhotoAdjustmentValues = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  sharpness: 0
};
const MIN_CROP_FRACTION = 0.16;
const RESULT_SHEET_SLIDE_THRESHOLD_PX = 88;
const NON_PRIMARY_LENS_PATTERN =
  /(ultra|0\.5|0\.6|\bwide\b|macro|tele|depth|bokeh|mono|aux|ir\b)/i;

const SHEET_LIST_CLS =
  'rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60';
const BTN_OUTLINE_CLS =
  'rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-200 active:scale-[0.97]';
const BTN_PRIMARY_CLS =
  'rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-200 active:scale-[0.97]';

const ROUTINE_FREQ_LABELS: Record<
  RoutineFrequency,
  Record<AppLanguage, string>
> = {
  daily: { id: 'Harian', en: 'Daily' },
  weekly: { id: 'Mingguan', en: 'Weekly' },
  biweekly: { id: '2 Mingguan', en: 'Biweekly' },
  monthly: { id: 'Bulanan', en: 'Monthly' }
};

const CROP_ASPECT_CHIPS: ReadonlyArray<{
  key: CropAspectPreset;
  id: string;
  en: string;
}> = [
  { key: 'free', id: 'Bebas', en: 'Free' },
  { key: '3:4', id: '3:4', en: '3:4' },
  { key: '4:5', id: '4:5', en: '4:5' },
  { key: '1:1', id: '1:1', en: '1:1' }
];

const CROP_HANDLES: ReadonlyArray<{
  handle: Exclude<CropDragHandle, 'move'>;
  boxCls: string;
  barCls: string;
}> = [
  {
    handle: 'nw',
    boxCls: '-top-[12px] -left-[12px] w-[28px] h-[28px] cursor-nwse-resize',
    barCls: 'w-[14px] h-[14px] border-t-[3px] border-l-[3px] border-white'
  },
  {
    handle: 'ne',
    boxCls: '-top-[12px] -right-[12px] w-[28px] h-[28px] cursor-nesw-resize',
    barCls: 'w-[14px] h-[14px] border-t-[3px] border-r-[3px] border-white'
  },
  {
    handle: 'sw',
    boxCls: '-bottom-[12px] -left-[12px] w-[28px] h-[28px] cursor-nesw-resize',
    barCls: 'w-[14px] h-[14px] border-b-[3px] border-l-[3px] border-white'
  },
  {
    handle: 'se',
    boxCls: '-bottom-[12px] -right-[12px] w-[28px] h-[28px] cursor-nwse-resize',
    barCls: 'w-[14px] h-[14px] border-b-[3px] border-r-[3px] border-white'
  },
  {
    handle: 'n',
    boxCls: '-top-[10px] inset-x-[24px] h-[20px] cursor-ns-resize',
    barCls: 'w-[22px] h-[3px] rounded-full bg-white'
  },
  {
    handle: 's',
    boxCls: '-bottom-[10px] inset-x-[24px] h-[20px] cursor-ns-resize',
    barCls: 'w-[22px] h-[3px] rounded-full bg-white'
  },
  {
    handle: 'w',
    boxCls: 'inset-y-[24px] -left-[10px] w-[20px] cursor-ew-resize',
    barCls: 'h-[22px] w-[3px] rounded-full bg-white'
  },
  {
    handle: 'e',
    boxCls: 'inset-y-[24px] -right-[10px] w-[20px] cursor-ew-resize',
    barCls: 'h-[22px] w-[3px] rounded-full bg-white'
  }
];

const WIDE_ZOOM_PRESETS: ReadonlyArray<{ value: ZoomPreset; label: string }> = [
  { value: 0.5, label: '0.5x' },
  { value: 1, label: '1x' },
  { value: 2, label: '2x' }
];

const STANDARD_ZOOM_PRESETS: ReadonlyArray<{ value: ZoomPreset; label: string }> =
  [
    { value: 1, label: '1x' },
    { value: 1.5, label: '1.5x' },
    { value: 2, label: '2x' }
  ];

const ADJUST_METRICS: ReadonlyArray<{
  key: AdjustMetricKey;
  id: string;
  en: string;
  min: number;
  max: number;
  Icon: IconCompType;
}> = [
  { key: 'brightness', id: 'Kecerahan', en: 'Brightness', min: -50, max: 50, Icon: Sun },
  { key: 'contrast', id: 'Kontras', en: 'Contrast', min: -50, max: 50, Icon: Contrast },
  { key: 'saturation', id: 'Saturasi', en: 'Saturation', min: -50, max: 50, Icon: Droplets },
  { key: 'sharpness', id: 'Ketajaman', en: 'Sharpness', min: 0, max: 100, Icon: Triangle }
];

const CATEGORY_SPECS: ReadonlyArray<
  [ReceiptCategoryKey, string, string, string, string, string, IconCompType]
> = [
  ['food_drink', 'Konsumsi', 'Food', 'konsumsi.png', 'bg-[#059669]/10', 'text-[#059669]', Utensils],
  ['household', 'Rumah Tangga', 'Household', 'rumah-tangga.png', 'bg-[#0284C7]/10', 'text-[#0284C7]', ShoppingCart],
  ['shopping', 'Belanja', 'Shopping', 'belanja.png', 'bg-[#BF0B2C]/10', 'text-[#BF0B2C]', ShoppingBag],
  ['transport', 'Transportasi', 'Transport', 'transportasi.png', 'bg-[#730217]/10', 'text-[#730217]', Fuel],
  ['bills', 'Tagihan', 'Bills', 'tagihan.png', 'bg-[#F28C0F]/15', 'text-[#D97706]', Receipt],
  ['housing', 'Hunian', 'Housing', 'hunian.png', 'bg-[#730217]/10', 'text-[#730217]', Home],
  ['health', 'Kesehatan', 'Healthcare', 'kesehatan.png', 'bg-[#059669]/10', 'text-[#059669]', HeartPulse],
  ['entertainment', 'Hiburan', 'Entertainment', 'hiburan.png', 'bg-[#9333EA]/10', 'text-[#9333EA]', Film],
  ['travel', 'Travel', 'Travel', 'travel.png', 'bg-[#0284C7]/10', 'text-[#0284C7]', Plane],
  ['education', 'Pendidikan', 'Education', 'pendidikan.png', 'bg-[#F28C0F]/15', 'text-[#D97706]', GraduationCap],
  ['social', 'Sosial', 'Social', 'sosial.png', 'bg-[#BF0B2C]/10', 'text-[#BF0B2C]', Heart],
  ['other_expense', 'Lainnya', 'Others', 'lainnya.png', 'bg-[#64748B]/10', 'text-[#64748B]', MoreHorizontal]
];

const CATEGORY_OPTIONS: ReadonlyArray<ScanCategoryOption> = CATEGORY_SPECS.map(
  ([key, id, en, file, iconBg, iconText, Icon]) => ({
    key,
    label: { id, en },
    imageSrc: `${EXPENSE_ICON_DIR}${file}`,
    iconBg,
    iconText,
    Icon
  })
);

const WALLET_LOGO_MATCHERS: ReadonlyArray<[string[], string]> = [
  [['bca syariah', 'bcasyariah'], 'bank-bca-syariah.svg'],
  [['bjb syariah', 'bjbsyariah'], 'bank-bjb-syariah.svg'],
  [['allo bank', 'allobank', 'allo'], 'allo-bank.svg'],
  [['nanobank', 'nano bank'], 'nanobank-syariah.svg'],
  [['bank jakarta', 'bank dki', 'dki'], 'bank-jakarta.svg'],
  [['shopee pay', 'shopeepay', 'spay'], 'shopee-pay.svg'],
  [['link aja', 'linkaja'], 'link-aja.svg'],
  [['bank saqu', 'saqu'], 'bank-saqu.svg'],
  [['neobank', 'neo bank', 'neo', 'bnc'], 'neobank.svg'],
  [['seabank', 'sea bank'], 'seabank.svg'],
  [['maybank'], 'bank-maybank.svg'],
  [['muamalat'], 'bank-muamalat.svg'],
  [['danamon'], 'bank-danamon.svg'],
  [['citibank', 'citi'], 'bank-citibank.svg'],
  [['mandiri', 'livin'], 'bank-mandiri.svg'],
  [['permata'], 'bank-permata.svg'],
  [['cimb', 'niaga', 'octo'], 'bank-cimb.svg'],
  [['ocbc', 'nisp'], 'bank-ocbc.svg'],
  [['panin'], 'bank-panin.svg'],
  [['mega'], 'bank-mega.svg'],
  [['uob', 'tmrw'], 'bank-uob.svg'],
  [['bca'], 'bank-bca.svg'],
  [['bjb'], 'bank-bjb.svg'],
  [['bni', 'wondr'], 'bank-bni.svg'],
  [['bri', 'brimo'], 'bank-bri.svg'],
  [['bsi', 'byond'], 'bank-bsi.svg'],
  [['btn'], 'bank-btn.svg'],
  [['blu'], 'blu.svg'],
  [['dana'], 'dana.svg'],
  [['doku'], 'doku.svg'],
  [['gopay', 'go-pay', 'go pay'], 'gopay.svg'],
  [['jago'], 'jago.svg'],
  [['jenius'], 'jenius.svg'],
  [['krom'], 'krom.svg'],
  [['ovo'], 'ovo.svg']
];

const formatNumberID = (num: number): string =>
  num ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num) : '';
const formatIDR = (amount: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.max(0, Math.round(amount)))}`;
const formatSignedNumber = (val: number): string => (val > 0 ? `+${val}` : `${val}`);
const waitMs = (ms: number): Promise<void> =>
  new Promise((resolve) => window.setTimeout(resolve, ms));

function getRelativeDateISO(offsetDays = 0): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatReceiptDateDisplay(iso: string, lang: AppLanguage): string {
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (!y || !m || !d) return iso || '-';
  return new Date(y, m - 1, d).toLocaleDateString(
    lang === 'id' ? 'id-ID' : 'en-US',
    { day: 'numeric', month: 'short', year: 'numeric' }
  );
}

function resolveWalletLogoSrc(wallet: MyKasWallet): string | null {
  const norm = `${wallet.providerName || ''} ${wallet.name || ''}`
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (wallet.kind === 'cash' || norm.includes('tunai') || norm.includes('cash')) {
    return CASH_WALLET_LOGO_SRC;
  }
  if (!norm) return null;
  const hit = WALLET_LOGO_MATCHERS.find(([kws]) => kws.some((kw) => norm.includes(kw)));
  return hit ? `/images/mykas/wallets/${hit[1]}` : null;
}

function buildPhotoCssFilter(adj: PhotoAdjustmentValues): string {
  const b = Math.max(0.45, 1 + adj.brightness * 0.008).toFixed(3);
  const c = Math.max(0.5, 1 + adj.contrast * 0.01).toFixed(3);
  const s = Math.max(0, 1 + adj.saturation * 0.012).toFixed(3);
  return `brightness(${b}) contrast(${c}) saturate(${s})`;
}

function normalizeBase64Image(raw: string): string {
  const t = (raw || '').trim();
  return !t ? '' : t.startsWith('data:image/') ? t : `data:image/jpeg;base64,${t}`;
}

function isUnimplementedMediaError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message ?? '')
        : String(err ?? '');
  return /unimplemented|not implemented/i.test(msg);
}

function readStoredDeviceGallery(): DeviceGalleryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(DEVICE_GALLERY_STORAGE_KEY) || '[]'
    ) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter(
          (it): it is DeviceGalleryItem =>
            Boolean(it) &&
            typeof (it as DeviceGalleryItem).id === 'string' &&
            typeof (it as DeviceGalleryItem).dataUrl === 'string' &&
            (it as DeviceGalleryItem).dataUrl.startsWith('data:image/')
        )
      : [];
  } catch {
    return [];
  }
}

function persistDeviceGallery(items: DeviceGalleryItem[]): void {
  if (typeof window === 'undefined') return;
  for (const limit of [12, 5, 2]) {
    try {
      window.localStorage.setItem(
        DEVICE_GALLERY_STORAGE_KEY,
        JSON.stringify(items.slice(0, limit))
      );
      return;
    } catch {
      // Coba simpan lebih sedikit jika kuota penuh
    }
  }
}

function readBlobAsDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function compressFileToDataUrl(file: File): Promise<string | null> {
  const rawUrl = await readBlobAsDataUrl(file);
  if (!rawUrl || typeof document === 'undefined') return rawUrl;
  const img = await loadHtmlImage(rawUrl);
  if (!img) return rawUrl;
  const w = img.naturalWidth || 800;
  const h = img.naturalHeight || 1060;
  const scale = Math.min(1, 1440 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.86);
}

const isStreamLive = (stream: MediaStream | null): boolean =>
  Boolean(stream?.active && stream.getVideoTracks().some((t) => t.readyState === 'live'));

function stopMediaStreamTracks(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Abaikan
    }
  });
}

async function findPrimaryAndroidRearCameraId(): Promise<string | undefined> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.enumerateDevices
  ) {
    return undefined;
  }
  try {
    const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
      (d) => d.kind === 'videoinput'
    );
    if (inputs.length <= 1) return undefined;
    const rear = inputs.filter((d) => /(back|rear|environment)/i.test(d.label));
    if (rear.length === 0) return undefined;
    return (
      rear.find((d) => /camera2?\s*0\b/i.test(d.label)) ||
      rear.find((d) => !NON_PRIMARY_LENS_PATTERN.test(d.label)) ||
      rear[0]
    )?.deviceId;
  } catch {
    return undefined;
  }
}

const SelectedCheckBadge: React.FC = () => (
  <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-[#730217] text-white flex items-center justify-center shrink-0">
    <Check
      className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
      strokeWidth={2.6}
    />
  </span>
);

const WalletLogoAvatar: React.FC<{
  wallet: MyKasWallet;
  sizeClass?: string;
  bgClass?: string;
}> = ({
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
  routineItems: controlledRoutineItems,
  customCategories: controlledCustomCategories,
  hiddenCategoryKeys: controlledHiddenKeys,
  initialSelectedWalletId = null,
  initialCapture = null,
  onConsumeInitialCapture,
  onBack,
  onDoneNavigate,
  onSubmitTransaction,
  onApplyReceipt
}) => {
  const { language, t } = useAppLanguage();
  const isID = language === 'id';
  const platform = Capacitor.getPlatform();
  const isNativeAndroid = Capacitor.isNativePlatform() && platform === 'android';
  const isNativeIOS = Capacitor.isNativePlatform() && platform === 'ios';
  const supportsNativeMediaGrid = isNativeAndroid || isNativeIOS;

  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [wallets]
  );

  const routineItems = useMemo(
    () =>
      controlledRoutineItems ??
      readContextPreference<RoutineItem[]>('mykas_routine_items_v1', []),
    [controlledRoutineItems]
  );

  const customCategories = useMemo(
    () =>
      controlledCustomCategories ??
      readContextPreference<CustomCategoryItem[]>(CUSTOM_CATEGORIES_PREF_KEY, []),
    [controlledCustomCategories]
  );

  const hiddenKeySet = useMemo(
    () =>
      new Set(
        controlledHiddenKeys ??
          readContextPreference<string[]>(HIDDEN_CATEGORIES_PREF_KEY, [])
      ),
    [controlledHiddenKeys]
  );

  const allCategoryOptions = useMemo<ScanCategoryOption[]>(() => {
    const mappedCustom: ScanCategoryOption[] = customCategories
      .filter((c) => c.type === 'expense')
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((c) => {
        const colorStyle = getCustomColorStyle(c.colorKey);
        return {
          key: c.key,
          label: { id: c.name, en: c.name },
          imageSrc: resolveCustomCategoryImageSrc(c.iconKey),
          iconBg: colorStyle.bgClass,
          iconText: colorStyle.textClass,
          isCustom: true,
          Icon: getCustomLegacyIconComponent(c.iconKey)
        };
      });
    return [...mappedCustom, ...CATEGORY_OPTIONS];
  }, [customCategories]);

  const availableCategoryOptions = useMemo<ScanCategoryOption[]>(() => {
    const visible = allCategoryOptions.filter((c) => !hiddenKeySet.has(c.key));
    return visible.length > 0 ? visible : allCategoryOptions;
  }, [allCategoryOptions, hiddenKeySet]);

  const [selectedWalletId, setSelectedWalletId] = useState<string>(() =>
    initialSelectedWalletId &&
    sortedWallets.some((w) => w.id === initialSelectedWalletId)
      ? initialSelectedWalletId
      : sortedWallets[0]?.id || ''
  );

  useEffect(() => {
    if (
      sortedWallets.length > 0 &&
      !sortedWallets.some((w) => w.id === selectedWalletId)
    ) {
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
      if (el.offsetHeight > 0) setDropupHeightPx(el.offsetHeight);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sortedWallets.length, language]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const viewfinderRef = useRef<HTMLDivElement | null>(null);
  const cameraBoundsRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const closingRef = useRef(false);
  const streamRequestIdRef = useRef(0);
  const focusTimerRef = useRef<number | null>(null);
  const continuousRestoreTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const focusLockedRef = useRef(false);
  const nativeCameraActiveRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const deferredStopTimerRef = useRef<number | null>(null);
  const consumedCaptureIdRef = useRef<number | null>(null);

  const [isClosing, setIsClosing] = useState(false);
  const [nativeCameraActive, setNativeCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [focusLocked, setFocusLocked] = useState(false);
  const [supportsHardwareWideZoom, setSupportsHardwareWideZoom] = useState(false);
  const [activeZoomPreset, setActiveZoomPreset] = useState<ZoomPreset>(1);
  const [digitalZoomScale, setDigitalZoomScale] = useState<number>(1);
  const [focusReticle, setFocusReticle] = useState<{
    id: number;
    x: number;
    y: number;
    locked: boolean;
  } | null>(null);

  useEffect(() => {
    focusLockedRef.current = focusLocked;
  }, [focusLocked]);
  useEffect(() => {
    nativeCameraActiveRef.current = nativeCameraActive;
  }, [nativeCameraActive]);

  const zoomPresets = useMemo(
    () => (supportsHardwareWideZoom ? WIDE_ZOOM_PRESETS : STANDARD_ZOOM_PRESETS),
    [supportsHardwareWideZoom]
  );

  const [pendingPhoto, setPendingPhoto] = useState<PendingReceiptPhoto | null>(
    null
  );
  const [rotationDeg, setRotationDeg] = useState(0);
  const [appliedAdjustments, setAppliedAdjustments] =
    useState<PhotoAdjustmentValues>(DEFAULT_ADJUSTMENTS);

  // Mode Potong (Crop)
  const [cropModeOpen, setCropModeOpen] = useState(false);
  const [cropAspect, setCropAspect] = useState<CropAspectPreset>('free');
  const [cropRect, setCropRect] = useState<CropRect>(DEFAULT_CROP_RECT);
  const [naturalDims, setNaturalDims] = useState({ w: 900, h: 1200 });
  const [cropStageSize, setCropStageSize] = useState({ w: 320, h: 420 });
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
  const [splitPercent, setSplitPercent] = useState(50);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const draggingSplitRef = useRef(false);

  // Sheet Galeri
  const [gallerySheetOpen, setGallerySheetOpen] = useState(false);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [confirmingGalleryPhoto, setConfirmingGalleryPhoto] = useState(false);
  const [galleryPermissionDenied, setGalleryPermissionDenied] = useState(false);
  const [albumChips, setAlbumChips] = useState<GalleryAlbumChip[]>([]);
  const [activeAlbumId, setActiveAlbumId] = useState('all');
  const [historyGalleryItems, setHistoryGalleryItems] = useState<
    DeviceGalleryItem[]
  >(() => readStoredDeviceGallery());
  const [deviceGalleryItems, setDeviceGalleryItems] = useState<
    DeviceGalleryItem[]
  >(() => (supportsNativeMediaGrid ? [] : readStoredDeviceGallery()));
  const [selectedGalleryId, setSelectedGalleryId] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [toastHint, setToastHint] = useState('');
  const [helpSheetOpen, setHelpSheetOpen] = useState(false);
  const [tipsMascotReady, setTipsMascotReady] = useState(() =>
    isImagePredecoded(TIPS_SCAN_MASCOT_URL)
  );
  const [tipsMascotError, setTipsMascotError] = useState(false);
  const [brokenCategoryIcons, setBrokenCategoryIcons] = useState<
    Record<string, boolean>
  >({});
  const [, setCategoryAssetTick] = useState(0);

  // Layar Terpadu Hasil Scan Struk & Lihat Foto + Simpan Langsung
  const [scanResult, setScanResult] = useState<ScannedReceiptResult | null>(null);
  const [resultAmount, setResultAmount] = useState(0);
  const [resultCategoryKey, setResultCategoryKey] = useState<string>('');
  const [resultRoutineChoice, setResultRoutineChoice] =
    useState<RoutineChoiceValue>(null);
  const [resultDateISO, setResultDateISO] = useState(() => getRelativeDateISO(0));
  const [resultNote, setResultNote] = useState('');
  const [resultEditSheet, setResultEditSheet] =
    useState<ResultEditSheetType>(null);
  const [draftNoteText, setDraftNoteText] = useState('');
  const [draftAmountValue, setDraftAmountValue] = useState(0);
  const [submittingSave, setSubmittingSave] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savedTransaction, setSavedTransaction] =
    useState<NewTransactionInput | null>(null);

  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [photoViewerZoomed, setPhotoViewerZoomed] = useState(false);
  const [resultSheetDragY, setResultSheetDragY] = useState(0);
  const [resultSheetDragging, setResultSheetDragging] = useState(false);
  const resultSheetStartYRef = useRef<number | null>(null);
  const resultSheetDragRef = useRef(0);

  const resultPhotoStageRef = useRef<HTMLDivElement | null>(null);
  const resultCollapsedSlotRef = useRef<HTMLDivElement | null>(null);
  const resultSheetContainerRef = useRef<HTMLDivElement | null>(null);
  const [resultPhotoStageSize, setResultPhotoStageSize] = useState({ w: 328, h: 480 });
  const [resultImgDims, setResultImgDims] = useState({ w: 900, h: 1200 });
  const [resultCollapsedSlotH, setResultCollapsedSlotH] = useState(210);
  const [resultSheetH, setResultSheetH] = useState(460);

  const isPreviewMode = pendingPhoto !== null;
  const isResultMode = scanResult !== null && savedTransaction === null;
  const isSavedMode = savedTransaction !== null;

  const selectedCategoryObj = useMemo(
    () => allCategoryOptions.find((c) => c.key === resultCategoryKey) || null,
    [allCategoryOptions, resultCategoryKey]
  );

  // Pos Rutin kontekstual yang cocok dengan kategori terpilih
  const matchingRoutineItems = useMemo(() => {
    if (!resultCategoryKey) return [];
    return routineItems.filter((item) => item.categoryKey === resultCategoryKey);
  }, [resultCategoryKey, routineItems]);

  const selectedRoutineItem = useMemo(() => {
    if (!resultRoutineChoice || resultRoutineChoice === NON_ROUTINE_CHOICE) {
      return null;
    }
    return (
      matchingRoutineItems.find((item) => item.id === resultRoutineChoice) ||
      null
    );
  }, [matchingRoutineItems, resultRoutineChoice]);

  // Opsi 2 (Hybrid): Smart Auto-Select saat kategori hanya punya 1 Pos Rutin
  useEffect(() => {
    if (matchingRoutineItems.length === 0) {
      if (resultRoutineChoice !== null) setResultRoutineChoice(null);
      return;
    }

    if (
      resultRoutineChoice !== null &&
      resultRoutineChoice !== NON_ROUTINE_CHOICE &&
      !matchingRoutineItems.some((item) => item.id === resultRoutineChoice)
    ) {
      setResultRoutineChoice(
        matchingRoutineItems.length === 1 ? matchingRoutineItems[0].id : null
      );
      return;
    }

    if (resultRoutineChoice === null && matchingRoutineItems.length === 1) {
      setResultRoutineChoice(matchingRoutineItems[0].id);
    }
  }, [matchingRoutineItems, resultRoutineChoice]);

  useEffect(() => {
    if (!isResultMode) return;
    const measure = () => {
      const stageRect = resultPhotoStageRef.current?.getBoundingClientRect();
      if (stageRect?.width && stageRect.height) {
        setResultPhotoStageSize({ w: stageRect.width, h: stageRect.height });
      }
      const slotRect = resultCollapsedSlotRef.current?.getBoundingClientRect();
      if (slotRect?.height) setResultCollapsedSlotH(slotRect.height);
      const sheetRect = resultSheetContainerRef.current?.getBoundingClientRect();
      if (sheetRect?.height) setResultSheetH(sheetRect.height);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    [resultPhotoStageRef, resultCollapsedSlotRef, resultSheetContainerRef].forEach(
      (ref) => ref.current && ro.observe(ref.current)
    );
    return () => ro.disconnect();
  }, [isResultMode]);

  const effectiveSheetTravel = Math.max(260, resultSheetH);
  const photoExpandProgress = useMemo(
    () =>
      resultSheetDragging
        ? Math.max(0, Math.min(1, resultSheetDragY / effectiveSheetTravel))
        : photoViewerOpen
          ? 1
          : 0,
    [effectiveSheetTravel, photoViewerOpen, resultSheetDragY, resultSheetDragging]
  );

  const photoStageTransform = useMemo(() => {
    if (photoViewerOpen && photoViewerZoomed && !resultSheetDragging) {
      return 'translate3d(0, 0, 0) scale(1.85)';
    }
    const stageW = Math.max(120, resultPhotoStageSize.w);
    const stageH = Math.max(120, resultPhotoStageSize.h);
    const slotH = Math.max(100, Math.min(stageH, resultCollapsedSlotH));
    const imgAspect = Math.max(1, resultImgDims.w) / Math.max(1, resultImgDims.h);
    const stageAspect = stageW / stageH;
    const containedW = imgAspect >= stageAspect ? stageW : stageH * imgAspect;
    const containedH = imgAspect >= stageAspect ? stageW / imgAspect : stageH;
    const collapsedScale = Math.max(
      stageW / Math.max(1, containedW),
      slotH / Math.max(1, containedH)
    );
    const currentScale = collapsedScale + (1 - collapsedScale) * photoExpandProgress;
    const currentOffsetY = (slotH / 2 - stageH / 2) * (1 - photoExpandProgress);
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

  const photoStageClipPath = useMemo(() => {
    const stageH = Math.max(120, resultPhotoStageSize.h);
    const slotH = Math.max(100, Math.min(stageH, resultCollapsedSlotH));
    const bottomClip = Math.max(0, (stageH - slotH) * (1 - photoExpandProgress));
    return `inset(0px 0px ${bottomClip.toFixed(1)}px 0px round 12px)`;
  }, [photoExpandProgress, resultCollapsedSlotH, resultPhotoStageSize.h]);

  const sheetTranslateY = resultSheetDragging
    ? resultSheetDragY
    : photoViewerOpen
      ? effectiveSheetTravel + 48
      : 0;
  const showPhotoViewerControls = photoViewerOpen && !resultSheetDragging;

  const setPhotoViewerSmooth = useCallback((open: boolean) => {
    triggerHaptic(8);
    setPhotoViewerZoomed(false);
    setResultSheetDragging(false);
    setResultSheetDragY(0);
    setPhotoViewerOpen(open);
  }, []);

  const openPhotoViewerSmooth = useCallback(
    () => setPhotoViewerSmooth(true),
    [setPhotoViewerSmooth]
  );
  const closePhotoViewerSmooth = useCallback(
    () => setPhotoViewerSmooth(false),
    [setPhotoViewerSmooth]
  );

  const handleResultHandlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (photoViewerOpen) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      resultSheetStartYRef.current = e.clientY;
      resultSheetDragRef.current = 0;
      setResultSheetDragging(true);
    },
    [photoViewerOpen]
  );

  const handleResultHandlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!resultSheetDragging || resultSheetStartYRef.current === null) return;
      const clamped = Math.min(
        effectiveSheetTravel,
        Math.max(0, e.clientY - resultSheetStartYRef.current)
      );
      resultSheetDragRef.current = clamped;
      setResultSheetDragY(clamped);
    },
    [effectiveSheetTravel, resultSheetDragging]
  );

  const finishResultHandleDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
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
    void loadHtmlImage(pendingPhoto.previewUrl).then((img) => {
      if (!cancelled && img) {
        setNaturalDims({
          w: img.naturalWidth || 900,
          h: img.naturalHeight || 1200
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pendingPhoto?.previewUrl]);

  useEffect(() => {
    const el = cropStageRef.current;
    if (!cropModeOpen || !el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCropStageSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cropModeOpen]);

  // Tunda dekode ikon kategori hingga animasi slide-up selesai agar transisi tetap 60fps
  useEffect(() => {
    let active = true;
    const isMobileModal =
      typeof window !== 'undefined' && window.innerWidth < 1024;
    const timer = window.setTimeout(
      () => {
        if (!active || closingRef.current) return;
        if (!isImagePredecoded(CASH_WALLET_LOGO_SRC)) {
          void preloadAndDecodeImage(CASH_WALLET_LOGO_SRC);
        }
        if (!tipsMascotReady) {
          void preloadAndDecodeImage(TIPS_SCAN_MASCOT_URL).then(() => {
            if (active) setTipsMascotReady(true);
          });
        }
        [
          ...MYKAS_TRANSACTION_CATEGORY_ASSETS,
          ...MYKAS_CUSTOM_CATEGORY_PNG_ASSETS
        ].forEach((src) => {
          if (!isImagePredecoded(src)) {
            void preloadAndDecodeImage(src).then(() => {
              if (active) setCategoryAssetTick((n) => n + 1);
            });
          }
        });
      },
      isMobileModal ? MOBILE_TRANSITION_SETTLE_MS : 0
    );

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [tipsMascotReady]);

  // Sinkronisasi warna status bar Maroon solid (#730217) & transparansi kamera native
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    metaTheme?.setAttribute('content', '#730217');
    const rootEl = document.getElementById('root');
    const isTransparentLive =
      nativeCameraActive &&
      cameraReady &&
      !isClosing &&
      !isPreviewMode &&
      !isResultMode &&
      !isSavedMode &&
      !photoViewerOpen;

    document.documentElement.style.backgroundColor = isTransparentLive
      ? 'transparent'
      : '#730217';
    document.body.style.backgroundColor = isTransparentLive
      ? 'transparent'
      : isPreviewMode || isResultMode || isSavedMode || photoViewerOpen
        ? '#FAFAFA'
        : '#0F172A';
    if (rootEl) rootEl.style.backgroundColor = isTransparentLive ? 'transparent' : '';

    return () => {
      metaTheme?.setAttribute('content', '#FAFAFA');
      document.documentElement.style.backgroundColor = '#FAFAFA';
      document.body.style.backgroundColor = '#FAFAFA';
      if (rootEl) rootEl.style.backgroundColor = '';
    };
  }, [
    cameraReady,
    isClosing,
    isPreviewMode,
    isResultMode,
    isSavedMode,
    nativeCameraActive,
    photoViewerOpen
  ]);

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
      const rect = (
        cameraBoundsRef.current || viewfinderRef.current
      )?.getBoundingClientRect();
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
    [
      resumeTimerRef,
      focusTimerRef,
      continuousRestoreTimerRef,
      deferredStopTimerRef
    ].forEach((ref) => {
      if (ref.current !== null) {
        window.clearTimeout(ref.current);
        ref.current = null;
      }
    });

    if (nativeCameraActiveRef.current) {
      nativeCameraActiveRef.current = false;
      setNativeCameraActive(false);
      void MyKasCamera.stop().catch(() => {});
    }

    // Sembunyikan <video> secara sinkron sebelum srcObject dikosongkan agar Android WebView tidak merender ikon MediaPlayer
    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.style.opacity = '0';
      videoEl.style.visibility = 'hidden';
      try {
        videoEl.pause();
      } catch {
        // Abaikan
      }
      videoEl.srcObject = null;
    }

    stopMediaStreamTracks(streamRef.current);
    streamRef.current = null;
    setCameraReady(false);
    setFlashOn(false);
    setFocusLocked(false);
    setFocusReticle(null);
    setTorchSupported(false);
    setSupportsHardwareWideZoom(false);
  }, [clearLongPressTimer]);

  // Tunda stop hardware kamera sampai animasi slide-down selesai (340ms) agar geseran turun 60fps tanpa tersendat
  const deferStopCameraDuringExit = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    streamRequestIdRef.current += 1;
    clearLongPressTimer();
    [resumeTimerRef, focusTimerRef, continuousRestoreTimerRef].forEach((ref) => {
      if (ref.current !== null) {
        window.clearTimeout(ref.current);
        ref.current = null;
      }
    });

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.style.opacity = '0';
      videoEl.style.visibility = 'hidden';
    }

    setIsClosing(true);
    setFlashOn(false);
    setFocusLocked(false);
    setFocusReticle(null);

    if (deferredStopTimerRef.current !== null) {
      window.clearTimeout(deferredStopTimerRef.current);
    }
    deferredStopTimerRef.current = window.setTimeout(() => {
      deferredStopTimerRef.current = null;
      stopCameraStream();
    }, MODAL_EXIT_SETTLE_MS);
  }, [clearLongPressTimer, stopCameraStream]);

  // Tangkap sinyal tutup subpage (baik dari tombol Back Android maupun tombol header) sebelum animasi turun dimulai
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSubpageClosing = (event: Event) => {
      const customEvent = event as CustomEvent<{ id?: string }>;
      if (customEvent.detail?.id === 'scan-receipt') {
        deferStopCameraDuringExit();
      }
    };
    window.addEventListener('mykas:subpage-closing', onSubpageClosing);
    return () =>
      window.removeEventListener('mykas:subpage-closing', onSubpageClosing);
  }, [deferStopCameraDuringExit]);

  const configureTrackCapabilities = useCallback(
    async (stream: MediaStream, targetZoom = 1) => {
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
        setSupportsHardwareWideZoom(
          Boolean(caps.zoom && caps.zoom.min <= 0.6 && caps.zoom.max >= 1)
        );
        const advanced: ExtendedMediaTrackConstraintSet[] = [];
        if (
          caps.zoom &&
          targetZoom >= caps.zoom.min &&
          targetZoom <= caps.zoom.max
        ) {
          advanced.push({ zoom: targetZoom });
          appliedHardwareZoom = true;
        }
        if (caps.focusMode?.includes('continuous')) {
          advanced.push({ focusMode: 'continuous' });
        }
        if (advanced.length > 0) {
          await videoTrack.applyConstraints({ advanced }).catch(() => {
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
      if (!videoEl || !isStreamLive(stream) || closingRef.current) return false;
      if (videoEl.srcObject !== stream) videoEl.srcObject = stream;
      await videoEl.play().catch(() => {});
      if (!mountedRef.current || closingRef.current) return false;
      videoEl.style.visibility = '';
      videoEl.style.opacity = '';
      setCameraError(false);
      setCameraReady(true);
      return true;
    },
    []
  );

  const startWebFallbackCamera = useCallback(
    async (reqId: number) => {
      const isStale = () =>
        !mountedRef.current ||
        closingRef.current ||
        reqId !== streamRequestIdRef.current;

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (!isStale()) {
          setCameraError(true);
          setCameraReady(false);
        }
        return;
      }

      const openVideo = (deviceId?: string) =>
        navigator.mediaDevices.getUserMedia({
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
            : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false
        });

      try {
        const preSelectedId = isNativeAndroid
          ? await findPrimaryAndroidRearCameraId()
          : undefined;
        let stream = await openVideo(preSelectedId);
        if (isStale()) {
          stopMediaStreamTracks(stream);
          return;
        }

        if (isNativeAndroid && !preSelectedId) {
          const track = stream.getVideoTracks()[0];
          const primaryId = await findPrimaryAndroidRearCameraId();
          if (
            !/camera2?\s*0\b/i.test(track?.label || '') &&
            primaryId &&
            primaryId !== track?.getSettings().deviceId
          ) {
            stopMediaStreamTracks(stream);
            await waitMs(80);
            if (isStale()) return;
            stream = await openVideo(primaryId).catch(() => openVideo());
          }
        }

        if (isStale()) {
          stopMediaStreamTracks(stream);
          return;
        }

        streamRef.current = stream;
        await configureTrackCapabilities(stream, 1);
        if ((await attachStreamAndPlay(stream)) && !isStale()) {
          void configureTrackCapabilities(stream, 1);
        }
      } catch {
        if (!isStale()) {
          setCameraError(true);
          setCameraReady(false);
        }
      }
    },
    [attachStreamAndPlay, configureTrackCapabilities, isNativeAndroid]
  );

  const startCameraStream = useCallback(
    async (settleDelayMs = 40) => {
      if (closingRef.current) return;
      stopCameraStream();
      const reqId = streamRequestIdRef.current;
      if (mountedRef.current) {
        setCameraError(false);
        setActiveZoomPreset(1);
        setDigitalZoomScale(1);
      }

      if (settleDelayMs > 0) {
        await waitMs(settleDelayMs);
        if (
          !mountedRef.current ||
          closingRef.current ||
          reqId !== streamRequestIdRef.current
        ) {
          return;
        }
      }

      if (isNativeAndroid) {
        try {
          const nativeRes = await MyKasCamera.start(getViewfinderBounds(1));
          if (
            !mountedRef.current ||
            closingRef.current ||
            reqId !== streamRequestIdRef.current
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
              !closingRef.current &&
              nativeCameraActiveRef.current &&
              reqId === streamRequestIdRef.current
            ) {
              void MyKasCamera.updateBounds(getViewfinderBounds()).catch(() => {});
            }
          }, 140);
          return;
        } catch {
          nativeCameraActiveRef.current = false;
          setNativeCameraActive(false);
        }
      }

      await startWebFallbackCamera(reqId);
    },
    [getViewfinderBounds, isNativeAndroid, startWebFallbackCamera, stopCameraStream]
  );

  // Tunda pembukaan kamera pada Mobile + PWA hingga transisi slide-up selesai agar layar naik 60fps tanpa tersendat
  useEffect(() => {
    mountedRef.current = true;
    closingRef.current = false;
    setIsClosing(false);
    const isMobileModal =
      typeof window !== 'undefined' && window.innerWidth < 1024;
    void startCameraStream(isMobileModal ? MOBILE_TRANSITION_SETTLE_MS : 40);
    return () => {
      mountedRef.current = false;
      closingRef.current = true;
      stopCameraStream();
    };
  }, [startCameraStream, stopCameraStream]);

  useEffect(() => {
    const el = cameraBoundsRef.current || viewfinderRef.current;
    if (
      !nativeCameraActive ||
      isPreviewMode ||
      isResultMode ||
      isSavedMode ||
      photoViewerOpen ||
      !el ||
      typeof ResizeObserver === 'undefined'
    ) {
      return;
    }
    const ro = new ResizeObserver(() => {
      if (nativeCameraActiveRef.current && !closingRef.current) {
        void MyKasCamera.updateBounds(getViewfinderBounds()).catch(() => {});
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    getViewfinderBounds,
    isPreviewMode,
    isResultMode,
    isSavedMode,
    nativeCameraActive,
    photoViewerOpen
  ]);

  const scheduleCameraResumeReinit = useCallback(() => {
    if (
      closingRef.current ||
      pendingPhoto ||
      scanResult ||
      savedTransaction ||
      isScanning ||
      gallerySheetOpen
    ) {
      return;
    }
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      resumeTimerRef.current = null;
      if (
        !mountedRef.current ||
        closingRef.current ||
        pendingPhoto ||
        scanResult ||
        savedTransaction ||
        isScanning ||
        gallerySheetOpen
      ) {
        return;
      }
      if (isNativeAndroid) {
        void startCameraStream(120);
        return;
      }
      if (isStreamLive(streamRef.current) && streamRef.current) {
        void attachStreamAndPlay(streamRef.current);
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
    savedTransaction,
    scanResult,
    startCameraStream
  ]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const onVis = () => {
      if (document.visibilityState === 'visible') scheduleCameraResumeReinit();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', scheduleCameraResumeReinit);
    window.addEventListener('pageshow', scheduleCameraResumeReinit);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', scheduleCameraResumeReinit);
      window.removeEventListener('pageshow', scheduleCameraResumeReinit);
    };
  }, [scheduleCameraResumeReinit]);

  const showTemporaryHint = useCallback((msg: string) => {
    setToastHint(msg);
    window.setTimeout(() => setToastHint((prev) => (prev === msg ? '' : prev)), 2400);
  }, []);

  const applyFocusAtClientPoint = useCallback(
    async (clientX: number, clientY: number, lockFocus: boolean) => {
      const rect = (
        cameraBoundsRef.current || viewfinderRef.current
      )?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;

      const localX = Math.max(24, Math.min(rect.width - 24, clientX - rect.left));
      const localY = Math.max(24, Math.min(rect.height - 24, clientY - rect.top));
      const normX = Math.max(0.05, Math.min(0.95, localX / rect.width));
      const normY = Math.max(0.05, Math.min(0.95, localY / rect.height));

      setFocusLocked(lockFocus);
      setFocusReticle({ id: Date.now(), x: localX, y: localY, locked: lockFocus });

      [focusTimerRef, continuousRestoreTimerRef].forEach((ref) => {
        if (ref.current !== null) {
          window.clearTimeout(ref.current);
          ref.current = null;
        }
      });

      if (!lockFocus) {
        focusTimerRef.current = window.setTimeout(() => {
          setFocusReticle(null);
          focusTimerRef.current = null;
        }, 1150);
      }

      if (nativeCameraActiveRef.current) {
        void MyKasCamera.focusAt({ x: normX, y: normY, lock: lockFocus }).catch(
          () => {}
        );
        return;
      }

      const track = streamRef.current?.getVideoTracks()[0];
      if (!track || typeof track.applyConstraints !== 'function') return;
      try {
        const caps = (track.getCapabilities?.() ?? {}) as ExtendedMediaTrackCapabilities;
        const modes = Array.isArray(caps.focusMode) ? caps.focusMode : [];
        const constraint: ExtendedMediaTrackConstraintSet = {
          pointsOfInterest: [{ x: normX, y: normY }]
        };
        if (lockFocus) {
          if (modes.includes('manual')) constraint.focusMode = 'manual';
          else if (modes.includes('single-shot')) constraint.focusMode = 'single-shot';
        } else if (modes.includes('single-shot')) {
          constraint.focusMode = 'single-shot';
        } else if (modes.includes('continuous')) {
          constraint.focusMode = 'continuous';
        }
        await track.applyConstraints({ advanced: [constraint] });

        if (!lockFocus && constraint.focusMode === 'single-shot' && modes.includes('continuous')) {
          continuousRestoreTimerRef.current = window.setTimeout(() => {
            if (!focusLockedRef.current) {
              void track
                .applyConstraints({
                  advanced: [{ focusMode: 'continuous' } as ExtendedMediaTrackConstraintSet]
                })
                .catch(() => {});
            }
            continuousRestoreTimerRef.current = null;
          }, 1200);
        }
      } catch {
        // Tetap tampilkan umpan balik cincin fokus
      }
    },
    []
  );

  const isCameraInteractive =
    cameraReady &&
    !isClosing &&
    !pendingPhoto &&
    !isScanning &&
    !scanResult &&
    !savedTransaction &&
    !helpSheetOpen &&
    !gallerySheetOpen;

  const handleViewfinderPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (walletPickerOpen || !isCameraInteractive) return;
      clearLongPressTimer();
      longPressTriggeredRef.current = false;
      const { clientX, clientY } = e;
      longPressOriginRef.current = { x: clientX, y: clientY };
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        longPressTriggeredRef.current = true;
        triggerHaptic(16);
        void applyFocusAtClientPoint(clientX, clientY, true);
      }, 450);
    },
    [applyFocusAtClientPoint, clearLongPressTimer, isCameraInteractive, walletPickerOpen]
  );

  const handleViewfinderPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const origin = longPressOriginRef.current;
      if (origin && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 12) {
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
      if (!isCameraInteractive) return;
      triggerHaptic(8);
      await applyFocusAtClientPoint(e.clientX, e.clientY, false);
    },
    [applyFocusAtClientPoint, isCameraInteractive, walletPickerOpen]
  );

  const handleSelectZoomPreset = useCallback(
    async (preset: ZoomPreset) => {
      if (isScanning || !cameraReady || preset === activeZoomPreset) return;
      triggerHaptic(8);
      setWalletPickerOpen(false);

      if (nativeCameraActiveRef.current) {
        try {
          await MyKasCamera.setZoom({ zoom: preset });
          setActiveZoomPreset(preset);
          setDigitalZoomScale(1);
          return;
        } catch {
          // Lanjut fallback
        }
      }

      const track = streamRef.current?.getVideoTracks()[0];
      if (!track) return;
      const caps = (track.getCapabilities?.() ?? {}) as ExtendedMediaTrackCapabilities;
      if (caps.zoom && preset >= caps.zoom.min && preset <= caps.zoom.max) {
        try {
          await track.applyConstraints({
            advanced: [{ zoom: preset } as ExtendedMediaTrackConstraintSet]
          });
          setActiveZoomPreset(preset);
          setDigitalZoomScale(1);
          return;
        } catch {
          // Lanjut digital zoom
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

  const enterPreviewWithPhoto = useCallback(
    (source: PendingReceiptPhoto['source'], previewUrl: string) => {
      stopCameraStream();
      setWalletPickerOpen(false);
      setGallerySheetOpen(false);
      setScanError('');
      setSaveError('');
      setSavedTransaction(null);
      setScanResult(null);
      resetPhotoEditState();
      setPendingPhoto({ source, previewUrl });
    },
    [resetPhotoEditState, stopCameraStream]
  );

  const savePhotoToHistory = useCallback(
    (item: DeviceGalleryItem, highResDataUrl: string) => {
      const sharpUrl = highResDataUrl || item.dataUrl;
      if (!sharpUrl) return;
      const entry: DeviceGalleryItem = {
        id: item.id.startsWith('hist-') ? item.id : `hist-${item.id}`,
        fileName: item.fileName,
        albumId: 'history',
        dataUrl: sharpUrl,
        pickedAt: Date.now(),
        isNativeAndroid: false
      };
      setHistoryGalleryItems((prev) => {
        const next = [
          entry,
          ...prev.filter((e) => e.id !== entry.id && e.dataUrl !== entry.dataUrl)
        ].slice(0, 12);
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
        const mapAlbums = (raw: Array<{ identifier?: string; name?: string }> = []) =>
          raw
            .filter((a) => Boolean(a?.identifier && a?.name))
            .map((a) => ({ id: String(a.identifier), label: String(a.name) }));

        if (isNativeAndroid) {
          if (!albumIdentifier || albumIdentifier === 'all') {
            await MyKasGallery.getAlbums()
              .then((r) => mountedRef.current && setAlbumChips(mapAlbums(r?.albums)))
              .catch(() => {});
          }
          const res = await MyKasGallery.getPhotos({
            albumId: albumIdentifier || 'all',
            limit: 42,
            maxSize: 320
          });
          const items = (res?.photos || [])
            .map((p, idx): DeviceGalleryItem | null => {
              const dataUrl = normalizeBase64Image(p.dataUrl || '');
              return dataUrl
                ? {
                    id: String(p.id || `android-photo-${idx}`),
                    fileName: p.fileName || `Foto_${idx + 1}.jpg`,
                    albumId: p.albumId || albumIdentifier || 'all',
                    dataUrl,
                    pickedAt: Date.now() - idx,
                    isNativeAndroid: true
                  }
                : null;
            })
            .filter((it): it is DeviceGalleryItem => it !== null);
          if (mountedRef.current) {
            setDeviceGalleryItems(items);
            setSelectedGalleryId(null);
          }
          return;
        }

        if (!albumIdentifier || albumIdentifier === 'all') {
          await Media.getAlbums()
            .then((r) => mountedRef.current && setAlbumChips(mapAlbums(r?.albums)))
            .catch(() => {});
        }
        const mediaRes = await Media.getMedias({
          quantity: 42,
          types: 'photos',
          thumbnailWidth: 360,
          thumbnailHeight: 480,
          thumbnailQuality: 82,
          ...(albumIdentifier && albumIdentifier !== 'all' ? { albumIdentifier } : {})
        });
        const items = (mediaRes?.medias || [])
          .map((m, idx): DeviceGalleryItem | null => {
            const dataUrl = normalizeBase64Image(m.data || '');
            return dataUrl
              ? {
                  id: m.identifier || `ios-photo-${idx}`,
                  fileName: m.identifier || `Foto_${idx + 1}.jpg`,
                  albumId: albumIdentifier || 'all',
                  dataUrl,
                  pickedAt: Date.now() - idx
                }
              : null;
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
        if (mountedRef.current) setGalleryLoading(false);
      }
    },
    [isNativeAndroid, supportsNativeMediaGrid, triggerSystemPhotoPicker]
  );

  const handleToggleFlash = async () => {
    triggerHaptic(10);
    if (!torchSupported) {
      showTemporaryHint(
        isID
          ? 'Flash tidak didukung pada kamera perangkat ini'
          : 'Flash is not supported on this device camera'
      );
      return;
    }
    const nextFlash = !flashOn;
    const failMsg = isID
      ? 'Gagal mengaktifkan lampu flash'
      : 'Failed to toggle camera flash';
    try {
      if (nativeCameraActiveRef.current) {
        await MyKasCamera.setTorch({ enabled: nextFlash });
      } else {
        const track = streamRef.current?.getVideoTracks()[0];
        if (!track) return;
        await track.applyConstraints({
          advanced: [{ torch: nextFlash } as ExtendedMediaTrackConstraintSet]
        });
      }
      setFlashOn(nextFlash);
    } catch {
      showTemporaryHint(failMsg);
    }
  };

  const resetToLiveCamera = useCallback(() => {
    if (isScanning || submittingSave) return;
    triggerHaptic(8);
    closingRef.current = false;
    setIsClosing(false);
    setPhotoViewerOpen(false);
    setPhotoViewerZoomed(false);
    setResultSheetDragY(0);
    setResultSheetDragging(false);
    setResultEditSheet(null);
    setSavedTransaction(null);
    setSaveError('');
    setResultRoutineChoice(null);
    setScanResult(null);
    setPendingPhoto(null);
    setWalletPickerOpen(false);
    setScanError('');
    setIsScanning(false);
    resetPhotoEditState();
    void startCameraStream();
  }, [isScanning, resetPhotoEditState, startCameraStream, submittingSave]);

  const handleExitAfterSave = useCallback(() => {
    triggerHaptic(8);
    deferStopCameraDuringExit();
    if (onDoneNavigate) {
      onDoneNavigate();
    } else {
      onBack?.();
    }
  }, [deferStopCameraDuringExit, onBack, onDoneNavigate]);

  // Global Back Handler Prioritas 1 (LIFO bertingkat)
  useBackAction(photoViewerOpen, closePhotoViewerSmooth);
  useBackAction(isSavedMode && !helpSheetOpen, resetToLiveCamera);
  useBackAction(
    isResultMode && !photoViewerOpen && resultEditSheet === null && !helpSheetOpen,
    resetToLiveCamera
  );
  useBackAction(
    walletPickerOpen &&
      pendingPhoto === null &&
      !scanResult &&
      !savedTransaction &&
      !helpSheetOpen,
    () => {
      triggerHaptic(6);
      setWalletPickerOpen(false);
    }
  );
  useBackAction(
    cropModeOpen && pendingPhoto !== null && !isScanning && !scanResult && !savedTransaction,
    () => {
      triggerHaptic(8);
      setCropModeOpen(false);
    }
  );
  useBackAction(
    adjustModeOpen && pendingPhoto !== null && !isScanning && !scanResult && !savedTransaction,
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
      !savedTransaction &&
      !helpSheetOpen,
    resetToLiveCamera
  );

  useEffect(() => {
    if (!initialCapture || consumedCaptureIdRef.current === initialCapture.id) return;
    consumedCaptureIdRef.current = initialCapture.id;
    const captureFile = initialCapture.file;
    onConsumeInitialCapture?.();
    let cancelled = false;
    void readBlobAsDataUrl(captureFile).then((previewUrl) => {
      if (!cancelled && previewUrl) enterPreviewWithPhoto(captureFile, previewUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [enterPreviewWithPhoto, initialCapture, onConsumeInitialCapture]);

  const handleCaptureShutter = async () => {
    if (isScanning) return;
    triggerHaptic(14);
    setWalletPickerOpen(false);

    if (nativeCameraActiveRef.current && cameraReady) {
      try {
        const res = await MyKasCamera.capturePhoto();
        const dataUrl = normalizeBase64Image(res?.dataUrl || '');
        if (dataUrl) {
          enterPreviewWithPhoto(dataUrl, dataUrl);
          return;
        }
      } catch {
        showTemporaryHint(
          isID
            ? 'Gagal mengambil foto dari kamera, silakan coba lagi'
            : 'Failed to capture photo, please try again'
        );
        return;
      }
    }

    const videoEl = videoRef.current;
    if (cameraReady && videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      const vfRect = (cameraBoundsRef.current || viewfinderRef.current)?.getBoundingClientRect();
      const targetAspect =
        vfRect?.width && vfRect.height ? vfRect.width / vfRect.height : vw / vh;
      const baseW = vw / vh > targetAspect ? vh * targetAspect : vw;
      const baseH = vw / vh > targetAspect ? vh : vw / targetAspect;
      const zoomFactor = Math.max(1, digitalZoomScale);
      const srcW = baseW / zoomFactor;
      const srcH = baseH / zoomFactor;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(srcW));
      canvas.height = Math.max(1, Math.round(srcH));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(
          videoEl,
          (vw - srcW) / 2,
          (vh - srcH) / 2,
          srcW,
          srcH,
          0,
          0,
          canvas.width,
          canvas.height
        );
        enterPreviewWithPhoto(canvas, canvas.toDataURL('image/jpeg', 0.92));
        return;
      }
    }

    showTemporaryHint(
      isID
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
    if (supportsNativeMediaGrid) void loadNativeGalleryPhotos(albumId);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || isScanning) return;

    triggerHaptic(12);
    const wasSheetOpen = gallerySheetOpen;
    const now = Date.now();
    const added: DeviceGalleryItem[] = [];
    for (let idx = 0; idx < files.length; idx++) {
      const dataUrl = await compressFileToDataUrl(files[idx]);
      if (dataUrl) {
        added.push({
          id: `dev-img-${now}-${idx}`,
          fileName: files[idx].name || `Foto_${idx + 1}.jpg`,
          albumId: 'all',
          dataUrl,
          pickedAt: now - idx
        });
      }
    }

    if (added.length === 0) {
      setScanError(
        isID
          ? 'Gagal memuat foto dari perangkat. Silakan coba lagi.'
          : 'Failed to load photo from device. Please try again.'
      );
      return;
    }

    setHistoryGalleryItems((prev) => {
      const merged = [...added, ...prev].slice(0, 12);
      persistDeviceGallery(merged);
      return merged;
    });
    setDeviceGalleryItems((prev) => [...added, ...prev].slice(0, 12));

    if (!wasSheetOpen && added.length === 1) {
      enterPreviewWithPhoto(added[0].dataUrl, added[0].dataUrl);
      return;
    }
    setSelectedGalleryId(added[0].id);
    setGalleryPermissionDenied(false);
    setGallerySheetOpen(true);
  };

  const displayedGalleryItems =
    activeAlbumId === 'history' ? historyGalleryItems : deviceGalleryItems;
  const selectedGalleryItem = useMemo(
    () => displayedGalleryItems.find((it) => it.id === selectedGalleryId) || null,
    [displayedGalleryItems, selectedGalleryId]
  );

  const handleConfirmGalleryPhoto = async () => {
    if (!selectedGalleryItem || isScanning || confirmingGalleryPhoto) return;
    triggerHaptic(12);
    setConfirmingGalleryPhoto(true);
    let finalDataUrl = selectedGalleryItem.dataUrl;
    if (isNativeAndroid && selectedGalleryItem.isNativeAndroid) {
      try {
        const fullRes = await MyKasGallery.getFullPhoto({ id: selectedGalleryItem.id });
        const norm = normalizeBase64Image(fullRes?.dataUrl || '');
        if (norm) finalDataUrl = norm;
      } catch {
        // Fallback aman ke thumbnail
      }
    }
    savePhotoToHistory(selectedGalleryItem, finalDataUrl);
    if (!mountedRef.current) return;
    setConfirmingGalleryPhoto(false);
    enterPreviewWithPhoto(finalDataUrl, finalDataUrl);
  };

  const cropFrameDims = useMemo(() => {
    const isQuarter = rotationDeg === 90 || rotationDeg === 270;
    const imgAspect =
      (isQuarter ? naturalDims.h : naturalDims.w) /
      Math.max(1, isQuarter ? naturalDims.w : naturalDims.h);
    const stageW = Math.max(120, cropStageSize.w);
    const stageH = Math.max(120, cropStageSize.h);
    return imgAspect > stageW / stageH
      ? { w: stageW, h: Math.max(80, Math.round(stageW / imgAspect)) }
      : { w: Math.max(80, Math.round(stageH * imgAspect)), h: stageH };
  }, [cropStageSize.h, cropStageSize.w, naturalDims.h, naturalDims.w, rotationDeg]);

  const applyAspectPresetToCropRect = useCallback(
    (preset: CropAspectPreset) => {
      setCropAspect(preset);
      if (preset === 'free') {
        setCropRect(DEFAULT_CROP_RECT);
        return;
      }
      const targetRatio = preset === '3:4' ? 3 / 4 : preset === '4:5' ? 4 / 5 : 1;
      const normRatio = targetRatio / (cropFrameDims.w / Math.max(1, cropFrameDims.h));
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

  const handleCropPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    handle: CropDragHandle
  ) => {
    e.stopPropagation();
    cropFrameRef.current?.setPointerCapture(e.pointerId);
    cropDragRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRect: { ...cropRect }
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = cropDragRef.current;
    const bounds = cropFrameRef.current?.getBoundingClientRect();
    if (!drag || !bounds || bounds.width <= 0 || bounds.height <= 0) return;

    const dx = (e.clientX - drag.startClientX) / bounds.width;
    const dy = (e.clientY - drag.startClientY) / bounds.height;
    const s = drag.startRect;
    if (drag.handle === 'move') {
      setCropRect({
        ...s,
        x: Math.max(0, Math.min(1 - s.width, s.x + dx)),
        y: Math.max(0, Math.min(1 - s.height, s.y + dy))
      });
      return;
    }

    let left = s.x;
    let top = s.y;
    let right = s.x + s.width;
    let bottom = s.y + s.height;
    if (drag.handle.includes('w')) left = Math.max(0, Math.min(right - MIN_CROP_FRACTION, s.x + dx));
    if (drag.handle.includes('e')) right = Math.min(1, Math.max(left + MIN_CROP_FRACTION, right + dx));
    if (drag.handle.includes('n')) top = Math.max(0, Math.min(bottom - MIN_CROP_FRACTION, s.y + dy));
    if (drag.handle.includes('s')) bottom = Math.min(1, Math.max(top + MIN_CROP_FRACTION, bottom + dy));

    setCropRect({
      x: left,
      y: top,
      width: Math.max(MIN_CROP_FRACTION, right - left),
      height: Math.max(MIN_CROP_FRACTION, bottom - top)
    });
  };

  const handleCropPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    cropDragRef.current = null;
    if (cropFrameRef.current?.hasPointerCapture(e.pointerId)) {
      cropFrameRef.current.releasePointerCapture(e.pointerId);
    }
  };

  const handleApplyCrop = useCallback(async () => {
    if (!pendingPhoto) return;
    triggerHaptic(10);
    const img = await loadHtmlImage(pendingPhoto.previewUrl);
    if (img) {
      const natW = img.naturalWidth || 800;
      const natH = img.naturalHeight || 1060;
      const isQuarter = rotationDeg === 90 || rotationDeg === 270;
      const rotW = isQuarter ? natH : natW;
      const rotH = isQuarter ? natW : natH;

      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = rotW;
      rotCanvas.height = rotH;
      const rotCtx = rotCanvas.getContext('2d');
      if (rotCtx) {
        rotCtx.save();
        rotCtx.translate(rotW / 2, rotH / 2);
        rotCtx.rotate((rotationDeg * Math.PI) / 180);
        rotCtx.drawImage(img, -natW / 2, -natH / 2, natW, natH);
        rotCtx.restore();

        const sx = Math.max(0, Math.round(cropRect.x * rotW));
        const sy = Math.max(0, Math.round(cropRect.y * rotH));
        const sw = Math.max(24, Math.min(rotW - sx, Math.round(cropRect.width * rotW)));
        const sh = Math.max(24, Math.min(rotH - sy, Math.round(cropRect.height * rotH)));
        const scale = Math.min(1, 1600 / Math.max(sw, sh));

        const outCanvas = document.createElement('canvas');
        outCanvas.width = Math.max(1, Math.round(sw * scale));
        outCanvas.height = Math.max(1, Math.round(sh * scale));
        const outCtx = outCanvas.getContext('2d');
        if (outCtx) {
          outCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);
          const croppedUrl = outCanvas.toDataURL('image/jpeg', 0.92);
          setPendingPhoto((prev) => (prev ? { ...prev, previewUrl: croppedUrl } : prev));
        }
      }
    }
    setRotationDeg(0);
    setCropRect(DEFAULT_CROP_RECT);
    setCropAspect('free');
    setCropModeOpen(false);
  }, [cropRect, pendingPhoto, rotationDeg]);

  const updateSplitAtClientX = useCallback((clientX: number) => {
    const rect = splitContainerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    setSplitPercent(
      Math.max(8, Math.min(92, Math.round(((clientX - rect.left) / rect.width) * 100)))
    );
  }, []);

  const renderFinalProcessedImage = useCallback(
    async (photo: PendingReceiptPhoto): Promise<string> => {
      if (typeof document === 'undefined') return photo.previewUrl;
      const img = await loadHtmlImage(photo.previewUrl);
      if (!img) return photo.previewUrl;
      const natW = img.naturalWidth || 800;
      const natH = img.naturalHeight || 1060;
      const isQuarter = rotationDeg === 90 || rotationDeg === 270;
      const outW = isQuarter ? natH : natW;
      const outH = isQuarter ? natW : natH;
      const scale = Math.min(1, 1600 / Math.max(outW, outH));

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(outW * scale));
      canvas.height = Math.max(1, Math.round(outH * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return photo.previewUrl;

      ctx.filter = buildPhotoCssFilter(appliedAdjustments);
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotationDeg * Math.PI) / 180);
      const drawW = isQuarter ? canvas.height : canvas.width;
      const drawH = isQuarter ? canvas.width : canvas.height;
      ctx.drawImage(img, 0, 0, natW, natH, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
      return canvas.toDataURL('image/jpeg', 0.92);
    },
    [appliedAdjustments, rotationDeg]
  );

  const handleStartProcessScan = async () => {
    if (!pendingPhoto || isScanning) return;
    triggerHaptic(14);
    setScanError('');
    setSaveError('');
    setSavedTransaction(null);
    setScanResult(null);
    setIsScanning(true);

    try {
      const processedUrl = await renderFinalProcessedImage(pendingPhoto);
      setPendingPhoto((prev) => (prev ? { ...prev, previewUrl: processedUrl } : prev));
      const result = await scanReceiptHybrid(processedUrl);
      setPendingPhoto((prev) =>
        prev ? { ...prev, previewUrl: result.previewDataUrl } : prev
      );

      const detectedAmt = Math.max(0, Math.round(result.amount || 0));
      const rawMerchant = (result.merchantName || result.note || '').trim();
      const hasMerchant = Boolean(rawMerchant) && rawMerchant !== 'Struk Belanja';
      const isNonReceipt = detectedAmt <= 0 && !hasMerchant;

      setResultAmount(detectedAmt);
      setResultDateISO(result.dateISO || getRelativeDateISO(0));
      setResultCategoryKey(isNonReceipt ? '' : result.categoryKey || 'shopping');
      setResultRoutineChoice(null);
      setResultNote(isNonReceipt ? '' : hasMerchant ? rawMerchant : '');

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
        isID
          ? 'Foto struk gagal diproses. Coba ulangi atau pilih foto lain.'
          : 'Failed to process receipt photo. Try again or pick another photo.'
      );
    }
  };

  const requiresRoutineDecision = matchingRoutineItems.length > 0;
  const isRoutineUnselected =
    requiresRoutineDecision && resultRoutineChoice === null;
  const isInsufficientBalance =
    Boolean(selectedWallet) && resultAmount > (selectedWallet?.balance ?? 0);
  const canSaveTransaction =
    Boolean(selectedWallet) &&
    resultAmount > 0 &&
    Boolean(selectedCategoryObj) &&
    !isRoutineUnselected &&
    !isInsufficientBalance &&
    !submittingSave;

  const handleSaveScannedTransaction = async () => {
    if (!scanResult || !selectedWallet || !selectedCategoryObj || !canSaveTransaction) {
      triggerHaptic([24, 34, 24]);
      return;
    }

    triggerHaptic(12);
    setSaveError('');

    const fallbackMerchant =
      scanResult.merchantName && scanResult.merchantName !== 'Struk Belanja'
        ? scanResult.merchantName
        : '';
    const cleanMerchant = resultNote.trim() || fallbackMerchant;
    if (cleanMerchant && cleanMerchant !== scanResult.merchantName) {
      rememberMerchant(scanResult.merchantKeys, cleanMerchant);
    }

    // Simpan langsung ke Firestore/lokal tanpa mampir ke CatatPage
    if (onSubmitTransaction) {
      setSubmittingSave(true);
      const payload: NewTransactionInput = {
        type: 'expense',
        amount: resultAmount,
        categoryKey: selectedCategoryObj.key,
        categoryLabel: selectedCategoryObj.label,
        walletId: selectedWallet.id,
        walletName: selectedWallet.name,
        routineId: selectedRoutineItem?.id,
        dateISO: resultDateISO,
        note: cleanMerchant
      };

      try {
        await onSubmitTransaction(payload);
        triggerHaptic([12, 30, 16]);
        setPhotoViewerOpen(false);
        setResultEditSheet(null);
        setSavedTransaction(payload);
      } catch (err: unknown) {
        triggerHaptic([28, 40, 28]);
        setSaveError(
          (err as { message?: string })?.message ||
            (isID
              ? 'Gagal menyimpan transaksi. Periksa koneksi Anda.'
              : 'Failed to save transaction. Check your connection.')
        );
      } finally {
        setSubmittingSave(false);
      }
      return;
    }

    const finalResult: ScannedReceiptResult = {
      ...scanResult,
      amount: resultAmount,
      categoryKey: resultCategoryKey as ReceiptCategoryKey,
      dateISO: resultDateISO,
      merchantName: cleanMerchant,
      note: cleanMerchant
    };
    const chosenWalletId = selectedWallet.id;
    deferStopCameraDuringExit();
    setPhotoViewerOpen(false);
    setResultEditSheet(null);
    setScanResult(null);
    onApplyReceipt?.(finalResult, chosenWalletId);
  };

  const handleHeaderBack = () => {
    if (photoViewerOpen) return closePhotoViewerSmooth();
    if (isSavedMode) return handleExitAfterSave();
    if (isResultMode || (isPreviewMode && !cropModeOpen && !adjustModeOpen)) {
      return resetToLiveCamera();
    }
    if (cropModeOpen) {
      triggerHaptic(8);
      return setCropModeOpen(false);
    }
    if (adjustModeOpen) {
      triggerHaptic(8);
      return setAdjustModeOpen(false);
    }
    triggerHaptic(10);
    deferStopCameraDuringExit();
    onBack?.();
  };

  const isAmountDetected = Boolean(scanResult && scanResult.amount > 0);
  const activeMetricMeta =
    ADJUST_METRICS.find((m) => m.key === activeAdjustMetric) || ADJUST_METRICS[0];
  const activeDraftVal = draftAdjustments[activeAdjustMetric];

  const headerTitle = isSavedMode
    ? isID ? 'Transaksi Tersimpan' : 'Transaction Saved'
    : photoViewerOpen
      ? isID ? 'Lihat Foto' : 'View Photo'
      : isResultMode
        ? isID ? 'Hasil Scan Struk' : 'Receipt Scan Result'
        : cropModeOpen
          ? isID ? 'Potong Foto' : 'Crop Photo'
          : adjustModeOpen
            ? isID ? 'Sesuaikan Foto' : 'Adjust Photo'
            : isPreviewMode
              ? isID ? 'Pratinjau Foto' : 'Photo Preview'
              : isID ? 'Scan Struk' : 'Scan Receipt';

  const scanTipsList =
    isResultMode && !isAmountDetected
      ? isID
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
      : isID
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

  const renderedAlbumChips = useMemo<GalleryAlbumChip[]>(
    () => [
      { id: 'all', label: isID ? 'Semua' : 'All' },
      { id: 'history', label: isID ? 'Riwayat' : 'History' },
      ...albumChips
    ],
    [albumChips, isID]
  );

  const datePresets = useMemo(
    () => [
      { iso: getRelativeDateISO(0), label: isID ? 'Hari Ini' : 'Today' },
      { iso: getRelativeDateISO(-1), label: isID ? 'Kemarin' : 'Yesterday' },
      { iso: getRelativeDateISO(-2), label: isID ? '2 Hari Lalu' : '2 Days Ago' },
      { iso: getRelativeDateISO(-3), label: isID ? '3 Hari Lalu' : '3 Days Ago' },
      { iso: getRelativeDateISO(-7), label: isID ? '1 Minggu Lalu' : '1 Week Ago' }
    ],
    [isID]
  );

  const renderCategoryIcon = (
    cat: ScanCategoryOption,
    sizeClass = 'w-[calc(42*var(--u))] h-[calc(42*var(--u))]',
    bgClass = 'bg-white',
    fallbackIconClass = 'w-[calc(19*var(--u))] h-[calc(19*var(--u))]'
  ) => {
    const showImage = Boolean(cat.imageSrc) && !brokenCategoryIcons[cat.key];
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
              setBrokenCategoryIcons((prev) => ({ ...prev, [cat.key]: true }))
            }
            className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
          />
        </span>
      );
    }
    const IconComp = cat.Icon;
    return (
      <span
        className={`${sizeClass} rounded-[calc(8*var(--u))] ${cat.iconBg} ${cat.iconText} flex items-center justify-center shrink-0`}
      >
        <IconComp className={fallbackIconClass} strokeWidth={2} />
      </span>
    );
  };

  // Urutan: Tanggal Transaksi -> Wallet -> Kategori -> Pos Rutin (jika ada) -> Catatan
  const renderDetailRowsCard = () => {
    const rows: Array<{
      key: ResultEditSheetType;
      Icon: IconCompType;
      label: string;
      right: React.ReactNode;
      rightMaxCls?: string;
    }> = [
      {
        key: 'date',
        Icon: Calendar,
        label: isID ? 'Tanggal Transaksi' : 'Transaction Date',
        right: (
          <span className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] tabular-nums truncate">
            {formatReceiptDateDisplay(resultDateISO, language)}
          </span>
        )
      },
      {
        key: 'wallet',
        Icon: Wallet,
        label: 'Wallet',
        right: (
          <>
            {selectedWallet && (
              <WalletLogoAvatar
                wallet={selectedWallet}
                sizeClass="w-[calc(24*var(--u))] h-[calc(24*var(--u))]"
                bgClass="bg-[#FAFAFA]"
              />
            )}
            <span
              className={`text-[calc(13*var(--u))] font-semibold truncate ${
                isInsufficientBalance ? 'text-[#BF0B2C]' : 'text-[#0F172A]'
              }`}
            >
              {selectedWallet ? selectedWallet.name : '-'}
            </span>
          </>
        )
      },
      {
        key: 'category',
        Icon: Tag,
        label: isID ? 'Kategori' : 'Category',
        right: (
          <>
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
                : isID
                  ? 'Pilih kategori'
                  : 'Select category'}
            </span>
          </>
        )
      },
      ...(requiresRoutineDecision
        ? [
            {
              key: 'routine' as ResultEditSheetType,
              Icon: Repeat,
              label: isID ? 'Pos Rutin' : 'Routine Item',
              rightMaxCls: 'max-w-[58%]',
              right: selectedRoutineItem ? (
                <>
                  <span className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] truncate">
                    {selectedRoutineItem.name}
                  </span>
                  <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#F1F5F9] text-[#475569] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                    {ROUTINE_FREQ_LABELS[selectedRoutineItem.frequency][language]}
                  </span>
                </>
              ) : resultRoutineChoice === NON_ROUTINE_CHOICE ? (
                <span className="text-[calc(13*var(--u))] font-semibold text-[#475569] truncate">
                  {isID ? 'Bukan Pos Rutin' : 'Non-Routine'}
                </span>
              ) : (
                <span className="text-[calc(13*var(--u))] font-semibold text-[#BF0B2C] truncate">
                  {isID ? 'Pilih Pos Rutin' : 'Select Routine Item'}
                </span>
              )
            }
          ]
        : []),
      {
        key: 'note',
        Icon: FileText,
        label: isID ? 'Catatan' : 'Note',
        rightMaxCls: 'max-w-[56%]',
        right: (
          <span
            className={`text-[calc(13*var(--u))] truncate ${
              resultNote
                ? 'font-semibold text-[#0F172A]'
                : 'font-medium text-[#94A3B8]'
            }`}
          >
            {resultNote || (isID ? 'Tambah catatan' : 'Add note')}
          </span>
        )
      }
    ];

    return (
      <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden divide-y divide-[#F1F5F9]">
        {rows.map(({ key, Icon, label, right, rightMaxCls }) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              triggerHaptic(8);
              if (key === 'note') setDraftNoteText(resultNote);
              setResultEditSheet(key);
            }}
            className="w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:bg-[#FAFAFA]"
          >
            <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
              <Icon
                className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#730217] shrink-0"
                strokeWidth={2}
              />
              <span className="text-[calc(13*var(--u))] font-medium text-[#0F172A]">
                {label}
              </span>
            </div>
            <div
              className={`flex items-center gap-[calc(6*var(--u))] min-w-0 ${rightMaxCls || ''}`}
            >
              {right}
              <ChevronRight
                className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0"
                strokeWidth={2}
              />
            </div>
          </button>
        ))}
      </div>
    );
  };

  const renderResultAlerts = () => (
    <>
      {isInsufficientBalance && selectedWallet && (
        <div
          role="alert"
          className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-start gap-[calc(10*var(--u))]"
        >
          <AlertTriangle
            className="w-[calc(18*var(--u))] h-[calc(18*var(--u))] text-[#BF0B2C] shrink-0 mt-[calc(1*var(--u))]"
            strokeWidth={2.1}
          />
          <p className="text-[calc(12*var(--u))] text-[#475569] leading-[1.45]">
            {isID ? (
              <>
                Saldo Wallet <strong className="text-[#0F172A]">{selectedWallet.name}</strong> ({formatIDR(selectedWallet.balance)}) tidak cukup untuk transaksi {formatIDR(resultAmount)}.
              </>
            ) : (
              <>
                Wallet <strong className="text-[#0F172A]">{selectedWallet.name}</strong> balance ({formatIDR(selectedWallet.balance)}) is insufficient for {formatIDR(resultAmount)}.
              </>
            )}
          </p>
        </div>
      )}

      {saveError && (
        <div className="rounded-[calc(10*var(--u))] bg-[#BF0B2C]/10 px-[calc(13*var(--u))] py-[calc(10*var(--u))] text-[#BF0B2C] flex items-center gap-[calc(8*var(--u))] text-[calc(12*var(--u))] font-medium">
          <AlertCircle className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] shrink-0" />
          <span>{saveError}</span>
        </div>
      )}
    </>
  );

  const renderResultFooter = (bgClass: string) => (
    <div
      style={{ paddingBottom: 'calc(20 * var(--u) + var(--sab))' }}
      className={`shrink-0 ${bgClass} px-[calc(16*var(--u))] pt-[calc(10*var(--u))] grid grid-cols-2 gap-[calc(10*var(--u))]`}
    >
      <button
        type="button"
        disabled={submittingSave}
        onClick={resetToLiveCamera}
        className={`h-[calc(46*var(--u))] ${BTN_OUTLINE_CLS} flex items-center justify-center gap-[calc(6*var(--u))] disabled:opacity-45`}
      >
        <RotateCw
          className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
          strokeWidth={2.2}
        />
        <span>{isID ? 'Scan Ulang' : 'Scan Again'}</span>
      </button>

      <button
        type="button"
        disabled={!canSaveTransaction}
        onClick={() => void handleSaveScannedTransaction()}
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
          {submittingSave
            ? t.common.loading
            : isID
              ? 'Simpan Transaksi'
              : 'Save Transaction'}
        </span>
      </button>
    </div>
  );

  const previewTools: ReadonlyArray<{
    key: string;
    label: string;
    Icon: IconCompType;
    onClick: () => void;
  }> = [
    {
      key: 'crop',
      label: isID ? 'Potong' : 'Crop',
      Icon: Crop,
      onClick: () => {
        if (isScanning) return;
        triggerHaptic(8);
        setCropAspect('free');
        setCropRect(DEFAULT_CROP_RECT);
        setCropModeOpen(true);
      }
    },
    {
      key: 'rotate',
      label: isID ? 'Putar' : 'Rotate',
      Icon: RotateCw,
      onClick: () => {
        if (isScanning) return;
        triggerHaptic(8);
        setRotationDeg((prev) => (prev + 90) % 360);
      }
    },
    {
      key: 'adjust',
      label: isID ? 'Sesuaikan' : 'Adjust',
      Icon: SlidersHorizontal,
      onClick: () => {
        if (isScanning) return;
        triggerHaptic(8);
        setDraftAdjustments({ ...appliedAdjustments });
        setActiveAdjustMetric('brightness');
        setSplitPercent(50);
        setAdjustModeOpen(true);
      }
    },
    {
      key: 'delete',
      label: isID ? 'Hapus' : 'Delete',
      Icon: Trash2,
      onClick: resetToLiveCamera
    }
  ];

  const isTransparentCameraBg =
    nativeCameraActive &&
    cameraReady &&
    !isClosing &&
    !isPreviewMode &&
    !isResultMode &&
    !isSavedMode &&
    !photoViewerOpen;

  const isVideoVisible = cameraReady && !isClosing;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={`relative h-dvh w-full flex justify-center select-none overscroll-y-none overflow-hidden ${
        isTransparentCameraBg
          ? 'bg-transparent text-white'
          : 'bg-[#0F172A] text-white'
      }`}
    >
      <style>{`
        @keyframes mykasFocusPulse {
          0% { transform: translate3d(-50%, -50%, 0) scale(1.32); opacity: 0.2; }
          35% { transform: translate3d(-50%, -50%, 0) scale(0.95); opacity: 1; }
          65% { transform: translate3d(-50%, -50%, 0) scale(1); opacity: 0.95; }
          100% { transform: translate3d(-50%, -50%, 0) scale(1); opacity: 0; }
        }
        @keyframes mykasDotWave {
          0%, 80%, 100% { transform: translate3d(0, 0, 0) scale(0.88); opacity: 0.52; }
          40% { transform: translate3d(0, -5px, 0) scale(1.15); opacity: 1; }
        }
        .mykas-focus-ring { animation: mykasFocusPulse 1.15s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .mykas-dot-wave { animation: mykasDotWave 1.15s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        video::-webkit-media-controls,
        video::-webkit-media-controls-panel,
        video::-webkit-media-controls-play-button,
        video::-webkit-media-controls-start-playback-button,
        video::-webkit-media-controls-overlay-play-button,
        video::-webkit-media-controls-enclosure {
          display: none !important;
          opacity: 0 !important;
          -webkit-appearance: none !important;
          pointer-events: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .mykas-focus-ring { animation: none; transform: translate3d(-50%, -50%, 0) scale(1); opacity: 0.9; }
          .mykas-dot-wave { animation: none; transform: none; opacity: 0.95; }
        }
      `}</style>

      {/* Top Bleed Maroon Solid Anti Garis Putih Status Bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none z-30"
      />

      <div
        className={`relative w-full max-w-[680px] h-dvh overflow-hidden flex flex-col ${
          isPreviewMode || isResultMode || isSavedMode || photoViewerOpen
            ? 'bg-[#FAFAFA] text-[#0F172A]'
            : isTransparentCameraBg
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
              disabled={isScanning || submittingSave}
              onClick={handleHeaderBack}
              aria-label={isID ? 'Kembali' : 'Back'}
              className="p-[calc(3*var(--u))] -ml-[calc(3*var(--u))] text-white disabled:opacity-45 transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
            >
              <ArrowLeft
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                strokeWidth={2.2}
              />
            </button>

            <h1 className="text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] text-white truncate">
              {headerTitle}
            </h1>
          </div>

          {(cropModeOpen || adjustModeOpen) &&
          !isResultMode &&
          !isSavedMode &&
          !photoViewerOpen ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                if (cropModeOpen) {
                  setCropAspect('free');
                  setCropRect(DEFAULT_CROP_RECT);
                } else {
                  setDraftAdjustments(DEFAULT_ADJUSTMENTS);
                  setSplitPercent(50);
                }
              }}
              className="flex items-center gap-[calc(5*var(--u))] text-white text-[calc(13*var(--u))] font-semibold transition-transform duration-200 active:scale-95 shrink-0"
            >
              <span>Reset</span>
              <RotateCcw
                className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                strokeWidth={2.1}
              />
            </button>
          ) : !photoViewerOpen && !isSavedMode ? (
            <button
              type="button"
              disabled={isScanning || submittingSave}
              onClick={() => {
                triggerHaptic(8);
                setHelpSheetOpen(true);
              }}
              aria-label={isID ? 'Tips Scan Struk' : 'Receipt Scan Tips'}
              className="p-[calc(3*var(--u))] -mr-[calc(3*var(--u))] text-white disabled:opacity-45 transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
            >
              <HelpCircle
                className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                strokeWidth={2}
              />
            </button>
          ) : null}
        </header>

        {/* 1B. Layar Konfirmasi Berhasil Disimpan Langsung */}
        {isSavedMode && savedTransaction ? (
          <div
            style={{ paddingBottom: 'calc(24 * var(--u) + var(--sab))' }}
            className="flex-1 min-h-0 overflow-y-auto px-[calc(16*var(--u))] pt-[calc(18*var(--u))]"
          >
            <section className="animate-mk-enter bg-white rounded-[calc(10*var(--u))] p-[calc(22*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-center space-y-[calc(16*var(--u))]">
              <div className="w-[calc(60*var(--u))] h-[calc(60*var(--u))] rounded-full bg-[#059669]/12 text-[#059669] flex items-center justify-center mx-auto">
                <CheckCircle2
                  className="w-[calc(32*var(--u))] h-[calc(32*var(--u))]"
                  strokeWidth={2.2}
                />
              </div>

              <div>
                <h2 className="text-[calc(18*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
                  {t.catat.savedSuccess}
                </h2>
                <p className="text-[calc(25*var(--u))] font-bold text-[#730217] tracking-[-0.025em] mt-[calc(6*var(--u))] tabular-nums">
                  {formatIDR(savedTransaction.amount)}
                </p>
              </div>

              <div className="rounded-[calc(8*var(--u))] bg-[#FAFAFA] p-[calc(13*var(--u))] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))] text-left">
                {[
                  {
                    label: isID ? 'Tanggal Transaksi' : 'Transaction Date',
                    value: formatReceiptDateDisplay(
                      savedTransaction.dateISO,
                      language
                    ),
                    cls: 'tabular-nums'
                  },
                  {
                    label: 'Wallet',
                    value: savedTransaction.walletName
                  },
                  {
                    label: isID ? 'Kategori' : 'Category',
                    value: savedTransaction.categoryLabel[language]
                  },
                  ...(savedTransaction.routineId
                    ? [
                        {
                          label: isID ? 'Pos Rutin' : 'Routine Item',
                          value:
                            routineItems.find(
                              (r) => r.id === savedTransaction.routineId
                            )?.name || '-'
                        }
                      ]
                    : []),
                  ...(savedTransaction.note
                    ? [
                        {
                          label: isID ? 'Catatan' : 'Note',
                          value: savedTransaction.note,
                          cls: 'truncate max-w-[60%]'
                        }
                      ]
                    : [])
                ].map(({ label, value, cls }) => (
                  <div
                    key={label}
                    className="flex justify-between gap-[calc(12*var(--u))]"
                  >
                    <span className="text-[#64748B]">{label}</span>
                    <span
                      className={`font-semibold text-[#0F172A] ${cls || ''}`}
                    >
                      {value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-[calc(8*var(--u))] pt-[calc(4*var(--u))]">
                <button
                  type="button"
                  onClick={resetToLiveCamera}
                  className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
                >
                  {isID ? 'Scan Struk Lagi' : 'Scan Another Receipt'}
                </button>
                <button
                  type="button"
                  onClick={handleExitAfterSave}
                  className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
                >
                  {isID ? 'Kembali ke Beranda' : 'Back to Home'}
                </button>
              </div>
            </section>
          </div>
        ) : isResultMode && scanResult ? (
          /* 2. Layar Terpadu Hasil Scan Struk & Lihat Foto (GPU-Only 60fps, Zero Flash) */
          <div className="relative flex-1 min-h-0 bg-[#FAFAFA] text-[#0F172A] overflow-hidden">
            <div
              ref={resultCollapsedSlotRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[calc(16*var(--u))] top-[calc(12*var(--u))] h-[calc(210*var(--u))]"
            />

            {/* Lapisan 1: Stage Foto Penuh */}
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
                      ? isID ? 'Perkecil' : 'Zoom Out'
                      : isID ? 'Perbesar' : 'Zoom In'}
                  </span>
                </button>
              </div>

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
                      {isID ? 'Foto struk berhasil diambil' : 'Receipt photo captured'}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] text-[#64748B] leading-snug">
                      {isID ? 'Klik gambar untuk memperbesar.' : 'Tap image to zoom in.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={closePhotoViewerSmooth}
                  className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold transition-[transform,background-color] duration-200 active:scale-[0.98]"
                >
                  {isID ? 'Tutup' : 'Close'}
                </button>
              </div>
            </div>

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
              <span>{isID ? 'Lihat Foto' : 'View Photo'}</span>
            </button>

            {/* Lapisan 2: Sheet Hasil Scan Struk */}
            <div
              ref={resultSheetContainerRef}
              style={{
                transform: `translate3d(0, ${sheetTranslateY.toFixed(1)}px, 0)`,
                opacity: photoViewerOpen && !resultSheetDragging ? 0 : 1,
                transition: resultSheetDragging
                  ? 'none'
                  : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease-out'
              }}
              className={`absolute inset-x-0 top-[calc(234*var(--u))] bottom-0 z-20 flex flex-col will-change-[transform,opacity] rounded-t-[calc(18*var(--u))] ${
                isAmountDetected
                  ? 'bg-white shadow-[0_-2px_12px_rgba(15,23,42,0.06)]'
                  : 'bg-[#FAFAFA] shadow-[0_-2px_12px_rgba(15,23,42,0.04)]'
              } ${photoViewerOpen && !resultSheetDragging ? 'pointer-events-none' : ''}`}
            >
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
                    {isID ? 'Hasil Scan Struk' : 'Receipt Scan Result'}
                  </h2>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-[calc(16*var(--u))] pt-[calc(2*var(--u))] pb-[calc(12*var(--u))]">
                {isAmountDetected ? (
                  <div className="space-y-[calc(14*var(--u))]">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        setDraftAmountValue(resultAmount);
                        setResultEditSheet('amount');
                      }}
                      className="w-full rounded-[calc(12*var(--u))] bg-[#FDF2F5] px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-200 active:scale-[0.985]"
                    >
                      <div className="flex items-center gap-[calc(12*var(--u))] min-w-0 flex-1">
                        <ReceiptText
                          className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] text-[#730217] shrink-0"
                          strokeWidth={1.6}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                            {isID ? 'Total Transaksi' : 'Total Transaction'}
                          </p>
                          <p className="text-[calc(22*var(--u))] font-bold tracking-[-0.025em] text-[#730217] leading-tight tabular-nums mt-[calc(3*var(--u))] truncate">
                            {formatIDR(resultAmount)}
                          </p>
                        </div>
                      </div>
                      <Pencil
                        className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] text-[#730217]/70 shrink-0"
                        strokeWidth={2}
                      />
                    </button>

                    {renderDetailRowsCard()}

                    {renderResultAlerts()}

                    <div className="rounded-[calc(10*var(--u))] bg-[#FEF5E7] px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-start gap-[calc(10*var(--u))]">
                      <Info
                        className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#B45309] shrink-0 mt-[calc(1*var(--u))]"
                        strokeWidth={2.1}
                      />
                      <p className="text-[calc(12*var(--u))] text-[#475569] leading-[1.45]">
                        {isID
                          ? 'Periksa kembali total transaksi dan detail lainnya. Pastikan sudah sesuai sebelum disimpan.'
                          : 'Double-check the total amount and other details before saving.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-[calc(12*var(--u))]">
                    <div className="rounded-[calc(12*var(--u))] bg-[#FEF5E7] px-[calc(14*var(--u))] py-[calc(13*var(--u))] flex items-center gap-[calc(12*var(--u))]">
                      <div className="w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-full bg-[#FDE6C4]/85 text-[#D97706] flex items-center justify-center shrink-0">
                        <AlertTriangle
                          className="w-[calc(21*var(--u))] h-[calc(21*var(--u))]"
                          strokeWidth={2.1}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[calc(13*var(--u))] font-semibold text-[#9A3412] leading-snug">
                          {isID ? 'Nominal Belum Terbaca' : 'Amount Not Detected'}
                        </p>
                        <p className="text-[calc(12*var(--u))] text-[#475569] leading-[1.45] mt-[calc(3*var(--u))]">
                          {isID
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
                        {isID ? 'Total Transaksi' : 'Total Transaction'}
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
                            if (num <= 999_999_999_999) setResultAmount(num);
                          }}
                          placeholder={
                            isID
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
                            aria-label={isID ? 'Hapus nominal' : 'Clear amount'}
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

                    {renderResultAlerts()}
                  </div>
                )}
              </div>

              {renderResultFooter(isAmountDetected ? 'bg-white' : 'bg-[#FAFAFA]')}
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
                style={{ width: `${cropFrameDims.w}px`, height: `${cropFrameDims.h}px` }}
                className="relative overflow-hidden touch-none select-none"
              >
                <img
                  src={pendingPhoto.previewUrl}
                  alt={isID ? 'Potong Foto' : 'Crop Photo'}
                  draggable={false}
                  style={{
                    filter: buildPhotoCssFilter(appliedAdjustments),
                    transform:
                      rotationDeg % 180 !== 0
                        ? `rotate(${rotationDeg}deg) scale(${cropFrameDims.h / Math.max(1, cropFrameDims.w)})`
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

                  {CROP_HANDLES.map(({ handle, boxCls, barCls }) => (
                    <div
                      key={handle}
                      onPointerDown={(e) => handleCropPointerDown(e, handle)}
                      className={`absolute flex items-center justify-center ${boxCls}`}
                    >
                      <span className={barCls} />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="shrink-0 grid grid-cols-4 gap-[calc(8*var(--u))]">
              {CROP_ASPECT_CHIPS.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    applyAspectPresetToCropRect(chip.key);
                  }}
                  className={`h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] text-[calc(12*var(--u))] font-semibold transition-[transform,background-color,color] duration-200 active:scale-95 ${
                    cropAspect === chip.key
                      ? 'bg-[#730217] text-white'
                      : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  {isID ? chip.id : chip.en}
                </button>
              ))}
            </div>

            <div className="shrink-0 grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setCropModeOpen(false);
                }}
                className={`h-[calc(44*var(--u))] ${BTN_OUTLINE_CLS}`}
              >
                {isID ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleApplyCrop()}
                className={`h-[calc(44*var(--u))] ${BTN_PRIMARY_CLS}`}
              >
                {isID ? 'Terapkan' : 'Apply'}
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
                e.currentTarget.setPointerCapture(e.pointerId);
                updateSplitAtClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (draggingSplitRef.current) updateSplitAtClientX(e.clientX);
              }}
              onPointerUp={(e) => {
                draggingSplitRef.current = false;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }}
              className="relative flex-1 min-h-0 w-full rounded-[calc(14*var(--u))] overflow-hidden bg-[#161210] shadow-[0_1px_4px_rgba(15,23,42,0.06)] touch-none"
            >
              <img
                src={pendingPhoto.previewUrl}
                alt={isID ? 'Sesudah' : 'After'}
                draggable={false}
                style={{
                  filter: buildPhotoCssFilter(draftAdjustments),
                  transform: `rotate(${rotationDeg}deg)`
                }}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              />

              <div
                style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                className="absolute inset-0 pointer-events-none"
              >
                <img
                  src={pendingPhoto.previewUrl}
                  alt={isID ? 'Sebelum' : 'Before'}
                  draggable={false}
                  style={{
                    filter: buildPhotoCssFilter(appliedAdjustments),
                    transform: `rotate(${rotationDeg}deg)`
                  }}
                  className="w-full h-full object-contain"
                />
              </div>

              <span className="absolute top-[calc(12*var(--u))] left-[calc(12*var(--u))] z-10 px-[calc(11*var(--u))] py-[calc(4*var(--u))] rounded-full bg-black/55 text-white text-[calc(11*var(--u))] font-semibold pointer-events-none">
                {isID ? 'Sebelum' : 'Before'}
              </span>
              <span className="absolute top-[calc(12*var(--u))] right-[calc(12*var(--u))] z-10 px-[calc(11*var(--u))] py-[calc(4*var(--u))] rounded-full bg-white text-[#0F172A] text-[calc(11*var(--u))] font-semibold shadow-[0_1px_4px_rgba(15,23,42,0.08)] pointer-events-none">
                {isID ? 'Sesudah' : 'After'}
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
              {ADJUST_METRICS.map(({ key, id, en, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    setActiveAdjustMetric(key);
                  }}
                  className={`rounded-[calc(10*var(--u))] py-[calc(9*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] transition-[transform,background-color,color] duration-200 active:scale-95 ${
                    activeAdjustMetric === key
                      ? 'bg-[#730217]/[0.08] text-[#730217] ring-1 ring-[#730217]'
                      : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  <Icon className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]" strokeWidth={2} />
                  <span className="text-[calc(11*var(--u))] font-semibold leading-tight truncate max-w-full">
                    {isID ? id : en}
                  </span>
                </button>
              ))}
            </div>

            <div className="shrink-0 bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] space-y-[calc(8*var(--u))]">
              <div className="flex items-center justify-between text-[calc(12.5*var(--u))] font-semibold">
                <span className="text-[#0F172A]">
                  {isID ? activeMetricMeta.id : activeMetricMeta.en}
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
                onChange={(e) =>
                  setDraftAdjustments((prev) => ({
                    ...prev,
                    [activeAdjustMetric]: Number(e.target.value)
                  }))
                }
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
                className={`h-[calc(44*var(--u))] ${BTN_OUTLINE_CLS}`}
              >
                {isID ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setAppliedAdjustments({ ...draftAdjustments });
                  setAdjustModeOpen(false);
                }}
                className={`h-[calc(44*var(--u))] ${BTN_PRIMARY_CLS}`}
              >
                {isID ? 'Terapkan' : 'Apply'}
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
                alt={isID ? 'Pratinjau Foto' : 'Photo Preview'}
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
                      {[
                        ['0ms', 'bg-[#9B0D27]'],
                        ['180ms', 'bg-[#BF0B2C]'],
                        ['360ms', 'bg-[#94A3B8]']
                      ].map(([delay, colorCls]) => (
                        <span
                          key={delay}
                          style={{ animationDelay: delay }}
                          className={`mykas-dot-wave w-[calc(9.5*var(--u))] h-[calc(9.5*var(--u))] rounded-full ${colorCls} will-change-[transform,opacity]`}
                        />
                      ))}
                    </div>

                    <p className="text-[calc(14*var(--u))] font-semibold text-white tracking-[-0.01em] leading-snug">
                      {isID ? 'Memproses Data Struk...' : 'Processing Receipt Data...'}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] font-normal text-white/75 leading-snug mt-[calc(3*var(--u))]">
                      {isID ? 'Mohon tunggu sebentar.' : 'Please wait a moment.'}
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
                  {isID ? 'Ulangi' : 'Retry'}
                </button>
              </div>
            )}

            <div className="shrink-0 grid grid-cols-4 gap-[calc(8*var(--u))]">
              {previewTools.map(({ key, label, Icon, onClick }) => (
                <button
                  key={key}
                  type="button"
                  disabled={isScanning}
                  onClick={onClick}
                  className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] active:bg-[#E2E8F0] py-[calc(9*var(--u))] px-[calc(6*var(--u))] flex flex-col items-center justify-center gap-[calc(4*var(--u))] text-[#730217] disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-95"
                >
                  <Icon className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]" strokeWidth={2} />
                  <span className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] leading-tight">
                    {label}
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isScanning}
              onClick={() => void handleStartProcessScan()}
              className="shrink-0 w-full h-[calc(48*var(--u))] rounded-[calc(24*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] disabled:opacity-45 disabled:pointer-events-none transition-[transform,background-color,opacity] duration-200 active:scale-[0.98]"
            >
              <Camera className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]" strokeWidth={2} />
              <span>{isID ? 'Proses Scan' : 'Process Scan'}</span>
            </button>
          </div>
        ) : (
          /* 6. Mode Kamera Live — Tinggi Kamera Konstan + Dropup Wallet Mengambang */
          <div
            ref={viewfinderRef}
            onPointerDown={handleViewfinderPointerDown}
            onPointerMove={handleViewfinderPointerMove}
            onPointerUp={clearLongPressTimer}
            onPointerCancel={clearLongPressTimer}
            onClick={(e) => void handleViewfinderTap(e)}
            className={`relative flex-1 min-h-0 w-full overflow-hidden flex flex-col justify-between ${
              isTransparentCameraBg ? 'bg-transparent' : 'bg-[#161210]'
            }`}
          >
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
                  controls={false}
                  disablePictureInPicture
                  poster={TRANSPARENT_PIXEL_POSTER}
                  style={{ transform: `scale(${digitalZoomScale > 1 ? digitalZoomScale : 1})` }}
                  className={`absolute inset-0 w-full h-full object-cover will-change-transform ${
                    isVideoVisible ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'
                  }`}
                />
              )}

              {focusReticle && (
                <div
                  key={focusReticle.id}
                  aria-hidden="true"
                  style={{ left: `${focusReticle.x}px`, top: `${focusReticle.y}px` }}
                  className={`${
                    focusReticle.locked
                      ? '-translate-x-1/2 -translate-y-1/2 opacity-95'
                      : 'mykas-focus-ring'
                  } pointer-events-none absolute z-[15] w-[calc(62*var(--u))] h-[calc(62*var(--u))] rounded-full border-[calc(2*var(--u))] border-[#F28C0F] shadow-[0_0_14px_rgba(242,140,15,0.55)] will-change-[transform,opacity] flex items-center justify-center`}
                >
                  <span className="w-[calc(6*var(--u))] h-[calc(6*var(--u))] rounded-full bg-[#F28C0F]" />
                  {focusReticle.locked && (
                    <span className="absolute -bottom-[calc(20*var(--u))] px-[calc(7*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#F28C0F] text-[#0F172A] text-[calc(9*var(--u))] font-bold tracking-tight whitespace-nowrap">
                      {isID ? 'AF Terkunci' : 'AF Locked'}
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
                    <Camera className="w-[calc(24*var(--u))] h-[calc(24*var(--u))]" strokeWidth={2} />
                  </div>
                  <p className="text-[calc(14*var(--u))] font-semibold text-white">
                    {isID ? 'Izin Kamera Belum Aktif' : 'Camera Access Required'}
                  </p>
                  <p className="text-[calc(11.5*var(--u))] text-white/75 mt-[calc(4*var(--u))] leading-relaxed">
                    {isID
                      ? 'Izinkan akses kamera pada perangkat atau pilih foto struk dari Galeri di bawah.'
                      : 'Allow camera access on your device or choose a receipt photo from Gallery below.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void startCameraStream()}
                    className="mt-[calc(12*var(--u))] h-[calc(38*var(--u))] px-[calc(16*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold transition-transform duration-200 active:scale-95"
                  >
                    {isID ? 'Aktifkan Kamera' : 'Enable Camera'}
                  </button>
                </div>
              )}

              <div
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className="relative z-20 mt-auto w-full px-[calc(16*var(--u))] pb-[calc(30*var(--u))] flex flex-col items-center gap-[calc(8*var(--u))]"
              >
                {(toastHint || scanError) && !isScanning && (
                  <div
                    className={`px-[calc(14*var(--u))] py-[calc(8*var(--u))] rounded-[calc(10*var(--u))] text-[calc(11.5*var(--u))] font-medium flex items-center gap-[calc(7*var(--u))] ${
                      scanError ? 'bg-[#BF0B2C]/92 text-white' : 'bg-[#231915]/90 text-white'
                    }`}
                  >
                    <AlertCircle className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] shrink-0" />
                    <span>{scanError || toastHint}</span>
                  </div>
                )}

                {cameraReady && !cameraError && !isClosing && (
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
                      aria-label={isID ? 'Zoom Kamera' : 'Camera Zoom'}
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
                            onClick={() => void handleSelectZoomPreset(preset.value)}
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

            {/* Edge-to-Edge Dock Solid + Dropup Wallet Mengambang */}
            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              style={{ paddingBottom: 'calc(20 * var(--u) + var(--sab))' }}
              className="relative z-20 shrink-0 -mt-[calc(20*var(--u))] w-full rounded-t-[calc(20*var(--u))] bg-[#231915] shadow-[0_-4px_24px_rgba(0,0,0,0.28)]"
            >
              {sortedWallets.length > 0 && (
                <>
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
                          {isID ? 'Pilih Wallet' : 'Select Wallet'}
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
                                  <WalletLogoAvatar wallet={w} />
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
                              <span className="font-semibold">{selectedWallet.name}</span>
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
                  aria-label={isID ? 'Galeri' : 'Gallery'}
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
                  <span>{isID ? 'Ambil Foto' : 'Take Photo'}</span>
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
        title={isID ? 'Pilih Foto' : 'Select Photo'}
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
                <ImagePlus className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" strokeWidth={2.2} />
                <span>{isID ? 'Galeri HP' : 'Device Gallery'}</span>
              </button>
            )}

            {renderedAlbumChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => handleSelectAlbumChip(chip.id)}
                className={`h-[calc(32*var(--u))] px-[calc(14*var(--u))] rounded-full text-[calc(12*var(--u))] font-semibold shrink-0 transition-colors ${
                  activeAlbumId === chip.id
                    ? 'bg-[#730217] text-white'
                    : 'bg-[#FAFAFA] text-[#475569] active:bg-[#F1F5F9]'
                }`}
              >
                {chip.label}
              </button>
            ))}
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
                  {isID ? 'Izin Galeri Diperlukan' : 'Gallery Permission Required'}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#64748B] leading-relaxed">
                  {isID
                    ? 'Izinkan akses Foto/Media agar seluruh foto galeri HP langsung tampil di sini.'
                    : 'Allow Photos/Media access so your device gallery photos appear directly here.'}
                </p>
                <div className="flex items-center justify-center gap-[calc(8*var(--u))] pt-[calc(2*var(--u))]">
                  <button
                    type="button"
                    onClick={() => void loadNativeGalleryPhotos(activeAlbumId)}
                    className="h-[calc(36*var(--u))] px-[calc(14*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(12*var(--u))] font-semibold transition-transform duration-200 active:scale-95"
                  >
                    {isID ? 'Izinkan Galeri' : 'Allow Gallery'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      triggerSystemPhotoPicker();
                    }}
                    className="h-[calc(36*var(--u))] px-[calc(14*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(12*var(--u))] font-semibold transition-transform duration-200 active:scale-95"
                  >
                    {isID ? 'Pilih Manual' : 'Pick Manually'}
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
                      onClick={() => {
                        triggerHaptic(8);
                        setSelectedGalleryId((prev) => (prev === item.id ? null : item.id));
                      }}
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
                          <Check className="w-[calc(12*var(--u))] h-[calc(12*var(--u))]" strokeWidth={2.6} />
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
                    ? isID
                      ? 'Belum ada riwayat foto yang pernah digunakan.'
                      : 'No photo history yet.'
                    : isID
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
                    <ImagePlus className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]" strokeWidth={2} />
                    <span>{isID ? 'Pilih dari Galeri HP' : 'Pick from Device Gallery'}</span>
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
                  ? isID ? '1 foto dipilih' : '1 photo selected'
                  : isID ? '0 foto dipilih' : '0 photos selected'}
              </span>
            </div>

            <button
              type="button"
              disabled={!selectedGalleryItem || confirmingGalleryPhoto}
              onClick={() => void handleConfirmGalleryPhoto()}
              className="h-[calc(40*var(--u))] px-[calc(16*var(--u))] rounded-full bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold flex items-center gap-[calc(6*var(--u))] disabled:opacity-40 shrink-0 transition-[transform,background-color] duration-200 active:scale-[0.96]"
            >
              <Check className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]" strokeWidth={2.4} />
              <span>{isID ? 'Gunakan Foto' : 'Use Photo'}</span>
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* BottomSheet Edit Detail Hasil Scan */}
      <BottomSheet
        open={resultEditSheet !== null}
        onClose={() => setResultEditSheet(null)}
        title={
          resultEditSheet === 'amount'
            ? isID ? 'Ubah Total Transaksi' : 'Edit Total Amount'
            : resultEditSheet === 'wallet'
              ? isID ? 'Pilih Wallet' : 'Select Wallet'
              : resultEditSheet === 'category'
                ? isID ? 'Pilih Kategori' : 'Select Category'
                : resultEditSheet === 'routine'
                  ? isID ? 'Pilih Pos Rutin' : 'Select Routine Item'
                  : resultEditSheet === 'date'
                    ? isID ? 'Tanggal Transaksi' : 'Transaction Date'
                    : isID ? 'Ubah Catatan' : 'Edit Note'
        }
      >
        {resultEditSheet === 'amount' && (
          <div className="space-y-[calc(12*var(--u))]">
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(13*var(--u))] h-[calc(48*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-[#E2E8F0] focus-within:border-[#730217] focus-within:bg-white transition-colors">
              <span className="text-[calc(16*var(--u))] font-bold text-[#64748B] shrink-0">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={formatNumberID(draftAmountValue)}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  const num = digits ? Number(digits) : 0;
                  if (num <= 999_999_999_999) setDraftAmountValue(num);
                }}
                placeholder="0"
                className="w-full bg-transparent text-[calc(18*var(--u))] font-bold text-[#0F172A] tabular-nums outline-none focus:outline-none select-text"
              />
              {draftAmountValue > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setDraftAmountValue(0);
                  }}
                  aria-label={isID ? 'Hapus nominal' : 'Clear amount'}
                  className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#64748B] flex items-center justify-center shrink-0"
                >
                  <X className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" strokeWidth={2.4} />
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={draftAmountValue <= 0}
              onClick={() => {
                triggerHaptic(10);
                setResultAmount(draftAmountValue);
                setResultEditSheet(null);
              }}
              className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold disabled:bg-[#CBD5E1] disabled:cursor-not-allowed transition-transform duration-200 active:scale-[0.98]"
            >
              {isID ? 'Simpan Nominal' : 'Save Amount'}
            </button>
          </div>
        )}

        {resultEditSheet === 'wallet' && (
          <div className="max-h-[56dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]">
            <div className={SHEET_LIST_CLS}>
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
                    {isSelected && <SelectedCheckBadge />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {resultEditSheet === 'category' && (
          <div className="max-h-[58dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]">
            <div className={SHEET_LIST_CLS}>
              {availableCategoryOptions.map((cat) => {
                const isSelected = cat.key === resultCategoryKey;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      if (cat.key !== resultCategoryKey) {
                        setResultCategoryKey(cat.key);
                        setResultRoutineChoice(null);
                      }
                      setResultEditSheet(null);
                    }}
                    className={`w-full px-[calc(13*var(--u))] py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:opacity-80 ${
                      isSelected ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                      {renderCategoryIcon(cat)}
                      <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                        <span
                          className={`text-[calc(13.5*var(--u))] font-semibold leading-snug truncate ${
                            isSelected ? 'text-[#730217]' : 'text-[#0F172A]'
                          }`}
                        >
                          {cat.label[language]}
                        </span>
                        {cat.isCustom && (
                          <span className="px-[calc(6*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-white text-[#475569] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                            {isID ? 'Kustom' : 'Custom'}
                          </span>
                        )}
                      </div>
                    </div>
                    {isSelected && <SelectedCheckBadge />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Opsi 2 (Hybrid): BottomSheet Pemilih Pos Rutin — Ringkas Nama Pos Saja */}
        {resultEditSheet === 'routine' && (
          <div className="space-y-[calc(10*var(--u))] pb-[calc(4*var(--u))]">
            <div className={SHEET_LIST_CLS}>
              {matchingRoutineItems.map((item) => {
                const isSelected = resultRoutineChoice === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setResultRoutineChoice(item.id);
                      setResultEditSheet(null);
                    }}
                    className={`w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:opacity-80 ${
                      isSelected ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                    }`}
                  >
                    <span
                      className={`text-[calc(13.5*var(--u))] leading-snug truncate ${
                        isSelected
                          ? 'font-semibold text-[#730217]'
                          : 'font-medium text-[#0F172A]'
                      }`}
                    >
                      {item.name}
                    </span>
                    {isSelected && <SelectedCheckBadge />}
                  </button>
                );
              })}
            </div>

            <div className={SHEET_LIST_CLS}>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setResultRoutineChoice(NON_ROUTINE_CHOICE);
                  setResultEditSheet(null);
                }}
                className={`w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:opacity-80 ${
                  resultRoutineChoice === NON_ROUTINE_CHOICE
                    ? 'bg-[#F1F5F9]'
                    : 'bg-[#FAFAFA]'
                }`}
              >
                <span
                  className={`text-[calc(13.5*var(--u))] leading-snug ${
                    resultRoutineChoice === NON_ROUTINE_CHOICE
                      ? 'font-semibold text-[#730217]'
                      : 'font-medium text-[#0F172A]'
                  }`}
                >
                  {isID ? 'Bukan Pos Rutin' : 'Non-Routine'}
                </span>
                {resultRoutineChoice === NON_ROUTINE_CHOICE && (
                  <SelectedCheckBadge />
                )}
              </button>
            </div>
          </div>
        )}

        {resultEditSheet === 'date' && (
          <div className="pb-[calc(4*var(--u))]">
            <div className={SHEET_LIST_CLS}>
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
                    <span className="text-[calc(13.5*var(--u))]">{item.label}</span>
                    <div className="flex items-center gap-[calc(8*var(--u))] shrink-0">
                      <span className="text-[calc(11.5*var(--u))] text-[#64748B] tabular-nums">
                        {formatReceiptDateDisplay(item.iso, language)}
                      </span>
                      {isSelected && <SelectedCheckBadge />}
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
                placeholder={isID ? 'Contoh: Susu Mbok Darmi' : 'e.g. Susu Mbok Darmi'}
                className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
              />
              {draftNoteText.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setDraftNoteText('');
                  }}
                  aria-label={isID ? 'Hapus catatan' : 'Clear note'}
                  className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#64748B] flex items-center justify-center shrink-0"
                >
                  <X className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" strokeWidth={2.4} />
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
              {isID ? 'Simpan Catatan' : 'Save Note'}
            </button>
          </div>
        )}
      </BottomSheet>

      {/* BottomSheet Panduan Scan Struk (?) */}
      <BottomSheet
        open={helpSheetOpen}
        onClose={() => setHelpSheetOpen(false)}
        ariaLabel={isID ? 'Tips Scan Struk' : 'Receipt Scan Tips'}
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
              {isID ? 'Tips Scan Struk' : 'Receipt Scan Tips'}
            </h2>
          </div>
        }
      >
        <div className="space-y-[calc(14*var(--u))] text-[#0F172A]">
          <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] p-[calc(14*var(--u))] space-y-[calc(12*var(--u))]">
            {scanTipsList.map((tipText, idx) => (
              <div key={idx} className="flex items-start gap-[calc(12*var(--u))]">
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
            {isID ? 'Mengerti' : 'Got It'}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};

export default ScanStrukPage;
