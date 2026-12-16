import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  Car,
  Check,
  Coffee,
  CreditCard,
  Dumbbell,
  EyeOff,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Info,
  Lock,
  MoreHorizontal,
  Music,
  PawPrint,
  Pencil,
  Plane,
  Plus,
  Receipt,
  Search,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Utensils,
  Wallet,
  Wrench,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useBackAction } from '../../lib/back';
import {
  readContextPreference,
  triggerHaptic,
  writeContextPreference
} from '../../lib/context';
import {
  MYKAS_TRANSACTION_CATEGORY_ASSETS,
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { AppLanguage, useAppLanguage } from '../../lib/language';

export type ManagedCategoryKind = 'expense' | 'income';
export type CategoryVisibilityFilter = 'all' | 'active' | 'hidden';

export type CustomCategoryIconKey =
  | 'tag'
  | 'coffee'
  | 'car'
  | 'dumbbell'
  | 'gamepad'
  | 'music'
  | 'paw'
  | 'wrench'
  | 'shield'
  | 'wallet'
  | 'briefcase'
  | 'gift'
  | 'heart'
  | 'home'
  | 'sparkles'
  | 'shopping_bag';

export type CustomCategoryColorKey =
  | 'maroon'
  | 'crimson'
  | 'amber'
  | 'emerald'
  | 'sky'
  | 'violet'
  | 'slate';

export interface CustomCategoryItem {
  id: string;
  key: string;
  type: ManagedCategoryKind;
  name: string;
  iconKey: CustomCategoryIconKey;
  colorKey: CustomCategoryColorKey;
  createdAt: number;
  updatedAt: number;
}

export interface SystemCategoryDefinition {
  key: string;
  type: ManagedCategoryKind;
  label: Record<AppLanguage, string>;
  imageSrc: string;
  iconBg: string;
  iconText: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export interface KelolaKategoriPageProps {
  customCategories?: CustomCategoryItem[];
  hiddenCategoryKeys?: string[];
  onBack?: () => void;
  onToggleHiddenKey?: (categoryKey: string, nextHidden: boolean) => Promise<void> | void;
  onSaveCustomCategory?: (
    category: CustomCategoryItem,
    isNew: boolean
  ) => Promise<void> | void;
  onDeleteCustomCategory?: (categoryId: string) => Promise<void> | void;
}

const CUSTOM_CATEGORIES_PREF_KEY = 'mykas_custom_categories_v1';
const HIDDEN_CATEGORIES_PREF_KEY = 'mykas_hidden_category_keys_v1';

const SYSTEM_CATEGORIES_LIST: ReadonlyArray<SystemCategoryDefinition> = [
  // 12 Kategori Pengeluaran Bawaan
  {
    key: 'food_drink',
    type: 'expense',
    label: { id: 'Konsumsi', en: 'Food' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-konsumsi.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: Utensils
  },
  {
    key: 'household',
    type: 'expense',
    label: { id: 'Rumah Tangga', en: 'Household' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-rumah-tangga.png',
    iconBg: 'bg-[#0284C7]/10',
    iconText: 'text-[#0284C7]',
    Icon: ShoppingCart
  },
  {
    key: 'shopping',
    type: 'expense',
    label: { id: 'Belanja', en: 'Shopping' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-belanja.png',
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: ShoppingBag
  },
  {
    key: 'transport',
    type: 'expense',
    label: { id: 'Transportasi', en: 'Transport' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-transportasi.png',
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Fuel
  },
  {
    key: 'bills',
    type: 'expense',
    label: { id: 'Tagihan', en: 'Bills' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-tagihan.png',
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: Receipt
  },
  {
    key: 'housing',
    type: 'expense',
    label: { id: 'Hunian', en: 'Housing' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-hunian.png',
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Home
  },
  {
    key: 'health',
    type: 'expense',
    label: { id: 'Kesehatan', en: 'Healthcare' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-kesehatan.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: HeartPulse
  },
  {
    key: 'entertainment',
    type: 'expense',
    label: { id: 'Hiburan', en: 'Entertainment' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-hiburan.png',
    iconBg: 'bg-[#9333EA]/10',
    iconText: 'text-[#9333EA]',
    Icon: Film
  },
  {
    key: 'travel',
    type: 'expense',
    label: { id: 'Travel', en: 'Travel' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-travel.png',
    iconBg: 'bg-[#0284C7]/10',
    iconText: 'text-[#0284C7]',
    Icon: Plane
  },
  {
    key: 'education',
    type: 'expense',
    label: { id: 'Pendidikan', en: 'Education' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-pendidikan.png',
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: GraduationCap
  },
  {
    key: 'social',
    type: 'expense',
    label: { id: 'Sosial', en: 'Social' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-sosial.png',
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: Heart
  },
  {
    key: 'other_expense',
    type: 'expense',
    label: { id: 'Lainnya', en: 'Others' },
    imageSrc: '/images/mykas/transaksi/pengeluaran-lainnya.png',
    iconBg: 'bg-[#64748B]/10',
    iconText: 'text-[#64748B]',
    Icon: MoreHorizontal
  },

  // 6 Kategori Pemasukan Bawaan
  {
    key: 'salary',
    type: 'income',
    label: { id: 'Gaji', en: 'Salary' },
    imageSrc: '/images/mykas/transaksi/pemasukan-gaji.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: CreditCard
  },
  {
    key: 'bonus',
    type: 'income',
    label: { id: 'Bonus', en: 'Bonus' },
    imageSrc: '/images/mykas/transaksi/pemasukan-bonus.png',
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: Sparkles
  },
  {
    key: 'business',
    type: 'income',
    label: { id: 'Usaha', en: 'Business' },
    imageSrc: '/images/mykas/transaksi/pemasukan-usaha.png',
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Briefcase
  },
  {
    key: 'investment_return',
    type: 'income',
    label: { id: 'Investasi', en: 'Investment' },
    imageSrc: '/images/mykas/transaksi/pemasukan-investasi.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: TrendingUp
  },
  {
    key: 'gift',
    type: 'income',
    label: { id: 'Hadiah', en: 'Gift' },
    imageSrc: '/images/mykas/transaksi/pemasukan-hadiah.png',
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: Gift
  },
  {
    key: 'other_income',
    type: 'income',
    label: { id: 'Lainnya', en: 'Others' },
    imageSrc: '/images/mykas/transaksi/pemasukan-lainnya.png',
    iconBg: 'bg-[#64748B]/10',
    iconText: 'text-[#64748B]',
    Icon: MoreHorizontal
  }
] as const;

const CUSTOM_ICON_OPTIONS: ReadonlyArray<{
  key: CustomCategoryIconKey;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { key: 'tag', Icon: Tag },
  { key: 'coffee', Icon: Coffee },
  { key: 'car', Icon: Car },
  { key: 'dumbbell', Icon: Dumbbell },
  { key: 'gamepad', Icon: Gamepad2 },
  { key: 'music', Icon: Music },
  { key: 'paw', Icon: PawPrint },
  { key: 'wrench', Icon: Wrench },
  { key: 'shield', Icon: Shield },
  { key: 'wallet', Icon: Wallet },
  { key: 'briefcase', Icon: Briefcase },
  { key: 'gift', Icon: Gift },
  { key: 'heart', Icon: Heart },
  { key: 'home', Icon: Home },
  { key: 'sparkles', Icon: Sparkles },
  { key: 'shopping_bag', Icon: ShoppingBag }
];

const CUSTOM_COLOR_OPTIONS: ReadonlyArray<{
  key: CustomCategoryColorKey;
  swatchHex: string;
  bgClass: string;
  textClass: string;
}> = [
  {
    key: 'maroon',
    swatchHex: '#730217',
    bgClass: 'bg-[#730217]/[0.10]',
    textClass: 'text-[#730217]'
  },
  {
    key: 'crimson',
    swatchHex: '#BF0B2C',
    bgClass: 'bg-[#BF0B2C]/[0.10]',
    textClass: 'text-[#BF0B2C]'
  },
  {
    key: 'amber',
    swatchHex: '#F28C0F',
    bgClass: 'bg-[#F28C0F]/[0.15]',
    textClass: 'text-[#B45309]'
  },
  {
    key: 'emerald',
    swatchHex: '#059669',
    bgClass: 'bg-[#059669]/[0.11]',
    textClass: 'text-[#059669]'
  },
  {
    key: 'sky',
    swatchHex: '#0284C7',
    bgClass: 'bg-[#0284C7]/[0.11]',
    textClass: 'text-[#0284C7]'
  },
  {
    key: 'violet',
    swatchHex: '#7C3AED',
    bgClass: 'bg-[#7C3AED]/[0.11]',
    textClass: 'text-[#7C3AED]'
  },
  {
    key: 'slate',
    swatchHex: '#475569',
    bgClass: 'bg-[#64748B]/[0.12]',
    textClass: 'text-[#475569]'
  }
];

function getCustomIconComponent(key: CustomCategoryIconKey) {
  return (
    CUSTOM_ICON_OPTIONS.find((item) => item.key === key)?.Icon || Tag
  );
}

function getCustomColorMeta(key: CustomCategoryColorKey) {
  return (
    CUSTOM_COLOR_OPTIONS.find((item) => item.key === key) ||
    CUSTOM_COLOR_OPTIONS[0]
  );
}

export const KelolaKategoriPage: React.FC<KelolaKategoriPageProps> = ({
  customCategories: controlledCustom,
  hiddenCategoryKeys: controlledHiddenKeys,
  onBack,
  onToggleHiddenKey,
  onSaveCustomCategory,
  onDeleteCustomCategory
}) => {
  const { language } = useAppLanguage();

  // State lokal fallback agar halaman langsung interaktif sebelum disambung ke App.tsx
  const [localCustomCategories, setLocalCustomCategories] = useState<
    CustomCategoryItem[]
  >(() =>
    readContextPreference<CustomCategoryItem[]>(CUSTOM_CATEGORIES_PREF_KEY, [])
  );
  const [localHiddenKeys, setLocalHiddenKeys] = useState<string[]>(() =>
    readContextPreference<string[]>(HIDDEN_CATEGORIES_PREF_KEY, [])
  );

  const activeCustomCategories = controlledCustom ?? localCustomCategories;
  const activeHiddenKeys = controlledHiddenKeys ?? localHiddenKeys;
  const hiddenSet = useMemo(() => new Set(activeHiddenKeys), [activeHiddenKeys]);

  const [activeKind, setActiveKind] = useState<ManagedCategoryKind>('expense');
  const [visibilityFilter, setVisibilityFilter] =
    useState<CategoryVisibilityFilter>('all');

  // Pencarian header collapsible
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Toast pesan ringan (mis. saat mencoba menyembunyikan kategori aktif terakhir)
  const [noticeText, setNoticeText] = useState('');
  const noticeTimerRef = useRef<number | null>(null);

  // Form Bottom Sheet Tambah / Ubah Kategori Kustom
  const [formSheetOpen, setFormSheetOpen] = useState(false);
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [formType, setFormType] = useState<ManagedCategoryKind>('expense');
  const [formName, setFormName] = useState('');
  const [formIconKey, setFormIconKey] = useState<CustomCategoryIconKey>('tag');
  const [formColorKey, setFormColorKey] =
    useState<CustomCategoryColorKey>('maroon');
  const [deleteConfirmStep, setDeleteConfirmStep] = useState(false);

  // Info Sheet aturan kategori bawaan
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);

  // Asset pre-decode states
  const [brokenSystemImages, setBrokenSystemImages] = useState<
    Record<string, boolean>
  >({});
  const [, setAssetTick] = useState(0);

  // Sinkronisasi warna status bar Maroon solid (#730217)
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

  // Pre-decode seluruh 18 aset kategori transaksi PNG
  useEffect(() => {
    let active = true;
    MYKAS_TRANSACTION_CATEGORY_ASSETS.forEach((src) => {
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

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showNotice = useCallback((message: string) => {
    setNoticeText(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNoticeText('');
      noticeTimerRef.current = null;
    }, 2600);
  }, []);

  const closeSearch = useCallback(() => {
    triggerHaptic(8);
    searchInputRef.current?.blur();
    setSearchQuery('');
    setSearchOpen(false);
  }, []);

  const isAnySheetOpen = formSheetOpen || infoSheetOpen;

  // Global Back Handler Prioritas 1 bertingkat (LIFO)
  useBackAction(searchOpen && !isAnySheetOpen, closeSearch);
  useBackAction(formSheetOpen && deleteConfirmStep, () => {
    triggerHaptic(8);
    setDeleteConfirmStep(false);
  });

  // Kategori per jenis aktif
  const systemCategoriesOfKind = useMemo(
    () => SYSTEM_CATEGORIES_LIST.filter((c) => c.type === activeKind),
    [activeKind]
  );

  const customCategoriesOfKind = useMemo(
    () =>
      activeCustomCategories
        .filter((c) => c.type === activeKind)
        .sort((a, b) => b.createdAt - a.createdAt),
    [activeCustomCategories, activeKind]
  );

  // Statistik per jenis aktif
  const kindStats = useMemo(() => {
    const allKeys = [
      ...systemCategoriesOfKind.map((c) => c.key),
      ...customCategoriesOfKind.map((c) => c.key)
    ];
    const hiddenCount = allKeys.filter((k) => hiddenSet.has(k)).length;
    const activeCount = allKeys.length - hiddenCount;
    return {
      totalCount: allKeys.length,
      activeCount,
      hiddenCount,
      customCount: customCategoriesOfKind.length
    };
  }, [customCategoriesOfKind, hiddenSet, systemCategoriesOfKind]);

  // Filter pencarian & status visibilitas
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCustomCategories = useMemo(() => {
    return customCategoriesOfKind.filter((item) => {
      const isHidden = hiddenSet.has(item.key);
      if (visibilityFilter === 'active' && isHidden) return false;
      if (visibilityFilter === 'hidden' && !isHidden) return false;
      if (!normalizedQuery) return true;
      return item.name.toLowerCase().includes(normalizedQuery);
    });
  }, [customCategoriesOfKind, hiddenSet, normalizedQuery, visibilityFilter]);

  const filteredSystemCategories = useMemo(() => {
    return systemCategoriesOfKind.filter((item) => {
      const isHidden = hiddenSet.has(item.key);
      if (visibilityFilter === 'active' && isHidden) return false;
      if (visibilityFilter === 'hidden' && !isHidden) return false;
      if (!normalizedQuery) return true;
      return (
        item.label.id.toLowerCase().includes(normalizedQuery) ||
        item.label.en.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [hiddenSet, normalizedQuery, systemCategoriesOfKind, visibilityFilter]);

  const handleToggleVisibility = async (
    categoryKey: string,
    kind: ManagedCategoryKind
  ) => {
    const currentlyHidden = hiddenSet.has(categoryKey);
    const nextHidden = !currentlyHidden;

    // Pastikan minimal 1 kategori tetap aktif pada jenis transaksi tersebut
    if (nextHidden) {
      const kindAllKeys = [
        ...SYSTEM_CATEGORIES_LIST.filter((c) => c.type === kind).map(
          (c) => c.key
        ),
        ...activeCustomCategories
          .filter((c) => c.type === kind)
          .map((c) => c.key)
      ];
      const remainingActive = kindAllKeys.filter(
        (k) => k !== categoryKey && !hiddenSet.has(k)
      ).length;

      if (remainingActive < 1) {
        triggerHaptic([24, 34, 24]);
        showNotice(
          language === 'id'
            ? 'Minimal 1 kategori harus tetap aktif.'
            : 'At least 1 category must remain active.'
        );
        return;
      }
    }

    triggerHaptic(10);

    if (!controlledHiddenKeys) {
      setLocalHiddenKeys((prev) => {
        const next = nextHidden
          ? Array.from(new Set([...prev, categoryKey]))
          : prev.filter((k) => k !== categoryKey);
        writeContextPreference(HIDDEN_CATEGORIES_PREF_KEY, next);
        return next;
      });
    }

    await Promise.resolve(onToggleHiddenKey?.(categoryKey, nextHidden));
  };

  const openCreateCustomSheet = useCallback(() => {
    triggerHaptic(10);
    setEditingCustomId(null);
    setDeleteConfirmStep(false);
    setFormType(activeKind);
    setFormName('');
    setFormIconKey('tag');
    setFormColorKey(activeKind === 'income' ? 'emerald' : 'maroon');
    setFormSheetOpen(true);
  }, [activeKind]);

  const openEditCustomSheet = useCallback((item: CustomCategoryItem) => {
    triggerHaptic(8);
    setEditingCustomId(item.id);
    setDeleteConfirmStep(false);
    setFormType(item.type);
    setFormName(item.name);
    setFormIconKey(item.iconKey);
    setFormColorKey(item.colorKey);
    setFormSheetOpen(true);
  }, []);

  // Validasi real-time nama kategori kustom (cegah kosong & duplikat)
  const formValidationError = useMemo(() => {
    const trimmed = formName.trim();
    if (!trimmed) return '';
    if (trimmed.length < 2) {
      return language === 'id'
        ? 'Nama kategori minimal 2 karakter.'
        : 'Category name must be at least 2 characters.';
    }
    const lower = trimmed.toLowerCase();

    const duplicateSystem = SYSTEM_CATEGORIES_LIST.some(
      (cat) =>
        cat.type === formType &&
        (cat.label.id.toLowerCase() === lower ||
          cat.label.en.toLowerCase() === lower)
    );
    if (duplicateSystem) {
      return language === 'id'
        ? 'Nama sudah digunakan oleh kategori bawaan.'
        : 'This name is already used by a default category.';
    }

    const duplicateCustom = activeCustomCategories.some(
      (cat) =>
        cat.type === formType &&
        cat.id !== editingCustomId &&
        cat.name.trim().toLowerCase() === lower
    );
    if (duplicateCustom) {
      return language === 'id'
        ? 'Kategori kustom dengan nama ini sudah ada.'
        : 'A custom category with this name already exists.';
    }

    return '';
  }, [activeCustomCategories, editingCustomId, formName, formType, language]);

  const canSaveCustom =
    formName.trim().length >= 2 && formValidationError === '';

  const handleSubmitCustomForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveCustom) {
      triggerHaptic([24, 34, 24]);
      return;
    }

    triggerHaptic([10, 24, 12]);
    const now = Date.now();
    const existing = activeCustomCategories.find(
      (c) => c.id === editingCustomId
    );
    const isNew = !existing;

    const payload: CustomCategoryItem = existing
      ? {
          ...existing,
          name: formName.trim(),
          type: formType,
          iconKey: formIconKey,
          colorKey: formColorKey,
          updatedAt: now
        }
      : {
          id: `custom-cat-${now}`,
          key: `custom_${now}`,
          type: formType,
          name: formName.trim(),
          iconKey: formIconKey,
          colorKey: formColorKey,
          createdAt: now,
          updatedAt: now
        };

    if (!controlledCustom) {
      setLocalCustomCategories((prev) => {
        const next = isNew
          ? [payload, ...prev]
          : prev.map((it) => (it.id === payload.id ? payload : it));
        writeContextPreference(CUSTOM_CATEGORIES_PREF_KEY, next);
        return next;
      });
    }

    await Promise.resolve(onSaveCustomCategory?.(payload, isNew));
    setActiveKind(formType);
    setFormSheetOpen(false);
  };

  const handleConfirmDeleteCustom = async () => {
    if (!editingCustomId) return;
    const target = activeCustomCategories.find((c) => c.id === editingCustomId);
    if (!target) return;

    // Pastikan jika kategori ini satu-satunya yang aktif, tidak boleh dihapus sebelum ada yang lain aktif
    const kindAllKeys = [
      ...SYSTEM_CATEGORIES_LIST.filter((c) => c.type === target.type).map(
        (c) => c.key
      ),
      ...activeCustomCategories
        .filter((c) => c.type === target.type)
        .map((c) => c.key)
    ];
    const remainingActive = kindAllKeys.filter(
      (k) => k !== target.key && !hiddenSet.has(k)
    ).length;

    if (remainingActive < 1) {
      triggerHaptic([24, 34, 24]);
      setDeleteConfirmStep(false);
      showNotice(
        language === 'id'
          ? 'Aktifkan kategori lain dulu sebelum menghapus.'
          : 'Enable another category first before deleting.'
      );
      return;
    }

    triggerHaptic([14, 28, 14]);

    if (!controlledCustom) {
      setLocalCustomCategories((prev) => {
        const next = prev.filter((it) => it.id !== target.id);
        writeContextPreference(CUSTOM_CATEGORIES_PREF_KEY, next);
        return next;
      });
    }

    if (!controlledHiddenKeys && hiddenSet.has(target.key)) {
      setLocalHiddenKeys((prev) => {
        const next = prev.filter((k) => k !== target.key);
        writeContextPreference(HIDDEN_CATEGORIES_PREF_KEY, next);
        return next;
      });
    }

    await Promise.resolve(onDeleteCustomCategory?.(target.id));
    setDeleteConfirmStep(false);
    setFormSheetOpen(false);
  };

  const renderSystemCategoryIcon = (cat: SystemCategoryDefinition) => {
    const showImg =
      !brokenSystemImages[cat.key] && isImagePredecoded(cat.imageSrc);
    const FallbackIcon = cat.Icon;

    if (showImg) {
      return (
        <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] p-0 flex items-center justify-center shrink-0 overflow-hidden">
          <img
            src={cat.imageSrc}
            alt={cat.label[language]}
            draggable={false}
            decoding="sync"
            onError={() =>
              setBrokenSystemImages((prev) => ({ ...prev, [cat.key]: true }))
            }
            className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
          />
        </span>
      );
    }

    return (
      <span
        className={`w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] ${cat.iconBg} ${cat.iconText} flex items-center justify-center shrink-0`}
      >
        <FallbackIcon
          className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
          strokeWidth={2}
        />
      </span>
    );
  };

  const renderToggleSwitch = (
    checked: boolean,
    label: string,
    onToggle: () => void
  ) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`relative w-[calc(42*var(--u))] h-[calc(24*var(--u))] rounded-full p-[calc(2.5*var(--u))] shrink-0 transition-colors duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        checked ? 'bg-[#730217]' : 'bg-[#CBD5E1]'
      }`}
    >
      <span
        style={{
          transform: checked
            ? 'translate3d(calc(18 * var(--u)), 0, 0)'
            : 'translate3d(0, 0, 0)'
        }}
        className="block w-[calc(19*var(--u))] h-[calc(19*var(--u))] rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.18)] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
      />
    </button>
  );

  const PreviewIconComp = getCustomIconComponent(formIconKey);
  const previewColorMeta = getCustomColorMeta(formColorKey);

  const hasNoSearchResults =
    normalizedQuery.length > 0 &&
    filteredCustomCategories.length === 0 &&
    filteredSystemCategories.length === 0;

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
              {language === 'id' ? 'Kelola Kategori' : 'Manage Categories'}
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
              aria-label={
                language === 'id' ? 'Cari Kategori' : 'Search Categories'
              }
              className="p-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] active:scale-90 active:opacity-75"
            >
              <Search
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                strokeWidth={2.1}
              />
            </button>

            <button
              type="button"
              onClick={openCreateCustomSheet}
              aria-label={
                language === 'id'
                  ? 'Tambah Kategori Kustom'
                  : 'Add Custom Category'
              }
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
                      ? 'Cari kategori pengeluaran atau pemasukan...'
                      : 'Search expense or income categories...'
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
                    aria-label={
                      language === 'id' ? 'Hapus pencarian' : 'Clear search'
                    }
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#64748B] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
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

        {/* 2. Segmented Tab Jenis Kategori (Pengeluaran / Pemasukan) */}
        <div className="bg-white px-[calc(16*var(--u))] py-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
            {(
              [
                {
                  key: 'expense',
                  label: language === 'id' ? 'Pengeluaran' : 'Expense',
                  Icon: ArrowUpRight,
                  activeClass: 'bg-[#730217] text-white'
                },
                {
                  key: 'income',
                  label: language === 'id' ? 'Pemasukan' : 'Income',
                  Icon: ArrowDownLeft,
                  activeClass: 'bg-[#730217] text-white'
                }
              ] as const
            ).map(({ key, label, Icon, activeClass }) => {
              const active = activeKind === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (activeKind === key) return;
                    triggerHaptic(8);
                    setActiveKind(key);
                    setVisibilityFilter('all');
                  }}
                  className={`h-[calc(36*var(--u))] px-[calc(10*var(--u))] rounded-full flex items-center justify-center gap-[calc(6*var(--u))] text-[calc(12.5*var(--u))] font-semibold transition-[transform,background-color,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
                    active
                      ? activeClass
                      : 'bg-[#FAFAFA] text-[#475569] active:bg-[#F1F5F9]'
                  }`}
                >
                  <Icon
                    className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] shrink-0"
                    strokeWidth={2.2}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Area Konten Utama */}
        <div
          style={{ paddingBottom: 'calc(28 * var(--u) + var(--sab))' }}
          className="flex-1 px-[calc(16*var(--u))] pt-[calc(14*var(--u))] space-y-[calc(20*var(--u))]"
        >
          {/* Ringkasan Kategori 3 Kolom + Filter Status */}
          <div className="space-y-[calc(10*var(--u))]">
            <section className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] px-[calc(10*var(--u))] py-[calc(11*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] grid grid-cols-3 divide-x divide-[#730217]/[0.10]">
              <div className="px-[calc(6*var(--u))] text-center">
                <p className="text-[calc(10*var(--u))] font-medium text-[#64748B]">
                  {language === 'id' ? 'Aktif' : 'Active'}
                </p>
                <p className="text-[calc(15*var(--u))] font-bold text-[#0F172A] tabular-nums mt-[calc(2*var(--u))]">
                  {kindStats.activeCount}
                </p>
              </div>
              <div className="px-[calc(6*var(--u))] text-center">
                <p className="text-[calc(10*var(--u))] font-medium text-[#64748B]">
                  {language === 'id' ? 'Disembunyikan' : 'Hidden'}
                </p>
                <p className="text-[calc(15*var(--u))] font-bold text-[#0F172A] tabular-nums mt-[calc(2*var(--u))]">
                  {kindStats.hiddenCount}
                </p>
              </div>
              <div className="px-[calc(6*var(--u))] text-center">
                <p className="text-[calc(10*var(--u))] font-medium text-[#64748B]">
                  {language === 'id' ? 'Kustom' : 'Custom'}
                </p>
                <p className="text-[calc(15*var(--u))] font-bold text-[#730217] tabular-nums mt-[calc(2*var(--u))]">
                  {kindStats.customCount}
                </p>
              </div>
            </section>

            {/* Filter Chip Status */}
            <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
              <div className="flex items-center gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar">
                {(
                  [
                    { key: 'all', label: language === 'id' ? 'Semua' : 'All' },
                    {
                      key: 'active',
                      label: language === 'id' ? 'Aktif' : 'Active'
                    },
                    {
                      key: 'hidden',
                      label: language === 'id' ? 'Disembunyikan' : 'Hidden'
                    }
                  ] as const
                ).map((chip) => {
                  const active = visibilityFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setVisibilityFilter(chip.key);
                      }}
                      className={`h-[calc(30*var(--u))] px-[calc(12*var(--u))] rounded-full text-[calc(11.5*var(--u))] font-semibold shrink-0 transition-[transform,background-color,color] duration-200 active:scale-95 ${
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

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setInfoSheetOpen(true);
                }}
                aria-label={
                  language === 'id' ? 'Info Kategori' : 'Category Info'
                }
                className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-full bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#64748B] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
              >
                <Info
                  className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
                  strokeWidth={2}
                />
              </button>
            </div>
          </div>

          {hasNoSearchResults ? (
            <div className="py-[calc(36*var(--u))] px-[calc(16*var(--u))] text-center space-y-[calc(6*var(--u))]">
              <Search
                className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] text-[#94A3B8] mx-auto"
                strokeWidth={1.8}
              />
              <p className="text-[calc(14*var(--u))] font-semibold text-[#0F172A]">
                {language === 'id'
                  ? 'Kategori tidak ditemukan'
                  : 'No categories found'}
              </p>
              <p className="text-[calc(12*var(--u))] text-[#64748B]">
                {searchQuery}
              </p>
            </div>
          ) : (
            <>
              {/* 3A. Bagian Kategori Kustom (Bisa Tambah, Ubah, Hapus & Sembunyikan) */}
              <section>
                <div className="flex items-center justify-between gap-[calc(10*var(--u))] mb-[calc(10*var(--u))]">
                  <h2 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
                    {language === 'id'
                      ? 'Kategori Kustom'
                      : 'Custom Categories'}
                  </h2>
                  <button
                    type="button"
                    onClick={openCreateCustomSheet}
                    className="inline-flex items-center gap-[calc(4*var(--u))] text-[calc(12*var(--u))] font-semibold text-[#730217] active:opacity-65 transition-opacity"
                  >
                    <Plus
                      className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                      strokeWidth={2.4}
                    />
                    <span>{language === 'id' ? 'Tambah' : 'Add'}</span>
                  </button>
                </div>

                {filteredCustomCategories.length === 0 ? (
                  visibilityFilter === 'all' && !normalizedQuery ? (
                    <button
                      type="button"
                      onClick={openCreateCustomSheet}
                      className="w-full bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(14*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
                    >
                      <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                        <span className="w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FCECEF] text-[#730217] flex items-center justify-center shrink-0">
                          <Plus
                            className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                            strokeWidth={2.2}
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] truncate">
                            {language === 'id'
                              ? 'Buat Kategori Kustom'
                              : 'Create Custom Category'}
                          </p>
                          <p className="text-[calc(11.5*var(--u))] text-[#64748B] truncate mt-[calc(2*var(--u))]">
                            {language === 'id'
                              ? 'Sesuaikan kebutuhan transaksimu sendiri.'
                              : 'Tailor categories to your own spending.'}
                          </p>
                        </div>
                      </div>
                      <span className="px-[calc(10*var(--u))] h-[calc(30*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] text-white text-[calc(11.5*var(--u))] font-semibold flex items-center justify-center shrink-0">
                        {language === 'id' ? 'Buat' : 'Create'}
                      </span>
                    </button>
                  ) : (
                    <div className="bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(14*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-center">
                      <p className="text-[calc(12*var(--u))] text-[#64748B]">
                        {language === 'id'
                          ? 'Tidak ada kategori kustom pada filter ini.'
                          : 'No custom categories in this filter.'}
                      </p>
                    </div>
                  )
                ) : (
                  <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden divide-y divide-[#F1F5F9]">
                    {filteredCustomCategories.map((cat) => {
                      const isHidden = hiddenSet.has(cat.key);
                      const IconComp = getCustomIconComponent(cat.iconKey);
                      const colorMeta = getCustomColorMeta(cat.colorKey);

                      return (
                        <div
                          key={cat.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => openEditCustomSheet(cat)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openEditCustomSheet(cat);
                            }
                          }}
                          className="w-full px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left cursor-pointer transition-colors active:bg-[#FAFAFA]"
                        >
                          <div
                            className={`flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1 transition-opacity duration-200 ${
                              isHidden ? 'opacity-50' : 'opacity-100'
                            }`}
                          >
                            <span
                              className={`w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] ${colorMeta.bgClass} ${colorMeta.textClass} flex items-center justify-center shrink-0`}
                            >
                              <IconComp
                                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                                strokeWidth={2}
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                                <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate">
                                  {cat.name}
                                </p>
                                <span className="px-[calc(6*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#FCECEF] text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                                  {language === 'id' ? 'Kustom' : 'Custom'}
                                </span>
                              </div>
                              <p className="text-[calc(11*var(--u))] text-[#64748B] mt-[calc(2*var(--u))] truncate">
                                {isHidden
                                  ? language === 'id'
                                    ? 'Disembunyikan dari pilihan catat'
                                    : 'Hidden from transaction form'
                                  : language === 'id'
                                    ? 'Ketuk untuk ubah atau hapus'
                                    : 'Tap to edit or delete'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-[calc(10*var(--u))] shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditCustomSheet(cat);
                              }}
                              aria-label={
                                language === 'id'
                                  ? `Ubah ${cat.name}`
                                  : `Edit ${cat.name}`
                              }
                              className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center transition-transform active:scale-90"
                            >
                              <Pencil
                                className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                                strokeWidth={2}
                              />
                            </button>

                            {renderToggleSwitch(
                              !isHidden,
                              `${cat.name} ${
                                isHidden
                                  ? language === 'id'
                                    ? 'tampilkan'
                                    : 'show'
                                  : language === 'id'
                                    ? 'sembunyikan'
                                    : 'hide'
                              }`,
                              () => void handleToggleVisibility(cat.key, cat.type)
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 3B. Bagian Kategori Bawaan (18 Aset PNG — Hanya Bisa Disembunyikan, Tidak Boleh Diubah) */}
              <section>
                <div className="flex items-center justify-between gap-[calc(10*var(--u))] mb-[calc(10*var(--u))]">
                  <div className="flex items-center gap-[calc(6*var(--u))]">
                    <h2 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
                      {language === 'id'
                        ? 'Kategori Bawaan'
                        : 'Default Categories'}
                    </h2>
                    <span className="inline-flex items-center gap-[calc(3*var(--u))] px-[calc(7*var(--u))] py-[calc(2*var(--u))] rounded-full bg-[#F1F5F9] text-[#64748B] text-[calc(10*var(--u))] font-medium leading-none">
                      <Lock
                        className="w-[calc(10*var(--u))] h-[calc(10*var(--u))]"
                        strokeWidth={2.2}
                      />
                      <span>{language === 'id' ? 'Tetap' : 'Fixed'}</span>
                    </span>
                  </div>

                  <span className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] tabular-nums">
                    {filteredSystemCategories.length}{' '}
                    {language === 'id' ? 'kategori' : 'items'}
                  </span>
                </div>

                {filteredSystemCategories.length === 0 ? (
                  <div className="bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(18*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-center space-y-[calc(4*var(--u))]">
                    <EyeOff
                      className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] text-[#94A3B8] mx-auto"
                      strokeWidth={1.8}
                    />
                    <p className="text-[calc(12.5*var(--u))] font-medium text-[#64748B]">
                      {visibilityFilter === 'hidden'
                        ? language === 'id'
                          ? 'Belum ada kategori bawaan yang disembunyikan.'
                          : 'No default categories are hidden.'
                        : language === 'id'
                          ? 'Tidak ada kategori bawaan pada filter ini.'
                          : 'No default categories in this filter.'}
                    </p>
                  </div>
                ) : (
                  <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden divide-y divide-[#F1F5F9]">
                    {filteredSystemCategories.map((cat) => {
                      const isHidden = hiddenSet.has(cat.key);
                      return (
                        <div
                          key={cat.key}
                          className="w-full px-[calc(14*var(--u))] py-[calc(10.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]"
                        >
                          <div
                            className={`flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1 transition-opacity duration-200 ${
                              isHidden ? 'opacity-45' : 'opacity-100'
                            }`}
                          >
                            {renderSystemCategoryIcon(cat)}
                            <div className="min-w-0 flex-1">
                              <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate">
                                {cat.label[language]}
                              </p>
                              <p className="text-[calc(11*var(--u))] text-[#64748B] mt-[calc(2*var(--u))] truncate">
                                {isHidden
                                  ? language === 'id'
                                    ? 'Disembunyikan'
                                    : 'Hidden'
                                  : language === 'id'
                                    ? 'Aktif di daftar transaksi'
                                    : 'Active in transaction list'}
                              </p>
                            </div>
                          </div>

                          {renderToggleSwitch(
                            !isHidden,
                            `${cat.label[language]} ${
                              isHidden
                                ? language === 'id'
                                  ? 'tampilkan'
                                  : 'show'
                                : language === 'id'
                                  ? 'sembunyikan'
                                  : 'hide'
                            }`,
                            () => void handleToggleVisibility(cat.key, cat.type)
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>

      {/* Snackbar Notifikasi Ringan Bawah (GPU-only) */}
      <div
        aria-live="polite"
        style={{
          bottom: 'calc(18 * var(--u) + var(--sab))',
          transform: noticeText
            ? 'translate3d(0, 0, 0)'
            : 'translate3d(0, 18px, 0)',
          opacity: noticeText ? 1 : 0
        }}
        className={`fixed inset-x-0 z-40 flex justify-center px-[calc(16*var(--u))] transition-[transform,opacity] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,opacity] pointer-events-none`}
      >
        <div className="w-full max-w-[calc(380*var(--u))] rounded-[calc(10*var(--u))] bg-[#0F172A] text-white px-[calc(14*var(--u))] py-[calc(11*var(--u))] shadow-[0_8px_24px_rgba(15,23,42,0.22)] flex items-center gap-[calc(9*var(--u))]">
          <AlertCircle
            className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#F28C0F] shrink-0"
            strokeWidth={2.2}
          />
          <p className="text-[calc(12.5*var(--u))] font-medium leading-snug">
            {noticeText}
          </p>
        </div>
      </div>

      {/* BottomSheet Tambah / Ubah / Hapus Kategori Kustom */}
      <BottomSheet
        open={formSheetOpen}
        onClose={() => {
          setDeleteConfirmStep(false);
          setFormSheetOpen(false);
        }}
        title={
          deleteConfirmStep
            ? language === 'id'
              ? 'Konfirmasi'
              : 'Confirmation'
            : editingCustomId
              ? language === 'id'
                ? 'Ubah Kategori Kustom'
                : 'Edit Custom Category'
              : language === 'id'
                ? 'Tambah Kategori Kustom'
                : 'Add Custom Category'
        }
      >
        {deleteConfirmStep ? (
          <div className="space-y-[calc(14*var(--u))] pt-[calc(4*var(--u))]">
            <div className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] p-[calc(14*var(--u))] space-y-[calc(4*var(--u))]">
              <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A]">
                {language === 'id'
                  ? `Hapus kategori "${formName.trim()}"?`
                  : `Delete category "${formName.trim()}"?`}
              </p>
              <p className="text-[calc(12*var(--u))] text-[#64748B] leading-relaxed">
                {language === 'id'
                  ? 'Kategori ini akan dihapus dari daftar pilihan. Riwayat transaksi sebelumnya tetap aman.'
                  : 'This category will be removed from options. Previous transaction history remains safe.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setDeleteConfirmStep(false);
                }}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
              >
                {language === 'id' ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteCustom()}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] active:bg-[#9F1239] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
              >
                {language === 'id' ? 'Hapus' : 'Delete'}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSubmitCustomForm(e)}
            className="space-y-[calc(14*var(--u))] max-h-[70dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]"
          >
            {/* Pratinjau Langsung Kategori */}
            <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center gap-[calc(11*var(--u))]">
              <span
                className={`w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] ${previewColorMeta.bgClass} ${previewColorMeta.textClass} flex items-center justify-center shrink-0 transition-colors duration-200`}
              >
                <PreviewIconComp
                  className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                  strokeWidth={2}
                />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] truncate">
                  {formName.trim() ||
                    (language === 'id' ? 'Nama Kategori' : 'Category Name')}
                </p>
                <p className="text-[calc(11*var(--u))] text-[#64748B] mt-[calc(2*var(--u))]">
                  {formType === 'expense'
                    ? language === 'id'
                      ? 'Pengeluaran • Kustom'
                      : 'Expense • Custom'
                    : language === 'id'
                      ? 'Pemasukan • Kustom'
                      : 'Income • Custom'}
                </p>
              </div>
            </div>

            {/* Pilih Jenis (Saat Tambah Baru) */}
            {!editingCustomId && (
              <div className="space-y-[calc(6*var(--u))]">
                <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                  {language === 'id' ? 'Jenis Transaksi' : 'Transaction Type'}
                </p>
                <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
                  {(
                    [
                      {
                        key: 'expense',
                        label: language === 'id' ? 'Pengeluaran' : 'Expense'
                      },
                      {
                        key: 'income',
                        label: language === 'id' ? 'Pemasukan' : 'Income'
                      }
                    ] as const
                  ).map((opt) => {
                    const selected = formType === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          triggerHaptic(6);
                          setFormType(opt.key);
                        }}
                        className={`h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] text-[calc(12.5*var(--u))] font-semibold transition-colors active:scale-95 ${
                          selected
                            ? 'bg-[#730217] text-white'
                            : 'bg-[#FAFAFA] text-[#475569]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Nama Kategori */}
            <div className="space-y-[calc(6*var(--u))]">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="mk-custom-cat-name"
                  className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]"
                >
                  {language === 'id' ? 'Nama Kategori' : 'Category Name'}
                </label>
                <span className="text-[calc(10.5*var(--u))] text-[#94A3B8] tabular-nums">
                  {formName.length}/24
                </span>
              </div>

              <div
                className={`flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border transition-colors duration-[240ms] ${
                  formValidationError
                    ? 'border-[#BF0B2C] bg-white'
                    : 'border-[#E2E8F0] focus-within:border-[#730217] focus-within:bg-white'
                }`}
              >
                <input
                  id="mk-custom-cat-name"
                  type="text"
                  maxLength={24}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={
                    formType === 'expense'
                      ? language === 'id'
                        ? 'Contoh: Kopi, Gym, Hewan Peliharaan'
                        : 'e.g. Coffee, Gym, Pets'
                      : language === 'id'
                        ? 'Contoh: Freelance, Dividen, Komisi'
                        : 'e.g. Freelance, Dividend, Commission'
                  }
                  className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
                />
                {formName.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      setFormName('');
                    }}
                    aria-label={language === 'id' ? 'Hapus nama' : 'Clear name'}
                    className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#64748B] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                  >
                    <X
                      className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]"
                      strokeWidth={2.4}
                    />
                  </button>
                )}
              </div>

              {formValidationError && (
                <p className="text-[calc(11.5*var(--u))] font-medium text-[#BF0B2C]">
                  {formValidationError}
                </p>
              )}
            </div>

            {/* Pilih Warna Aksen */}
            <div className="space-y-[calc(7*var(--u))]">
              <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                {language === 'id' ? 'Warna Ikon' : 'Icon Color'}
              </p>
              <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
                {CUSTOM_COLOR_OPTIONS.map((opt) => {
                  const selected = formColorKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setFormColorKey(opt.key);
                      }}
                      aria-label={opt.key}
                      style={{ backgroundColor: opt.swatchHex }}
                      className={`w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full flex items-center justify-center transition-transform duration-200 active:scale-90 ${
                        selected
                          ? 'ring-2 ring-offset-2 ring-[#730217] scale-105'
                          : 'opacity-85'
                      }`}
                    >
                      {selected && (
                        <Check
                          className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-white"
                          strokeWidth={2.6}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pilih Ikon */}
            <div className="space-y-[calc(7*var(--u))]">
              <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                {language === 'id' ? 'Pilih Ikon' : 'Choose Icon'}
              </p>
              <div className="grid grid-cols-8 gap-[calc(6*var(--u))]">
                {CUSTOM_ICON_OPTIONS.map(({ key, Icon }) => {
                  const selected = formIconKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setFormIconKey(key);
                      }}
                      className={`aspect-square rounded-[calc(8*var(--u))] flex items-center justify-center transition-[transform,background-color,color] duration-200 active:scale-90 ${
                        selected
                          ? `${previewColorMeta.bgClass} ${previewColorMeta.textClass} ring-1 ring-[#730217]`
                          : 'bg-[#FAFAFA] text-[#64748B]'
                      }`}
                    >
                      <Icon
                        className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                        strokeWidth={2}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tombol Aksi Form */}
            <div className="space-y-[calc(8*var(--u))] pt-[calc(4*var(--u))]">
              <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setFormSheetOpen(false);
                  }}
                  className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
                >
                  {language === 'id' ? 'Batal' : 'Cancel'}
                </button>

                <button
                  type="submit"
                  disabled={!canSaveCustom}
                  className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold disabled:bg-[#CBD5E1] disabled:cursor-not-allowed transition-transform active:scale-[0.98]"
                >
                  {language === 'id' ? 'Simpan' : 'Save'}
                </button>
              </div>

              {editingCustomId && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setDeleteConfirmStep(true);
                  }}
                  className="w-full h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FDF2F5] active:bg-[#FCECEF] text-[#BF0B2C] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-transform active:scale-[0.98]"
                >
                  <Trash2
                    className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
                    strokeWidth={2}
                  />
                  <span>
                    {language === 'id' ? 'Hapus Kategori' : 'Delete Category'}
                  </span>
                </button>
              )}
            </div>
          </form>
        )}
      </BottomSheet>

      {/* BottomSheet Info Pengelolaan Kategori */}
      <BottomSheet
        open={infoSheetOpen}
        onClose={() => setInfoSheetOpen(false)}
        title={language === 'id' ? 'Tentang Kategori' : 'About Categories'}
      >
        <div className="space-y-[calc(12*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] p-[calc(14*var(--u))] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))] text-[#475569] leading-[1.5]">
            <p>
              <strong className="text-[#0F172A]">
                {language === 'id' ? 'Kategori Bawaan:' : 'Default Categories:'}
              </strong>{' '}
              {language === 'id'
                ? 'Tidak dapat diubah nama atau dihapus agar analisis keuangan tetap konsisten, namun bisa disembunyikan kapan saja.'
                : 'Cannot be renamed or deleted to keep analytics consistent, but can be hidden anytime.'}
            </p>
            <p>
              <strong className="text-[#0F172A]">
                {language === 'id' ? 'Kategori Kustom:' : 'Custom Categories:'}
              </strong>{' '}
              {language === 'id'
                ? 'Bebas ditambah, diubah, disembunyikan, atau dihapus sesuai kebutuhan transaksimu.'
                : 'Can be freely added, edited, hidden, or deleted to match your needs.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setInfoSheetOpen(false);
            }}
            className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
          >
            {language === 'id' ? 'Mengerti' : 'Got It'}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};

export default KelolaKategoriPage;
