import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  Edit3,
  Film,
  Fuel,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  MoreHorizontal,
  Plane,
  Receipt,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Trash2,
  TrendingUp,
  Utensils,
  Wallet,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { SkeletonList, SkeletonSection } from '../../components/skeleton';
import { useBackAction } from '../../lib/back';
import { UpdateTransactionInput } from '../../lib/firebase';
import {
  MYKAS_TRANSACTION_CATEGORY_ASSETS,
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { AppLanguage, useAppLanguage } from '../../lib/language';
import { readContextPreference, triggerHaptic } from '../../lib/context';
import {
  CustomCategoryItem,
  MYKAS_CUSTOM_CATEGORY_PNG_ASSETS,
  getCustomColorStyle,
  getCustomLegacyIconComponent,
  resolveCustomCategoryImageSrc
} from '../kategori/KelolaKategoriPage';
import { MyKasTransaction, MyKasWallet } from '../../types/finance';

export interface RiwayatPageProps {
  transactions: MyKasTransaction[];
  wallets?: MyKasWallet[];
  customCategories?: CustomCategoryItem[];
  hiddenCategoryKeys?: string[];
  isLoading?: boolean;
  isRefreshing?: boolean;
  onUpdateTransaction?: (
    txId: string,
    updates: UpdateTransactionInput
  ) => Promise<void> | void;
  onDeleteTransaction?: (txId: string) => Promise<void> | void;
  onSelectTransaction?: (transactionId: string) => void;
}

type HistoryFilterTab = 'all' | 'income' | 'expense';

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

const HISTORY_TABS: readonly HistoryFilterTab[] = ['all', 'income', 'expense'];
const CUSTOM_CATEGORIES_PREF_KEY = 'mykas_custom_categories_v1';
const HIDDEN_CATEGORIES_PREF_KEY = 'mykas_hidden_category_keys_v1';
const ALL_PERIODS_KEY = '__all__';
const EXPENSE_ICON_DIR = '/images/mykas/transaksi/pengeluaran/';
const INCOME_ICON_DIR = '/images/mykas/transaksi/pemasukan/';
const SWIPE_ACTIONS_WIDTH = 132;
const SWIPE_OPEN_THRESHOLD = 46;
const PAGER_SNAP_MS = 300;
const UNDO_TIMEOUT_MS = 4500;
const SNACKBAR_ENTER_MS = 320;
const SNACKBAR_EXIT_MS = 300;

const OUTLINE_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] dark:border-[#E06A7D] bg-white dark:bg-[#191A20] text-[#730217] dark:text-[#E06A7D] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]';
const PRIMARY_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]';

const UPPERCASE_ACRONYMS = new Set([
  'BCA', 'BNI', 'BRI', 'BSI', 'BTN', 'BJB', 'BNC', 'CIMB', 'OCBC', 'UOB', 'DKI',
  'OVO', 'QRIS', 'ATM', 'VA', 'PLN', 'PDAM', 'BPJS', 'KAI', 'KRL', 'MRT', 'LRT',
  'SPBU', 'BBM', 'STNK', 'SIM', 'PBB', 'PPN', 'PPH', 'NPWP', 'THR', 'DP', 'COD',
  'KPR', 'CC', 'KTA', 'TV', 'AC', 'HP', 'PC', 'USB', 'VIP', 'UMKM', 'RT', 'RW',
  'RS', 'RSUD', 'IGD', 'UGD', 'MCU', 'KTP', 'KK', 'SPP', 'UKT', 'PT', 'CV', 'IPO',
  'RDN', 'SBN', 'ORI', 'SBR', 'USD', 'IDR', 'SGD', 'JNE', 'JNT', 'TIKI', 'KFC',
  'PHD', 'XXI', 'CGV', 'DIY', 'BSD', 'PIK', 'SCBD', 'GBK', 'WA', 'IG', 'FB', 'YT',
  'AHASS', 'BUMN', 'CPNS', 'PNS', 'ASN', 'PPPK', 'BPS'
]);

const SYSTEM_EXPENSE_CATS: ReadonlyArray<{
  key: string;
  label: Record<AppLanguage, string>;
}> = [
  { key: 'food_drink', label: { id: 'Konsumsi', en: 'Food' } },
  { key: 'household', label: { id: 'Rumah Tangga', en: 'Household' } },
  { key: 'shopping', label: { id: 'Belanja', en: 'Shopping' } },
  { key: 'transport', label: { id: 'Transportasi', en: 'Transport' } },
  { key: 'bills', label: { id: 'Tagihan', en: 'Bills' } },
  { key: 'housing', label: { id: 'Hunian', en: 'Housing' } },
  { key: 'health', label: { id: 'Kesehatan', en: 'Healthcare' } },
  { key: 'entertainment', label: { id: 'Hiburan', en: 'Entertainment' } },
  { key: 'travel', label: { id: 'Travel', en: 'Travel' } },
  { key: 'education', label: { id: 'Pendidikan', en: 'Education' } },
  { key: 'social', label: { id: 'Sosial', en: 'Social' } },
  { key: 'other_expense', label: { id: 'Lainnya', en: 'Others' } }
];

const SYSTEM_INCOME_CATS: ReadonlyArray<{
  key: string;
  label: Record<AppLanguage, string>;
}> = [
  { key: 'salary', label: { id: 'Gaji', en: 'Salary' } },
  { key: 'bonus', label: { id: 'Bonus', en: 'Bonus' } },
  { key: 'business', label: { id: 'Usaha', en: 'Business' } },
  { key: 'investment_return', label: { id: 'Investasi', en: 'Investment' } },
  { key: 'gift', label: { id: 'Hadiah', en: 'Gift' } },
  { key: 'other_income', label: { id: 'Lainnya', en: 'Others' } }
];

const CATEGORY_VISUAL_MAP: Record<
  string,
  ['exp' | 'inc', string, string, string, IconCompType]
