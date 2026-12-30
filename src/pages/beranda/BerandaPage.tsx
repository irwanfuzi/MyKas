import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BarChart3,
  Bell,
  Briefcase,
  Check,
  Eye,
  EyeOff,
  Film,
  Fuel,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Landmark,
  LayoutGrid,
  MoreHorizontal,
  Plane,
  Plus,
  Receipt,
  Repeat,
  ScanLine,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Target,
  TrendingUp,
  Utensils,
  Wallet
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useAppLanguage } from '../../lib/language';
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
import CustomizeQuickActionsSheet, {
  QuickActionId
} from '../../components/CustomizeQuickActionsSheet';
import { MainTabKey } from '../../components/MkBottomNavBar';
import {
  SkeletonAvatar,
  SkeletonBalance,
  SkeletonCard,
  SkeletonList,
  SkeletonSection,
  SkeletonText,
  SkeletonTitle
} from '../../components/skeleton';
import {
  CustomCategoryItem,
  MYKAS_CUSTOM_CATEGORY_PNG_ASSETS,
  getCustomColorStyle,
  getCustomLegacyIconComponent,
  resolveCustomCategoryImageSrc
} from '../kategori/KelolaKategoriPage';
import { RoutineFrequency, RoutineItem } from '../rutin/PosRutinPage';
import {
  BudgetFrequency,
  BudgetTimePattern,
  MonthlyBudgetPlan,
  MyKasTransaction,
  MyKasWallet
} from '../../types/finance';

export type BerandaQuickActionId =
  | QuickActionId
  | 'scan_receipt'
  | 'use_budget'
  | 'recurring_transaction'
  | 'manage_categories';

export interface BerandaBudgetQuickPick {
  id: string;
  categoryKey: string;
  baseCategoryKey: string;
  name: string;
  parentLabel: string;
  pattern: BudgetTimePattern;
  frequency: BudgetFrequency;
  amountPerCycle: number;
  limit: number;
  spent: number;
  walletId?: string;
}

