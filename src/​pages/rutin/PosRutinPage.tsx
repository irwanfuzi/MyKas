import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  Film,
  Fuel,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Info,
  LayoutGrid,
  List,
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
  Sparkles,
  Trash2,
  Utensils,
  Wallet,
  X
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
import { MyKasTransaction, MyKasWallet } from '../../types/finance';

export type RoutineFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly';
export type RoutineTabKey = 'summary' | 'items' | 'history';
export type RoutineSortKey =
  | 'latest'
  | 'highest_estimate'
  | 'lowest_estimate'
  | 'highest_progress'
  | 'name_asc';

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

export interface RoutineSuggestion {
  id: string;
  name: string;
  categoryKey: string;
  frequency: RoutineFrequency;
  amountPerCycle: number;
  occurrences: number;
}

export interface PosRutinPageProps {
  items?: RoutineItem[];
  history?: RoutineHistoryEntry[];
  wallets?: MyKasWallet[];
  transactions?: MyKasTransaction[];
  onBack?: () => void;
  onSaveItem?: (item: RoutineItem, isNew: boolean) => Promise<void> | void;
  onDeleteItem?: (itemId: string) => Promise<void> | void;
  onRecordRoutineTx?: (payload: {
    item: RoutineItem;
    amount: number;
    walletId?: string;
    dateISO: string;
  }) => Promise<void> | void;
}

interface RoutineCategoryOption {
  key: string;
  label: Record<AppLanguage, string>;
  imageSrc: string;
  iconBg: string;
  iconText: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const ESTIMASI_BANNER_IMG = '/images/mykas/rutin/estimasi-bulanan.png';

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
    badgeClass: 'bg-[#FCECEF] text-[#9F1239]',
    cycleUnit: { id: 'per hari', en: 'per day' }
  },
  weekly: {
    label: { id: 'Mingguan', en: 'Weekly' },
    badgeClass: 'bg-[#FEF3C7] text-[#B45309]',
    cycleUnit: { id: 'per minggu', en: 'per week' }
  },
  biweekly: {
    label: { id: '2 Mingguan', en: 'Biweekly' },
    badgeClass: 'bg-[#F3E8FF] text-[#7E22CE]',
    cycleUnit: { id: 'per 2 minggu', en: 'per 2 weeks' }
  },
  monthly: {
    label: { id: 'Bulanan', en: 'Monthly' },
    badgeClass: 'bg-[#E0F2FE] text-[#0369A1]',
    cycleUnit: { id: 'per bulan', en: 'per month' }
  }
};