> = {
  food_drink: ['exp', 'konsumsi.png', 'bg-[#059669]/[0.09]', 'text-[#059669]', Utensils],
  household: ['exp', 'rumah-tangga.png', 'bg-[#0284C7]/[0.09]', 'text-[#0284C7]', ShoppingCart],
  shopping: ['exp', 'belanja.png', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', ShoppingBag],
  transport: ['exp', 'transportasi.png', 'bg-[#730217]/[0.08]', 'text-[#730217]', Fuel],
  bills: ['exp', 'tagihan.png', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', Receipt],
  housing: ['exp', 'hunian.png', 'bg-[#730217]/[0.08]', 'text-[#730217]', Home],
  health: ['exp', 'kesehatan.png', 'bg-[#059669]/[0.09]', 'text-[#059669]', HeartPulse],
  entertainment: ['exp', 'hiburan.png', 'bg-[#9333EA]/[0.09]', 'text-[#9333EA]', Film],
  travel: ['exp', 'travel.png', 'bg-[#0284C7]/[0.09]', 'text-[#0284C7]', Plane],
  education: ['exp', 'pendidikan.png', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', GraduationCap],
  social: ['exp', 'sosial.png', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', Heart],
  other_expense: ['exp', 'lainnya.png', 'bg-[#64748B]/[0.09]', 'text-[#64748B]', MoreHorizontal],
  salary: ['inc', 'gaji.png', 'bg-[#059669]/[0.09]', 'text-[#059669]', ArrowDown],
  bonus: ['inc', 'bonus.png', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', Sparkles],
  business: ['inc', 'usaha.png', 'bg-[#730217]/[0.08]', 'text-[#730217]', Briefcase],
  investment_return: ['inc', 'investasi.png', 'bg-[#059669]/[0.09]', 'text-[#059669]', TrendingUp],
  gift: ['inc', 'hadiah.png', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', Gift],
  other_income: ['inc', 'lainnya.png', 'bg-[#64748B]/[0.09]', 'text-[#64748B]', MoreHorizontal]
};

const formatIDR = (val: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(
    Math.max(0, Math.round(val))
  )}`;

const formatNumberID = (num: number): string =>
  num ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num) : '';

function formatNoteSmartCase(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[A-Za-zÀ-ÖØ-öø-ÿ0-9]+/g, (word) => {
    const upper = word.toUpperCase();
    if (UPPERCASE_ACRONYMS.has(upper)) return upper;
    if (word.length >= 2 && word === upper && /[A-Z]/.test(word)) return word;
    return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
  });
}

function toLocalDateISO(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function getCurrentPeriodKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatPeriodFullLabel(periodKey: string, lang: AppLanguage): string {
  if (periodKey === ALL_PERIODS_KEY) {
    return lang === 'id' ? 'Semua Periode' : 'All Periods';
  }
  const [y, m] = periodKey.split('-').map(Number);
  const dt = new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
  return dt.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    month: 'long',
    year: 'numeric'
  });
}

function formatGroupDateLabel(dateISO: string, isID: boolean): string {
  const now = new Date();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);

  if (dateISO === toLocalDateISO(now)) {
    return isID ? 'Hari Ini' : 'Today';
  }
  if (dateISO === toLocalDateISO(yest)) {
    return isID ? 'Kemarin' : 'Yesterday';
  }

  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  const dt = new Date(y, m - 1, d);
  const rawMonth = dt
    .toLocaleDateString(isID ? 'id-ID' : 'en-US', { month: 'short' })
    .replace('.', '')
    .slice(0, 3);
  const month3 = rawMonth
    ? `${rawMonth.charAt(0).toUpperCase()}${rawMonth.slice(1).toLowerCase()}`
    : '';
  return `${d} ${month3} ${y}`.trim();
}

function groupTransactionsByDate(
  items: MyKasTransaction[]
): Array<{ dateISO: string; items: MyKasTransaction[] }> {
  const groups: Array<{ dateISO: string; items: MyKasTransaction[] }> = [];
  const map = new Map<string, MyKasTransaction[]>();
  items.forEach((tx) => {
    const key = tx.dateISO || 'unknown';
    const list = map.get(key);
    if (list) {
      list.push(tx);
    } else {
      const next = [tx];
      map.set(key, next);
      groups.push({ dateISO: key, items: next });
    }
  });
  return groups;
}

function getCategoryVisual(
  categoryKey: string,
  type: MyKasTransaction['type'],
  customCategory?: CustomCategoryItem
) {
  if (type === 'transfer') {
    return {
      imageSrc: null as string | null,
      iconBg: 'bg-[#730217]/[0.08]',
      iconText: 'text-[#730217]',
      Icon: ArrowLeftRight
    };
  }
  if (customCategory) {
    const pngSrc = resolveCustomCategoryImageSrc(customCategory.iconKey);
    const colorStyle = getCustomColorStyle(customCategory.colorKey);
    return {
      imageSrc: pngSrc || null,
      iconBg: colorStyle.bgClass,
      iconText: colorStyle.textClass,
      Icon: getCustomLegacyIconComponent(customCategory.iconKey)
    };
  }
  const spec = CATEGORY_VISUAL_MAP[categoryKey];
  if (spec) {
    const [dir, file, iconBg, iconText, Icon] = spec;
    return {
      imageSrc: `${dir === 'inc' ? INCOME_ICON_DIR : EXPENSE_ICON_DIR}${file}`,
      iconBg,
      iconText,
      Icon
    };
  }
  return {
    imageSrc:
      type === 'income'
        ? `${INCOME_ICON_DIR}lainnya.png`
        : `${EXPENSE_ICON_DIR}lainnya.png`,
    iconBg: 'bg-[#730217]/[0.08]',
    iconText: 'text-[#730217]',
    Icon: Receipt
  };
}

interface SwipeableTxRowProps {
  tx: MyKasTransaction;
  language: AppLanguage;
  isID: boolean;
  isOpen: boolean;
  isLastTab: boolean;
  customCategory?: CustomCategoryItem;
  failedImages: Record<string, boolean>;
  onImageError: (src: string) => void;
  onOpenSwipe: (txId: string) => void;
  onCloseSwipe: () => void;
  onSelect: (txId: string) => void;
  onEdit: (tx: MyKasTransaction) => void;
  onDelete: (tx: MyKasTransaction) => void;
  canEdit: boolean;
  canDelete: boolean;
}

const SwipeableTxRow: React.FC<SwipeableTxRowProps> = ({
  tx,
  language,
  isID,
  isOpen,
  isLastTab,
  customCategory,
  failedImages,
  onImageError,
  onOpenSwipe,
  onCloseSwipe,
  onSelect,
  onEdit,
  onDelete,
  canEdit,
  canDelete
}) => {
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const [actionsMounted, setActionsMounted] = useState<boolean>(isOpen);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const baseOffsetRef = useRef<number>(0);
  const lockAxisRef = useRef<'x' | 'y' | null>(null);
  const didSwipeRef = useRef<boolean>(false);
  const rowOwnsGestureRef = useRef<boolean>(false);
  const closeTimerRef = useRef<number | null>(null);

  const actionCount = (canEdit ? 1 : 0) + (canDelete ? 1 : 0);
  const maxReveal = actionCount > 0 ? (actionCount === 2 ? SWIPE_ACTIONS_WIDTH : 70) : 0;

  const currentOffset =
    dragOffset !== null ? dragOffset : isOpen ? maxReveal : 0;

  // Mount lapisan aksi hanya saat swipe aktif/terbuka agar tidak ada warna bocor saat diam
  useEffect(() => {
    if (currentOffset > 0) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setActionsMounted(true);
    } else if (actionsMounted) {
      closeTimerRef.current = window.setTimeout(() => {
        setActionsMounted(false);
        closeTimerRef.current = null;
      }, 280);
    }

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [currentOffset, actionsMounted]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (maxReveal <= 0 || e.touches.length !== 1) return;
    const touchX = e.touches[0].clientX;
    const rect = e.currentTarget.getBoundingClientRect();
    const isNearRightEdge = touchX >= rect.left + rect.width * 0.68;

    // Baris hanya mengambil alih gestur jika sudah terbuka, di tab terakhir (Pengeluaran), atau mulai dari sisi kanan (area nominal)
    const canCaptureRowSwipe = isOpen || isLastTab || isNearRightEdge;
    rowOwnsGestureRef.current = canCaptureRowSwipe;
    if (!canCaptureRowSwipe) return;

    startXRef.current = touchX;
    startYRef.current = e.touches[0].clientY;
    baseOffsetRef.current = isOpen ? maxReveal : 0;
    lockAxisRef.current = null;
    didSwipeRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      !rowOwnsGestureRef.current ||
      maxReveal <= 0 ||
      startXRef.current === null ||
      startYRef.current === null
    ) {
      return;
    }

    const dx = startXRef.current - e.touches[0].clientX;
    const dy = Math.abs(e.touches[0].clientY - startYRef.current);

    if (lockAxisRef.current === null) {
      if (Math.abs(dx) < 8 && dy < 8) return;
      // Jika baris tertutup dan user menggeser ke kanan, serahkan ke ViewPager untuk pindah tab sebelumnya
      if (!isOpen && dx < 0) {
        rowOwnsGestureRef.current = false;
        return;
      }
      lockAxisRef.current = Math.abs(dx) > dy ? 'x' : 'y';
    }

    if (lockAxisRef.current !== 'x') return;

    e.stopPropagation();
    didSwipeRef.current = true;
    const raw = baseOffsetRef.current + dx;
    const clamped = Math.max(0, Math.min(maxReveal + 14, raw));
    setDragOffset(clamped);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lockAxisRef.current === 'x' && dragOffset !== null) {
      e.stopPropagation();
      const shouldOpen =
        baseOffsetRef.current > 0
          ? dragOffset > maxReveal - SWIPE_OPEN_THRESHOLD
          : dragOffset >= SWIPE_OPEN_THRESHOLD;

      if (shouldOpen) {
        if (!isOpen) triggerHaptic(8);
        onOpenSwipe(tx.id);
      } else {
        onCloseSwipe();
      }
    }

    rowOwnsGestureRef.current = false;
    startXRef.current = null;
    startYRef.current = null;
    lockAxisRef.current = null;
    setDragOffset(null);
  };

  const handleForegroundClick = () => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    if (isOpen) {
      triggerHaptic(6);
      onCloseSwipe();
      return;
    }
    triggerHaptic(10);
    onSelect(tx.id);
  };

  const { imageSrc, iconBg, iconText, Icon: IconComp } = getCategoryVisual(
    tx.categoryKey,
    tx.type,
    customCategory
  );
  const isIncome = tx.type === 'income';
  const isTransfer = tx.type === 'transfer';
  const showCatImage = Boolean(imageSrc && !failedImages[imageSrc]);
  const walletLabel =
    isTransfer && tx.toWalletName
      ? `${tx.walletName} → ${tx.toWalletName}`
      : tx.walletName;
  const formattedNote = formatNoteSmartCase(tx.note).trim();

  return (
    <div className="relative overflow-hidden bg-white dark:bg-[#191A20]">
      {/* Aksi Swipe di Belakang Kanan (Ubah & Hapus — hanya tampil saat digeser/terbuka) */}
      {maxReveal > 0 && actionsMounted && (
        <div
          style={{ width: `${maxReveal}px` }}
          className="absolute top-[1px] bottom-[1px] right-0 flex items-stretch select-none"
        >
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onCloseSwipe();
                onEdit(tx);
              }}
              aria-label={isID ? 'Ubah Transaksi' : 'Edit Transaction'}
              className="flex-1 bg-[#F28C0F] active:bg-[#D97706] text-white flex flex-col items-center justify-center gap-[calc(3*var(--u))] transition-colors"
            >
              <Edit3
                className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                strokeWidth={2.2}
              />
              <span className="text-[calc(10*var(--u))] font-semibold leading-none">
                {isID ? 'Ubah' : 'Edit'}
              </span>
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                onCloseSwipe();
                onDelete(tx);
              }}
              aria-label={isID ? 'Hapus Transaksi' : 'Delete Transaction'}
              className="flex-1 bg-[#BF0B2C] active:bg-[#991B1B] text-white flex flex-col items-center justify-center gap-[calc(3*var(--u))] transition-colors"
            >
              <Trash2
                className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                strokeWidth={2.2}
              />
              <span className="text-[calc(10*var(--u))] font-semibold leading-none">
                {isID ? 'Hapus' : 'Delete'}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Lapisan Depan Baris Transaksi (GPU-only translate3d) */}
      <div
        role="button"
        tabIndex={0}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClick={handleForegroundClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleForegroundClick();
          }
        }}
        style={{
          transform: `translate3d(${-currentOffset}px, 0, 0)`,
          transition:
            dragOffset !== null
              ? 'none'
              : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="relative z-10 bg-white dark:bg-[#191A20] px-[calc(13*var(--u))] py-[calc(10.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left will-change-transform active:bg-[#FAFAFA] dark:active:bg-[#202229]"
      >
        <div className="flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1">
          {showCatImage && imageSrc ? (
            <span className="w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-full bg-[#F1F5F9] dark:bg-[#292B34] p-0 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={imageSrc}
                alt={tx.categoryLabel[language]}
                draggable={false}
                decoding="sync"
                onError={() => onImageError(imageSrc)}
                className="w-full h-full object-contain scale-[1.06] pointer-events-none select-none"
              />
            </span>
          ) : (
            <span
              className={`w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-full ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
            >
              <IconComp
                className="w-[calc(18.5*var(--u))] h-[calc(18.5*var(--u))]"
                strokeWidth={2.1}
              />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] leading-tight truncate">
              {tx.categoryLabel[language]}
            </p>
            {formattedNote && (
              <p className="text-[calc(11*var(--u))] font-normal text-[#64748B] dark:text-[#8D94A3] leading-tight truncate mt-[calc(2.5*var(--u))]">
                {formattedNote}
              </p>
            )}
          </div>
        </div>

        <div className="text-right shrink-0 max-w-[44%]">
          <p
            className={`text-[calc(13.5*var(--u))] font-bold tracking-[-0.02em] leading-tight tabular-nums truncate ${
              isIncome
                ? 'text-[#059669] dark:text-[#4CCB82]'
                : isTransfer
                  ? 'text-[#730217] dark:text-[#E06A7D]'
                  : 'text-[#BF0B2C] dark:text-[#F07178]'
            }`}
          >
            {`${isIncome ? '+' : isTransfer ? '' : '-'}${formatIDR(tx.amount)}`}
          </p>
          <p className="text-[calc(11*var(--u))] font-normal text-[#64748B] dark:text-[#8D94A3] leading-tight truncate mt-[calc(2.5*var(--u))]">
            {walletLabel}
          </p>
        </div>
      </div>
    </div>
  );
};

export const RiwayatPage: React.FC<RiwayatPageProps> = ({
  transactions,
  wallets = [],
  customCategories: controlledCustomCategories,
  hiddenCategoryKeys: controlledHiddenCategoryKeys,
  isLoading = false,
  isRefreshing = false,
  onUpdateTransaction,
  onDeleteTransaction,
  onSelectTransaction
}) => {
  const { language, t } = useAppLanguage();
  const isID = language === 'id';

  const [filterTab, setFilterTab] = useState<HistoryFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>(() =>
    getCurrentPeriodKey()
  );
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);
  const [draftPeriodKey, setDraftPeriodKey] = useState<string>(() =>
    getCurrentPeriodKey()
  );

  // ViewPager horizontal slide & Segmented pill drag state
  const [pagerDragX, setPagerDragX] = useState(0);
  const [isPagerDragging, setIsPagerDragging] = useState(false);
  const [isPagerSnapping, setIsPagerSnapping] = useState(false);
  const [segDragIndex, setSegDragIndex] = useState<number | null>(null);

  const pagerViewportRef = useRef<HTMLDivElement | null>(null);
  const pagerStartXRef = useRef<number | null>(null);
  const pagerStartYRef = useRef<number | null>(null);
  const pagerStartTimeRef = useRef<number>(0);
  const pagerLockAxisRef = useRef<'x' | 'y' | null>(null);
  const pagerSnapTimerRef = useRef<number | null>(null);

  const segBarRef = useRef<HTMLDivElement | null>(null);
  const segStartXRef = useRef<number | null>(null);
  const segDidDragRef = useRef<boolean>(false);

  // Swipe state
  const [openSwipeTxId, setOpenSwipeTxId] = useState<string | null>(null);

  // Edit BottomSheet state
  const [editingTx, setEditingTx] = useState<MyKasTransaction | null>(null);
  const [editAmount, setEditAmount] = useState<number>(0);
  const [editCategoryKey, setEditCategoryKey] = useState<string>('');
  const [editWalletId, setEditWalletId] = useState<string>('');
  const [editToWalletId, setEditToWalletId] = useState<string>('');
  const [editDateISO, setEditDateISO] = useState<string>('');
  const [editNote, setEditNote] = useState<string>('');
  const [editExcludeFromBudget, setEditExcludeFromBudget] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation & Undo Snackbar (Gaya Notifikasi) state
  const [deletingTx, setDeletingTx] = useState<MyKasTransaction | null>(null);
  const [pendingDeleteTx, setPendingDeleteTx] = useState<MyKasTransaction | null>(
    null
  );
  const [committingDeleteIds, setCommittingDeleteIds] = useState<string[]>([]);
  const [undoSnackbar, setUndoSnackbar] = useState<{
    id: number;
    message: string;
  } | null>(null);
  const [isSnackbarEntered, setIsSnackbarEntered] = useState(false);
  const [isSnackbarClosing, setIsSnackbarClosing] = useState(false);
  const [countdownActive, setCountdownActive] = useState(false);

  const undoTimerRef = useRef<number | null>(null);
  const snackbarExitTimerRef = useRef<number | null>(null);
  const snackbarRafRef = useRef<number | null>(null);
  const pendingDeleteRef = useRef<MyKasTransaction | null>(null);
  const onDeleteRef = useRef(onDeleteTransaction);
  onDeleteRef.current = onDeleteTransaction;
  pendingDeleteRef.current = pendingDeleteTx;

  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useBackAction(
    Boolean(openSwipeTxId) && !periodSheetOpen && !editingTx && !deletingTx,
    useCallback(() => setOpenSwipeTxId(null), [])
  );

  const commitDeferredDelete = useCallback((txId: string) => {
    setCommittingDeleteIds((prev) =>
      prev.includes(txId) ? prev : [...prev, txId]
    );
    void Promise.resolve(onDeleteRef.current?.(txId)).finally(() => {
      setCommittingDeleteIds((prev) => prev.filter((id) => id !== txId));
    });
  }, []);

  const clearSnackbarTimers = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    if (snackbarExitTimerRef.current !== null) {
      window.clearTimeout(snackbarExitTimerRef.current);
      snackbarExitTimerRef.current = null;
    }
    if (snackbarRafRef.current !== null) {
      window.cancelAnimationFrame(snackbarRafRef.current);
      snackbarRafRef.current = null;
    }
  }, []);

  const dismissUndoSnackbar = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    if (snackbarRafRef.current !== null) {
      window.cancelAnimationFrame(snackbarRafRef.current);
      snackbarRafRef.current = null;
    }
    setCountdownActive(false);
    setIsSnackbarEntered(false);
    setIsSnackbarClosing(true);
    if (snackbarExitTimerRef.current !== null) {
      window.clearTimeout(snackbarExitTimerRef.current);
    }
    snackbarExitTimerRef.current = window.setTimeout(() => {
      setUndoSnackbar(null);
      setIsSnackbarClosing(false);
      snackbarExitTimerRef.current = null;
    }, SNACKBAR_EXIT_MS);
  }, []);

  // Eksekusi penghapusan tertunda jika user meninggalkan halaman sebelum hitung mundur berakhir
  useEffect(() => {
    return () => {
      if (pagerSnapTimerRef.current !== null) {
        window.clearTimeout(pagerSnapTimerRef.current);
      }
      clearSnackbarTimers();
      if (pendingDeleteRef.current) {
        void Promise.resolve(
          onDeleteRef.current?.(pendingDeleteRef.current.id)
        );
        pendingDeleteRef.current = null;
      }
    };
  }, [clearSnackbarTimers]);

  const triggerPagerSnapWindow = useCallback(() => {
    setIsPagerSnapping(true);
    if (pagerSnapTimerRef.current !== null) {
      window.clearTimeout(pagerSnapTimerRef.current);
    }
    pagerSnapTimerRef.current = window.setTimeout(() => {
      setIsPagerSnapping(false);
      pagerSnapTimerRef.current = null;
    }, PAGER_SNAP_MS + 20);
  }, []);

  const switchFilterTab = useCallback(
    (nextTab: HistoryFilterTab) => {
      if (nextTab === filterTab) return;
      triggerHaptic(8);
      setOpenSwipeTxId(null);
      triggerPagerSnapWindow();
      setFilterTab(nextTab);
    },
    [filterTab, triggerPagerSnapWindow]
  );

  const activeCustomCategories = useMemo(
    () =>
      controlledCustomCategories ??
      readContextPreference<CustomCategoryItem[]>(CUSTOM_CATEGORIES_PREF_KEY, []),
    [controlledCustomCategories]
  );

  const hiddenCategorySet = useMemo(() => {
    const keys =
      controlledHiddenCategoryKeys ??
      readContextPreference<string[]>(HIDDEN_CATEGORIES_PREF_KEY, []);
    return new Set(keys);
  }, [controlledHiddenCategoryKeys]);

  const customCategoryByKey = useMemo(() => {
    const map = new Map<string, CustomCategoryItem>();
    activeCustomCategories.forEach((cat) => map.set(cat.key, cat));
    return map;
  }, [activeCustomCategories]);

  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [wallets]
  );

  useEffect(() => {
    [
      ...MYKAS_TRANSACTION_CATEGORY_ASSETS,
      ...MYKAS_CUSTOM_CATEGORY_PNG_ASSETS
    ].forEach((src) => {
      if (!isImagePredecoded(src)) void preloadAndDecodeImage(src);
    });
  }, []);

  // Daftar periode bulan (18 bulan terakhir + bulan dari transaksi lama + Semua Periode di akhir)
  const periodOptions = useMemo(() => {
    const keySet = new Set<string>();
    const now = new Date();
    for (let i = 0; i < 18; i++) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keySet.add(
        `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
      );
    }
    transactions.forEach((tx) => {
      if (tx.periodKey && /^\d{4}-\d{2}$/.test(tx.periodKey)) {
        keySet.add(tx.periodKey);
      }
    });

    const sortedMonths = Array.from(keySet).sort((a, b) => b.localeCompare(a));
    return [
      ...sortedMonths.map((key) => ({
        key,
        label: formatPeriodFullLabel(key, language)
      })),
      {
        key: ALL_PERIODS_KEY,
        label: formatPeriodFullLabel(ALL_PERIODS_KEY, language)
      }
    ];
  }, [language, transactions]);

  const hiddenDeletedIds = useMemo(() => {
    const set = new Set<string>(committingDeleteIds);
    if (pendingDeleteTx) set.add(pendingDeleteTx.id);
    return set;
  }, [committingDeleteIds, pendingDeleteTx]);

  // Pre-filter untuk semua 3 tab agar transisi ViewPager 1:1 selalu menampilkan data nyata
  const groupedByTab = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = transactions
      .filter((tx) => {
        if (hiddenDeletedIds.has(tx.id)) return false;
        if (
          selectedPeriodKey !== ALL_PERIODS_KEY &&
          tx.periodKey !== selectedPeriodKey
        ) {
          return false;
        }
        if (!q) return true;

        const haystack = [
          tx.categoryLabel.id,
          tx.categoryLabel.en,
          tx.walletName,
          tx.toWalletName || '',
          tx.note || ''
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const dateDiff = (b.dateISO || '').localeCompare(a.dateISO || '');
        if (dateDiff !== 0) return dateDiff;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });

    return {
      all: groupTransactionsByDate(base),
      income: groupTransactionsByDate(base.filter((tx) => tx.type === 'income')),
      expense: groupTransactionsByDate(base.filter((tx) => tx.type === 'expense'))
    };
  }, [hiddenDeletedIds, searchQuery, selectedPeriodKey, transactions]);

  const editableCategories = useMemo(() => {
    if (!editingTx || editingTx.type === 'transfer') return [];
    const txType = editingTx.type;
    const baseList =
      txType === 'income' ? SYSTEM_INCOME_CATS : SYSTEM_EXPENSE_CATS;
    const result: Array<{ key: string; label: Record<AppLanguage, string> }> = [];
    const seen = new Set<string>();

    activeCustomCategories
      .filter((c) => c.type === txType)
      .sort((a, b) => b.createdAt - a.createdAt)
      .forEach((cat) => {
        if (hiddenCategorySet.has(cat.key) && cat.key !== editingTx.categoryKey) {
          return;
        }
        seen.add(cat.key);
        result.push({ key: cat.key, label: { id: cat.name, en: cat.name } });
      });

    baseList.forEach((sys) => {
      if (
        (hiddenCategorySet.has(sys.key) && sys.key !== editingTx.categoryKey) ||
        seen.has(sys.key)
      ) {
        return;
      }
      seen.add(sys.key);
      result.push(sys);
    });

    if (!seen.has(editingTx.categoryKey)) {
      result.unshift({
        key: editingTx.categoryKey,
        label: editingTx.categoryLabel
      });
    }

    return result;
  }, [activeCustomCategories, editingTx, hiddenCategorySet]);

  const openPeriodSheet = () => {
    triggerHaptic(8);
    setOpenSwipeTxId(null);
    setDraftPeriodKey(selectedPeriodKey);
    setPeriodSheetOpen(true);
  };

  const handleApplyPeriod = () => {
    triggerHaptic(10);
    setSelectedPeriodKey(draftPeriodKey);
    setPeriodSheetOpen(false);
  };

  const handleOpenEditSheet = useCallback((tx: MyKasTransaction) => {
    setEditingTx(tx);
    setEditAmount(tx.amount);
    setEditCategoryKey(tx.categoryKey);
    setEditWalletId(tx.walletId);
    setEditToWalletId(tx.toWalletId || '');
    setEditDateISO(tx.dateISO);
    setEditNote(formatNoteSmartCase(tx.note || ''));
    setEditExcludeFromBudget(Boolean(tx.excludeFromBudget));
  }, []);

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx || editAmount <= 0 || savingEdit) return;
    if (
      editingTx.type === 'transfer' &&
      (!editToWalletId || editToWalletId === editWalletId)
    ) {
      return;
    }

    triggerHaptic([10, 22, 10]);
    setSavingEdit(true);

    try {
      const pickedWallet = sortedWallets.find((w) => w.id === editWalletId);
      const pickedToWallet =
        editingTx.type === 'transfer'
          ? sortedWallets.find((w) => w.id === editToWalletId)
          : undefined;

      const pickedCategory =
        editingTx.type === 'transfer'
          ? { key: editingTx.categoryKey, label: editingTx.categoryLabel }
          : editableCategories.find((c) => c.key === editCategoryKey) || {
              key: editingTx.categoryKey,
              label: editingTx.categoryLabel
            };

      await Promise.resolve(
        onUpdateTransaction?.(editingTx.id, {
          amount: editAmount,
          categoryKey: pickedCategory.key,
          categoryLabel: pickedCategory.label,
          walletId: pickedWallet?.id || editingTx.walletId,
          walletName: pickedWallet?.name || editingTx.walletName,
          ...(editingTx.type === 'transfer'
            ? {
                toWalletId: pickedToWallet?.id || editingTx.toWalletId,
                toWalletName: pickedToWallet?.name || editingTx.toWalletName
              }
            : {}),
          dateISO: editDateISO || editingTx.dateISO,
          note: formatNoteSmartCase(editNote).trim(),
          excludeFromBudget:
            editingTx.type === 'expense' && !editingTx.routineId
              ? editExcludeFromBudget
              : false
        })
      );

      setEditingTx(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!deletingTx) return;
    const target = deletingTx;
    triggerHaptic(12);

    // Jika masih ada penghapusan tertunda sebelumnya, eksekusi dulu agar tidak hilang
    if (pendingDeleteRef.current && pendingDeleteRef.current.id !== target.id) {
      commitDeferredDelete(pendingDeleteRef.current.id);
    }

    clearSnackbarTimers();
    setDeletingTx(null);
    pendingDeleteRef.current = target;
    setPendingDeleteTx(target);

    setIsSnackbarClosing(false);
    setIsSnackbarEntered(false);
    setCountdownActive(false);
    setUndoSnackbar({
      id: Date.now(),
      message: isID ? '1 transaksi dihapus' : '1 transaction deleted'
    });

    snackbarRafRef.current = window.requestAnimationFrame(() => {
      snackbarRafRef.current = window.requestAnimationFrame(() => {
        setIsSnackbarEntered(true);
        setCountdownActive(true);
      });
    });

    undoTimerRef.current = window.setTimeout(() => {
      const toCommit = pendingDeleteRef.current;
      undoTimerRef.current = null;
      if (toCommit) {
        pendingDeleteRef.current = null;
        setPendingDeleteTx(null);
        commitDeferredDelete(toCommit.id);
      }
      dismissUndoSnackbar();
    }, UNDO_TIMEOUT_MS);
  };

  const handleUndoDelete = () => {
    if (!pendingDeleteRef.current) {
      dismissUndoSnackbar();
      return;
    }
    triggerHaptic(10);
    pendingDeleteRef.current = null;
    setPendingDeleteTx(null);
    dismissUndoSnackbar();
  };

  const handleImageError = useCallback((src: string) => {
    setFailedImages((prev) => ({ ...prev, [src]: true }));
  }, []);

  const activeTabIndex = HISTORY_TABS.indexOf(filterTab);
  const showSkeleton = isLoading || isRefreshing;

  // Gestur drag langsung di bar Segmented Control
  const handleSegTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    segStartXRef.current = e.touches[0].clientX;
    segDidDragRef.current = false;
  };

  const handleSegTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (segStartXRef.current === null || !segBarRef.current) return;
    const touchX = e.touches[0].clientX;
    if (!segDidDragRef.current && Math.abs(touchX - segStartXRef.current) < 10) {
      return;
    }
    segDidDragRef.current = true;
    const rect = segBarRef.current.getBoundingClientRect();
    const segWidth = rect.width / 3;
    const rawPos = (touchX - rect.left - segWidth / 2) / segWidth;
    setSegDragIndex(Math.max(0, Math.min(2, rawPos)));
  };

  const handleSegTouchEnd = () => {
    if (segDidDragRef.current && segDragIndex !== null) {
      const targetIdx = Math.round(segDragIndex);
      switchFilterTab(HISTORY_TABS[targetIdx]);
    }
    segStartXRef.current = null;
    setSegDragIndex(null);
  };

  // Gestur ViewPager slide layar penuh pada area daftar transaksi
  const handlePagerTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || openSwipeTxId !== null) return;
    pagerStartXRef.current = e.touches[0].clientX;
    pagerStartYRef.current = e.touches[0].clientY;
    pagerStartTimeRef.current = Date.now();
    pagerLockAxisRef.current = null;
  };

  const handlePagerTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      pagerStartXRef.current === null ||
      pagerStartYRef.current === null ||
      openSwipeTxId !== null
    ) {
      return;
    }

    const dx = e.touches[0].clientX - pagerStartXRef.current;
    const dy = e.touches[0].clientY - pagerStartYRef.current;

    if (pagerLockAxisRef.current === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      pagerLockAxisRef.current =
        Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
      if (pagerLockAxisRef.current === 'x') {
        setIsPagerDragging(true);
      }
    }

    if (pagerLockAxisRef.current !== 'x') return;

    const isPullingPastLeftEdge = activeTabIndex === 0 && dx > 0;
    const isPullingPastRightEdge =
      activeTabIndex === HISTORY_TABS.length - 1 && dx < 0;
    const dampedDx =
      isPullingPastLeftEdge || isPullingPastRightEdge ? dx * 0.24 : dx;

    setPagerDragX(dampedDx);
  };

  const handlePagerTouchEnd = () => {
    if (pagerLockAxisRef.current === 'x') {
      const viewportW = pagerViewportRef.current?.clientWidth || 360;
      const elapsed = Math.max(1, Date.now() - pagerStartTimeRef.current);
      const velocity = Math.abs(pagerDragX) / elapsed;
      const shouldSwitch =
        Math.abs(pagerDragX) > viewportW * 0.22 ||
        (Math.abs(pagerDragX) > 28 && velocity > 0.32);

      let nextIdx = activeTabIndex;
      if (shouldSwitch) {
        if (pagerDragX < 0 && activeTabIndex < HISTORY_TABS.length - 1) {
          nextIdx = activeTabIndex + 1;
        } else if (pagerDragX > 0 && activeTabIndex > 0) {
          nextIdx = activeTabIndex - 1;
        }
      }

      triggerPagerSnapWindow();
      setIsPagerDragging(false);
      setPagerDragX(0);

      if (nextIdx !== activeTabIndex) {
        triggerHaptic(8);
        setOpenSwipeTxId(null);
        setFilterTab(HISTORY_TABS[nextIdx]);
      }
    } else {
      setIsPagerDragging(false);
      setPagerDragX(0);
    }

    pagerStartXRef.current = null;
    pagerStartYRef.current = null;
    pagerLockAxisRef.current = null;
  };

  const pagerWidth = pagerViewportRef.current?.clientWidth || 360;
  const pagerProgress = isPagerDragging ? -pagerDragX / pagerWidth : 0;
  const visualTabPos =
    segDragIndex !== null
      ? segDragIndex
      : Math.max(0, Math.min(2, activeTabIndex + pagerProgress));
  const isInteractingTab = isPagerDragging || segDragIndex !== null;
  const keepAllPanesExpanded = isInteractingTab || isPagerSnapping;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="bg-[#FAFAFA] dark:bg-[#111216] min-h-[calc(100dvh-110px)] flex flex-col select-none"
    >
      {/* Bahu Lengkungan Kanvas Menyatu Utuh & Sticky di Bawah App Header Maroon (Anti Garis Bocor) */}
      <div
        style={{ top: 'calc(58 * var(--u) + var(--sat) - 1px)' }}
        className="sticky z-20 -mt-[2px] pt-[1px] bg-[#FAFAFA] dark:bg-[#111216]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[calc(28*var(--u))] bg-[#730217]"
        />
        <div className="relative bg-[#FAFAFA] dark:bg-[#111216] rounded-t-[calc(24*var(--u))] px-[calc(16*var(--u))] pt-[calc(18*var(--u))] pb-[calc(12*var(--u))] space-y-[calc(12*var(--u))]">
          {/* 1. Segmented Control 3 Tab Borderless: Cross-fade Pil Per Tab (Anti Potong Teks) */}
          <div
            ref={segBarRef}
            role="tablist"
            aria-label={isID ? 'Filter jenis transaksi' : 'Transaction filter'}
            onTouchStart={handleSegTouchStart}
            onTouchMove={handleSegTouchMove}
            onTouchEnd={handleSegTouchEnd}
            onTouchCancel={handleSegTouchEnd}
            className="grid grid-cols-3 h-[calc(40*var(--u))] p-[calc(3*var(--u))] rounded-full bg-white dark:bg-[#191A20] shadow-[0_1px_4px_rgba(15,23,42,0.05)] touch-pan-y"
          >
            {(
              [
                { key: 'all', label: isID ? 'Semua' : 'All' },
                { key: 'income', label: t.common.income },
                { key: 'expense', label: t.common.expense }
              ] as const
            ).map((tab, idx) => {
              const activeWeight = Math.max(
                0,
                1 - Math.abs(visualTabPos - idx)
              );
              const fadeTransition = isInteractingTab
                ? 'none'
                : `opacity ${PAGER_SNAP_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;

              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={filterTab === tab.key}
                  onClick={() => {
                    if (segDidDragRef.current) {
                      segDidDragRef.current = false;
                      return;
                    }
                    switchFilterTab(tab.key);
                  }}
                  className="relative flex items-center justify-center rounded-full text-[calc(12.5*var(--u))] font-semibold"
                >
                  <span
                    aria-hidden="true"
                    style={{
                      opacity: activeWeight,
                      transition: fadeTransition
                    }}
                    className="pointer-events-none absolute inset-0 rounded-full bg-[#730217] will-change-[opacity]"
                  />
                  <span
                    style={{
                      opacity: 1 - activeWeight,
                      transition: fadeTransition
                    }}
                    className="relative z-10 text-[#0F172A] dark:text-[#E7E8EC] will-change-[opacity]"
                  >
                    {tab.label}
                  </span>
                  <span
                    aria-hidden="true"
                    style={{
                      opacity: activeWeight,
                      transition: fadeTransition
                    }}
                    className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-white will-change-[opacity]"
                  >
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 2. Baris Pencarian & Tombol Filter Periode (Sudut Lengkung Seragam 12u) */}
          <div className="flex items-center gap-[calc(8*var(--u))]">
            <div className="flex-1 min-w-0 h-[calc(40*var(--u))] px-[calc(12*var(--u))] rounded-[calc(12*var(--u))] bg-white dark:bg-[#292B34] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center gap-[calc(8*var(--u))] focus-within:ring-1 focus-within:ring-[#730217]/35 dark:focus-within:ring-[#E06A7D]/50 transition-shadow">
              <Search
                className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#64748B] dark:text-[#8D94A3] shrink-0"
                strokeWidth={2.1}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setOpenSwipeTxId(null);
                  setSearchQuery(e.target.value);
                }}
                placeholder={
                  isID
                    ? 'Cari transaksi, kategori, atau wallet...'
                    : 'Search transaction, category, or wallet...'
                }
                className="w-full min-w-0 bg-transparent text-[calc(12.5*var(--u))] text-[#0F172A] dark:text-[#E7E8EC] placeholder:text-[#64748B] dark:placeholder:text-[#8D94A3] outline-none focus:outline-none select-text"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    setSearchQuery('');
                  }}
                  aria-label={isID ? 'Hapus pencarian' : 'Clear search'}
                  className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-[#F1F5F9] dark:bg-[#323540] text-[#64748B] dark:text-[#B8BDC8] flex items-center justify-center shrink-0"
                >
                  <X className="w-[calc(12*var(--u))] h-[calc(12*var(--u))]" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={openPeriodSheet}
              title={formatPeriodFullLabel(selectedPeriodKey, language)}
              aria-label={`${isID ? 'Pilih Periode' : 'Select Period'}: ${formatPeriodFullLabel(selectedPeriodKey, language)}`}
              className="h-[calc(40*var(--u))] px-[calc(11*var(--u))] rounded-[calc(12*var(--u))] bg-[#FCECEF] dark:bg-[#3B1720] active:bg-[#F9D8E0] dark:active:bg-[#46101D] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center gap-[calc(4*var(--u))] shrink-0 transition-[transform,background-color] duration-200 active:scale-95"
            >
              <Calendar
                className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] shrink-0"
                strokeWidth={2.1}
              />
              <ChevronDown
                className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] shrink-0"
                strokeWidth={2.3}
              />
            </button>
          </div>
        </div>
      </div>

      {/* 3. Daftar Transaksi 3-Pane Horizontal ViewPager (Kartu Non-Edge-to-Edge) */}
      <div
        ref={pagerViewportRef}
        onTouchStart={handlePagerTouchStart}
        onTouchMove={handlePagerTouchMove}
        onTouchEnd={handlePagerTouchEnd}
        onTouchCancel={handlePagerTouchEnd}
        className="flex-1 bg-[#FAFAFA] dark:bg-[#111216] pt-[calc(6*var(--u))] pb-[calc(24*var(--u))] overflow-x-hidden"
      >
        <SkeletonSection
          isLoading={showSkeleton}
          hasData={!showSkeleton}
          fallback={
            <div className="px-[calc(16*var(--u))]">
              <SkeletonList count={5} variant="transaction" />
            </div>
          }
        >
          <div
            style={{
              transform: `translate3d(calc(${-activeTabIndex * 100}% + ${pagerDragX}px), 0, 0)`,
              transition: isPagerDragging
                ? 'none'
                : `transform ${PAGER_SNAP_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
            }}
            className="flex items-start w-full will-change-transform"
          >
            {HISTORY_TABS.map((tabKey, tabIdx) => {
              const groups = groupedByTab[tabKey];
              const isCurrentPane = tabKey === filterTab;
              const collapsePane = !isCurrentPane && !keepAllPanesExpanded;

              return (
                <div
                  key={tabKey}
                  aria-hidden={!isCurrentPane}
                  className={`w-full shrink-0 ${
                    collapsePane ? 'h-0 overflow-hidden' : ''
                  }`}
                >
                  {groups.length === 0 ? (
                    <div className="px-[calc(24*var(--u))] py-[calc(44*var(--u))] text-center space-y-[calc(8*var(--u))]">
                      <span className="w-[calc(48*var(--u))] h-[calc(48*var(--u))] rounded-full bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center mx-auto">
                        <Receipt
                          className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                          strokeWidth={2}
                        />
                      </span>
                      <p className="text-[calc(14*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                        {isID ? 'Belum Ada Transaksi' : 'No Transactions Found'}
                      </p>
                      <p className="text-[calc(12*var(--u))] text-[#64748B] dark:text-[#8D94A3] max-w-[calc(240*var(--u))] mx-auto leading-snug">
                        {searchQuery.trim()
                          ? isID
                            ? 'Coba ubah kata kunci pencarian atau pilih periode lain.'
                            : 'Try another keyword or switch the period filter.'
                          : isID
                            ? `Belum ada catatan transaksi pada ${formatPeriodFullLabel(selectedPeriodKey, language)}.`
                            : `No transactions recorded in ${formatPeriodFullLabel(selectedPeriodKey, language)}.`}
                      </p>
                    </div>
                  ) : (
                    <div className="px-[calc(16*var(--u))] space-y-[calc(16*var(--u))]">
                      {groups.map((group) => (
                        <section key={`${tabKey}-${group.dateISO}`}>
                          <div className="px-[calc(2*var(--u))] pb-[calc(8*var(--u))] flex items-baseline justify-between gap-[calc(8*var(--u))]">
                            <h2 className="text-[calc(14*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC]">
                              {formatGroupDateLabel(group.dateISO, isID)}
                            </h2>
                            <span className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] tabular-nums shrink-0">
                              {group.items.length}{' '}
                              {isID
                                ? 'transaksi'
                                : group.items.length === 1
                                  ? 'transaction'
                                  : 'transactions'}
                            </span>
                          </div>

                          <div className="bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden divide-y divide-[#F1F5F9] dark:divide-[#292B33]">
                            {group.items.map((tx) => (
                              <SwipeableTxRow
                                key={`${tabKey}-${tx.id}`}
                                tx={tx}
                                language={language}
                                isID={isID}
                                isOpen={
                                  isCurrentPane && openSwipeTxId === tx.id
                                }
                                isLastTab={tabIdx === HISTORY_TABS.length - 1}
                                customCategory={customCategoryByKey.get(
                                  tx.categoryKey
                                )}
                                failedImages={failedImages}
                                onImageError={handleImageError}
                                onOpenSwipe={(id) => setOpenSwipeTxId(id)}
                                onCloseSwipe={() => setOpenSwipeTxId(null)}
                                onSelect={(id) => onSelectTransaction?.(id)}
                                onEdit={handleOpenEditSheet}
                                onDelete={(target) => setDeletingTx(target)}
                                canEdit={Boolean(onUpdateTransaction)}
                                canDelete={Boolean(onDeleteTransaction)}
                              />
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SkeletonSection>
      </div>

      {/* ==================== SNACKBAR URUNGKAN HAPUS — GAYA NOTIFIKASI (MOBILE + PWA) ==================== */}
      {undoSnackbar && (
        <div
          key={undoSnackbar.id}
          role="status"
          aria-live="polite"
          style={{
            bottom: 'calc(96 * var(--u) + var(--sab))',
            transform:
              isSnackbarEntered && !isSnackbarClosing
                ? 'translate3d(0, 0, 0)'
                : 'translate3d(0, calc(16 * var(--u)), 0)',
            opacity: isSnackbarEntered && !isSnackbarClosing ? 1 : 0,
            transition: `transform ${
              isSnackbarClosing ? SNACKBAR_EXIT_MS : SNACKBAR_ENTER_MS
            }ms ${
              isSnackbarClosing
                ? 'cubic-bezier(0.32, 0.72, 0, 1)'
                : 'cubic-bezier(0.22, 1, 0.36, 1)'
            }, opacity ${
              isSnackbarClosing ? SNACKBAR_EXIT_MS : SNACKBAR_ENTER_MS
            }ms ${
              isSnackbarClosing
                ? 'cubic-bezier(0.32, 0.72, 0, 1)'
                : 'cubic-bezier(0.22, 1, 0.36, 1)'
            }`
          }}
          className="fixed inset-x-[calc(16*var(--u))] z-50 max-w-[648px] mx-auto rounded-[calc(8*var(--u))] bg-[#0F172A] text-white overflow-hidden shadow-[0_6px_20px_rgba(15,23,42,0.16)] will-change-[transform,opacity]"
        >
          <div className="px-[calc(14*var(--u))] py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]">
            <span className="text-[calc(12*var(--u))] font-medium text-white truncate">
              {undoSnackbar.message}
            </span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="text-[calc(12*var(--u))] font-semibold text-[#F28C0F] px-[calc(6*var(--u))] py-[calc(4*var(--u))] -mr-[calc(6*var(--u))] active:opacity-70 transition-opacity shrink-0"
            >
              {isID ? 'Urungkan' : 'Undo'}
            </button>
          </div>

          <div className="w-full h-[2.5px] bg-white/10">
            <div
              style={{
                transform: countdownActive ? 'scaleX(0)' : 'scaleX(1)',
                transformOrigin: 'left center',
                transition: countdownActive
                  ? `transform ${UNDO_TIMEOUT_MS}ms linear`
                  : 'none'
              }}
              className="h-full w-full bg-[#F28C0F] will-change-transform"
            />
          </div>
        </div>
      )}

      {/* ==================== BOTTOM SHEET: PILIH PERIODE ==================== */}
      <BottomSheet
        open={periodSheetOpen}
        onClose={() => setPeriodSheetOpen(false)}
        title={isID ? 'Pilih Periode' : 'Select Period'}
        subtitle={
          isID
            ? 'Tampilkan riwayat transaksi sesuai periode.'
            : 'Show transaction history by period.'
        }
      >
        <div className="space-y-[calc(14*var(--u))]">
          <div className="max-h-[calc(310*var(--u))] overflow-y-auto no-scrollbar [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-[calc(10*var(--u))] bg-[#FAFAFA] dark:bg-[#202229] divide-y divide-[#E2E8F0]/60 dark:divide-[#292B33]">
            {periodOptions.map((opt) => {
              const selected = draftPeriodKey === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setDraftPeriodKey(opt.key);
                  }}
                  className={`w-full px-[calc(14*var(--u))] py-[calc(13*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-colors ${
                    selected
                      ? 'bg-[#FCECEF] dark:bg-[#3B1720]'
                      : 'bg-[#FAFAFA] dark:bg-[#202229] active:bg-[#F1F5F9] dark:active:bg-[#292B34]'
                  }`}
                >
                  <span
                    className={`text-[calc(14*var(--u))] leading-snug capitalize text-[#0F172A] dark:text-[#E7E8EC] ${
                      selected ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {opt.label}
                  </span>

                  <span
                    className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      selected
                        ? 'bg-[#730217] text-white'
                        : 'border-[1.75px] border-[#CBD5E1] dark:border-[#656B78]'
                    }`}
                  >
                    {selected && (
                      <Check
                        className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
                        strokeWidth={2.8}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleApplyPeriod}
            className="w-full h-[calc(46*var(--u))] rounded-full bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
          >
            {isID ? 'Terapkan' : 'Apply'}
          </button>
        </div>
      </BottomSheet>

      {/* ==================== BOTTOM SHEET: UBAH TRANSAKSI ==================== */}
      <BottomSheet
        open={editingTx !== null}
        onClose={() => !savingEdit && setEditingTx(null)}
        title={isID ? 'Ubah Transaksi' : 'Edit Transaction'}
        subtitle={
          editingTx
            ? editingTx.type === 'income'
              ? t.common.income
              : editingTx.type === 'transfer'
                ? 'Transfer'
                : t.common.expense
            : undefined
        }
      >
        {editingTx && (
          <form
            onSubmit={(e) => void handleSubmitEdit(e)}
            className="space-y-[calc(13*var(--u))]"
          >
            {/* Nominal */}
            <div className="space-y-[calc(6*var(--u))]">
              <label
                htmlFor="mk-edit-tx-amount"
                className="block text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]"
              >
                {isID ? 'Nominal' : 'Amount'}
              </label>
              <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(14*var(--u))] h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-[#E2E8F0] dark:border-[#30333D] focus-within:border-[#730217] dark:focus-within:border-[#E06A7D] focus-within:bg-white dark:focus-within:bg-[#292B34] transition-colors">
                <span className="text-[calc(16*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] shrink-0">
                  Rp
                </span>
                <input
                  id="mk-edit-tx-amount"
                  type="text"
                  inputMode="numeric"
                  value={formatNumberID(editAmount)}
                  onChange={(e) => {
                    const num = Number(e.target.value.replace(/\D/g, '') || 0);
                    if (num <= 999_999_999_999) setEditAmount(num);
                  }}
                  placeholder="0"
                  className="w-full bg-transparent text-[calc(17*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] tabular-nums outline-none focus:outline-none select-text"
                />
              </div>
            </div>

            {/* Kategori (khusus Pemasukan & Pengeluaran) */}
            {editingTx.type !== 'transfer' && editableCategories.length > 0 && (
              <div className="space-y-[calc(6*var(--u))]">
                <p className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                  {isID ? 'Kategori' : 'Category'}
                </p>
                <div className="grid grid-cols-4 gap-[calc(6*var(--u))] max-h-[calc(154*var(--u))] overflow-y-auto no-scrollbar [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {editableCategories.map((cat) => {
                    const selected = cat.key === editCategoryKey;
                    const { imageSrc, iconBg, iconText, Icon: IconComp } =
                      getCategoryVisual(
                        cat.key,
                        editingTx.type,
                        customCategoryByKey.get(cat.key)
                      );
                    const showImg = Boolean(imageSrc && !failedImages[imageSrc]);

                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => {
                          triggerHaptic(6);
                          setEditCategoryKey(cat.key);
                        }}
                        className={`rounded-[calc(8*var(--u))] py-[calc(7*var(--u))] px-[calc(4*var(--u))] flex flex-col items-center gap-[calc(4*var(--u))] transition-colors active:scale-95 ${
                          selected
                            ? 'bg-[#FCECEF] dark:bg-[#3B1720] ring-1 ring-[#730217] dark:ring-[#E06A7D]'
                            : 'bg-[#FAFAFA] dark:bg-[#202229]'
                        }`}
                      >
                        {showImg && imageSrc ? (
                          <span className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-full bg-[#F1F5F9] dark:bg-[#292B34] flex items-center justify-center overflow-hidden">
                            <img
                              src={imageSrc}
                              alt={cat.label[language]}
                              draggable={false}
                              decoding="sync"
                              onError={() => handleImageError(imageSrc)}
                              className="w-full h-full object-contain scale-[1.06] pointer-events-none"
                            />
                          </span>
                        ) : (
                          <span
                            className={`w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-full ${iconBg} ${iconText} flex items-center justify-center`}
                          >
                            <IconComp className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
                          </span>
                        )}
                        <span
                          className={`text-[calc(10*var(--u))] font-semibold leading-tight text-center line-clamp-1 ${
                            selected
                              ? 'text-[#730217] dark:text-[#E06A7D]'
                              : 'text-[#475569] dark:text-[#B8BDC8]'
                          }`}
                        >
                          {cat.label[language]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Wallet Sumber (dan Tujuan jika Transfer) */}
            {sortedWallets.length > 0 && (
              <div className="space-y-[calc(8*var(--u))]">
                <div className="space-y-[calc(5*var(--u))]">
                  <p className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                    {editingTx.type === 'transfer'
                      ? isID
                        ? 'Dari Wallet'
                        : 'From Wallet'
                      : 'Wallet'}
                  </p>
                  <div className="flex gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-[calc(2*var(--u))]">
                    {sortedWallets.map((w) => {
                      const active = w.id === editWalletId;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic(6);
                            setEditWalletId(w.id);
                          }}
                          className={`h-[calc(34*var(--u))] px-[calc(11*var(--u))] rounded-full text-[calc(12*var(--u))] font-semibold flex items-center gap-[calc(5*var(--u))] shrink-0 transition-colors ${
                            active
                              ? 'bg-[#730217] text-white'
                              : 'bg-[#F1F5F9] dark:bg-[#202229] text-[#0F172A] dark:text-[#E7E8EC]'
                          }`}
                        >
                          <Wallet className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" />
                          <span>{w.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {editingTx.type === 'transfer' && (
                  <div className="space-y-[calc(5*var(--u))]">
                    <p className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                      {isID ? 'Ke Wallet' : 'To Wallet'}
                    </p>
                    <div className="flex gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-[calc(2*var(--u))]">
                      {sortedWallets
                        .filter((w) => w.id !== editWalletId)
                        .map((w) => {
                          const active = w.id === editToWalletId;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => {
                                triggerHaptic(6);
                                setEditToWalletId(w.id);
                              }}
                              className={`h-[calc(34*var(--u))] px-[calc(11*var(--u))] rounded-full text-[calc(12*var(--u))] font-semibold flex items-center gap-[calc(5*var(--u))] shrink-0 transition-colors ${
                                active
                                  ? 'bg-[#730217] text-white'
                                  : 'bg-[#F1F5F9] dark:bg-[#202229] text-[#0F172A] dark:text-[#E7E8EC]'
                              }`}
                            >
                              <Wallet className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" />
                              <span>{w.name}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tanggal & Catatan */}
            <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
              <div className="space-y-[calc(5*var(--u))]">
                <label
                  htmlFor="mk-edit-tx-date"
                  className="block text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]"
                >
                  {isID ? 'Tanggal' : 'Date'}
                </label>
                <input
                  id="mk-edit-tx-date"
                  type="date"
                  value={editDateISO}
                  onChange={(e) => setEditDateISO(e.target.value)}
                  className="w-full h-[calc(42*var(--u))] px-[calc(10*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-[#E2E8F0] dark:border-[#30333D] focus:border-[#730217] dark:focus:border-[#E06A7D] focus:bg-white dark:focus:bg-[#292B34] text-[calc(12.5*var(--u))] font-medium text-[#0F172A] dark:text-[#E7E8EC] tabular-nums outline-none"
                />
              </div>

              <div className="space-y-[calc(5*var(--u))]">
                <label
                  htmlFor="mk-edit-tx-note"
                  className="block text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]"
                >
                  {isID ? 'Catatan' : 'Note'}
                </label>
                <input
                  id="mk-edit-tx-note"
                  type="text"
                  autoCapitalize="words"
                  maxLength={60}
                  value={editNote}
                  onChange={(e) =>
                    setEditNote(formatNoteSmartCase(e.target.value))
                  }
                  placeholder={isID ? 'Opsional' : 'Optional'}
                  className="w-full h-[calc(42*var(--u))] px-[calc(10*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-[#E2E8F0] dark:border-[#30333D] focus:border-[#730217] dark:focus:border-[#E06A7D] focus:bg-white dark:focus:bg-[#292B34] text-[calc(12.5*var(--u))] text-[#0F172A] dark:text-[#E7E8EC] placeholder:text-[#94A3B8] dark:placeholder:text-[#8D94A3] outline-none select-text"
                />
              </div>
            </div>

            {editingTx.type === 'expense' && !editingTx.routineId && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(6);
                  setEditExcludeFromBudget((v) => !v);
                }}
                className="w-full px-[calc(12*var(--u))] py-[calc(9.5*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#202229] flex items-center justify-between gap-[calc(10*var(--u))] text-left"
              >
                <span className="text-[calc(12*var(--u))] font-medium text-[#475569] dark:text-[#B8BDC8]">
                  {isID
                    ? 'Kecualikan dari perhitungan anggaran'
                    : 'Exclude from monthly budget'}
                </span>
                <span
                  role="switch"
                  aria-checked={editExcludeFromBudget}
                  className={`w-[calc(36*var(--u))] h-[calc(20*var(--u))] rounded-full p-[calc(2*var(--u))] flex items-center transition-colors shrink-0 ${
                    editExcludeFromBudget
                      ? 'bg-[#730217]'
                      : 'bg-[#CBD5E1] dark:bg-[#323540]'
                  }`}
                >
                  <span
                    style={{
                      transform: editExcludeFromBudget
                        ? 'translate3d(calc(16*var(--u)), 0, 0)'
                        : 'translate3d(0, 0, 0)'
                    }}
                    className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] rounded-full bg-white transition-transform duration-200"
                  />
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-[calc(10*var(--u))] pt-[calc(2*var(--u))]">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingTx(null)}
                className={OUTLINE_BTN_CLS}
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={
                  editAmount <= 0 ||
                  savingEdit ||
                  (editingTx.type === 'transfer' &&
                    (!editToWalletId || editToWalletId === editWalletId))
                }
                className={`${PRIMARY_BTN_CLS} disabled:bg-[#CBD5E1] dark:disabled:bg-[#323540] dark:disabled:text-[#656B78] disabled:cursor-not-allowed`}
              >
                {savingEdit ? t.common.loading : t.common.save}
              </button>
            </div>
          </form>
        )}
      </BottomSheet>

      {/* ==================== BOTTOM SHEET: KONFIRMASI HAPUS ==================== */}
      <BottomSheet
        open={deletingTx !== null}
        onClose={() => setDeletingTx(null)}
        title={isID ? 'Hapus Transaksi?' : 'Delete Transaction?'}
      >
        {deletingTx && (
          <div className="space-y-[calc(14*var(--u))]">
            <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] dark:bg-[#202229] px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
              <div className="min-w-0">
                <p className="text-[calc(13.5*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] truncate">
                  {deletingTx.categoryLabel[language]}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] truncate mt-[calc(2*var(--u))]">
                  {deletingTx.walletName} ·{' '}
                  {formatGroupDateLabel(deletingTx.dateISO, isID)}
                </p>
              </div>
              <span className="text-[calc(13.5*var(--u))] font-bold text-[#BF0B2C] dark:text-[#F07178] tabular-nums shrink-0">
                {formatIDR(deletingTx.amount)}
              </span>
            </div>

            <p className="text-[calc(12*var(--u))] text-[#64748B] dark:text-[#8D94A3] leading-snug">
              {isID
                ? 'Saldo wallet terkait akan otomatis dikembalikan setelah transaksi ini dihapus.'
                : 'The linked wallet balance will be automatically restored after deletion.'}
            </p>

            <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={() => setDeletingTx(null)}
                className={OUTLINE_BTN_CLS}
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] active:bg-[#991B1B] text-white text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
              >
                {isID ? 'Hapus' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};

export default RiwayatPage;
