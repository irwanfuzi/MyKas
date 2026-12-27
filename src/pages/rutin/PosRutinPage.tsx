import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Coins,
  Film,
  Fuel,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Info,
  MoreHorizontal,
  Pencil,
  PieChart,
  Plane,
  Plus,
  Receipt,
  Repeat,
  Search,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Utensils,
  Wallet,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useBackAction } from '../../lib/back';
import { readContextPreference, triggerHaptic } from '../../lib/context';
import {
  MYKAS_ROUTINE_ASSETS,
  MYKAS_TRANSACTION_CATEGORY_ASSETS,
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { AppLanguage, useAppLanguage } from '../../lib/language';
import {
  CustomCategoryItem,
  MYKAS_CUSTOM_CATEGORY_PNG_ASSETS,
  getCustomColorStyle,
  getCustomLegacyIconComponent,
  resolveCustomCategoryImageSrc
} from '../kategori/KelolaKategoriPage';
import { MyKasTransaction, MyKasWallet } from '../../types/finance';

export type RoutineFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly';
export type RoutineTabKey = 'summary' | 'items' | 'history';
export type RoutineSortKey =
  | 'latest'
  | 'highest_estimate'
  | 'lowest_estimate'
  | 'highest_progress'
  | 'name_asc';

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

export interface RoutineItem {
  id: string;
  name: string;
  categoryKey: string;
  frequency: RoutineFrequency;
  amountPerCycle: number;
  spentThisMonth: number;
  walletId?: string;
  recordedThisPeriod?: boolean;
  createdAt: number;
}

export interface RoutineHistoryEntry {
  id: string;
  routineId: string;
  routineName: string;
  categoryKey: string;
  amount: number;
  walletName: string;
  dateISO: string;
  createdAt: number;
}

export interface PosRutinPageProps {
  items?: RoutineItem[];
  /** @deprecated Riwayat kini dihitung otomatis real-time dari transactions (routineId) */
  history?: RoutineHistoryEntry[];
  wallets?: MyKasWallet[];
  transactions?: MyKasTransaction[];
  customCategories?: CustomCategoryItem[];
  hiddenCategoryKeys?: string[];
  onBack?: () => void;
  onSaveItem?: (item: RoutineItem, isNew: boolean) => Promise<void> | void;
  onDeleteItem?: (itemId: string) => Promise<void> | void;
  onRecordRoutineTx?: (payload: {
    item: RoutineItem;
    amount: number;
    walletId?: string;
    dateISO: string;
  }) => Promise<void> | void;
  onDeleteHistoryEntry?: (transactionId: string) => Promise<void> | void;
}

interface RoutineCategoryOption {
  key: string;
  label: Record<AppLanguage, string>;
  imageSrc: string;
  iconBg: string;
  iconText: string;
  Icon: IconCompType;
}

const ESTIMASI_BANNER_IMG =
  MYKAS_ROUTINE_ASSETS[0] || '/images/mykas/rutin/estimasi-bulanan.png';
const EXPENSE_ICON_DIR = '/images/mykas/transaksi/pengeluaran/';

const INSET_GROUP_CLS =
  'rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] dark:bg-[#202229] divide-y divide-[#E2E8F0]/60 dark:divide-[#292B33]';
const FIELD_BOX_CLS =
  'flex items-center px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-[#E2E8F0] dark:border-[#30333D] focus-within:border-[#730217] dark:focus-within:border-[#E06A7D] focus-within:bg-white dark:focus-within:bg-[#292B34] transition-colors';
const OUTLINE_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] dark:border-[#E06A7D] bg-white dark:bg-[#191A20] text-[#730217] dark:text-[#E06A7D] text-[calc(13.5*var(--u))] font-semibold active:scale-[0.98] transition-transform';

const FREQUENCY_MULTIPLIER: Record<RoutineFrequency, number> = {
  daily: 30,
  weekly: 4,
  biweekly: 2,
  monthly: 1
};

const FREQUENCY_META: Record<
  RoutineFrequency,
  {
    label: Record<AppLanguage, string>;
    badgeClass: string;
    cycleUnit: Record<AppLanguage, string>;
  }
> = {
  daily: {
    label: { id: 'Harian', en: 'Daily' },
    badgeClass: 'bg-[#FCECEF] text-[#9F1239] dark:bg-[#3B1720] dark:text-[#E06A7D]',
    cycleUnit: { id: 'per hari', en: 'per day' }
  },
  weekly: {
    label: { id: 'Mingguan', en: 'Weekly' },
    badgeClass: 'bg-[#FEF3C7] text-[#B45309] dark:text-[#F2B84B]',
    cycleUnit: { id: 'per minggu', en: 'per week' }
  },
  biweekly: {
    label: { id: '2 Mingguan', en: 'Biweekly' },
    badgeClass: 'bg-[#F3E8FF] text-[#7E22CE] dark:text-[#C4B5FD]',
    cycleUnit: { id: 'per 2 minggu', en: 'per 2 weeks' }
  },
  monthly: {
    label: { id: 'Bulanan', en: 'Monthly' },
    badgeClass: 'bg-[#E0F2FE] text-[#0369A1] dark:text-[#69A7F5]',
    cycleUnit: { id: 'per bulan', en: 'per month' }
  }
};

const SYSTEM_ROUTINE_SPECS: ReadonlyArray<
  [string, string, string, string, string, string, IconCompType]
> = [
  ['food_drink', 'Konsumsi', 'Food', 'konsumsi.png', 'bg-[#059669]/10', 'text-[#059669]', Utensils],
  ['transport', 'Transportasi', 'Transport', 'transportasi.png', 'bg-[#730217]/10', 'text-[#730217]', Fuel],
  ['bills', 'Tagihan', 'Bills', 'tagihan.png', 'bg-[#F28C0F]/15', 'text-[#D97706]', Receipt],
  ['housing', 'Hunian', 'Housing', 'hunian.png', 'bg-[#730217]/10', 'text-[#730217]', Home],
  ['household', 'Rumah Tangga', 'Household', 'rumah-tangga.png', 'bg-[#0284C7]/10', 'text-[#0284C7]', ShoppingCart],
  ['shopping', 'Belanja', 'Shopping', 'belanja.png', 'bg-[#BF0B2C]/10', 'text-[#BF0B2C]', ShoppingBag],
  ['health', 'Kesehatan', 'Healthcare', 'kesehatan.png', 'bg-[#059669]/10', 'text-[#059669]', HeartPulse],
  ['entertainment', 'Hiburan', 'Entertainment', 'hiburan.png', 'bg-[#9333EA]/10', 'text-[#9333EA]', Film],
  ['travel', 'Travel', 'Travel', 'travel.png', 'bg-[#0284C7]/10', 'text-[#0284C7]', Plane],
  ['education', 'Pendidikan', 'Education', 'pendidikan.png', 'bg-[#F28C0F]/15', 'text-[#D97706]', GraduationCap],
  ['social', 'Sosial', 'Social', 'sosial.png', 'bg-[#BF0B2C]/10', 'text-[#BF0B2C]', Heart],
  ['other_expense', 'Lainnya', 'Others', 'lainnya.png', 'bg-[#64748B]/10', 'text-[#64748B]', MoreHorizontal]
];

const SYSTEM_ROUTINE_CATEGORIES: ReadonlyArray<RoutineCategoryOption> =
  SYSTEM_ROUTINE_SPECS.map(([key, id, en, file, iconBg, iconText, Icon]) => ({
    key,
    label: { id, en },
    imageSrc: `${EXPENSE_ICON_DIR}${file}`,
    iconBg,
    iconText,
    Icon
  }));

const SORT_OPTIONS: ReadonlyArray<{
  key: RoutineSortKey;
  label: Record<AppLanguage, string>;
}> = [
  { key: 'latest', label: { id: 'Terbaru', en: 'Latest' } },
  {
    key: 'highest_estimate',
    label: { id: 'Estimasi Tertinggi', en: 'Highest Estimate' }
  },
  {
    key: 'lowest_estimate',
    label: { id: 'Estimasi Terendah', en: 'Lowest Estimate' }
  },
  {
    key: 'highest_progress',
    label: { id: 'Progres Tertinggi', en: 'Highest Progress' }
  },
  { key: 'name_asc', label: { id: 'Nama (A-Z)', en: 'Name (A-Z)' } }
];

const formatIDR = (amount: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(
    Math.max(0, Math.round(amount))
  )}`;

const formatNumberInput = (num: number): string =>
  num
    ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num)
    : '';

function toTitleCase(value: string): string {
  return value.replace(
    /(^|\s+)(\S)/g,
    (_match, space: string, char: string) => `${space}${char.toUpperCase()}`
  );
}

function getTodayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getCurrentPeriodKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatDisplayDate(iso: string, lang: AppLanguage): string {
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (!y || !m || !d) return iso || '-';
  return new Date(y, m - 1, d).toLocaleDateString(
    lang === 'id' ? 'id-ID' : 'en-US',
    { day: 'numeric', month: 'short', year: 'numeric' }
  );
}

const getMonthlyEstimate = (
  item: Pick<RoutineItem, 'frequency' | 'amountPerCycle'>
): number =>
  Math.max(0, Math.round(item.amountPerCycle)) *
  FREQUENCY_MULTIPLIER[item.frequency];

function releaseStuckPageScrollLock(): void {
  if (typeof document === 'undefined') return;
  document.body.style.overflow = '';
  document.documentElement.style.overflow = '';
}

export const PosRutinPage: React.FC<PosRutinPageProps> = ({
  items: controlledItems,
  wallets = [],
  transactions = [],
  customCategories: controlledCustomCategories,
  hiddenCategoryKeys: controlledHiddenKeys,
  onBack,
  onSaveItem,
  onDeleteItem,
  onRecordRoutineTx,
  onDeleteHistoryEntry
}) => {
  const { language } = useAppLanguage();
  const isID = language === 'id';

  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [wallets]
  );

  const customCategories = useMemo(
    () =>
      controlledCustomCategories ??
      readContextPreference<CustomCategoryItem[]>(
        'mykas_custom_categories_v1',
        []
      ),
    [controlledCustomCategories]
  );

  const hiddenKeySet = useMemo(
    () =>
      new Set(
        controlledHiddenKeys ??
          readContextPreference<string[]>('mykas_hidden_category_keys_v1', [])
      ),
    [controlledHiddenKeys]
  );

  const allCategoryOptions = useMemo<RoutineCategoryOption[]>(() => {
    const mappedCustom: RoutineCategoryOption[] = customCategories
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
          Icon: getCustomLegacyIconComponent(c.iconKey)
        };
      });
    return [...mappedCustom, ...SYSTEM_ROUTINE_CATEGORIES];
  }, [customCategories]);

  const pickerCategories = useMemo<RoutineCategoryOption[]>(() => {
    const visible = allCategoryOptions.filter((c) => !hiddenKeySet.has(c.key));
    return visible.length > 0 ? visible : allCategoryOptions;
  }, [allCategoryOptions, hiddenKeySet]);

  const categoryByKey = useMemo(() => {
    const map = new Map<string, RoutineCategoryOption>();
    allCategoryOptions.forEach((opt) => map.set(opt.key, opt));
    return map;
  }, [allCategoryOptions]);

  const getCategoryMeta = useCallback(
    (categoryKey: string): RoutineCategoryOption =>
      categoryByKey.get(categoryKey) ||
      SYSTEM_ROUTINE_CATEGORIES[SYSTEM_ROUTINE_CATEGORIES.length - 1],
    [categoryByKey]
  );

  const [localItems, setLocalItems] = useState<RoutineItem[]>(
    () => controlledItems ?? []
  );
  const rawItems = controlledItems ?? localItems;

  const currentPeriodKey = useMemo(() => getCurrentPeriodKey(), []);

  // Single Source of Truth: hitung progres Terpakai bulan ini langsung dari transaksi utama (routineId)
  const spentByRoutineId = useMemo(() => {
    const map = new Map<string, number>();
    transactions.forEach((tx) => {
      if (
        tx.type === 'expense' &&
        tx.routineId &&
        tx.periodKey === currentPeriodKey
      ) {
        map.set(tx.routineId, (map.get(tx.routineId) || 0) + tx.amount);
      }
    });
    return map;
  }, [currentPeriodKey, transactions]);

  const activeItems = useMemo<RoutineItem[]>(
    () =>
      rawItems.map((item) => {
        const liveSpent = spentByRoutineId.get(item.id) || 0;
        return {
          ...item,
          spentThisMonth: liveSpent,
          recordedThisPeriod: liveSpent > 0
        };
      }),
    [rawItems, spentByRoutineId]
  );

  const routineById = useMemo(() => {
    const map = new Map<string, RoutineItem>();
    activeItems.forEach((it) => map.set(it.id, it));
    return map;
  }, [activeItems]);

  // Single Source of Truth: daftar Riwayat Pos Rutin diambil langsung dari koleksi transactions
  const syncedHistory = useMemo<RoutineHistoryEntry[]>(() => {
    return transactions
      .filter((tx) => tx.type === 'expense' && Boolean(tx.routineId))
      .map((tx) => {
        const linkedItem = tx.routineId
          ? routineById.get(tx.routineId)
          : undefined;
        return {
          id: tx.id,
          routineId: tx.routineId || '',
          routineName:
            linkedItem?.name || tx.note || tx.categoryLabel[language],
          categoryKey: linkedItem?.categoryKey || tx.categoryKey,
          amount: tx.amount,
          walletName: tx.walletName,
          dateISO: tx.dateISO,
          createdAt: Date.parse(tx.createdAt) || 0
        };
      })
      .sort((a, b) => {
        const dateDiff = (b.dateISO || '').localeCompare(a.dateISO || '');
        if (dateDiff !== 0) return dateDiff;
        return b.createdAt - a.createdAt;
      });
  }, [language, routineById, transactions]);

  const [activeTab, setActiveTab] = useState<RoutineTabKey>('summary');
  const [sortKey, setSortKey] = useState<RoutineSortKey>('latest');
  const [frequencyFilter, setFrequencyFilter] = useState<
    'all' | RoutineFrequency
  >('all');

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [deleteConfirmInDetail, setDeleteConfirmInDetail] = useState(false);
  const [pendingDeleteHistory, setPendingDeleteHistory] =
    useState<RoutineHistoryEntry | null>(null);
  const [deletingHistoryId, setDeletingHistoryId] = useState<string | null>(
    null
  );

  const [formSheetOpen, setFormSheetOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formFrequency, setFormFrequency] =
    useState<RoutineFrequency>('monthly');
  const [formAmount, setFormAmount] = useState<number>(0);
  const [formCategoryKey, setFormCategoryKey] = useState<string>('food_drink');
  const [formWalletId, setFormWalletId] = useState<string>(
    () => sortedWallets[0]?.id || ''
  );

  const [quickRecordAmount, setQuickRecordAmount] = useState<number>(0);
  const [quickRecordWalletId, setQuickRecordWalletId] = useState<string>(
    () => sortedWallets[0]?.id || ''
  );

  const [bannerImgReady, setBannerImgReady] = useState<boolean>(() =>
    isImagePredecoded(ESTIMASI_BANNER_IMG)
  );
  const [bannerImgBroken, setBannerImgBroken] = useState(false);
  const [brokenCatIcons, setBrokenCatIcons] = useState<Record<string, boolean>>(
    {}
  );

  const editTransitionTimerRef = useRef<number | null>(null);
  const submittingFormRef = useRef(false);

  // Sinkronkan warna status bar Maroon solid (#730217) & pulihkan latar sesuai tema aktif
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isDark = document.documentElement.dataset.theme === 'dark';
    const baseBg = isDark ? '#111216' : '#FAFAFA';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', '#730217');
    document.documentElement.style.backgroundColor = '#730217';
    document.body.style.backgroundColor = baseBg;

    return () => {
      if (editTransitionTimerRef.current !== null) {
        window.clearTimeout(editTransitionTimerRef.current);
      }
      releaseStuckPageScrollLock();
      const stillDark = document.documentElement.dataset.theme === 'dark';
      const restoreBg = stillDark ? '#111216' : '#FAFAFA';
      if (metaTheme) metaTheme.setAttribute('content', restoreBg);
      document.documentElement.style.backgroundColor = restoreBg;
      document.body.style.backgroundColor = restoreBg;
    };
  }, []);

  // Pre-decode banner & ikon kategori secara ringan tanpa puluhan re-render beruntun
  useEffect(() => {
    let active = true;
    if (!isImagePredecoded(ESTIMASI_BANNER_IMG)) {
      void preloadAndDecodeImage(ESTIMASI_BANNER_IMG).then(() => {
        if (active) setBannerImgReady(true);
      });
    }
    [
      ...MYKAS_TRANSACTION_CATEGORY_ASSETS,
      ...MYKAS_CUSTOM_CATEGORY_PNG_ASSETS
    ].forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const closeSearch = useCallback(() => {
    triggerHaptic(8);
    searchInputRef.current?.blur();
    setSearchQuery('');
    setSearchOpen(false);
  }, []);

  const isAnySheetOpen =
    sortSheetOpen ||
    infoSheetOpen ||
    detailItemId !== null ||
    formSheetOpen ||
    pendingDeleteHistory !== null;

  // Pengaman Anti-Freeze: pastikan scroll halaman selalu terbuka kembali setelah semua sheet ditutup
  useEffect(() => {
    if (isAnySheetOpen) return;
    const unlockTimer = window.setTimeout(releaseStuckPageScrollLock, 320);
    return () => window.clearTimeout(unlockTimer);
  }, [isAnySheetOpen]);

  useBackAction(searchOpen && !isAnySheetOpen, closeSearch);
  useBackAction(detailItemId !== null && deleteConfirmInDetail, () => {
    triggerHaptic(8);
    setDeleteConfirmInDetail(false);
  });

  const stats = useMemo(() => {
    let totalEstimate = 0;
    let totalUsed = 0;
    activeItems.forEach((item) => {
      totalEstimate += getMonthlyEstimate(item);
      totalUsed += Math.max(0, item.spentThisMonth);
    });
    const remaining = Math.max(0, totalEstimate - totalUsed);
    const usedPercent =
      totalEstimate > 0
        ? Math.min(100, Math.round((totalUsed / totalEstimate) * 100))
        : 0;

    return {
      totalEstimate,
      totalUsed,
      remaining,
      usedPercent,
      totalCount: activeItems.length
    };
  }, [activeItems]);

  const displayedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = activeItems.filter((item) => {
      if (
        activeTab === 'items' &&
        frequencyFilter !== 'all' &&
        item.frequency !== frequencyFilter
      ) {
        return false;
      }
      if (!q) return true;
      const catLabel = getCategoryMeta(item.categoryKey).label[
        language
      ].toLowerCase();
      const freqLabel =
        FREQUENCY_META[item.frequency].label[language].toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        catLabel.includes(q) ||
        freqLabel.includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'highest_estimate':
          return getMonthlyEstimate(b) - getMonthlyEstimate(a);
        case 'lowest_estimate':
          return getMonthlyEstimate(a) - getMonthlyEstimate(b);
        case 'highest_progress':
          return (
            b.spentThisMonth / Math.max(1, getMonthlyEstimate(b)) -
            a.spentThisMonth / Math.max(1, getMonthlyEstimate(a))
          );
        case 'name_asc':
          return a.name.localeCompare(b.name);
        case 'latest':
        default:
          return b.createdAt - a.createdAt;
      }
    });
  }, [
    activeItems,
    activeTab,
    frequencyFilter,
    getCategoryMeta,
    language,
    searchQuery,
    sortKey
  ]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return syncedHistory;
    return syncedHistory.filter(
      (h) =>
        h.routineName.toLowerCase().includes(q) ||
        h.walletName.toLowerCase().includes(q)
    );
  }, [syncedHistory, searchQuery]);

  const activeDetailItem = useMemo(
    () => activeItems.find((i) => i.id === detailItemId) || null,
    [activeItems, detailItemId]
  );

  const openAddForm = useCallback(
    (prefill?: Partial<RoutineItem>) => {
      triggerHaptic(10);
      if (editTransitionTimerRef.current !== null) {
        window.clearTimeout(editTransitionTimerRef.current);
        editTransitionTimerRef.current = null;
      }
      setEditingItemId(null);
      setFormName(prefill?.name ? toTitleCase(prefill.name) : '');
      setFormFrequency(prefill?.frequency || 'monthly');
      setFormAmount(prefill?.amountPerCycle || 0);
      setFormCategoryKey(
        prefill?.categoryKey || pickerCategories[0]?.key || 'food_drink'
      );
      setFormWalletId(prefill?.walletId || sortedWallets[0]?.id || '');
      setFormSheetOpen(true);
    },
    [pickerCategories, sortedWallets]
  );

  // Jeda 320ms setelah Detail Sheet tutup agar cleanup scroll-lock & back stack tuntas (anti-freeze)
  const openEditForm = useCallback(
    (item: RoutineItem) => {
      triggerHaptic(8);
      if (editTransitionTimerRef.current !== null) {
        window.clearTimeout(editTransitionTimerRef.current);
      }
      setDetailItemId(null);
      setDeleteConfirmInDetail(false);
      setEditingItemId(item.id);
      setFormName(toTitleCase(item.name));
      setFormFrequency(item.frequency);
      setFormAmount(item.amountPerCycle);
      setFormCategoryKey(item.categoryKey);
      setFormWalletId(item.walletId || sortedWallets[0]?.id || '');

      editTransitionTimerRef.current = window.setTimeout(() => {
        editTransitionTimerRef.current = null;
        releaseStuckPageScrollLock();
        setFormSheetOpen(true);
      }, 320);
    },
    [sortedWallets]
  );

  const openDetailSheet = useCallback(
    (item: RoutineItem) => {
      triggerHaptic(8);
      setDeleteConfirmInDetail(false);
      setQuickRecordAmount(item.amountPerCycle);
      setQuickRecordWalletId(item.walletId || sortedWallets[0]?.id || '');
      setDetailItemId(item.id);
    },
    [sortedWallets]
  );

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingFormRef.current) return;

    const cleanName = toTitleCase(formName.trim());
    if (!cleanName || formAmount <= 0) {
      triggerHaptic([20, 30, 20]);
      return;
    }

    submittingFormRef.current = true;
    triggerHaptic([10, 24, 12]);
    const isNew = editingItemId === null;
    const existing = activeItems.find((i) => i.id === editingItemId);

    const payload: RoutineItem = {
      id: existing ? existing.id : `rutin-${Date.now()}`,
      name: cleanName,
      categoryKey: formCategoryKey,
      frequency: formFrequency,
      amountPerCycle: formAmount,
      spentThisMonth: existing ? existing.spentThisMonth : 0,
      walletId: formWalletId || undefined,
      recordedThisPeriod: existing ? existing.recordedThisPeriod : false,
      createdAt: existing ? existing.createdAt : Date.now()
    };

    if (!controlledItems) {
      setLocalItems((prev) =>
        isNew
          ? [payload, ...prev]
          : prev.map((it) => (it.id === payload.id ? payload : it))
      );
    }

    // Tutup sheet segera secara optimistis agar UI 60fps tidak pernah menggantung menunggu jaringan
    setFormSheetOpen(false);
    setEditingItemId(null);

    void Promise.resolve(onSaveItem?.(payload, isNew))
      .catch(() => {})
      .finally(() => {
        submittingFormRef.current = false;
      });
  };

  const handleConfirmDelete = (itemId: string) => {
    triggerHaptic([14, 28, 14]);
    if (!controlledItems) {
      setLocalItems((prev) => prev.filter((it) => it.id !== itemId));
    }
    setDeleteConfirmInDetail(false);
    setDetailItemId(null);
    void Promise.resolve(onDeleteItem?.(itemId)).catch(() => {});
  };

  const handleConfirmDeleteHistory = (entry: RoutineHistoryEntry) => {
    if (!onDeleteHistoryEntry || deletingHistoryId === entry.id) return;
    triggerHaptic([14, 26, 14]);
    setDeletingHistoryId(entry.id);
    setPendingDeleteHistory(null);
    void Promise.resolve(onDeleteHistoryEntry(entry.id))
      .catch(() => {})
      .finally(() => {
        setDeletingHistoryId(null);
      });
  };

  const handleQuickRecord = (
    item: RoutineItem,
    customAmount?: number,
    customWalletId?: string
  ) => {
    const amountToRecord = Math.max(0, customAmount ?? item.amountPerCycle);
    if (amountToRecord <= 0) {
      triggerHaptic([20, 30, 20]);
      return;
    }

    triggerHaptic([12, 26, 14]);
    const today = getTodayISO();
    const chosenWallet =
      sortedWallets.find((w) => w.id === (customWalletId || item.walletId)) ||
      sortedWallets[0];

    setDetailItemId(null);

    void Promise.resolve(
      onRecordRoutineTx?.({
        item,
        amount: amountToRecord,
        walletId: chosenWallet?.id,
        dateISO: today
      })
    ).catch(() => {});
  };

  const renderCategoryIcon = (
    categoryKey: string,
    sizeClass: string = 'w-[calc(44*var(--u))] h-[calc(44*var(--u))]',
    bgClass: string = 'bg-[#FAFAFA]'
  ) => {
    const cat = getCategoryMeta(categoryKey);
    const showImg = Boolean(cat.imageSrc) && !brokenCatIcons[cat.key];
    const IconComp = cat.Icon;

    if (showImg) {
      return (
        <span
          className={`${sizeClass} rounded-[calc(8*var(--u))] ${bgClass} dark:bg-[#292B34] p-0 flex items-center justify-center shrink-0 overflow-hidden`}
        >
          <img
            src={cat.imageSrc}
            alt={cat.label[language]}
            draggable={false}
            decoding="sync"
            onError={() =>
              setBrokenCatIcons((prev) => ({ ...prev, [cat.key]: true }))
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
        <IconComp
          className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
          strokeWidth={2}
        />
      </span>
    );
  };

  const renderRoutineCard = (item: RoutineItem, showQuickRecordBtn = false) => {
    const estMonthly = getMonthlyEstimate(item);
    const pct =
      estMonthly > 0
        ? Math.min(100, Math.round((item.spentThisMonth / estMonthly) * 100))
        : 0;
    const freqMeta = FREQUENCY_META[item.frequency];

    return (
      <div
        key={item.id}
        role="button"
        tabIndex={0}
        onClick={() => openDetailSheet(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openDetailSheet(item);
          }
        }}
        className="w-full bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] px-[calc(12*var(--u))] py-[calc(11*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center gap-[calc(11*var(--u))] text-left cursor-pointer transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
      >
        {renderCategoryIcon(item.categoryKey)}

        <div className="min-w-0 flex-1 space-y-[calc(6*var(--u))]">
          <div className="flex items-center gap-[calc(7*var(--u))] min-w-0">
            <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] truncate leading-tight">
              {item.name}
            </p>
            <span
              className={`px-[calc(7*var(--u))] py-[calc(2*var(--u))] rounded-full text-[calc(10*var(--u))] font-semibold leading-none shrink-0 ${freqMeta.badgeClass}`}
            >
              {freqMeta.label[language]}
            </span>
          </div>

          <div className="flex items-center gap-[calc(7*var(--u))]">
            <div className="relative flex-1 h-[calc(16*var(--u))] rounded-full bg-[#E2E8F0]/75 dark:bg-[#292B34] overflow-hidden flex items-center">
              <div
                style={{
                  transform: `scaleX(${pct > 0 ? Math.max(0.06, pct / 100) : 0})`
                }}
                className="absolute inset-y-0 left-0 w-full rounded-full bg-[#730217] dark:bg-[#BF0B2C] origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              />
              <span
                className={`relative z-10 px-[calc(8*var(--u))] text-[calc(9.5*var(--u))] font-semibold tabular-nums leading-none truncate ${
                  pct >= 28
                    ? 'text-white dark:text-[#E7E8EC]'
                    : 'text-[#0F172A] dark:text-[#E7E8EC]'
                }`}
              >
                {formatIDR(item.spentThisMonth)}
              </span>
            </div>
            <span className="text-[calc(11*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC] tabular-nums shrink-0 min-w-[calc(30*var(--u))] text-right">
              {pct}%
            </span>
          </div>
        </div>

        <div className="shrink-0 flex flex-col items-end justify-center gap-[calc(4*var(--u))] pl-[calc(4*var(--u))]">
          <p className="text-[calc(14*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#E7E8EC] tabular-nums whitespace-nowrap">
            {formatIDR(estMonthly)}
          </p>
          {showQuickRecordBtn && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleQuickRecord(item);
              }}
              className="px-[calc(8*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-[#730217]/[0.09] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] active:bg-[#730217] dark:active:bg-[#BF0B2C] active:text-white text-[calc(10.5*var(--u))] font-semibold transition-colors duration-200"
            >
              {isID ? '+ Catat' : '+ Record'}
            </button>
          )}
        </div>
      </div>
    );
  };

  const activeSortLabel =
    SORT_OPTIONS.find((s) => s.key === sortKey)?.label[language] ||
    SORT_OPTIONS[0].label[language];

  const showBannerImg = !bannerImgBroken && bannerImgReady;

  const formEstimatedMonthly =
    formAmount > 0 ? formAmount * FREQUENCY_MULTIPLIER[formFrequency] : 0;

  const summaryStatsList: ReadonlyArray<{
    Icon: IconCompType;
    label: string;
    value: string;
  }> = [
    {
      Icon: Coins,
      label: isID ? 'Terpakai' : 'Used',
      value: formatIDR(stats.totalUsed)
    },
    {
      Icon: PieChart,
      label: isID ? 'Sisa Estimasi' : 'Remaining',
      value: formatIDR(stats.remaining)
    },
    {
      Icon: CalendarDays,
      label: isID ? 'Total Pos' : 'Total Items',
      value: `${stats.totalCount} ${
        isID ? 'Pos' : stats.totalCount === 1 ? 'Item' : 'Items'
      }`
    }
  ];

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative min-h-dvh w-full bg-[#FAFAFA] dark:bg-[#111216] text-[#0F172A] dark:text-[#E7E8EC] flex justify-center select-none overscroll-y-none overflow-x-clip"
    >
      {/* Top Bleed Maroon Solid Anti Garis Putih Status Bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none z-30"
      />

      <div className="relative w-full max-w-[680px] min-h-dvh flex flex-col bg-[#FAFAFA] dark:bg-[#111216]">
        {/* 1. Bold Color-Block Header Solid (#730217) */}
        <header
          style={{ paddingTop: 'calc(11 * var(--u) + var(--sat) + 2px)' }}
          className="sticky top-0 z-30 shrink-0 bg-[#730217] text-white -mt-[2px] px-[calc(16*var(--u))] pb-[calc(12*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]"
        >
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onBack?.();
              }}
              aria-label={isID ? 'Kembali' : 'Back'}
              className="p-[calc(3*var(--u))] -ml-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
            >
              <ArrowLeft
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                strokeWidth={2.2}
              />
            </button>

            <h1 className="text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] text-white truncate">
              {isID ? 'Pos Rutin' : 'Routine Items'}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setSearchOpen((prev) => {
                const next = !prev;
                if (next) {
                  window.setTimeout(() => searchInputRef.current?.focus(), 80);
                } else {
                  setSearchQuery('');
                }
                return next;
              });
            }}
            aria-label={isID ? 'Cari Pos Rutin' : 'Search Routine Items'}
            className="p-[calc(3*var(--u))] -mr-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] active:scale-90 active:opacity-75 shrink-0"
          >
            <Search
              className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
              strokeWidth={2.1}
            />
          </button>
        </header>

        {/* Kolom Pencarian Collapsible (GPU Grid Collapse) */}
        <div
          className={`grid transition-[grid-template-rows] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] bg-white dark:bg-[#191A20] ${
            searchOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="px-[calc(16*var(--u))] pt-[calc(10*var(--u))] pb-[calc(6*var(--u))]">
              <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-[#E2E8F0] dark:border-[#30333D] focus-within:border-[#730217] dark:focus-within:border-[#E06A7D] focus-within:bg-white dark:focus-within:bg-[#292B34] transition-colors duration-[240ms]">
                <Search className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#64748B] dark:text-[#8D94A3] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isID
                      ? 'Cari nama pos, kategori, atau jadwal...'
                      : 'Search item name, category, or schedule...'
                  }
                  className="w-full bg-transparent text-[calc(13*var(--u))] text-[#0F172A] dark:text-[#E7E8EC] placeholder:text-[#94A3B8] dark:placeholder:text-[#8D94A3] outline-none focus:outline-none select-text"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      setSearchQuery('');
                    }}
                    aria-label={isID ? 'Hapus pencarian' : 'Clear search'}
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-white dark:bg-[#323540] text-[#64748B] dark:text-[#B8BDC8] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                  >
                    <X
                      className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]"
                      strokeWidth={2.4}
                    />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. Baris Segmented Pill Tabs — Bersih Tanpa Ikon */}
        <div className="bg-white dark:bg-[#191A20] px-[calc(16*var(--u))] py-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <div className="grid grid-cols-3 gap-[calc(6*var(--u))]">
            {(
              [
                { key: 'summary', label: isID ? 'Ringkasan' : 'Summary' },
                { key: 'items', label: isID ? 'Daftar Pos' : 'Item List' },
                { key: 'history', label: isID ? 'Riwayat' : 'History' }
              ] as const
            ).map(({ key, label }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (activeTab === key) return;
                    triggerHaptic(8);
                    setActiveTab(key);
                  }}
                  className={`h-[calc(34*var(--u))] px-[calc(10*var(--u))] rounded-full flex items-center justify-center text-[calc(12.5*var(--u))] font-semibold transition-[transform,background-color,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] ${
                    active
                      ? 'bg-[#730217] dark:bg-[#BF0B2C] text-white'
                      : 'bg-[#FAFAFA] dark:bg-[#202229] text-[#334155] dark:text-[#B8BDC8] active:bg-[#F1F5F9] dark:active:bg-[#323540]'
                  }`}
                >
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Area Konten Utama */}
        <div
          style={{ paddingBottom: 'calc(24 * var(--u) + var(--sab))' }}
          className="flex-1 px-[calc(16*var(--u))] pt-[calc(14*var(--u))] space-y-[calc(16*var(--u))]"
        >
          {activeTab === 'summary' && (
            <>
              {/* 3A. Kartu Hero Estimasi Bulanan */}
              <section className="relative overflow-hidden rounded-[calc(12*var(--u))] bg-gradient-to-br from-[#88031C] via-[#730217] to-[#560110] text-white px-[calc(16*var(--u))] pt-[calc(15*var(--u))] pb-[calc(16*var(--u))] shadow-[0_2px_8px_rgba(115,2,23,0.16)]">
                <div className="relative z-10 pr-[calc(104*var(--u))]">
                  <div className="flex items-center gap-[calc(5*var(--u))]">
                    <p className="text-[calc(12*var(--u))] font-medium text-white/90">
                      {isID ? 'Estimasi Bulanan' : 'Monthly Estimate'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        setInfoSheetOpen(true);
                      }}
                      aria-label={
                        isID
                          ? 'Info Estimasi Bulanan'
                          : 'Monthly Estimate Info'
                      }
                      className="text-white/85 active:opacity-60 transition-opacity"
                    >
                      <Info
                        className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                        strokeWidth={2}
                      />
                    </button>
                  </div>

                  <div className="mt-[calc(6*var(--u))] flex items-center flex-wrap gap-[calc(8*var(--u))]">
                    <p className="text-[calc(23*var(--u))] font-bold tracking-[-0.03em] leading-none text-white tabular-nums">
                      {formatIDR(stats.totalEstimate)}
                    </p>
                    <span className="inline-flex items-center gap-[calc(4*var(--u))] px-[calc(8*var(--u))] py-[calc(3.5*var(--u))] rounded-full bg-[#FEF3C7] dark:bg-white/15 text-[#730217] dark:text-[#F2B84B] text-[calc(11.5*var(--u))] font-bold tabular-nums leading-none">
                      <span
                        aria-hidden="true"
                        className="inline-flex items-end gap-[1.5px] h-[calc(10*var(--u))]"
                      >
                        <span className="w-[2px] h-[45%] rounded-full bg-[#F28C0F]" />
                        <span className="w-[2px] h-[72%] rounded-full bg-[#F28C0F]" />
                        <span className="w-[2px] h-full rounded-full bg-[#F28C0F]" />
                      </span>
                      <span>{stats.usedPercent}%</span>
                    </span>
                  </div>

                  {/* Progress Bar GPU-only */}
                  <div className="relative mt-[calc(13*var(--u))] h-[calc(9*var(--u))] w-full rounded-full bg-white/25 overflow-hidden">
                    <div
                      style={{
                        transform: `scaleX(${stats.usedPercent / 100})`
                      }}
                      className="absolute inset-y-0 left-0 w-full rounded-full bg-white origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                    />
                  </div>
                </div>

                {showBannerImg ? (
                  <img
                    src={ESTIMASI_BANNER_IMG}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    decoding="sync"
                    onError={() => setBannerImgBroken(true)}
                    className="absolute right-[calc(6*var(--u))] top-1/2 -translate-y-1/2 w-[calc(102*var(--u))] h-[calc(102*var(--u))] object-contain pointer-events-none select-none z-0"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="absolute right-[calc(14*var(--u))] top-1/2 -translate-y-1/2 w-[calc(68*var(--u))] h-[calc(68*var(--u))] rounded-[calc(14*var(--u))] bg-white/12 flex items-center justify-center pointer-events-none"
                  >
                    <CalendarCheck2
                      className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] text-[#F28C0F]"
                      strokeWidth={1.8}
                    />
                  </div>
                )}
              </section>

              {/* 3B. Kartu Ringkasan 3 Kolom */}
              <section className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] dark:bg-[#191A20] px-[calc(6*var(--u))] py-[calc(12*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] grid grid-cols-3 divide-x divide-[#730217]/[0.10] dark:divide-[#292B33]">
                {summaryStatsList.map(({ Icon, label, value }) => (
                  <div
                    key={label}
                    className="px-[calc(8*var(--u))] flex flex-col items-start justify-center gap-[calc(4*var(--u))] min-w-0"
                  >
                    <div className="flex items-center gap-[calc(4.5*var(--u))] min-w-0 w-full">
                      <Icon
                        className="w-[calc(13*var(--u))] h-[calc(13*var(--u))] text-[#730217] dark:text-[#E06A7D] shrink-0"
                        strokeWidth={2.1}
                      />
                      <p className="text-[calc(10.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] truncate leading-none">
                        {label}
                      </p>
                    </div>
                    <p className="text-[calc(13*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#E7E8EC] tabular-nums truncate w-full leading-tight">
                      {value}
                    </p>
                  </div>
                ))}
              </section>

              {/* 3C. Daftar Pos */}
              <section>
                <div className="flex items-center justify-between gap-[calc(10*var(--u))] mb-[calc(10*var(--u))]">
                  <h2 className="text-[calc(15.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC]">
                    {isID ? 'Daftar Pos' : 'Item List'}
                  </h2>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setSortSheetOpen(true);
                    }}
                    className="inline-flex items-center gap-[calc(4*var(--u))] text-[calc(12*var(--u))] font-medium text-[#475569] dark:text-[#B8BDC8] active:opacity-65 transition-opacity"
                  >
                    <span>
                      {isID ? 'Urutkan:' : 'Sort:'}{' '}
                      <strong className="font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                        {activeSortLabel}
                      </strong>
                    </span>
                    <ChevronDown
                      className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] text-[#64748B] dark:text-[#8D94A3]"
                      strokeWidth={2.2}
                    />
                  </button>
                </div>

                {displayedItems.length === 0 ? (
                  <div className="bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] p-[calc(22*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-center space-y-[calc(8*var(--u))]">
                    <Repeat
                      className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] text-[#94A3B8] dark:text-[#656B78] mx-auto"
                      strokeWidth={1.8}
                    />
                    <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                      {searchQuery
                        ? isID
                          ? 'Pos rutin tidak ditemukan'
                          : 'No routine items found'
                        : isID
                          ? 'Belum Ada Pos Rutin'
                          : 'No Routine Items Yet'}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#8D94A3]">
                      {searchQuery
                        ? searchQuery
                        : isID
                          ? 'Tambahkan kebutuhan rutinmu agar estimasi bulanan dan anggaran kategori langsung tersinkron.'
                          : 'Add recurring expenses so monthly estimates and category budgets sync automatically.'}
                    </p>
                    {!searchQuery && (
                      <button
                        type="button"
                        onClick={() => openAddForm()}
                        className="mt-[calc(4*var(--u))] h-[calc(38*var(--u))] px-[calc(16*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] dark:bg-[#BF0B2C] active:bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold transition-transform duration-200 active:scale-95"
                      >
                        {isID ? '+ Tambah Pos Rutin' : '+ Add Routine Item'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-[calc(7*var(--u))]">
                    {displayedItems.map((item) => renderRoutineCard(item, false))}
                  </div>
                )}
              </section>

              {/* 3D. Banner Informasi Pasif Kelola Pos Rutin */}
              <section className="w-full bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(14*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center gap-[calc(12*var(--u))] text-left">
                <div className="relative w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(10*var(--u))] bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center shrink-0">
                  <CalendarCheck2
                    className="w-[calc(23*var(--u))] h-[calc(23*var(--u))]"
                    strokeWidth={2}
                  />
                  <span className="absolute -bottom-[calc(3*var(--u))] -right-[calc(3*var(--u))] w-[calc(18*var(--u))] h-[calc(18*var(--u))] rounded-full bg-[#F28C0F] text-white flex items-center justify-center shadow-sm">
                    <Repeat
                      className="w-[calc(10.5*var(--u))] h-[calc(10.5*var(--u))]"
                      strokeWidth={2.5}
                    />
                  </span>
                </div>

                <span
                  aria-hidden="true"
                  className="w-px h-[calc(38*var(--u))] bg-[#E2E8F0] dark:bg-[#292B33] shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <p className="text-[calc(14.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] leading-snug">
                    {isID ? 'Sinkron Otomatis dengan Budget' : 'Auto-Synced with Budget'}
                  </p>
                  <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] leading-[1.4] mt-[calc(2*var(--u))]">
                    {isID
                      ? 'Nominal dan kategori Pos Rutin otomatis menjadi alokasi anggaran bulanan dan tersinkron saat pencatatan.'
                      : 'Routine amounts and categories automatically feed into monthly budgets and stay synced when logged.'}
                  </p>
                </div>
              </section>
            </>
          )}

          {activeTab === 'items' && (
            <>
              {/* Filter Frekuensi */}
              <div className="flex items-center gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar pb-[calc(2*var(--u))]">
                {(
                  [
                    { key: 'all', label: isID ? 'Semua' : 'All' },
                    { key: 'daily', label: FREQUENCY_META.daily.label[language] },
                    {
                      key: 'weekly',
                      label: FREQUENCY_META.weekly.label[language]
                    },
                    {
                      key: 'biweekly',
                      label: FREQUENCY_META.biweekly.label[language]
                    },
                    {
                      key: 'monthly',
                      label: FREQUENCY_META.monthly.label[language]
                    }
                  ] as const
                ).map((chip) => {
                  const active = frequencyFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setFrequencyFilter(chip.key);
                      }}
                      className={`h-[calc(32*var(--u))] px-[calc(13*var(--u))] rounded-full text-[calc(11.5*var(--u))] font-semibold shrink-0 transition-[transform,background-color,color] duration-200 active:scale-95 ${
                        active
                          ? 'bg-[#730217] dark:bg-[#BF0B2C] text-white'
                          : 'bg-white dark:bg-[#191A20] text-[#475569] dark:text-[#B8BDC8] shadow-[0_1px_4px_rgba(15,23,42,0.03)]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
                <p className="text-[calc(12*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] tabular-nums">
                  {isID
                    ? `${displayedItems.length} pos ditampilkan`
                    : `${displayedItems.length} items shown`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setSortSheetOpen(true);
                  }}
                  className="inline-flex items-center gap-[calc(4*var(--u))] text-[calc(12*var(--u))] font-semibold text-[#730217] dark:text-[#E06A7D]"
                >
                  <span>{activeSortLabel}</span>
                  <ChevronDown className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
                </button>
              </div>

              {displayedItems.length === 0 ? (
                <div className="bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] p-[calc(24*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-center space-y-[calc(8*var(--u))]">
                  <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                    {isID
                      ? 'Belum ada pos di filter ini'
                      : 'No routine items in this filter'}
                  </p>
                </div>
              ) : (
                <div className="space-y-[calc(8*var(--u))]">
                  {displayedItems.map((item) => renderRoutineCard(item, true))}
                </div>
              )}

              <button
                type="button"
                onClick={() => openAddForm()}
                className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] dark:bg-[#BF0B2C] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-[transform,background-color] duration-200 active:scale-[0.98]"
              >
                <Plus
                  className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                  strokeWidth={2.3}
                />
                <span>{isID ? 'Tambah Pos Rutin' : 'Add Routine Item'}</span>
              </button>
            </>
          )}

          {activeTab === 'history' && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-[calc(14.5*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC]">
                  {isID
                    ? 'Riwayat Pencatatan Rutin'
                    : 'Routine Recording History'}
                </h2>
                <span className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] tabular-nums">
                  {filteredHistory.length} {isID ? 'catatan' : 'records'}
                </span>
              </div>

              {filteredHistory.length === 0 ? (
                <div className="py-[calc(32*var(--u))] px-[calc(16*var(--u))] text-center space-y-[calc(6*var(--u))]">
                  <Clock
                    className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] text-[#94A3B8] dark:text-[#656B78] mx-auto"
                    strokeWidth={1.8}
                  />
                  <p className="text-[calc(13.5*var(--u))] font-semibold text-[#64748B] dark:text-[#8D94A3]">
                    {isID
                      ? 'Belum Ada Riwayat Pos Rutin'
                      : 'No Routine History Yet'}
                  </p>
                  <p className="text-[calc(11.5*var(--u))] text-[#94A3B8] dark:text-[#656B78]">
                    {isID
                      ? 'Transaksi pengeluaran yang dihubungkan ke Pos Rutin akan muncul otomatis di sini.'
                      : 'Expense transactions linked to Routine Items will appear automatically here.'}
                  </p>
                </div>
              ) : (
                <div className="bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] px-[calc(14*var(--u))] py-[calc(4*var(--u))] divide-y divide-[#F1F5F9] dark:divide-[#292B33]">
                  {filteredHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]"
                    >
                      <div className="flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1">
                        {renderCategoryIcon(
                          entry.categoryKey,
                          'w-[calc(44*var(--u))] h-[calc(44*var(--u))]'
                        )}
                        <div className="min-w-0">
                          <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC] truncate">
                            {entry.routineName}
                          </p>
                          <p className="text-[calc(11*var(--u))] text-[#64748B] dark:text-[#8D94A3] truncate mt-[calc(2*var(--u))]">
                            {formatDisplayDate(entry.dateISO, language)} •{' '}
                            {entry.walletName}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-[calc(8*var(--u))] shrink-0">
                        <p className="text-[calc(13.5*var(--u))] font-bold text-[#BF0B2C] dark:text-[#F07178] tabular-nums">
                          -{formatIDR(entry.amount)}
                        </p>

                        {onDeleteHistoryEntry && (
                          <button
                            type="button"
                            disabled={deletingHistoryId === entry.id}
                            onClick={() => {
                              triggerHaptic(8);
                              setPendingDeleteHistory(entry);
                            }}
                            aria-label={
                              isID ? 'Hapus riwayat ini' : 'Delete this record'
                            }
                            className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(8*var(--u))] bg-[#FDF2F5] dark:bg-[#3B1720] active:bg-[#FCECEF] dark:active:bg-[#46101D] text-[#BF0B2C] dark:text-[#F07178] flex items-center justify-center shrink-0 disabled:opacity-45 transition-transform duration-200 active:scale-90"
                          >
                            <Trash2
                              className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]"
                              strokeWidth={2}
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* BottomSheet Urutkan Daftar Pos */}
      <BottomSheet
        open={sortSheetOpen}
        onClose={() => setSortSheetOpen(false)}
        title={isID ? 'Urutkan Daftar Pos' : 'Sort Routine Items'}
      >
        <div className="pb-[calc(4*var(--u))]">
          <div className={INSET_GROUP_CLS}>
            {SORT_OPTIONS.map((opt) => {
              const selected = opt.key === sortKey;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setSortKey(opt.key);
                    setSortSheetOpen(false);
                  }}
                  className={`w-full px-[calc(14*var(--u))] py-[calc(13*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-colors ${
                    selected
                      ? 'bg-[#FCECEF] dark:bg-[#3B1720]'
                      : 'bg-[#FAFAFA] dark:bg-[#202229] active:bg-[#F1F5F9] dark:active:bg-[#292B34]'
                  }`}
                >
                  <span
                    className={`text-[calc(14*var(--u))] leading-snug text-[#0F172A] dark:text-[#E7E8EC] ${
                      selected ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {opt.label[language]}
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
        </div>
      </BottomSheet>

      {/* BottomSheet Info Estimasi Bulanan */}
      <BottomSheet
        open={infoSheetOpen}
        onClose={() => setInfoSheetOpen(false)}
        title={isID ? 'Tentang Estimasi Bulanan' : 'About Monthly Estimate'}
      >
        <div className="space-y-[calc(12*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] dark:bg-[#202229] p-[calc(14*var(--u))] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))] text-[#475569] dark:text-[#B8BDC8] leading-[1.5]">
            <p className="font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
              {isID
                ? 'Cara perhitungan estimasi bulanan Pos Rutin:'
                : 'How Routine Items monthly estimates are calculated:'}
            </p>
            <ul className="pl-[calc(16*var(--u))] list-disc space-y-[calc(4*var(--u))]">
              {(
                [
                  [
                    'daily',
                    isID ? 'Nominal per hari × 30 hari' : 'Daily amount × 30 days'
                  ],
                  [
                    'weekly',
                    isID
                      ? 'Nominal per minggu × 4 minggu'
                      : 'Weekly amount × 4 weeks'
                  ],
                  [
                    'biweekly',
                    isID
                      ? 'Nominal per 2 minggu × 2 kali'
                      : 'Biweekly amount × 2 cycles'
                  ],
                  [
                    'monthly',
                    isID ? 'Nominal penuh per bulan' : 'Full monthly amount'
                  ]
                ] as const
              ).map(([freq, desc]) => (
                <li key={freq}>
                  <strong className="text-[#0F172A] dark:text-[#E7E8EC]">
                    {FREQUENCY_META[freq].label[language]}:
                  </strong>{' '}
                  {desc}
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setInfoSheetOpen(false);
            }}
            className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] dark:bg-[#BF0B2C] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-200 active:scale-[0.98]"
          >
            {isID ? 'Mengerti' : 'Got It'}
          </button>
        </div>
      </BottomSheet>

      {/* BottomSheet Konfirmasi Hapus Riwayat Pencatatan Rutin */}
      <BottomSheet
        open={pendingDeleteHistory !== null}
        onClose={() => setPendingDeleteHistory(null)}
        title={isID ? 'Hapus Riwayat Ini?' : 'Delete This Record?'}
      >
        {pendingDeleteHistory && (
          <div className="space-y-[calc(14*var(--u))] pt-[calc(2*var(--u))]">
            <div className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] dark:bg-[#3B1720] p-[calc(14*var(--u))] space-y-[calc(6*var(--u))]">
              <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
                <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] truncate">
                  {pendingDeleteHistory.routineName}
                </p>
                <p className="text-[calc(14*var(--u))] font-bold text-[#BF0B2C] dark:text-[#F07178] tabular-nums shrink-0">
                  -{formatIDR(pendingDeleteHistory.amount)}
                </p>
              </div>
              <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#8D94A3]">
                {formatDisplayDate(pendingDeleteHistory.dateISO, language)} •{' '}
                {pendingDeleteHistory.walletName}
              </p>
              <p className="text-[calc(12*var(--u))] text-[#475569] dark:text-[#B8BDC8] leading-relaxed pt-[calc(2*var(--u))]">
                {isID
                  ? 'Transaksi akan dihapus dari Riwayat, progres Pos Rutin & anggaran disesuaikan ulang, dan saldo wallet otomatis dikembalikan.'
                  : 'This transaction will be deleted from History, routine & budget progress will adjust, and wallet balance will be restored.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setPendingDeleteHistory(null);
                }}
                className={OUTLINE_BTN_CLS}
              >
                {isID ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDeleteHistory(pendingDeleteHistory)}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold active:scale-[0.98] transition-transform"
              >
                {isID ? 'Hapus' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* BottomSheet Detail & Catat Cepat Pos Rutin */}
      <BottomSheet
        open={activeDetailItem !== null}
        onClose={() => {
          setDeleteConfirmInDetail(false);
          setDetailItemId(null);
        }}
        title={
          deleteConfirmInDetail
            ? isID
              ? 'Konfirmasi'
              : 'Confirmation'
            : activeDetailItem?.name || ''
        }
      >
        {activeDetailItem &&
          (deleteConfirmInDetail ? (
            <div className="space-y-[calc(14*var(--u))] pt-[calc(4*var(--u))]">
              <div className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] dark:bg-[#3B1720] p-[calc(14*var(--u))] space-y-[calc(4*var(--u))]">
                <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC]">
                  {isID
                    ? `Hapus pos "${activeDetailItem.name}"?`
                    : `Delete item "${activeDetailItem.name}"?`}
                </p>
                <p className="text-[calc(12*var(--u))] text-[#64748B] dark:text-[#8D94A3] leading-relaxed">
                  {isID
                    ? 'Pos ini akan dihapus dari estimasi bulanan. Riwayat transaksi sebelumnya tetap aman.'
                    : 'This item will be removed from monthly estimates. Previous transaction history stays safe.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setDeleteConfirmInDetail(false);
                  }}
                  className={OUTLINE_BTN_CLS}
                >
                  {isID ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmDelete(activeDetailItem.id)}
                  className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold active:scale-[0.98] transition-transform"
                >
                  {isID ? 'Hapus' : 'Delete'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-[calc(14*var(--u))]">
              {/* Ringkasan Pos */}
              <div className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] dark:bg-[#202229] p-[calc(13*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
                <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                  {renderCategoryIcon(
                    activeDetailItem.categoryKey,
                    'w-[calc(42*var(--u))] h-[calc(42*var(--u))]',
                    'bg-white'
                  )}
                  <div className="min-w-0">
                    <span
                      className={`inline-block px-[calc(7*var(--u))] py-[calc(2*var(--u))] rounded-full text-[calc(10*var(--u))] font-semibold leading-none ${
                        FREQUENCY_META[activeDetailItem.frequency].badgeClass
                      }`}
                    >
                      {
                        FREQUENCY_META[activeDetailItem.frequency].label[
                          language
                        ]
                      }
                    </span>
                    <p className="text-[calc(12*var(--u))] text-[#64748B] dark:text-[#8D94A3] mt-[calc(4*var(--u))] tabular-nums">
                      {formatIDR(activeDetailItem.amountPerCycle)}{' '}
                      {
                        FREQUENCY_META[activeDetailItem.frequency].cycleUnit[
                          language
                        ]
                      }
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[calc(10.5*var(--u))] text-[#64748B] dark:text-[#8D94A3]">
                    {isID ? 'Estimasi / Bulan' : 'Est. / Month'}
                  </p>
                  <p className="text-[calc(15*var(--u))] font-bold text-[#730217] dark:text-[#E06A7D] tabular-nums">
                    {formatIDR(getMonthlyEstimate(activeDetailItem))}
                  </p>
                </div>
              </div>

              {/* Input Nominal Catat Cepat */}
              <div className="space-y-[calc(6*var(--u))]">
                <label
                  htmlFor="mk-rutin-quick-amount"
                  className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3]"
                >
                  {isID
                    ? 'Nominal Transaksi Sekarang'
                    : 'Transaction Amount Now'}
                </label>
                <div className={`${FIELD_BOX_CLS} gap-[calc(8*var(--u))]`}>
                  <span className="text-[calc(14*var(--u))] font-bold text-[#730217] dark:text-[#E06A7D] shrink-0">
                    Rp
                  </span>
                  <input
                    id="mk-rutin-quick-amount"
                    type="text"
                    inputMode="numeric"
                    value={formatNumberInput(quickRecordAmount)}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '');
                      const num = digits ? Number(digits) : 0;
                      if (num <= 999_999_999_999) setQuickRecordAmount(num);
                    }}
                    placeholder="0"
                    className="w-full bg-transparent text-[calc(15*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] tabular-nums outline-none focus:outline-none select-text"
                  />
                </div>
              </div>

              {sortedWallets.length > 0 && (
                <div className="space-y-[calc(6*var(--u))]">
                  <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3]">
                    Wallet
                  </p>
                  <div className="flex items-center gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar">
                    {sortedWallets.map((w) => {
                      const active = w.id === quickRecordWalletId;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic(6);
                            setQuickRecordWalletId(w.id);
                          }}
                          className={`h-[calc(34*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] text-[calc(12*var(--u))] font-semibold shrink-0 flex items-center gap-[calc(5*var(--u))] transition-colors ${
                            active
                              ? 'bg-[#730217] dark:bg-[#BF0B2C] text-white'
                              : 'bg-[#FAFAFA] dark:bg-[#202229] text-[#475569] dark:text-[#B8BDC8]'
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

              <button
                type="button"
                disabled={quickRecordAmount <= 0 || sortedWallets.length === 0}
                onClick={() =>
                  handleQuickRecord(
                    activeDetailItem,
                    quickRecordAmount,
                    quickRecordWalletId
                  )
                }
                className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] dark:bg-[#BF0B2C] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-[0.98]"
              >
                {sortedWallets.length === 0
                  ? isID
                    ? 'Tambah Wallet Dulu untuk Mencatat'
                    : 'Add a Wallet First to Record'
                  : isID
                    ? 'Catat Transaksi Sekarang'
                    : 'Record Transaction Now'}
              </button>

              <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                <button
                  type="button"
                  onClick={() => openEditForm(activeDetailItem)}
                  className="h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] dark:border-[#E06A7D] bg-white dark:bg-[#191A20] text-[#730217] dark:text-[#E06A7D] active:bg-[#730217]/[0.05] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] active:scale-[0.97] transition-transform"
                >
                  <Pencil className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
                  <span>{isID ? 'Ubah Pos' : 'Edit Item'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setDeleteConfirmInDetail(true);
                  }}
                  className="h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FDF2F5] dark:bg-[#3B1720] text-[#BF0B2C] dark:text-[#F07178] active:bg-[#FCECEF] dark:active:bg-[#46101D] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] active:scale-[0.97] transition-transform"
                >
                  <Trash2 className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
                  <span>{isID ? 'Hapus Pos' : 'Delete'}</span>
                </button>
              </div>
            </div>
          ))}
      </BottomSheet>

      {/* BottomSheet Tambah / Ubah Pos Rutin */}
      <BottomSheet
        open={formSheetOpen}
        onClose={() => {
          setFormSheetOpen(false);
          setEditingItemId(null);
        }}
        title={
          editingItemId
            ? isID
              ? 'Ubah Pos Rutin'
              : 'Edit Routine Item'
            : isID
              ? 'Tambah Pos Rutin'
              : 'Add Routine Item'
        }
      >
        <form
          onSubmit={handleSubmitForm}
          className="space-y-[calc(13*var(--u))] pb-[calc(4*var(--u))]"
        >
          {/* Nama Pos — Otomatis Huruf Kapital di Awal Setiap Kata */}
          <div className="space-y-[calc(6*var(--u))]">
            <label
              htmlFor="mk-rutin-name"
              className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3]"
            >
              {isID ? 'Nama Pos Rutin' : 'Routine Item Name'}
            </label>
            <div className={FIELD_BOX_CLS}>
              <input
                id="mk-rutin-name"
                type="text"
                autoCapitalize="words"
                value={formName}
                onChange={(e) => setFormName(toTitleCase(e.target.value))}
                placeholder={
                  isID
                    ? 'Contoh: Makan, Bensin, Token Listrik'
                    : 'e.g. Meals, Fuel, Electricity'
                }
                className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] dark:text-[#E7E8EC] placeholder:text-[#94A3B8] dark:placeholder:text-[#8D94A3] outline-none focus:outline-none select-text"
              />
            </div>
          </div>

          {/* Frekuensi */}
          <div className="space-y-[calc(6*var(--u))]">
            <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3]">
              {isID ? 'Frekuensi' : 'Frequency'}
            </p>
            <div className="grid grid-cols-4 gap-[calc(6*var(--u))]">
              {(['daily', 'weekly', 'biweekly', 'monthly'] as const).map(
                (freq) => {
                  const active = formFrequency === freq;
                  return (
                    <button
                      key={freq}
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setFormFrequency(freq);
                      }}
                      className={`h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] text-[calc(11.5*var(--u))] font-semibold transition-colors active:scale-95 ${
                        active
                          ? 'bg-[#730217] dark:bg-[#BF0B2C] text-white'
                          : 'bg-[#FAFAFA] dark:bg-[#202229] text-[#475569] dark:text-[#B8BDC8]'
                      }`}
                    >
                      {FREQUENCY_META[freq].label[language]}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Nominal per Siklus */}
          <div className="space-y-[calc(6*var(--u))]">
            <div className="flex items-center justify-between">
              <label
                htmlFor="mk-rutin-amount"
                className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3]"
              >
                {isID ? 'Nominal' : 'Amount'} (
                {FREQUENCY_META[formFrequency].cycleUnit[language]})
              </label>
              {formEstimatedMonthly > 0 && (
                <span className="text-[calc(11*var(--u))] font-semibold text-[#730217] dark:text-[#E06A7D] tabular-nums">
                  ≈ {formatIDR(formEstimatedMonthly)}/
                  {isID ? 'bln' : 'mo'}
                </span>
              )}
            </div>
            <div className={`${FIELD_BOX_CLS} gap-[calc(8*var(--u))]`}>
              <span className="text-[calc(14*var(--u))] font-bold text-[#730217] dark:text-[#E06A7D] shrink-0">
                Rp
              </span>
              <input
                id="mk-rutin-amount"
                type="text"
                inputMode="numeric"
                value={formatNumberInput(formAmount)}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  const num = digits ? Number(digits) : 0;
                  if (num <= 999_999_999_999) setFormAmount(num);
                }}
                placeholder="0"
                className="w-full bg-transparent text-[calc(15*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] tabular-nums outline-none focus:outline-none select-text"
              />
            </div>
          </div>

          {/* Pilih Kategori (Utama + Kustom Aktif) */}
          <div className="space-y-[calc(6*var(--u))]">
            <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3]">
              {isID ? 'Kategori' : 'Category'}
            </p>
            <div className="grid grid-cols-4 gap-[calc(6*var(--u))]">
              {pickerCategories.map((cat) => {
                const selected = cat.key === formCategoryKey;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      setFormCategoryKey(cat.key);
                    }}
                    className={`rounded-[calc(8*var(--u))] py-[calc(8*var(--u))] px-[calc(4*var(--u))] flex flex-col items-center gap-[calc(4*var(--u))] transition-colors active:scale-95 ${
                      selected
                        ? 'bg-[#FCECEF] dark:bg-[#3B1720] ring-1 ring-[#730217] dark:ring-[#E06A7D]'
                        : 'bg-[#FAFAFA] dark:bg-[#202229]'
                    }`}
                  >
                    {renderCategoryIcon(
                      cat.key,
                      'w-[calc(34*var(--u))] h-[calc(34*var(--u))]',
                      'bg-white'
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

          {/* Tombol Aksi Form */}
          <div className="grid grid-cols-2 gap-[calc(10*var(--u))] pt-[calc(4*var(--u))]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setFormSheetOpen(false);
                setEditingItemId(null);
              }}
              className={OUTLINE_BTN_CLS}
            >
              {isID ? 'Batal' : 'Cancel'}
            </button>

            <button
              type="submit"
              disabled={!formName.trim() || formAmount <= 0}
              className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] dark:bg-[#BF0B2C] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold disabled:bg-[#CBD5E1] dark:disabled:bg-[#323540] dark:disabled:text-[#656B78] disabled:cursor-not-allowed active:scale-[0.98] transition-transform"
            >
              {isID ? 'Simpan Pos' : 'Save Item'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};

export default PosRutinPage;