const ROUTINE_CATEGORY_OPTIONS: ReadonlyArray<RoutineCategoryOption> = [
  {
    key: 'food_drink',
    label: { id: 'Konsumsi', en: 'Food' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-konsumsi.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: Utensils
  },
  {
    key: 'transport',
    label: { id: 'Transportasi', en: 'Transport' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-transportasi.png',
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Fuel
  },
  {
    key: 'bills',
    label: { id: 'Tagihan', en: 'Bills' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-tagihan.png',
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: Receipt
  },
  {
    key: 'housing',
    label: { id: 'Hunian', en: 'Housing' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-hunian.png',
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Home
  },
  {
    key: 'household',
    label: { id: 'Rumah Tangga', en: 'Household' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-rumah-tangga.png',
    iconBg: 'bg-[#0284C7]/10',
    iconText: 'text-[#0284C7]',
    Icon: ShoppingCart
  },
  {
    key: 'shopping',
    label: { id: 'Belanja', en: 'Shopping' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-belanja.png',
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: ShoppingBag
  },
  {
    key: 'health',
    label: { id: 'Kesehatan', en: 'Healthcare' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-kesehatan.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: HeartPulse
  },
  {
    key: 'entertainment',
    label: { id: 'Hiburan', en: 'Entertainment' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-hiburan.png',
    iconBg: 'bg-[#9333EA]/10',
    iconText: 'text-[#9333EA]',
    Icon: Film
  },
  {
    key: 'travel',
    label: { id: 'Travel', en: 'Travel' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-travel.png',
    iconBg: 'bg-[#0284C7]/10',
    iconText: 'text-[#0284C7]',
    Icon: Plane
  },
  {
    key: 'education',
    label: { id: 'Pendidikan', en: 'Education' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-pendidikan.png',
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: GraduationCap
  },
  {
    key: 'social',
    label: { id: 'Sosial', en: 'Social' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-sosial.png',
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: Heart
  },
  {
    key: 'other_expense',
    label: { id: 'Lainnya', en: 'Others' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-lainnya.png',
    iconBg: 'bg-[#64748B]/10',
    iconText: 'text-[#64748B]',
    Icon: MoreHorizontal
  }
] as const;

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

const INITIAL_SAMPLE_ITEMS: RoutineItem[] = [
  {
    id: 'rutin-makan',
    name: 'Makan',
    categoryKey: 'food_drink',
    frequency: 'daily',
    amountPerCycle: 46500,
    spentThisMonth: 945000,
    recordedThisPeriod: false,
    createdAt: 4
  },
  {
    id: 'rutin-bensin',
    name: 'Bensin',
    categoryKey: 'transport',
    frequency: 'weekly',
    amountPerCycle: 35000,
    spentThisMonth: 105000,
    recordedThisPeriod: true,
    createdAt: 3
  },
  {
    id: 'rutin-listrik',
    name: 'Token Listrik',
    categoryKey: 'bills',
    frequency: 'biweekly',
    amountPerCycle: 100000,
    spentThisMonth: 100000,
    recordedThisPeriod: false,
    createdAt: 2
  },
  {
    id: 'rutin-kos',
    name: 'Bayar Kos',
    categoryKey: 'housing',
    frequency: 'monthly',
    amountPerCycle: 1500000,
    spentThisMonth: 1500000,
    recordedThisPeriod: true,
    createdAt: 1
  }
];

const DEFAULT_SUGGESTIONS: RoutineSuggestion[] = [
  {
    id: 'sug-internet',
    name: 'Paket Internet',
    categoryKey: 'bills',
    frequency: 'monthly',
    amountPerCycle: 100000,
    occurrences: 3
  },
  {
    id: 'sug-kopi',
    name: 'Kopi Harian',
    categoryKey: 'food_drink',
    frequency: 'daily',
    amountPerCycle: 20000,
    occurrences: 6
  }
];

function formatIDR(amount: number): string {
  return (
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(
      Math.max(0, Math.round(amount))
    )
  );
}

function formatNumberInput(num: number): string {
  if (!num) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(iso: string, lang: AppLanguage): string {
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (!y || !m || !d) return iso || '-';
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function getMonthlyEstimate(item: Pick<RoutineItem, 'frequency' | 'amountPerCycle'>): number {
  return Math.max(0, Math.round(item.amountPerCycle)) * FREQUENCY_MULTIPLIER[item.frequency];
}

function getCategoryMeta(categoryKey: string): RoutineCategoryOption {
  return (
    ROUTINE_CATEGORY_OPTIONS.find((c) => c.key === categoryKey) ||
    ROUTINE_CATEGORY_OPTIONS[ROUTINE_CATEGORY_OPTIONS.length - 1]
  );
}

export const PosRutinPage: React.FC<PosRutinPageProps> = ({
  items: controlledItems,
  history: controlledHistory,
  wallets = [],
  transactions = [],
  onBack,
  onSaveItem,
  onDeleteItem,
  onRecordRoutineTx
}) => {
  const { language } = useAppLanguage();

  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [wallets]
  );

  // State lokal fallback agar halaman langsung interaktif meski belum disambung ke store utama
  const [localItems, setLocalItems] = useState<RoutineItem[]>(
    () => controlledItems ?? INITIAL_SAMPLE_ITEMS
  );
  const [localHistory, setLocalHistory] = useState<RoutineHistoryEntry[]>(() => {
    if (controlledHistory) return controlledHistory;
    const today = getTodayISO();
    return [
      {
        id: 'rh-1',
        routineId: 'rutin-kos',
        routineName: 'Bayar Kos',
        categoryKey: 'housing',
        amount: 1500000,
        walletName: sortedWallets[0]?.name || 'BCA',
        dateISO: today,
        createdAt: Date.now() - 1000 * 60 * 120
      },
      {
        id: 'rh-2',
        routineId: 'rutin-bensin',
        routineName: 'Bensin',
        categoryKey: 'transport',
        amount: 35000,
        walletName: sortedWallets[1]?.name || sortedWallets[0]?.name || 'Tunai',
        dateISO: today,
        createdAt: Date.now() - 1000 * 60 * 300
      }
    ];
  });

  const activeItems = controlledItems ?? localItems;
  const activeHistory = controlledHistory ?? localHistory;

  const [activeTab, setActiveTab] = useState<RoutineTabKey>('summary');
  const [sortKey, setSortKey] = useState<RoutineSortKey>('latest');
  const [frequencyFilter, setFrequencyFilter] = useState<'all' | RoutineFrequency>('all');

  // Pencarian header
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Bottom Sheets
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [unrecordedSheetOpen, setUnrecordedSheetOpen] = useState(false);
  const [suggestionsSheetOpen, setSuggestionsSheetOpen] = useState(false);
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [deleteConfirmInDetail, setDeleteConfirmInDetail] = useState(false);

  // Form Tambah / Ubah Pos Rutin
  const [formSheetOpen, setFormSheetOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formFrequency, setFormFrequency] = useState<RoutineFrequency>('monthly');
  const [formAmount, setFormAmount] = useState<number>(0);
  const [formCategoryKey, setFormCategoryKey] = useState<string>('food_drink');
  const [formWalletId, setFormWalletId] = useState<string>(
    () => sortedWallets[0]?.id || ''
  );

  // Form Catat Cepat di Detail Sheet
  const [quickRecordAmount, setQuickRecordAmount] = useState<number>(0);
  const [quickRecordWalletId, setQuickRecordWalletId] = useState<string>(
    () => sortedWallets[0]?.id || ''
  );

  // Dismissed suggestions
  const [dismissedSuggestionIds, setDismissedSuggestionIds] = useState<string[]>([]);

  // Asset pre-decode states
  const [bannerImgBroken, setBannerImgBroken] = useState(false);
  const [brokenCatIcons, setBrokenCatIcons] = useState<Record<string, boolean>>({});
  const [, setAssetTick] = useState(0);

  // Sinkronkan warna status bar Maroon solid (#730217)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', '#730217');
    document.documentElement.style.backgroundColor = '#730217';
    document.body.style.backgroundColor = '#FAFAFA';

    return () => {
      if (metaTheme) metaTheme.setAttribute('content', '#FAFAFA');
      document.documentElement.style.backgroundColor = '#FAFAFA';
      document.body.style.backgroundColor = '#FAFAFA';
    };
  }, []);

  // Pre-decode banner Estimasi Bulanan & ikon kategori transaksi PNG
  useEffect(() => {
    let active = true;
    const assets = [ESTIMASI_BANNER_IMG, ...MYKAS_TRANSACTION_CATEGORY_ASSETS];
    assets.forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src).then(() => {
          if (active) setAssetTick((n) => n + 1);
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Global Back Handler Prioritas 1 bertingkat
  const closeSearch = useCallback(() => {
    triggerHaptic(8);
    searchInputRef.current?.blur();
    setSearchQuery('');
    setSearchOpen(false);
  }, []);

  const isAnySheetOpen =
    sortSheetOpen ||
    infoSheetOpen ||
    unrecordedSheetOpen ||
    suggestionsSheetOpen ||
    detailItemId !== null ||
    formSheetOpen;

  useBackAction(searchOpen && !isAnySheetOpen, closeSearch);
  useBackAction(detailItemId !== null && deleteConfirmInDetail, () => {
    triggerHaptic(8);
    setDeleteConfirmInDetail(false);
  });

  // Hitung saran cerdas dari riwayat transaksi (bila ada transaksi) + fallback default
  const suggestions = useMemo<RoutineSuggestion[]>(() => {
    const existingNames = new Set(
      activeItems.map((it) => it.name.trim().toLowerCase())
    );
    const derived: RoutineSuggestion[] = [];

    if (transactions.length > 0) {
      const grouped = new Map<
        string,
        {
          name: string;
          categoryKey: string;
          total: number;
          count: number;
        }
      >();

      transactions.forEach((tx) => {
        if (tx.type !== 'expense') return;
        const label = (tx.note || tx.categoryLabel[language] || '').trim();
        if (!label) return;
        const key = label.toLowerCase();
        if (existingNames.has(key)) return;
        const curr = grouped.get(key) || {
          name: label,
          categoryKey: tx.categoryKey || 'other_expense',
          total: 0,
          count: 0
        };
        curr.total += tx.amount;
        curr.count += 1;
        grouped.set(key, curr);
      });

      grouped.forEach((val, key) => {
        if (val.count >= 2) {
          const avg = Math.round(val.total / val.count / 1000) * 1000;
          derived.push({
            id: `hist-sug-${key}`,
            name: val.name,
            categoryKey: val.categoryKey,
            frequency: val.count >= 6 ? 'daily' : val.count >= 3 ? 'weekly' : 'monthly',
            amountPerCycle: Math.max(5000, avg),
            occurrences: val.count
          });
        }
      });
    }

    const baseList = derived.length > 0 ? derived : DEFAULT_SUGGESTIONS;
    return baseList.filter(
      (s) =>
        !dismissedSuggestionIds.includes(s.id) &&
        !existingNames.has(s.name.trim().toLowerCase())
    );
  }, [activeItems, dismissedSuggestionIds, language, transactions]);

  // Agregasi angka utama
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

  const unrecordedItems = useMemo(
    () => activeItems.filter((item) => !item.recordedThisPeriod),
    [activeItems]
  );

  // Filter & urutkan daftar pos
  const displayedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = activeItems.filter((item) => {
      if (activeTab === 'items' && frequencyFilter !== 'all') {
        if (item.frequency !== frequencyFilter) return false;
      }
      if (!q) return true;
      const catLabel = getCategoryMeta(item.categoryKey).label[language].toLowerCase();
      const freqLabel = FREQUENCY_META[item.frequency].label[language].toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        catLabel.includes(q) ||
        freqLabel.includes(q)
      );
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sortKey) {
        case 'highest_estimate':
          return getMonthlyEstimate(b) - getMonthlyEstimate(a);
        case 'lowest_estimate':
          return getMonthlyEstimate(a) - getMonthlyEstimate(b);
        case 'highest_progress': {
          const pa = a.spentThisMonth / Math.max(1, getMonthlyEstimate(a));
          const pb = b.spentThisMonth / Math.max(1, getMonthlyEstimate(b));
          return pb - pa;
        }
        case 'name_asc':
          return a.name.localeCompare(b.name);
        case 'latest':
        default:
          return b.createdAt - a.createdAt;
      }
    });
    return sorted;
  }, [activeItems, activeTab, frequencyFilter, language, searchQuery, sortKey]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeHistory;
    return activeHistory.filter(
      (h) =>
        h.routineName.toLowerCase().includes(q) ||
        h.walletName.toLowerCase().includes(q)
    );
  }, [activeHistory, searchQuery]);

  const activeDetailItem = useMemo(
    () => activeItems.find((i) => i.id === detailItemId) || null,
    [activeItems, detailItemId]
  );

  const openAddForm = useCallback(
    (prefill?: Partial<RoutineItem>) => {
      triggerHaptic(10);
      setEditingItemId(null);
      setFormName(prefill?.name || '');
      setFormFrequency(prefill?.frequency || 'monthly');
      setFormAmount(prefill?.amountPerCycle || 0);
      setFormCategoryKey(prefill?.categoryKey || 'food_drink');
      setFormWalletId(prefill?.walletId || sortedWallets[0]?.id || '');
      setFormSheetOpen(true);
    },
    [sortedWallets]
  );

  const openEditForm = useCallback(
    (item: RoutineItem) => {
      triggerHaptic(8);
      setDetailItemId(null);
      setDeleteConfirmInDetail(false);
      setEditingItemId(item.id);
      setFormName(item.name);
      setFormFrequency(item.frequency);
      setFormAmount(item.amountPerCycle);
      setFormCategoryKey(item.categoryKey);
      setFormWalletId(item.walletId || sortedWallets[0]?.id || '');
      setFormSheetOpen(true);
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

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName || formAmount <= 0) {
      triggerHaptic([20, 30, 20]);
      return;
    }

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

    await Promise.resolve(onSaveItem?.(payload, isNew));
    setFormSheetOpen(false);
  };

  const handleConfirmDelete = async (itemId: string) => {
    triggerHaptic([14, 28, 14]);
    if (!controlledItems) {
      setLocalItems((prev) => prev.filter((it) => it.id !== itemId));
    }
    await Promise.resolve(onDeleteItem?.(itemId));
    setDeleteConfirmInDetail(false);
    setDetailItemId(null);
  };

  const handleQuickRecord = async (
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

    if (!controlledItems) {
      setLocalItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                spentThisMonth: it.spentThisMonth + amountToRecord,
                recordedThisPeriod: true
              }
            : it
        )
      );
    }

    if (!controlledHistory) {
      setLocalHistory((prev) => [
        {
          id: `rh-${Date.now()}`,
          routineId: item.id,
          routineName: item.name,
          categoryKey: item.categoryKey,
          amount: amountToRecord,
          walletName: chosenWallet?.name || 'Tunai',
          dateISO: today,
          createdAt: Date.now()
        },
        ...prev
      ]);
    }

    await Promise.resolve(
      onRecordRoutineTx?.({
        item,
        amount: amountToRecord,
        walletId: chosenWallet?.id,
        dateISO: today
      })
    );

    setDetailItemId(null);
  };

  const handleAdoptSuggestion = async (sug: RoutineSuggestion) => {
    triggerHaptic([10, 24, 12]);
    const created: RoutineItem = {
      id: `rutin-${Date.now()}`,
      name: sug.name,
      categoryKey: sug.categoryKey,
      frequency: sug.frequency,
      amountPerCycle: sug.amountPerCycle,
      spentThisMonth: 0,
      walletId: sortedWallets[0]?.id,
      recordedThisPeriod: false,
      createdAt: Date.now()
    };

    if (!controlledItems) {
      setLocalItems((prev) => [created, ...prev]);
    }
    setDismissedSuggestionIds((prev) => [...prev, sug.id]);
    await Promise.resolve(onSaveItem?.(created, true));
  };

  const renderCategoryIcon = (
    categoryKey: string,
    sizeClass: string = 'w-[calc(44*var(--u))] h-[calc(44*var(--u))]',
    bgClass: string = 'bg-[#FAFAFA]'
  ) => {
    const cat = getCategoryMeta(categoryKey);
    const showImg = !brokenCatIcons[cat.key] && isImagePredecoded(cat.imageSrc);
    const IconComp = cat.Icon;

    if (showImg) {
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
        className="w-full bg-white rounded-[calc(10*var(--u))] px-[calc(12*var(--u))] py-[calc(11*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center gap-[calc(11*var(--u))] text-left cursor-pointer transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
      >
        {renderCategoryIcon(item.categoryKey)}

        <div className="min-w-0 flex-1 space-y-[calc(6*var(--u))]">
          <div className="flex items-center gap-[calc(7*var(--u))] min-w-0">
            <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate leading-tight">
              {item.name}
            </p>
            <span
              className={`px-[calc(7*var(--u))] py-[calc(2*var(--u))] rounded-full text-[calc(10*var(--u))] font-semibold leading-none shrink-0 ${freqMeta.badgeClass}`}
            >
              {freqMeta.label[language]}
            </span>
          </div>

          <div className="flex items-center gap-[calc(7*var(--u))]">
            <div className="relative flex-1 h-[calc(16*var(--u))] rounded-full bg-[#E2E8F0]/75 overflow-hidden flex items-center">
              <div
                style={{ transform: `scaleX(${Math.max(0.06, pct / 100)})` }}
                className="absolute inset-y-0 left-0 w-full rounded-full bg-[#730217] origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              />
              <span
                className={`relative z-10 px-[calc(8*var(--u))] text-[calc(9.5*var(--u))] font-semibold tabular-nums leading-none truncate ${
                  pct >= 28 ? 'text-white' : 'text-[#0F172A]'
                }`}
              >
                {formatIDR(item.spentThisMonth)}
              </span>
            </div>
            <span className="text-[calc(11*var(--u))] font-semibold text-[#0F172A] tabular-nums shrink-0 min-w-[calc(30*var(--u))] text-right">
              {pct}%
            </span>
          </div>
        </div>

        <div className="shrink-0 flex flex-col items-end justify-center gap-[calc(4*var(--u))] pl-[calc(4*var(--u))]">
          <p className="text-[calc(14*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] tabular-nums whitespace-nowrap">
            {formatIDR(estMonthly)}
          </p>
          {showQuickRecordBtn && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleQuickRecord(item);
              }}
              className="px-[calc(8*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-[#730217]/[0.09] text-[#730217] active:bg-[#730217] active:text-white text-[calc(10.5*var(--u))] font-semibold transition-colors duration-200"
            >
              {language === 'id' ? '+ Catat' : '+ Record'}
            </button>
          )}
        </div>
      </div>
    );
  };

  const activeSortLabel =
    SORT_OPTIONS.find((s) => s.key === sortKey)?.label[language] ||
    SORT_OPTIONS[0].label[language];

  const showBannerImg =
    !bannerImgBroken && isImagePredecoded(ESTIMASI_BANNER_IMG);

  const formEstimatedMonthly =
    formAmount > 0 ? formAmount * FREQUENCY_MULTIPLIER[formFrequency] : 0;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative min-h-dvh w-full bg-[#FAFAFA] text-[#0F172A] flex justify-center select-none overscroll-y-none overflow-x-clip"
    >
      {/* Top Bleed Maroon Solid Anti Garis Putih Status Bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none z-30"
      />

      <div className="relative w-full max-w-[680px] min-h-dvh flex flex-col bg-[#FAFAFA]">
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
              aria-label={language === 'id' ? 'Kembali' : 'Back'}
              className="p-[calc(3*var(--u))] -ml-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
            >
              <ArrowLeft
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                strokeWidth={2.2}
              />
            </button>

            <h1 className="text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] text-white truncate">
              {language === 'id' ? 'Pos Rutin' : 'Routine Items'}
            </h1>
          </div>

          <div className="flex items-center gap-[calc(14*var(--u))] shrink-0">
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
              aria-label={language === 'id' ? 'Cari Pos Rutin' : 'Search Routine Items'}
              className="p-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] active:scale-90 active:opacity-75"
            >
              <Search
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                strokeWidth={2.1}
              />
            </button>

            <button
              type="button"
              onClick={() => openAddForm()}
              aria-label={language === 'id' ? 'Tambah Pos Rutin' : 'Add Routine Item'}
              className="p-[calc(3*var(--u))] -mr-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] active:scale-90 active:opacity-75"
            >
              <Plus
                className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                strokeWidth={2.2}
              />
            </button>
          </div>
        </header>

        {/* Kolom Pencarian Collapsible (GPU Grid Collapse) */}
        <div
          className={`grid transition-[grid-template-rows] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] bg-white ${
            searchOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="px-[calc(16*var(--u))] pt-[calc(10*var(--u))] pb-[calc(6*var(--u))]">
              <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-[#E2E8F0] focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
                <Search className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#64748B] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    language === 'id'
                      ? 'Cari nama pos, kategori, atau jadwal...'
                      : 'Search item name, category, or schedule...'
                  }
                  className="w-full bg-transparent text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      setSearchQuery('');
                    }}
                    aria-label={language === 'id' ? 'Hapus pencarian' : 'Clear search'}
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#64748B] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                  >
                    <X className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" strokeWidth={2.4} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. Baris Segmented Pill Tabs (Ringkasan / Daftar Pos / Riwayat) */}
        <div className="bg-white px-[calc(16*var(--u))] py-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <div className="grid grid-cols-3 gap-[calc(6*var(--u))]">
            {(
              [
                {
                  key: 'summary',
                  label: language === 'id' ? 'Ringkasan' : 'Summary',
                  Icon: LayoutGrid
                },
                {
                  key: 'items',
                  label: language === 'id' ? 'Daftar Pos' : 'Item List',
                  Icon: List
                },
                {
                  key: 'history',
                  label: language === 'id' ? 'Riwayat' : 'History',
                  Icon: Clock
                }
              ] as const
            ).map(({ key, label, Icon }) => {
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
                  className={`h-[calc(34*var(--u))] px-[calc(8*var(--u))] rounded-full flex items-center justify-center gap-[calc(5.5*var(--u))] text-[calc(12*var(--u))] font-semibold transition-[transform,background-color,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] ${
                    active
                      ? 'bg-[#730217] text-white'
                      : 'bg-[#FAFAFA] text-[#334155] active:bg-[#F1F5F9]'
                  }`}
                >
                  <Icon
                    className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] shrink-0"
                    strokeWidth={2}
                  />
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
                      {language === 'id'
                        ? 'Estimasi Bulanan'
                        : 'Monthly Estimate'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        setInfoSheetOpen(true);
                      }}
                      aria-label={
                        language === 'id'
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
                    <span className="inline-flex items-center gap-[calc(4*var(--u))] px-[calc(8*var(--u))] py-[calc(3.5*var(--u))] rounded-full bg-[#FEF3C7] text-[#730217] text-[calc(11.5*var(--u))] font-bold tabular-nums leading-none">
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

                {/* Aset Ilustrasi Estimasi Bulanan */}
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
              <section className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] px-[calc(8*var(--u))] py-[calc(11*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] grid grid-cols-3 divide-x divide-[#730217]/[0.10]">
                <div className="px-[calc(6*var(--u))] flex items-center gap-[calc(7*var(--u))] min-w-0">
                  <Coins
                    className="w-[calc(18*var(--u))] h-[calc(18*var(--u))] text-[#730217] shrink-0"
                    strokeWidth={1.9}
                  />
                  <div className="min-w-0">
                    <p className="text-[calc(9.5*var(--u))] font-medium text-[#64748B] truncate leading-tight">
                      {language === 'id' ? 'Sudah Terpakai' : 'Used'}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] font-bold text-[#0F172A] tabular-nums truncate mt-[calc(2*var(--u))] leading-tight">
                      {formatIDR(stats.totalUsed)}
                    </p>
                  </div>
                </div>

                <div className="px-[calc(6*var(--u))] flex items-center gap-[calc(7*var(--u))] min-w-0">
                  <PieChart
                    className="w-[calc(18*var(--u))] h-[calc(18*var(--u))] text-[#730217] shrink-0"
                    strokeWidth={1.9}
                  />
                  <div className="min-w-0">
                    <p className="text-[calc(9.5*var(--u))] font-medium text-[#64748B] truncate leading-tight">
                      {language === 'id' ? 'Sisa Estimasi' : 'Remaining'}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] font-bold text-[#0F172A] tabular-nums truncate mt-[calc(2*var(--u))] leading-tight">
                      {formatIDR(stats.remaining)}
                    </p>
                  </div>
                </div>

                <div className="px-[calc(6*var(--u))] flex items-center gap-[calc(7*var(--u))] min-w-0">
                  <CalendarDays
                    className="w-[calc(18*var(--u))] h-[calc(18*var(--u))] text-[#730217] shrink-0"
                    strokeWidth={1.9}
                  />
                  <div className="min-w-0">
                    <p className="text-[calc(9.5*var(--u))] font-medium text-[#64748B] truncate leading-tight">
                      {language === 'id' ? 'Total Pos' : 'Total Items'}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] font-bold text-[#0F172A] tabular-nums truncate mt-[calc(2*var(--u))] leading-tight">
                      {stats.totalCount}{' '}
                      {language === 'id' ? 'Pos' : stats.totalCount === 1 ? 'Item' : 'Items'}
                    </p>
                  </div>
                </div>
              </section>

              {/* 3C. Daftar Pos */}
              <section>
                <div className="flex items-center justify-between gap-[calc(10*var(--u))] mb-[calc(10*var(--u))]">
                  <h2 className="text-[calc(15.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A]">
                    {language === 'id' ? 'Daftar Pos' : 'Item List'}
                  </h2>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setSortSheetOpen(true);
                    }}
                    className="inline-flex items-center gap-[calc(4*var(--u))] text-[calc(12*var(--u))] font-medium text-[#475569] active:opacity-65 transition-opacity"
                  >
                    <span>
                      {language === 'id' ? 'Urutkan:' : 'Sort:'}{' '}
                      <strong className="font-semibold text-[#0F172A]">
                        {activeSortLabel}
                      </strong>
                    </span>
                    <ChevronDown
                      className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] text-[#64748B]"
                      strokeWidth={2.2}
                    />
                  </button>
                </div>

                {displayedItems.length === 0 ? (
                  <div className="bg-white rounded-[calc(10*var(--u))] p-[calc(22*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-center space-y-[calc(8*var(--u))]">
                    <Repeat
                      className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] text-[#94A3B8] mx-auto"
                      strokeWidth={1.8}
                    />
                    <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                      {searchQuery
                        ? language === 'id'
                          ? 'Pos rutin tidak ditemukan'
                          : 'No routine items found'
                        : language === 'id'
                          ? 'Belum Ada Pos Rutin'
                          : 'No Routine Items Yet'}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] text-[#64748B]">
                      {searchQuery
                        ? searchQuery
                        : language === 'id'
                          ? 'Tambahkan kebutuhan rutinmu untuk memantau estimasi bulanan.'
                          : 'Add your recurring expenses to track monthly estimates.'}
                    </p>
                    {!searchQuery && (
                      <button
                        type="button"
                        onClick={() => openAddForm()}
                        className="mt-[calc(4*var(--u))] h-[calc(38*var(--u))] px-[calc(16*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold transition-transform duration-200 active:scale-95"
                      >
                        {language === 'id' ? '+ Tambah Pos Rutin' : '+ Add Routine Item'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-[calc(7*var(--u))]">
                    {displayedItems.map((item) => renderRoutineCard(item, false))}
                  </div>
                )}
              </section>

              {/* 3D. Dua Kartu Pengingat (Belum Tercatat & Saran dari Riwayat) */}
              <section className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setUnrecordedSheetOpen(true);
                  }}
                  className="bg-[#FDF2F5] rounded-[calc(10*var(--u))] px-[calc(12*var(--u))] py-[calc(12*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center justify-between gap-[calc(8*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
                >
                  <div className="flex items-center gap-[calc(9*var(--u))] min-w-0">
                    <Bell
                      className="w-[calc(21*var(--u))] h-[calc(21*var(--u))] text-[#730217] shrink-0"
                      strokeWidth={2}
                    />
                    <div className="min-w-0">
                      <p className="text-[calc(10.5*var(--u))] font-medium text-[#475569] truncate leading-tight">
                        {language === 'id' ? 'Belum Tercatat' : 'Unrecorded'}
                      </p>
                      <p className="text-[calc(14.5*var(--u))] font-bold text-[#0F172A] tabular-nums mt-[calc(2*var(--u))] leading-tight">
                        {unrecordedItems.length}{' '}
                        {language === 'id'
                          ? 'Pos'
                          : unrecordedItems.length === 1
                            ? 'Item'
                            : 'Items'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight
                    className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#730217] shrink-0"
                    strokeWidth={2.2}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setSuggestionsSheetOpen(true);
                  }}
                  className="bg-[#FDF2F5] rounded-[calc(10*var(--u))] px-[calc(12*var(--u))] py-[calc(12*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center justify-between gap-[calc(8*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
                >
                  <div className="flex items-center gap-[calc(9*var(--u))] min-w-0">
                    <Sparkles
                      className="w-[calc(21*var(--u))] h-[calc(21*var(--u))] text-[#F28C0F] shrink-0"
                      strokeWidth={2}
                    />
                    <div className="min-w-0">
                      <p className="text-[calc(10.5*var(--u))] font-medium text-[#475569] truncate leading-tight">
                        {language === 'id' ? 'Saran dari Riwayat' : 'From History'}
                      </p>
                      <p className="text-[calc(14.5*var(--u))] font-bold text-[#0F172A] tabular-nums mt-[calc(2*var(--u))] leading-tight">
                        {suggestions.length}{' '}
                        {language === 'id'
                          ? 'Saran'
                          : suggestions.length === 1
                            ? 'Idea'
                            : 'Ideas'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight
                    className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#730217] shrink-0"
                    strokeWidth={2.2}
                  />
                </button>
              </section>

              {/* 3E. Kartu Kelola Pos Rutin */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setActiveTab('items');
                }}
                className="w-full bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(14*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
              >
                <div className="relative w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(10*var(--u))] bg-[#FCECEF] text-[#730217] flex items-center justify-center shrink-0">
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
                  className="w-px h-[calc(38*var(--u))] bg-[#E2E8F0] shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <p className="text-[calc(14.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] leading-snug">
                    {language === 'id' ? 'Kelola Pos Rutin' : 'Manage Routine Items'}
                  </p>
                  <p className="text-[calc(11.5*var(--u))] text-[#64748B] leading-[1.4] mt-[calc(2*var(--u))]">
                    {language === 'id'
                      ? 'Atur kebutuhan rutin, catat lebih mudah, dan pantau estimasi bulanan.'
                      : 'Organize routine needs, record faster, and track monthly estimates.'}
                  </p>
                </div>

                <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-[#730217] text-white flex items-center justify-center shrink-0">
                  <ArrowRight
                    className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                    strokeWidth={2.2}
                  />
                </span>
              </button>
            </>
          )}

          {activeTab === 'items' && (
            <>
              {/* Filter Frekuensi */}
              <div className="flex items-center gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar pb-[calc(2*var(--u))]">
                {(
                  [
                    { key: 'all', label: language === 'id' ? 'Semua' : 'All' },
                    { key: 'daily', label: FREQUENCY_META.daily.label[language] },
                    { key: 'weekly', label: FREQUENCY_META.weekly.label[language] },
                    {
                      key: 'biweekly',
                      label: FREQUENCY_META.biweekly.label[language]
                    },
                    { key: 'monthly', label: FREQUENCY_META.monthly.label[language] }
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
                          ? 'bg-[#730217] text-white'
                          : 'bg-white text-[#475569] shadow-[0_1px_4px_rgba(15,23,42,0.03)]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
                <p className="text-[calc(12*var(--u))] font-medium text-[#64748B] tabular-nums">
                  {language === 'id'
                    ? `${displayedItems.length} pos ditampilkan`
                    : `${displayedItems.length} items shown`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setSortSheetOpen(true);
                  }}
                  className="inline-flex items-center gap-[calc(4*var(--u))] text-[calc(12*var(--u))] font-semibold text-[#730217]"
                >
                  <span>{activeSortLabel}</span>
                  <ChevronDown className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
                </button>
              </div>

              {displayedItems.length === 0 ? (
                <div className="bg-white rounded-[calc(10*var(--u))] p-[calc(24*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-center space-y-[calc(8*var(--u))]">
                  <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                    {language === 'id'
                      ? 'Belum ada pos di filter ini'
                      : 'No routine items in this filter'}
                  </p>
                  <button
                    type="button"
                    onClick={() => openAddForm()}
                    className="h-[calc(38*var(--u))] px-[calc(16*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold transition-transform duration-200 active:scale-95"
                  >
                    {language === 'id' ? '+ Tambah Pos Rutin' : '+ Add Routine Item'}
                  </button>
                </div>
              ) : (
                <div className="space-y-[calc(8*var(--u))]">
                  {displayedItems.map((item) => renderRoutineCard(item, true))}
                </div>
              )}

              <button
                type="button"
                onClick={() => openAddForm()}
                className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-[transform,background-color] duration-200 active:scale-[0.98]"
              >
                <Plus className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]" strokeWidth={2.3} />
                <span>
                  {language === 'id' ? 'Tambah Pos Rutin' : 'Add Routine Item'}
                </span>
              </button>
            </>
          )}

          {activeTab === 'history' && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-[calc(14.5*var(--u))] font-bold text-[#0F172A]">
                  {language === 'id'
                    ? 'Riwayat Pencatatan Rutin'
                    : 'Routine Recording History'}
                </h2>
                <span className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] tabular-nums">
                  {filteredHistory.length}{' '}
                  {language === 'id' ? 'catatan' : 'records'}
                </span>
              </div>

              {filteredHistory.length === 0 ? (
                <div className="py-[calc(32*var(--u))] px-[calc(16*var(--u))] text-center space-y-[calc(6*var(--u))]">
                  <Clock
                    className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] text-[#94A3B8] mx-auto"
                    strokeWidth={1.8}
                  />
                  <p className="text-[calc(13.5*var(--u))] font-semibold text-[#64748B]">
                    {language === 'id'
                      ? 'Belum Ada Riwayat Pos Rutin'
                      : 'No Routine History Yet'}
                  </p>
                  <p className="text-[calc(11.5*var(--u))] text-[#94A3B8]">
                    {language === 'id'
                      ? 'Transaksi yang dicatat dari Pos Rutin akan muncul di sini.'
                      : 'Transactions recorded from Routine Items will appear here.'}
                  </p>
                </div>
              ) : (
                <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] px-[calc(14*var(--u))] py-[calc(4*var(--u))] divide-y divide-[#F1F5F9]">
                  {filteredHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]"
                    >
                      <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                        {renderCategoryIcon(
                          entry.categoryKey,
                          'w-[calc(42*var(--u))] h-[calc(42*var(--u))]'
                        )}
                        <div className="min-w-0">
                          <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] truncate">
                            {entry.routineName}
                          </p>
                          <p className="text-[calc(11*var(--u))] text-[#64748B] truncate mt-[calc(2*var(--u))]">
                            {formatDisplayDate(entry.dateISO, language)} •{' '}
                            {entry.walletName}
                          </p>
                        </div>
                      </div>
                      <p className="text-[calc(13.5*var(--u))] font-bold text-[#BF0B2C] tabular-nums shrink-0">
                        -{formatIDR(entry.amount)}
                      </p>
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
        title={language === 'id' ? 'Urutkan Daftar Pos' : 'Sort Routine Items'}
      >
        <div className="pb-[calc(4*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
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
                  className={`w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:opacity-80 ${
                    selected ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                  }`}
                >
                  <span
                    className={`text-[calc(13.5*var(--u))] ${
                      selected
                        ? 'font-semibold text-[#730217]'
                        : 'font-medium text-[#0F172A]'
                    }`}
                  >
                    {opt.label[language]}
                  </span>
                  {selected && (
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
      </BottomSheet>

      {/* BottomSheet Info Estimasi Bulanan */}
      <BottomSheet
        open={infoSheetOpen}
        onClose={() => setInfoSheetOpen(false)}
        title={language === 'id' ? 'Tentang Estimasi Bulanan' : 'About Monthly Estimate'}
      >
        <div className="space-y-[calc(12*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] p-[calc(14*var(--u))] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))] text-[#475569] leading-[1.5]">
            <p className="font-semibold text-[#0F172A]">
              {language === 'id'
                ? 'Cara perhitungan estimasi bulanan Pos Rutin:'
                : 'How Routine Items monthly estimates are calculated:'}
            </p>
            <ul className="pl-[calc(16*var(--u))] list-disc space-y-[calc(4*var(--u))]">
              <li>
                <strong className="text-[#0F172A]">
                  {FREQUENCY_META.daily.label[language]}:
                </strong>{' '}
                {language === 'id'
                  ? 'Nominal per hari × 30 hari'
                  : 'Daily amount × 30 days'}
              </li>
              <li>
                <strong className="text-[#0F172A]">
                  {FREQUENCY_META.weekly.label[language]}:
                </strong>{' '}
                {language === 'id'
                  ? 'Nominal per minggu × 4 minggu'
                  : 'Weekly amount × 4 weeks'}
              </li>
              <li>
                <strong className="text-[#0F172A]">
                  {FREQUENCY_META.biweekly.label[language]}:
                </strong>{' '}
                {language === 'id'
                  ? 'Nominal per 2 minggu × 2 kali'
                  : 'Biweekly amount × 2 cycles'}
              </li>
              <li>
                <strong className="text-[#0F172A]">
                  {FREQUENCY_META.monthly.label[language]}:
                </strong>{' '}
                {language === 'id'
                  ? 'Nominal penuh per bulan'
                  : 'Full monthly amount'}
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setInfoSheetOpen(false);
            }}
            className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-200 active:scale-[0.98]"
          >
            {language === 'id' ? 'Mengerti' : 'Got It'}
          </button>
        </div>
      </BottomSheet>

      {/* BottomSheet Belum Tercatat */}
      <BottomSheet
        open={unrecordedSheetOpen}
        onClose={() => setUnrecordedSheetOpen(false)}
        title={language === 'id' ? 'Pos Belum Tercatat' : 'Unrecorded Items'}
      >
        <div className="max-h-[58dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]">
          {unrecordedItems.length === 0 ? (
            <div className="py-[calc(24*var(--u))] text-center space-y-[calc(6*var(--u))]">
              <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                {language === 'id'
                  ? 'Semua pos rutin sudah tercatat!'
                  : 'All routine items have been recorded!'}
              </p>
              <p className="text-[calc(12*var(--u))] text-[#64748B]">
                {language === 'id'
                  ? 'Tidak ada pos yang terlewat pada periode ini.'
                  : 'No missed items for this period.'}
              </p>
            </div>
          ) : (
            <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
              {unrecordedItems.map((item) => (
                <div
                  key={item.id}
                  className="px-[calc(12*var(--u))] py-[calc(10.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]"
                >
                  <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                    {renderCategoryIcon(
                      item.categoryKey,
                      'w-[calc(40*var(--u))] h-[calc(40*var(--u))]',
                      'bg-white'
                    )}
                    <div className="min-w-0">
                      <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] truncate">
                        {item.name}
                      </p>
                      <p className="text-[calc(11.5*var(--u))] text-[#64748B] tabular-nums">
                        {formatIDR(item.amountPerCycle)} •{' '}
                        {FREQUENCY_META[item.frequency].label[language]}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      void handleQuickRecord(item);
                      setUnrecordedSheetOpen(false);
                    }}
                    className="h-[calc(32*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(11.5*var(--u))] font-semibold shrink-0 transition-transform duration-200 active:scale-95"
                  >
                    {language === 'id' ? 'Catat' : 'Record'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* BottomSheet Saran dari Riwayat */}
      <BottomSheet
        open={suggestionsSheetOpen}
        onClose={() => setSuggestionsSheetOpen(false)}
        title={language === 'id' ? 'Saran dari Riwayat' : 'Suggestions from History'}
      >
        <div className="max-h-[58dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]">
          {suggestions.length === 0 ? (
            <div className="py-[calc(24*var(--u))] text-center space-y-[calc(6*var(--u))]">
              <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                {language === 'id'
                  ? 'Belum ada saran baru'
                  : 'No new suggestions'}
              </p>
              <p className="text-[calc(12*var(--u))] text-[#64748B]">
                {language === 'id'
                  ? 'Pola transaksi berulang dari riwayatmu akan muncul di sini.'
                  : 'Recurring patterns from your transaction history will appear here.'}
              </p>
            </div>
          ) : (
            <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
              {suggestions.map((sug) => (
                <div
                  key={sug.id}
                  className="px-[calc(12*var(--u))] py-[calc(10.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]"
                >
                  <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                    {renderCategoryIcon(
                      sug.categoryKey,
                      'w-[calc(40*var(--u))] h-[calc(40*var(--u))]',
                      'bg-white'
                    )}
                    <div className="min-w-0">
                      <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] truncate">
                        {sug.name}
                      </p>
                      <p className="text-[calc(11.5*var(--u))] text-[#64748B] tabular-nums">
                        {formatIDR(sug.amountPerCycle)} •{' '}
                        {FREQUENCY_META[sug.frequency].label[language]}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleAdoptSuggestion(sug)}
                    className="h-[calc(32*var(--u))] px-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(11.5*var(--u))] font-semibold shrink-0 transition-transform duration-200 active:scale-95"
                  >
                    {language === 'id' ? '+ Tambah' : '+ Add'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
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
            ? language === 'id'
              ? 'Konfirmasi'
              : 'Confirmation'
            : activeDetailItem?.name || ''
        }
      >
        {activeDetailItem && (
          deleteConfirmInDetail ? (
            <div className="space-y-[calc(14*var(--u))] pt-[calc(4*var(--u))]">
              <div className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] p-[calc(14*var(--u))] space-y-[calc(4*var(--u))]">
                <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A]">
                  {language === 'id'
                    ? `Hapus pos "${activeDetailItem.name}"?`
                    : `Delete item "${activeDetailItem.name}"?`}
                </p>
                <p className="text-[calc(12*var(--u))] text-[#64748B] leading-relaxed">
                  {language === 'id'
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
                  className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] text-[calc(13.5*var(--u))] font-semibold active:scale-[0.98] transition-transform"
                >
                  {language === 'id' ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmDelete(activeDetailItem.id)}
                  className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold active:scale-[0.98] transition-transform"
                >
                  {language === 'id' ? 'Hapus' : 'Delete'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-[calc(14*var(--u))]">
              {/* Ringkasan Pos */}
              <div className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] p-[calc(13*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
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
                      {FREQUENCY_META[activeDetailItem.frequency].label[language]}
                    </span>
                    <p className="text-[calc(12*var(--u))] text-[#64748B] mt-[calc(4*var(--u))] tabular-nums">
                      {formatIDR(activeDetailItem.amountPerCycle)}{' '}
                      {FREQUENCY_META[activeDetailItem.frequency].cycleUnit[language]}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[calc(10.5*var(--u))] text-[#64748B]">
                    {language === 'id' ? 'Estimasi / Bulan' : 'Est. / Month'}
                  </p>
                  <p className="text-[calc(15*var(--u))] font-bold text-[#730217] tabular-nums">
                    {formatIDR(getMonthlyEstimate(activeDetailItem))}
                  </p>
                </div>
              </div>

              {/* Input Nominal Catat Cepat */}
              <div className="space-y-[calc(6*var(--u))]">
                <label
                  htmlFor="mk-rutin-quick-amount"
                  className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]"
                >
                  {language === 'id'
                    ? 'Nominal Transaksi Sekarang'
                    : 'Transaction Amount Now'}
                </label>
                <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-[#E2E8F0] focus-within:border-[#730217] focus-within:bg-white transition-colors">
                  <span className="text-[calc(14*var(--u))] font-bold text-[#730217] shrink-0">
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
                    className="w-full bg-transparent text-[calc(15*var(--u))] font-bold text-[#0F172A] tabular-nums outline-none focus:outline-none select-text"
                  />
                </div>
              </div>

              {sortedWallets.length > 0 && (
                <div className="space-y-[calc(6*var(--u))]">
                  <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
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
                              ? 'bg-[#730217] text-white'
                              : 'bg-[#FAFAFA] text-[#475569]'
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
                disabled={quickRecordAmount <= 0}
                onClick={() =>
                  void handleQuickRecord(
                    activeDetailItem,
                    quickRecordAmount,
                    quickRecordWalletId
                  )
                }
                className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold disabled:opacity-45 transition-[transform,background-color] duration-200 active:scale-[0.98]"
              >
                {language === 'id' ? 'Catat Transaksi Sekarang' : 'Record Transaction Now'}
              </button>

              <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                <button
                  type="button"
                  onClick={() => openEditForm(activeDetailItem)}
                  className="h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] active:scale-[0.97] transition-transform"
                >
                  <Pencil className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
                  <span>{language === 'id' ? 'Ubah Pos' : 'Edit Item'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setDeleteConfirmInDetail(true);
                  }}
                  className="h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FDF2F5] text-[#BF0B2C] active:bg-[#FCECEF] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] active:scale-[0.97] transition-transform"
                >
                  <Trash2 className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
                  <span>{language === 'id' ? 'Hapus Pos' : 'Delete'}</span>
                </button>
              </div>
            </div>
          )
        )}
      </BottomSheet>

      {/* BottomSheet Tambah / Ubah Pos Rutin */}
      <BottomSheet
        open={formSheetOpen}
        onClose={() => setFormSheetOpen(false)}
        title={
          editingItemId
            ? language === 'id'
              ? 'Ubah Pos Rutin'
              : 'Edit Routine Item'
            : language === 'id'
              ? 'Tambah Pos Rutin'
              : 'Add Routine Item'
        }
      >
        <form
          onSubmit={(e) => void handleSubmitForm(e)}
          className="space-y-[calc(13*var(--u))] max-h-[68dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]"
        >
          {/* Nama Pos */}
          <div className="space-y-[calc(6*var(--u))]">
            <label
              htmlFor="mk-rutin-name"
              className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]"
            >
              {language === 'id' ? 'Nama Pos Rutin' : 'Routine Item Name'}
            </label>
            <div className="flex items-center px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-[#E2E8F0] focus-within:border-[#730217] focus-within:bg-white transition-colors">
              <input
                id="mk-rutin-name"
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder={
                  language === 'id'
                    ? 'Contoh: Makan, Bensin, Token Listrik'
                    : 'e.g. Meals, Fuel, Electricity'
                }
                className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
              />
            </div>
          </div>

          {/* Frekuensi */}
          <div className="space-y-[calc(6*var(--u))]">
            <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              {language === 'id' ? 'Frekuensi' : 'Frequency'}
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
                          ? 'bg-[#730217] text-white'
                          : 'bg-[#FAFAFA] text-[#475569]'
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
                className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]"
              >
                {language === 'id' ? 'Nominal' : 'Amount'}{' '}
                ({FREQUENCY_META[formFrequency].cycleUnit[language]})
              </label>
              {formEstimatedMonthly > 0 && (
                <span className="text-[calc(11*var(--u))] font-semibold text-[#730217] tabular-nums">
                  ≈ {formatIDR(formEstimatedMonthly)}/
                  {language === 'id' ? 'bln' : 'mo'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-[#E2E8F0] focus-within:border-[#730217] focus-within:bg-white transition-colors">
              <span className="text-[calc(14*var(--u))] font-bold text-[#730217] shrink-0">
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
                className="w-full bg-transparent text-[calc(15*var(--u))] font-bold text-[#0F172A] tabular-nums outline-none focus:outline-none select-text"
              />
            </div>
          </div>

          {/* Pilih Kategori (Ikon PNG Resmi) */}
          <div className="space-y-[calc(6*var(--u))]">
            <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              {language === 'id' ? 'Kategori' : 'Category'}
            </p>
            <div className="grid grid-cols-4 gap-[calc(6*var(--u))]">
              {ROUTINE_CATEGORY_OPTIONS.map((cat) => {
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
                        ? 'bg-[#FCECEF] ring-1 ring-[#730217]'
                        : 'bg-[#FAFAFA]'
                    }`}
                  >
                    {renderCategoryIcon(
                      cat.key,
                      'w-[calc(34*var(--u))] h-[calc(34*var(--u))]',
                      'bg-white'
                    )}
                    <span
                      className={`text-[calc(10*var(--u))] font-semibold leading-tight text-center line-clamp-1 ${
                        selected ? 'text-[#730217]' : 'text-[#475569]'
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
              }}
              className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] text-[calc(13.5*var(--u))] font-semibold active:scale-[0.98] transition-transform"
            >
              {language === 'id' ? 'Batal' : 'Cancel'}
            </button>

            <button
              type="submit"
              disabled={!formName.trim() || formAmount <= 0}
              className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold disabled:bg-[#CBD5E1] disabled:cursor-not-allowed active:scale-[0.98] transition-transform"
            >
              {language === 'id' ? 'Simpan Pos' : 'Save Item'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};

export default PosRutinPage;