export interface BerandaPageProps {
  userName?: string;
  wallets: MyKasWallet[];
  transactions: MyKasTransaction[];
  routineItems?: RoutineItem[];
  customCategories?: CustomCategoryItem[];
  monthlyBudget: MonthlyBudgetPlan | null;
  unreadNotifications?: number;
  isLoading?: boolean;
  onRefresh?: () => Promise<void> | void;
  onNavigateTab?: (tab: MainTabKey) => void;
  onOpenNotifications?: () => void;
  onOpenWallets?: () => void;
  onSelectWallet?: (walletId: string) => void;
  onSelectTransaction?: (transactionId: string) => void;
  onTriggerQuickAction?: (actionId: BerandaQuickActionId) => void;
  onSelectBudgetQuickPick?: (pick: BerandaBudgetQuickPick) => void;
  /** @deprecated Ditangani otomatis oleh Global Back Handler (src/lib/back.ts) via BottomSheet */
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

const BERANDA_DEFAULT_QUICK_ACTIONS: BerandaQuickActionId[] = [
  'scan_receipt',
  'use_budget',
  'manage_categories',
  'financial_report'
];

const CUSTOM_CATEGORIES_PREF_KEY = 'mykas_custom_categories_v1';
const MANUAL_BUDGET_KEY_PREFIX = 'manual::';
const BUDGET_ITEM_ID_PREFIX = 'bgt::';
const CASH_WALLET_LOGO_SRC = '/images/mykas/wallets/wallet-tunai.png';
const BUDGET_CALENDAR_IMG_SRC = '/images/mykas/beranda/kalender-anggaran.png';
const EXPENSE_ICON_DIR = '/images/mykas/transaksi/pengeluaran/';
const INCOME_ICON_DIR = '/images/mykas/transaksi/pemasukan/';

const ROUTINE_FREQ_MULTIPLIER: Record<RoutineFrequency, number> = {
  daily: 30,
  weekly: 4,
  biweekly: 2,
  monthly: 1
};

const BUDGET_FREQ_MULTIPLIER: Record<BudgetFrequency, number> = {
  daily: 30,
  weekly: 4,
  biweekly: 2,
  monthly: 1
};

const PTR_MAX_PULL = 112;
const PTR_DAMPING = 150;
const PTR_THRESHOLD = 54;
const PTR_HOLD_DISTANCE = 64;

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

const WALLET_FALLBACK_ICONS: Record<MyKasWallet['kind'], IconCompType> = {
  bank: Landmark,
  ewallet: Smartphone,
  investment: TrendingUp,
  cash: Wallet,
  other: Wallet
};

const QUICK_ACTION_META: Record<
  string,
  { label: { id: string; en: string }; file: string; FallbackIcon: IconCompType }
> = {
  scan_receipt: {
    label: { id: 'Scan Struk', en: 'Scan Receipt' },
    file: 'aksicepat-scan-struk.png',
    FallbackIcon: ScanLine
  },
  use_budget: {
    label: { id: 'Pakai Budget', en: 'Use Budget' },
    file: 'aksicepat-transaksi-berulang.png',
    FallbackIcon: Repeat
  },
  recurring_transaction: {
    label: { id: 'Pakai Budget', en: 'Use Budget' },
    file: 'aksicepat-transaksi-berulang.png',
    FallbackIcon: Repeat
  },
  manage_categories: {
    label: { id: 'Kelola Kategori', en: 'Categories' },
    file: 'aksicepat-kelola-kategori.png',
    FallbackIcon: LayoutGrid
  },
  financial_report: {
    label: { id: 'Laporan', en: 'Report' },
    file: 'aksicepat-laporan-keuangan.png',
    FallbackIcon: BarChart3
  },
  manage_wallets: {
    label: { id: 'Kelola Wallet', en: 'Manage Wallets' },
    file: 'kelola-wallet.png',
    FallbackIcon: Wallet
  },
  manage_budget: {
    label: { id: 'Kelola Budget', en: 'Manage Budget' },
    file: 'kelola-budget.png',
    FallbackIcon: Target
  }
};

const DEFAULT_QUICK_ACTION = {
  label: { id: 'Catat Transaksi', en: 'Record Tx' },
  file: 'catat-transaksi.png',
  FallbackIcon: Receipt
};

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

const formatIDRCompact = (amount: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(
    Math.max(0, Math.round(amount))
  )}`;

function parseBudgetBaseCategoryKey(key: string): string {
  if (
    key.startsWith(MANUAL_BUDGET_KEY_PREFIX) ||
    key.startsWith(BUDGET_ITEM_ID_PREFIX)
  ) {
    const parts = key.split('::');
    return parts[1] || 'other_expense';
  }
  return key;
}

function toLocalDateISO(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function resolveWalletImageSrc(wallet: MyKasWallet): string | null {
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

function getWalletStatusBadge(
  wallet: MyKasWallet,
  index: number,
  isID: boolean
): { label: string; className: string } | null {
  if (Number(wallet.balance || 0) <= 0) {
    return {
      label: isID ? 'Kosong' : 'Empty',
      className: 'bg-[#FAFAFA] text-[#64748B]'
    };
  }
  if (index === 0) {
    return {
      label: isID ? 'Utama' : 'Primary',
      className: 'bg-[#730217]/[0.08] text-[#730217]'
    };
  }
  return null;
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

function formatTxDateLabel(dateISO: string, isID: boolean): string {
  const now = new Date();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);

  if (dateISO === toLocalDateISO(now)) {
    return isID ? 'Hari ini' : 'Today';
  }
  if (dateISO === toLocalDateISO(yest)) {
    return isID ? 'Kemarin' : 'Yesterday';
  }

  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  return new Date(y, m - 1, d).toLocaleDateString(isID ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function computeEffectiveBudgetSummary(
  monthlyBudget: MonthlyBudgetPlan | null,
  routineItems: RoutineItem[]
): { totalBudget: number; budgetedCategoryKeys: Set<string> } {
  const routineEstimateByCat = new Map<string, number>();
  routineItems.forEach((item) => {
    const est =
      Math.max(0, Math.round(item.amountPerCycle || 0)) *
      (ROUTINE_FREQ_MULTIPLIER[item.frequency] || 1);
    if (est > 0) {
      routineEstimateByCat.set(
        item.categoryKey,
        (routineEstimateByCat.get(item.categoryKey) || 0) + est
      );
    }
  });

  const effectiveCatLimit = new Map<string, number>();
  const seenKeys = new Set<string>();

  if (monthlyBudget?.categories) {
    monthlyBudget.categories.forEach((cat) => {
      seenKeys.add(cat.categoryKey);
      const isManual =
        cat.categoryKey.startsWith(MANUAL_BUDGET_KEY_PREFIX) ||
        cat.categoryKey.startsWith(BUDGET_ITEM_ID_PREFIX);
      const routineEst = isManual
        ? 0
        : routineEstimateByCat.get(cat.categoryKey) || 0;
      const savedLimit = Math.round(cat.limit || 0);

      const effectiveLimit = isManual
        ? savedLimit
        : cat.syncedFromRoutine
          ? routineEst
          : Math.max(savedLimit, routineEst);

      if (effectiveLimit > 0) {
        effectiveCatLimit.set(cat.categoryKey, effectiveLimit);
      }
    });
  }

  routineEstimateByCat.forEach((est, catKey) => {
    if (!seenKeys.has(catKey) && est > 0) {
      effectiveCatLimit.set(catKey, est);
    }
  });

  let sumCategories = 0;
  const budgetedCategoryKeys = new Set<string>();
  effectiveCatLimit.forEach((val, key) => {
    if (val > 0) {
      sumCategories += val;
      budgetedCategoryKeys.add(parseBudgetBaseCategoryKey(key));
    }
  });

  let totalBudget = 0;
  if (monthlyBudget?.isCustomTotal && monthlyBudget.totalLimit > 0) {
    totalBudget = Math.max(Math.round(monthlyBudget.totalLimit), sumCategories);
  } else if (sumCategories > 0) {
    totalBudget = sumCategories;
  } else {
    totalBudget = Math.max(0, Math.round(monthlyBudget?.totalLimit || 0));
  }

  return { totalBudget, budgetedCategoryKeys };
}

export const BerandaPage: React.FC<BerandaPageProps> = ({
  userName = 'Pengguna MyKas',
  wallets,
  transactions,
  routineItems = [],
  customCategories: controlledCustomCategories,
  monthlyBudget,
  unreadNotifications = 0,
  isLoading = false,
  onRefresh,
  onNavigateTab,
  onOpenNotifications,
  onOpenWallets,
  onSelectWallet,
  onSelectTransaction,
  onTriggerQuickAction,
  onSelectBudgetQuickPick
}) => {
  const { language, t } = useAppLanguage();
  const isID = language === 'id';

  const [quickActionIds, setQuickActionIds] = useState<BerandaQuickActionId[]>(() =>
    readContextPreference<BerandaQuickActionId[]>(
      'beranda_quick_actions_v2',
      BERANDA_DEFAULT_QUICK_ACTIONS
    )
  );
  const [hideAmounts, setHideAmounts] = useState<boolean>(() =>
    readContextPreference<boolean>('beranda_hide_amounts', false)
  );
  const [isMaskAnimating, setIsMaskAnimating] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [useBudgetSheetOpen, setUseBudgetSheetOpen] = useState(false);
  const [activeWalletDot, setActiveWalletDot] = useState(0);

  const [failedWalletIcons, setFailedWalletIcons] = useState<Record<string, boolean>>({});
  const [failedQuickActionImages, setFailedQuickActionImages] = useState<Record<string, boolean>>({});
  const [failedTxCategoryImages, setFailedTxCategoryImages] = useState<Record<string, boolean>>({});
  const [logoError, setLogoError] = useState(false);
  const [budgetIllustrationError, setBudgetIllustrationError] = useState(false);
  const [emptyTxIllustrationError, setEmptyTxIllustrationError] = useState(false);
  const [, setSecondaryAssetsTick] = useState(0);

  const customCategoryByKey = useMemo(() => {
    const list =
      controlledCustomCategories ??
      readContextPreference<CustomCategoryItem[]>(CUSTOM_CATEGORIES_PREF_KEY, []);
    const map = new Map<string, CustomCategoryItem>();
    list.forEach((cat) => {
      map.set(cat.key, cat);
    });
    return map;
  }, [controlledCustomCategories, transactions]);

  useEffect(() => {
    let active = true;
    const assets = new Set<string>([
      BUDGET_CALENDAR_IMG_SRC,
      CASH_WALLET_LOGO_SRC,
      ...MYKAS_TRANSACTION_CATEGORY_ASSETS,
      ...MYKAS_CUSTOM_CATEGORY_PNG_ASSETS
    ]);
    wallets.forEach((w) => {
      const src = resolveWalletImageSrc(w);
      if (src) assets.add(src);
    });
    assets.forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src).then(() => {
          if (active) setSecondaryAssetsTick((n) => n + 1);
        });
      }
    });
    return () => {
      active = false;
    };
  }, [wallets]);

  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const touchStartYRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const thresholdReachedRef = useRef(false);
  const walletScrollRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const maskAnimTimerRef = useRef<number | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearLongPress();
      if (maskAnimTimerRef.current !== null) {
        window.clearTimeout(maskAnimTimerRef.current);
      }
    };
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isRefreshing || e.touches.length !== 1) return;
    if (typeof window !== 'undefined' && window.scrollY > 2) return;
    const target = e.target as HTMLElement | null;
    const innerScroller = target?.closest<HTMLElement>('[data-inner-scroll="true"]');
    if (innerScroller && innerScroller.scrollTop > 0) return;

    touchStartYRef.current = e.touches[0].clientY;
    touchStartXRef.current = e.touches[0].clientX;
    thresholdReachedRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      isRefreshing ||
      touchStartYRef.current === null ||
      touchStartXRef.current === null
    ) {
      return;
    }
    const dy = e.touches[0].clientY - touchStartYRef.current;
    const dx = Math.abs(e.touches[0].clientX - touchStartXRef.current);
    if (!isPulling && !thresholdReachedRef.current && dx > dy) return;

    if ((typeof window !== 'undefined' && window.scrollY > 2) || dy <= 0) {
      if (pullDistance > 0 || isPulling) {
        setPullDistance(0);
        setIsPulling(false);
      }
      return;
    }

    const damped = PTR_MAX_PULL * (1 - Math.exp(-dy / PTR_DAMPING));
    setIsPulling(true);
    setPullDistance(damped);
    if (damped >= PTR_THRESHOLD && !thresholdReachedRef.current) {
      thresholdReachedRef.current = true;
      triggerHaptic(12);
    }
  };

  const handleTouchEnd = async () => {
    const shouldRefresh = thresholdReachedRef.current;
    touchStartYRef.current = null;
    touchStartXRef.current = null;
    thresholdReachedRef.current = false;
    setIsPulling(false);

    if (shouldRefresh && !isRefreshing) {
      setIsRefreshing(true);
      setPullDistance(PTR_HOLD_DISTANCE);
      triggerHaptic([10, 20]);
      try {
        await Promise.all([
          Promise.resolve(onRefresh?.()),
          new Promise((resolve) => setTimeout(resolve, 900))
        ]);
      } finally {
        setIsRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  };

  const pullProgress = Math.min(1, pullDistance / PTR_THRESHOLD);
  const ringCircumference = 2 * Math.PI * 15;
  const ringDashOffset = ringCircumference * (1 - pullProgress * 0.85);
  const isIndicatorVisible = isPulling || isRefreshing || pullDistance > 0;
  const indicatorOffsetY = isIndicatorVisible ? -42 + pullDistance * 0.88 : -64;

  const toggleHideAmounts = () => {
    triggerHaptic(10);
    setIsMaskAnimating(true);
    if (maskAnimTimerRef.current !== null) {
      window.clearTimeout(maskAnimTimerRef.current);
    }
    maskAnimTimerRef.current = window.setTimeout(() => {
      setHideAmounts((prev) => {
        const next = !prev;
        writeContextPreference('beranda_hide_amounts', next);
        return next;
      });
      setIsMaskAnimating(false);
    }, 110);
  };

  const displayAmount = (amount: number, mask = 'Rp ••••••') =>
    hideAmounts ? mask : formatIDRCompact(amount);

  const amountMotionClass = `inline-block tabular-nums transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
    isMaskAnimating
      ? 'opacity-0 translate-y-[calc(2*var(--u))] scale-[0.98]'
      : 'opacity-100 translate-y-0 scale-100'
  }`;

  const openCustomizeSheet = useCallback(() => {
    triggerHaptic(12);
    setCustomizeOpen(true);
  }, []);

  const closeCustomizeSheet = useCallback(() => setCustomizeOpen(false), []);

  const handleSaveQuickActions = (nextIds: QuickActionId[]) => {
    setQuickActionIds(nextIds);
    writeContextPreference('beranda_quick_actions_v2', nextIds);
  };

  const handleWalletScroll = () => {
    const el = walletScrollRef.current;
    if (!el || wallets.length <= 1) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return setActiveWalletDot(0);
    const index = Math.round((el.scrollLeft / maxScroll) * (wallets.length - 1));
    setActiveWalletDot(Math.min(wallets.length - 1, Math.max(0, index)));
  };

  const currentPeriodKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const budgetQuickPicks = useMemo(() => {
    const rawItems = (monthlyBudget?.categories || []).filter(
      (c) => Math.round(c.limit || 0) > 0
    );
    const periodExpenses = transactions.filter(
      (tx) => tx.type === 'expense' && tx.periodKey === currentPeriodKey
    );

    const picks: BerandaBudgetQuickPick[] = rawItems.map((item) => {
      const id = (item.id || item.categoryKey).trim();
      const baseCategoryKey =
        item.baseCategoryKey?.trim() || parseBudgetBaseCategoryKey(item.categoryKey);
      const customCat = customCategoryByKey.get(baseCategoryKey);
      const parentLabel =
        customCat?.name ||
        item.categoryLabel?.[language] ||
        item.categoryLabel?.id ||
        'Lainnya';
      const name = item.name?.trim() || parentLabel;
      const pattern: BudgetTimePattern =
        item.pattern || (item.syncedFromRoutine ? 'recurring' : 'flexible');
      const frequency: BudgetFrequency = item.frequency || 'monthly';
      const limit = Math.max(0, Math.round(item.limit || 0));
      const multiplier = BUDGET_FREQ_MULTIPLIER[frequency] || 1;
      const amountPerCycle =
        pattern === 'recurring'
          ? Math.max(
              0,
              Math.round(
                item.amountPerCycle || Math.round(limit / Math.max(1, multiplier))
              )
            )
          : limit;

      const spent = periodExpenses.reduce((acc, tx) => {
        if (tx.excludeFromBudget && !tx.budgetItemId && !tx.routineId) {
          return acc;
        }
        const linkedId = tx.budgetItemId || tx.routineId;
        if (linkedId === id || linkedId === item.categoryKey) {
          return acc + tx.amount;
        }
        return acc;
      }, 0);

      return {
        id,
        categoryKey: item.categoryKey,
        baseCategoryKey,
        name,
        parentLabel,
        pattern,
        frequency,
        amountPerCycle,
        limit,
        spent,
        walletId: item.walletId
      };
    });

    const unpaidRecurring = picks.filter(
      (p) =>
        p.pattern === 'recurring' &&
        (p.frequency === 'monthly' ? p.spent === 0 : p.spent < p.limit)
    );
    const flexible = picks.filter((p) => p.pattern === 'flexible');

    return { unpaidRecurring, flexible };
  }, [customCategoryByKey, currentPeriodKey, language, monthlyBudget?.categories, transactions]);

  const handleQuickActionTap = (actionId: BerandaQuickActionId) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    triggerHaptic(12);
    if (actionId === 'use_budget' || actionId === 'recurring_transaction') {
      setUseBudgetSheetOpen(true);
      return;
    }
    if (onTriggerQuickAction) return onTriggerQuickAction(actionId);
    if (actionId === 'financial_report' || actionId === 'manage_budget') {
      return onNavigateTab?.('analisis');
    }
    if (actionId === 'manage_wallets') {
      return onOpenWallets ? onOpenWallets() : onNavigateTab?.('profil');
    }
    if (actionId === 'manage_categories') {
      return onNavigateTab?.('profil');
    }
    onNavigateTab?.('catat');
  };

  const totalBalance = useMemo(
    () => wallets.reduce((acc, w) => acc + Number(w.balance || 0), 0),
    [wallets]
  );

  const { totalBudget, budgetedCategoryKeys } = useMemo(
    () => computeEffectiveBudgetSummary(monthlyBudget, routineItems),
    [monthlyBudget, routineItems]
  );

  const {
    monthlyIncome,
    monthlyExpense,
    monthlyBudgetSpent,
    growthBadgeText,
    isGrowthPositive
  } = useMemo(() => {
    let income = 0;
    let expense = 0;
    let budgetSpent = 0;
    const hasCategoryBudgets = budgetedCategoryKeys.size > 0;

    transactions.forEach((tx) => {
      if (tx.periodKey !== currentPeriodKey) return;
      if (tx.type === 'income') {
        income += tx.amount;
      } else if (tx.type === 'expense') {
        expense += tx.amount;
        if (totalBudget > 0) {
          const isIncluded =
            !tx.excludeFromBudget || Boolean(tx.routineId || tx.budgetItemId);
          const matchesBudgetScope =
            !hasCategoryBudgets || budgetedCategoryKeys.has(tx.categoryKey);
          if (isIncluded && matchesBudgetScope) {
            budgetSpent += tx.amount;
          }
        }
      }
    });

    if (income <= 0) {
      return {
        monthlyIncome: income,
        monthlyExpense: expense,
        monthlyBudgetSpent: budgetSpent,
        growthBadgeText: '0%',
        isGrowthPositive: true
      };
    }

    const rawPct = ((income - expense) / income) * 100;
    const formatted = Math.abs(rawPct).toFixed(1).replace('.', ',');
    return {
      monthlyIncome: income,
      monthlyExpense: expense,
      monthlyBudgetSpent: budgetSpent,
      growthBadgeText: `${rawPct >= 0 ? '+' : '-'}${formatted}%`,
      isGrowthPositive: rawPct >= 0
    };
  }, [transactions, currentPeriodKey, totalBudget, budgetedCategoryKeys]);

  const remainingBudget = Math.max(0, totalBudget - monthlyBudgetSpent);
  const budgetPercentage =
    totalBudget > 0
      ? Math.min(100, Math.round((monthlyBudgetSpent / totalBudget) * 100))
      : 0;
  const isBudgetExceeded = totalBudget > 0 && monthlyBudgetSpent > totalBudget;

  const recentTransactions = useMemo(() => {
    const sorted = [...transactions].sort((a, b) => {
      const dateDiff = (b.dateISO || '').localeCompare(a.dateISO || '');
      if (dateDiff !== 0) return dateDiff;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    if (sorted.length === 0) return [];

    const todayISO = toLocalDateISO(new Date());
    const todayTxs = sorted.filter((tx) => tx.dateISO === todayISO);
    if (todayTxs.length > 0) return todayTxs;

    return sorted.slice(0, 4);
  }, [transactions]);

  const showSkeleton = isLoading || isRefreshing;

  const renderSectionHeader = (
    title: string,
    skeletonWidth: string,
    onAction?: () => void
  ) => (
    <div className="flex items-center justify-between mb-[calc(12*var(--u))]">
      {showSkeleton ? (
        <>
          <SkeletonTitle width={skeletonWidth} size="sm" />
          {onAction && <SkeletonText width="64px" size="xs" />}
        </>
      ) : (
        <>
          <h2 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] mykas-skeleton-reveal">
            {title}
          </h2>
          {onAction && (
            <button
              type="button"
              onClick={onAction}
              className="text-[calc(11.5*var(--u))] font-medium text-[#730217] transition-opacity duration-[240ms] active:opacity-65 mykas-skeleton-reveal"
            >
              {t.beranda.seeAll}
            </button>
          )}
        </>
      )}
    </div>
  );

  const hasAnyBudgetPick =
    budgetQuickPicks.unpaidRecurring.length > 0 ||
    budgetQuickPicks.flexible.length > 0;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onContextMenu={(e) => e.preventDefault()}
      className="relative pb-[calc(16*var(--u))] select-none overflow-x-clip"
    >
      {/* Top Bleed Maroon Solid Anti Garis Putih Status Bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none"
      />

      {/* Baris Top App Bar (Logo & Notifikasi) */}
      <div
        style={{ paddingTop: 'calc(14 * var(--u) + var(--sat))' }}
        className="relative z-20 bg-[#730217] px-[calc(16*var(--u))] text-white"
      >
        <div className="flex items-center justify-between h-[calc(32*var(--u))]">
          <div className="flex items-center h-full pl-[2px]">
            {!logoError ? (
              <img
                src="/images/mykas/logo/logo-putih-tulisan.svg"
                alt={t.appName}
                draggable={false}
                decoding="sync"
                onError={() => setLogoError(true)}
                className="h-[calc(32*var(--u))] w-auto object-contain object-left block pointer-events-none"
              />
            ) : (
              <span className="text-[calc(20*var(--u))] font-bold tracking-tight text-white leading-none">
                {t.appName}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onOpenNotifications?.();
            }}
            aria-label={isID ? 'Notifikasi' : 'Notifications'}
            className="relative h-[calc(32*var(--u))] w-[calc(32*var(--u))] flex items-center justify-end text-white transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
          >
            <Bell className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]" strokeWidth={2} />
            {unreadNotifications > 0 && (
              <span className="absolute top-[calc(1*var(--u))] -right-[calc(3*var(--u))] min-w-[calc(16*var(--u))] h-[calc(16*var(--u))] px-[calc(3.5*var(--u))] rounded-full bg-[#BF0B2C] text-white text-[calc(9.5*var(--u))] font-bold tabular-nums flex items-center justify-center">
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Konten Utama */}
      <div className="relative z-10">
        {/* 1. Bagian Sapaan + Kartu Total Saldo */}
        <section className="relative">
          <div className="bg-[#730217] text-white -mt-[2px] px-[calc(16*var(--u))] pt-[calc(24*var(--u)+2px)] pb-[calc(93*var(--u))]">
            <div className="pl-[2px]">
              {showSkeleton ? (
                <div className="space-y-[calc(6*var(--u))] py-[calc(1*var(--u))]">
                  <div className="mykas-skeleton !bg-white/20 h-[calc(18*var(--u))] w-[calc(176*var(--u))] rounded-[calc(6*var(--u))]" />
                  <div className="mykas-skeleton !bg-white/15 h-[calc(12*var(--u))] w-[calc(210*var(--u))] rounded-[calc(5*var(--u))]" />
                </div>
              ) : (
                <div className="mykas-skeleton-reveal">
                  <h1 className="text-[calc(17*var(--u))] font-semibold tracking-[-0.02em] text-white leading-tight">
                    {isID ? `Halo, ${userName} 👋` : `Hello, ${userName} 👋`}
                  </h1>
                  <p className="text-[calc(11.5*var(--u))] font-normal text-white/80 mt-[calc(3*var(--u))] leading-tight truncate">
                    {isID
                      ? 'Ringkasan keuanganmu bulan ini.'
                      : 'Your monthly finance summary.'}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="relative px-[calc(16*var(--u))] -mt-[calc(77*var(--u))]">
            <SkeletonSection
              isLoading={showSkeleton}
              hasData={!showSkeleton}
              fallback={<SkeletonBalance showSummaryRow />}
            >
              <div className="bg-white rounded-[calc(10*var(--u))] p-[calc(16*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
                <div className="flex items-start justify-between gap-[calc(8*var(--u))]">
                  <div>
                    <div className="flex items-center gap-[calc(6*var(--u))]">
                      <p className="text-[calc(10.5*var(--u))] font-medium tracking-[0.01em] text-[#64748B]">
                        {t.beranda.totalBalance}
                      </p>
                      <button
                        type="button"
                        onClick={toggleHideAmounts}
                        aria-label={
                          hideAmounts
                            ? isID
                              ? 'Tampilkan nominal'
                              : 'Show amounts'
                            : isID
                              ? 'Sembunyikan nominal'
                              : 'Hide amounts'
                        }
                        aria-pressed={hideAmounts}
                        className="relative w-[calc(24*var(--u))] h-[calc(24*var(--u))] -my-[calc(4*var(--u))] rounded-full text-[#64748B] hover:bg-[#FAFAFA] active:bg-[#E2E8F0]/70 flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                      >
                        <Eye
                          className={`absolute w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] transition-[opacity,transform] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            hideAmounts
                              ? 'opacity-0 scale-75 -rotate-12'
                              : 'opacity-100 scale-100 rotate-0'
                          }`}
                          strokeWidth={2.1}
                        />
                        <EyeOff
                          className={`absolute w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] transition-[opacity,transform] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            hideAmounts
                              ? 'opacity-100 scale-100 rotate-0'
                              : 'opacity-0 scale-75 rotate-12'
                          }`}
                          strokeWidth={2.1}
                        />
                      </button>
                    </div>
                    <p className="text-[calc(24*var(--u))] font-bold text-[#0F172A] tracking-[-0.03em] leading-tight mt-[calc(4*var(--u))] tabular-nums">
                      <span className={amountMotionClass}>
                        {displayAmount(totalBalance, 'Rp ••••••••')}
                      </span>
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-[calc(3*var(--u))] px-[calc(8*var(--u))] py-[calc(3*var(--u))] rounded-[calc(6*var(--u))] text-[calc(10.5*var(--u))] font-semibold tabular-nums shrink-0 ${
                      isGrowthPositive
                        ? 'bg-[#059669]/[0.09] text-[#059669]'
                        : 'bg-[#BF0B2C]/[0.09] text-[#BF0B2C]'
                    }`}
                  >
                    {isGrowthPositive ? (
                      <ArrowUp
                        className="w-[calc(10.5*var(--u))] h-[calc(10.5*var(--u))]"
                        strokeWidth={2.5}
                      />
                    ) : (
                      <ArrowDown
                        className="w-[calc(10.5*var(--u))] h-[calc(10.5*var(--u))]"
                        strokeWidth={2.5}
                      />
                    )}
                    <span>{growthBadgeText}</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-[calc(10*var(--u))] mt-[calc(14*var(--u))]">
                  {(
                    [
                      {
                        key: 'income',
                        label: t.common.income,
                        amount: monthlyIncome,
                        boxCls: 'bg-[#059669]/[0.06]',
                        iconCls: 'bg-[#059669]/[0.14] text-[#059669]',
                        Icon: ArrowDown
                      },
                      {
                        key: 'expense',
                        label: t.common.expense,
                        amount: monthlyExpense,
                        boxCls: 'bg-[#BF0B2C]/[0.06]',
                        iconCls: 'bg-[#BF0B2C]/[0.14] text-[#BF0B2C]',
                        Icon: ArrowUp
                      }
                    ] as const
                  ).map(({ key, label, amount, boxCls, iconCls, Icon }) => (
                    <div
                      key={key}
                      className={`min-w-0 rounded-[calc(8*var(--u))] ${boxCls} px-[calc(11*var(--u))] py-[calc(10*var(--u))] flex items-center gap-[calc(9*var(--u))]`}
                    >
                      <span
                        className={`w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-full ${iconCls} flex items-center justify-center shrink-0`}
                      >
                        <Icon
                          className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                          strokeWidth={2.4}
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[calc(10*var(--u))] font-medium text-[#64748B] leading-none">
                          {label}
                        </p>
                        <p className="text-[calc(13*var(--u))] font-semibold tracking-[-0.02em] text-[#0F172A] truncate mt-[calc(4*var(--u))] tabular-nums">
                          <span className={amountMotionClass}>
                            {displayAmount(amount)}
                          </span>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </SkeletonSection>
          </div>
        </section>

        <div className="bg-[#FAFAFA] px-[calc(16*var(--u))] pt-[calc(24*var(--u))] space-y-[calc(24*var(--u))]">
          {/* 2. Rincian Wallet */}
          <section>
            {renderSectionHeader(
              isID ? 'Rincian Wallet' : 'Wallet Breakdown',
              '112px',
              () => {
                triggerHaptic(8);
                onOpenWallets ? onOpenWallets() : onNavigateTab?.('profil');
              }
            )}

            <SkeletonSection
              isLoading={showSkeleton}
              hasData={!showSkeleton}
              fallback={
                <div className="flex gap-[calc(8*var(--u))] overflow-hidden lg:grid lg:grid-cols-3 lg:gap-4">
                  {[1, 2, 3].map((item) => (
                    <SkeletonCard
                      key={item}
                      className="min-w-[calc(150*var(--u))] shrink-0 lg:min-w-0 px-[calc(11*var(--u))] py-[calc(8.5*var(--u))] lg:p-4"
                    >
                      <div className="space-y-[calc(6*var(--u))] lg:space-y-2.5">
                        <div className="flex items-center justify-between gap-[calc(6*var(--u))]">
                          <div className="flex items-center gap-[calc(6*var(--u))] flex-1 min-w-0">
                            <SkeletonAvatar
                              size="sm"
                              shape="rounded"
                              className="!w-[calc(20*var(--sk-u))] !h-[calc(20*var(--sk-u))] lg:!w-6 lg:!h-6"
                            />
                            <SkeletonText width="56%" size="xs" />
                          </div>
                          {item === 1 && <SkeletonText width="36px" size="xs" />}
                        </div>
                        <SkeletonTitle width="78%" size="sm" />
                      </div>
                    </SkeletonCard>
                  ))}
                </div>
              }
            >
              {wallets.length === 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onOpenWallets ? onOpenWallets() : onNavigateTab?.('profil');
                  }}
                  className="w-full bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(13*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
                >
                  <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                    <span className="w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-[calc(9*var(--u))] bg-[#FCECEF] text-[#730217] flex items-center justify-center shrink-0">
                      <Wallet
                        className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                        strokeWidth={2.1}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[calc(13*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] leading-tight truncate">
                        {isID ? 'Belum Ada Wallet' : 'No Wallets Yet'}
                      </p>
                      <p className="text-[calc(11*var(--u))] font-normal text-[#64748B] leading-snug mt-[calc(2*var(--u))] truncate">
                        {isID
                          ? 'Tambahkan rekening, e-wallet, atau tunai.'
                          : 'Add your bank, e-wallet, or cash account.'}
                      </p>
                    </div>
                  </div>
                  <span className="h-[calc(32*var(--u))] px-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] text-white text-[calc(11.5*var(--u))] font-semibold inline-flex items-center gap-[calc(4*var(--u))] shrink-0">
                    <Plus
                      className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]"
                      strokeWidth={2.4}
                    />
                    <span>{isID ? 'Tambah' : 'Add'}</span>
                  </span>
                </button>
              ) : (
                <>
                  <div
                    ref={walletScrollRef}
                    onScroll={handleWalletScroll}
                    className="py-[calc(5*var(--u))] -my-[calc(5*var(--u))] flex gap-[calc(8*var(--u))] overflow-x-auto no-scrollbar snap-x snap-mandatory"
                  >
                    {wallets.map((wallet, idx) => {
                      const FallbackIcon =
                        WALLET_FALLBACK_ICONS[wallet.kind] || Wallet;
                      const iconSrc = resolveWalletImageSrc(wallet);
                      const showLogo = Boolean(
                        iconSrc &&
                          !failedWalletIcons[wallet.id] &&
                          isImagePredecoded(iconSrc)
                      );
                      const statusBadge = getWalletStatusBadge(wallet, idx, isID);

                      return (
                        <button
                          key={wallet.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            onSelectWallet?.(wallet.id);
                          }}
                          className="snap-start min-w-[calc(150*var(--u))] shrink-0 bg-white rounded-[calc(10*var(--u))] px-[calc(11*var(--u))] py-[calc(8.5*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96]"
                        >
                          <div className="flex items-center justify-between gap-[calc(6*var(--u))]">
                            <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                              <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-[calc(6*var(--u))] bg-[#FAFAFA] text-[#0F172A] flex items-center justify-center shrink-0 overflow-hidden">
                                {showLogo && iconSrc ? (
                                  <img
                                    src={iconSrc}
                                    alt={wallet.name}
                                    draggable={false}
                                    decoding="sync"
                                    onError={() =>
                                      setFailedWalletIcons((prev) => ({
                                        ...prev,
                                        [wallet.id]: true
                                      }))
                                    }
                                    className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] object-contain block pointer-events-none select-none"
                                  />
                                ) : (
                                  <FallbackIcon
                                    className="w-[calc(11.5*var(--u))] h-[calc(11.5*var(--u))] text-[#475569]"
                                    strokeWidth={2.2}
                                  />
                                )}
                              </span>
                              <span className="text-[calc(11*var(--u))] font-medium text-[#64748B] leading-tight truncate">
                                {wallet.name}
                              </span>
                            </div>

                            {statusBadge && (
                              <span
                                className={`px-[calc(5.5*var(--u))] py-[calc(2*var(--u))] rounded-[calc(5*var(--u))] text-[calc(9*var(--u))] font-semibold leading-none shrink-0 ${statusBadge.className}`}
                              >
                                {statusBadge.label}
                              </span>
                            )}
                          </div>

                          <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.02em] text-[#0F172A] leading-tight mt-[calc(5.5*var(--u))] truncate tabular-nums">
                            <span className={amountMotionClass}>
                              {displayAmount(wallet.balance)}
                            </span>
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {wallets.length > 1 && (
                    <div className="flex items-center justify-center gap-[calc(5*var(--u))] mt-[calc(8*var(--u))]">
                      {wallets.map((item, idx) => (
                        <span
                          key={item.id}
                          className={`h-[calc(4.5*var(--u))] rounded-full transition-[width,background-color] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            activeWalletDot === idx
                              ? 'w-[calc(14*var(--u))] bg-[#730217]'
                              : 'w-[calc(4.5*var(--u))] bg-[#CBD5E1]'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </SkeletonSection>
          </section>

          {/* 3. Aksi Cepat */}
          <section aria-label={t.beranda.quickActions}>
            {showSkeleton ? (
              <div className="grid grid-cols-4 gap-[calc(4*var(--u))]">
                {[1, 2, 3, 4].map((slot) => (
                  <div
                    key={slot}
                    className="flex flex-col items-center justify-start px-[calc(2*var(--u))]"
                  >
                    <div className="w-[calc(62*var(--u))] h-[calc(62*var(--u))] flex items-center justify-center">
                      <div className="mykas-skeleton w-[calc(50*var(--u))] h-[calc(50*var(--u))] rounded-[calc(14*var(--u))]" />
                    </div>
                    <div className="mt-[calc(4*var(--u))] flex flex-col items-center gap-[calc(4*var(--u))] w-full">
                      <div className="mykas-skeleton h-[calc(9.5*var(--u))] w-[74%] rounded-[calc(4*var(--u))]" />
                      <div className="mykas-skeleton h-[calc(9.5*var(--u))] w-[52%] rounded-[calc(4*var(--u))]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div
                onPointerDown={() => {
                  longPressTriggeredRef.current = false;
                  clearLongPress();
                  longPressTimerRef.current = window.setTimeout(() => {
                    longPressTriggeredRef.current = true;
                    openCustomizeSheet();
                  }, 550);
                }}
                onPointerUp={clearLongPress}
                onPointerLeave={clearLongPress}
                onPointerCancel={clearLongPress}
                className="grid grid-cols-4 gap-[calc(4*var(--u))] mykas-skeleton-reveal"
              >
                {quickActionIds.map((actionId) => {
                  const meta = QUICK_ACTION_META[actionId] || DEFAULT_QUICK_ACTION;
                  const FallbackIcon = meta.FallbackIcon;
                  const imageSizeClass =
                    actionId === 'manage_categories'
                      ? 'w-[calc(66*var(--u))] h-[calc(66*var(--u))]'
                      : actionId === 'financial_report'
                        ? 'w-[calc(60*var(--u))] h-[calc(60*var(--u))]'
                        : 'w-full h-full';

                  return (
                    <button
                      key={actionId}
                      type="button"
                      onClick={() => handleQuickActionTap(actionId)}
                      className="group flex flex-col items-center justify-start text-center px-[calc(2*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94]"
                    >
                      <div className="w-[calc(62*var(--u))] h-[calc(62*var(--u))] p-0 flex items-center justify-center overflow-visible">
                        {!failedQuickActionImages[actionId] ? (
                          <img
                            src={`/images/mykas/beranda/${meta.file}`}
                            alt={meta.label[language]}
                            draggable={false}
                            decoding="sync"
                            onError={() =>
                              setFailedQuickActionImages((prev) => ({
                                ...prev,
                                [actionId]: true
                              }))
                            }
                            className={`${imageSizeClass} object-contain block scale-[1.08] pointer-events-none transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-active:scale-100`}
                          />
                        ) : (
                          <FallbackIcon
                            className="w-[calc(26*var(--u))] h-[calc(26*var(--u))] text-[#730217]"
                            strokeWidth={2}
                          />
                        )}
                      </div>
                      <span className="mt-[calc(2*var(--u))] text-[calc(10.5*var(--u))] font-medium text-[#0F172A] leading-[1.2] line-clamp-2">
                        {meta.label[language]}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 4. Kartu Anggaran Bulan Ini */}
          <SkeletonSection
            isLoading={showSkeleton}
            hasData={!showSkeleton}
            fallback={
              <SkeletonCard className="px-[calc(15*var(--u))] py-[calc(13*var(--u))] lg:p-5">
                <div className="space-y-[calc(10*var(--u))] lg:space-y-3">
                  <SkeletonTitle width="46%" size="sm" />
                  <div className="grid grid-cols-2 gap-[calc(12*var(--u))] lg:gap-4">
                    <div className="space-y-[calc(6*var(--u))]">
                      <SkeletonText width="48px" size="xs" />
                      <SkeletonTitle width="110px" size="md" />
                    </div>
                    <div className="space-y-[calc(6*var(--u))]">
                      <SkeletonText width="74px" size="xs" />
                      <SkeletonText width="96px" size="xs" />
                    </div>
                  </div>
                  <div className="mykas-skeleton h-[calc(14*var(--u))] w-full rounded-full" />
                </div>
              </SkeletonCard>
            }
          >
            <section
              onClick={() => {
                triggerHaptic(10);
                onNavigateTab?.('analisis');
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigateTab?.('analisis');
                }
              }}
              className="bg-[#730217] text-white rounded-[calc(10*var(--u))] px-[calc(15*var(--u))] pt-[calc(14*var(--u))] pb-[calc(13*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] relative overflow-hidden cursor-pointer transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
            >
              <div className="relative z-10 pr-[calc(76*var(--u))] flex items-center gap-[calc(6*var(--u))]">
                <Target
                  className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-white shrink-0"
                  strokeWidth={2.2}
                />
                <h2 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-white leading-none whitespace-nowrap">
                  {isID ? 'Anggaran Bulan Ini' : 'Monthly Budget'}
                </h2>
              </div>

              <div className="relative z-10 mt-[calc(12*var(--u))] pr-[calc(76*var(--u))] flex items-stretch">
                <div className="min-w-[calc(142*var(--u))] pr-[calc(14*var(--u))] flex flex-col justify-center">
                  <p className="text-[calc(11.5*var(--u))] font-semibold text-white/95 leading-none">
                    {isBudgetExceeded
                      ? isID
                        ? 'Melebihi Batas'
                        : 'Over Budget'
                      : isID
                        ? 'Sisa'
                        : 'Remaining'}
                  </p>
                  <p className="text-[calc(21*var(--u))] font-bold tracking-[-0.03em] text-white leading-none mt-[calc(3*var(--u))] tabular-nums whitespace-nowrap">
                    <span className={amountMotionClass}>
                      {isBudgetExceeded
                        ? hideAmounts
                          ? 'Rp ••••••••'
                          : `-${formatIDRCompact(monthlyBudgetSpent - totalBudget)}`
                        : displayAmount(remainingBudget, 'Rp ••••••••')}
                    </span>
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className="w-[1px] self-stretch bg-white/30 shrink-0"
                />

                <div className="min-w-0 pl-[calc(12*var(--u))] flex flex-col justify-center gap-[calc(6.5*var(--u))]">
                  {(
                    [
                      {
                        dotCls: isBudgetExceeded ? 'bg-[#FCA5A5]' : 'bg-[#F28C0F]',
                        label: isID ? 'Terpakai' : 'Spent',
                        value: monthlyBudgetSpent
                      },
                      {
                        dotCls: 'bg-white',
                        label: 'Total',
                        value: totalBudget
                      }
                    ] as const
                  ).map(({ dotCls, label, value }) => (
                    <div
                      key={label}
                      className="flex items-start gap-[calc(6*var(--u))] min-w-0"
                    >
                      <span
                        className={`w-[calc(7*var(--u))] h-[calc(7*var(--u))] rounded-full ${dotCls} shrink-0 mt-[calc(1.5*var(--u))]`}
                      />
                      <div className="min-w-0">
                        <p className="text-[calc(10.5*var(--u))] font-medium text-white/90 leading-none">
                          {label}
                        </p>
                        <p className="text-[calc(10.5*var(--u))] font-bold tracking-[-0.015em] text-white leading-none mt-[calc(2*var(--u))] tabular-nums whitespace-nowrap">
                          <span className={amountMotionClass}>
                            {displayAmount(value)}
                          </span>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {!budgetIllustrationError && (
                <img
                  src={BUDGET_CALENDAR_IMG_SRC}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  decoding="sync"
                  onError={() => setBudgetIllustrationError(true)}
                  className="w-[calc(92*var(--u))] h-[calc(92*var(--u))] p-0 m-0 scale-[1.06] origin-bottom-right absolute -right-[calc(2*var(--u))] bottom-[calc(19*var(--u))] object-contain block pointer-events-none select-none z-0"
                />
              )}

              <div className="relative z-10 mt-[calc(10*var(--u))] flex items-center gap-[calc(10*var(--u))]">
                <div className="relative flex-1 h-[calc(16*var(--u))] rounded-full bg-white/25 overflow-hidden">
                  <div
                    style={{
                      transform: `scaleX(${budgetPercentage / 100})`
                    }}
                    className={`absolute inset-y-0 left-0 w-full rounded-full origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                      isBudgetExceeded ? 'bg-[#EF4444]' : 'bg-[#F28C0F]'
                    }`}
                  />
                </div>
                <span className="min-w-[calc(44*var(--u))] h-[calc(16*var(--u))] px-[calc(8*var(--u))] rounded-full bg-white text-[#730217] text-[calc(10.5*var(--u))] font-bold leading-none tabular-nums flex items-center justify-center shrink-0">
                  {budgetPercentage}%
                </span>
              </div>
            </section>
          </SkeletonSection>

          {/* 5. Transaksi Terbaru */}
          <section>
            {renderSectionHeader(t.beranda.recentTransactions, '128px', () => {
              triggerHaptic(8);
              onNavigateTab?.('riwayat');
            })}

            <SkeletonSection
              isLoading={showSkeleton}
              hasData={!showSkeleton}
              fallback={<SkeletonList count={4} variant="transaction" />}
            >
              {recentTransactions.length === 0 ? (
                <div className="pt-[calc(6*var(--u))] pb-[calc(12*var(--u))] px-[calc(16*var(--u))] flex flex-col items-center justify-center text-center select-none opacity-80">
                  {!emptyTxIllustrationError && (
                    <img
                      src="/images/mykas/beranda/transaksi-terbaru.png"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      decoding="sync"
                      onError={() => setEmptyTxIllustrationError(true)}
                      className="w-[calc(168*var(--u))] h-[calc(132*var(--u))] p-0 -mb-[calc(14*var(--u))] object-contain block pointer-events-none"
                    />
                  )}
                  <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#64748B]">
                    {isID ? 'Belum Ada Transaksi' : 'No Transactions Yet'}
                  </p>
                  <p className="mt-[calc(3*var(--u))] text-[calc(11*var(--u))] font-normal text-[#94A3B8] max-w-[calc(230*var(--u))] leading-snug">
                    {isID
                      ? 'Mulai catat transaksi pertamamu di MyKas.'
                      : 'Start recording your first transaction in MyKas.'}
                  </p>
                </div>
              ) : (
                <div
                  data-inner-scroll="true"
                  className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] px-[calc(14*var(--u))] py-[calc(4*var(--u))] divide-y divide-[#F1F5F9] max-h-[calc(244*var(--u)+3px)] overflow-y-auto no-scrollbar overscroll-y-contain"
                >
                  {recentTransactions.map((tx) => {
                    const customCategory = customCategoryByKey.get(tx.categoryKey);
                    const { imageSrc, iconBg, iconText, Icon: IconComp } =
                      getCategoryVisual(tx.categoryKey, tx.type, customCategory);
                    const isIncome = tx.type === 'income';
                    const isTransfer = tx.type === 'transfer';
                    const showCatImage = Boolean(
                      imageSrc && !failedTxCategoryImages[imageSrc]
                    );
                    const walletLabel =
                      isTransfer && tx.toWalletName
                        ? `${tx.walletName} → ${tx.toWalletName}`
                        : tx.walletName;

                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          onSelectTransaction?.(tx.id);
                        }}
                        className="w-full py-[calc(7.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
                      >
                        <div className="flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1">
                          {showCatImage && imageSrc ? (
                            <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-full bg-[#F1F5F9] p-0 flex items-center justify-center shrink-0 overflow-hidden">
                              <img
                                src={imageSrc}
                                alt={tx.categoryLabel[language]}
                                draggable={false}
                                decoding="sync"
                                onError={() =>
                                  setFailedTxCategoryImages((prev) => ({
                                    ...prev,
                                    [imageSrc]: true
                                  }))
                                }
                                className="w-full h-full object-contain scale-[1.06] pointer-events-none select-none"
                              />
                            </span>
                          ) : (
                            <span
                              className={`w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-full ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
                            >
                              <IconComp
                                className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                                strokeWidth={2.1}
                              />
                            </span>
                          )}

                          <div className="min-w-0">
                            <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] leading-tight truncate">
                              {tx.categoryLabel[language]}
                            </p>
                            <p className="text-[calc(10.5*var(--u))] font-normal text-[#64748B] leading-tight truncate mt-[calc(2*var(--u))]">
                              {formatTxDateLabel(tx.dateISO, isID)}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 max-w-[44%]">
                          <p
                            className={`text-[calc(13.5*var(--u))] font-semibold tracking-[-0.02em] leading-tight tabular-nums truncate ${
                              isIncome
                                ? 'text-[#059669]'
                                : isTransfer
                                  ? 'text-[#730217]'
                                  : 'text-[#BF0B2C]'
                            }`}
                          >
                            <span className={amountMotionClass}>
                              {`${isIncome ? '+' : isTransfer ? '' : '-'}${displayAmount(tx.amount)}`}
                            </span>
                          </p>
                          <p className="text-[calc(10.5*var(--u))] font-normal text-[#64748B] leading-tight truncate mt-[calc(2*var(--u))]">
                            {walletLabel}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </SkeletonSection>
          </section>
        </div>
      </div>

      {/* Indikator Floating Pull-to-Refresh Maskot MyKas */}
      <div
        aria-hidden={!isIndicatorVisible}
        style={{
          top: 'calc(52 * var(--u) + var(--sat))',
          opacity: isRefreshing
            ? 1
            : isIndicatorVisible
              ? Math.min(1, pullProgress * 1.2)
              : 0,
          transform: `translate3d(0, ${indicatorOffsetY}px, 0) scale(${
            isRefreshing ? 1 : 0.72 + pullProgress * 0.28
          })`,
          transition: isPulling
            ? 'none'
            : 'opacity 280ms cubic-bezier(0.22, 1, 0.36, 1), transform 400ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="absolute inset-x-0 z-30 flex items-center justify-center pointer-events-none will-change-transform"
      >
        <div className="relative w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-full bg-white shadow-[0_4px_14px_rgba(0,0,0,0.20)] flex items-center justify-center">
          <svg
            viewBox="0 0 36 36"
            className={`absolute inset-0 w-full h-full -rotate-90 ${
              isRefreshing ? 'animate-spin' : ''
            }`}
            aria-hidden="true"
          >
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke="rgba(115,2,23,0.14)"
              strokeWidth="2.2"
            />
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke={isRefreshing ? '#F28C0F' : '#730217'}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={
                isRefreshing ? ringCircumference * 0.32 : ringDashOffset
              }
            />
          </svg>
          <img
            src="/images/mykas/mascot/mascot-head.png"
            alt=""
            draggable={false}
            decoding="sync"
            className={`w-[calc(25*var(--u))] h-[calc(25*var(--u))] object-contain pointer-events-none ${
              isRefreshing ? 'animate-mk-breathe' : ''
            }`}
          />
        </div>
      </div>

      {/* Bottom Sheet Pakai Budget (Berkala Belum Lunas + Fleksibel) */}
      <BottomSheet
        open={useBudgetSheetOpen}
        onClose={() => setUseBudgetSheetOpen(false)}
        title={t.budget.useBudget}
      >
        {!hasAnyBudgetPick ? (
          <div className="py-[calc(14*var(--u))] text-center space-y-[calc(8*var(--u))]">
            <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
              {t.budget.emptyUseBudgetTitle}
            </p>
            <p className="text-[calc(11.5*var(--u))] text-[#64748B]">
              {t.budget.emptyUseBudgetDesc}
            </p>
            <button
              type="button"
              onClick={() => {
                setUseBudgetSheetOpen(false);
                onNavigateTab?.('analisis');
              }}
              className="mt-[calc(4*var(--u))] h-[calc(38*var(--u))] px-[calc(16*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] text-white text-[calc(12.5*var(--u))] font-semibold active:scale-95 transition-transform"
            >
              {t.budget.manageBudget}
            </button>
          </div>
        ) : (
          <div className="space-y-[calc(12*var(--u))] pb-[calc(4*var(--u))]">
            {budgetQuickPicks.unpaidRecurring.length > 0 && (
              <div className="space-y-[calc(6*var(--u))]">
                <p className="text-[calc(10.5*var(--u))] font-bold uppercase tracking-[0.04em] text-[#64748B]">
                  {t.budget.recurringUnpaid}
                </p>
                <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
                  {budgetQuickPicks.unpaidRecurring.map((pick) => (
                    <button
                      key={pick.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setUseBudgetSheetOpen(false);
                        onSelectBudgetQuickPick?.(pick);
                      }}
                      className="w-full px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left active:bg-[#FCECEF]"
                    >
                      <div className="min-w-0">
                        <p className="text-[calc(13*var(--u))] font-bold text-[#0F172A] truncate">
                          {pick.name}
                        </p>
                        <p className="text-[calc(10.5*var(--u))] text-[#64748B] truncate">
                          {pick.parentLabel}
                        </p>
                      </div>
                      <span className="h-[calc(28*var(--u))] px-[calc(10*var(--u))] rounded-full bg-[#730217] text-white text-[calc(11*var(--u))] font-semibold tabular-nums flex items-center gap-[calc(4*var(--u))] shrink-0">
                        <Check className="w-[calc(12*var(--u))]" strokeWidth={2.6} />
                        <span>{formatIDRCompact(pick.amountPerCycle)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {budgetQuickPicks.flexible.length > 0 && (
              <div className="space-y-[calc(6*var(--u))]">
                <p className="text-[calc(10.5*var(--u))] font-bold uppercase tracking-[0.04em] text-[#64748B]">
                  {t.budget.flexibleList}
                </p>
                <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
                  {budgetQuickPicks.flexible.map((pick) => {
                    const diff = pick.limit - pick.spent;
                    const isOver = diff < 0;
                    return (
                      <button
                        key={pick.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          setUseBudgetSheetOpen(false);
                          onSelectBudgetQuickPick?.(pick);
                        }}
                        className="w-full px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left active:bg-[#FCECEF]"
                      >
                        <div className="min-w-0">
                          <p className="text-[calc(13*var(--u))] font-bold text-[#0F172A] truncate">
                            {pick.name}
                          </p>
                          <p className="text-[calc(10.5*var(--u))] text-[#64748B] truncate">
                            {pick.parentLabel}
                          </p>
                        </div>
                        <span
                          className={`text-[calc(11*var(--u))] font-semibold tabular-nums shrink-0 ${
                            isOver ? 'text-[#BF0B2C]' : 'text-[#64748B]'
                          }`}
                        >
                          {isOver
                            ? `${t.budget.overBy} ${formatIDRCompact(Math.abs(diff))}`
                            : `${t.budget.remaining} ${formatIDRCompact(diff)}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Bottom Sheet Kustomisasi Aksi Cepat */}
      <CustomizeQuickActionsSheet
        open={customizeOpen}
        onClose={closeCustomizeSheet}
        activeIds={quickActionIds as QuickActionId[]}
        onSave={handleSaveQuickActions}
      />
    </div>
  );
};

export default BerandaPage;
