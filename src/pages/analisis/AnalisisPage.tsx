import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  Film,
  Flag,
  Fuel,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  MoreHorizontal,
  Pencil,
  Plane,
  Plus,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Utensils,
  Wallet,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import {
  SkeletonCard,
  SkeletonList,
  SkeletonSection,
  SkeletonText,
  SkeletonTitle
} from '../../components/skeleton';
import { useBackAction } from '../../lib/back';
import {
  MYKAS_TRANSACTION_CATEGORY_ASSETS,
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { AppLanguage, useAppLanguage } from '../../lib/language';
import {
  readContextPreference,
  triggerHaptic,
  writeContextPreference
} from '../../lib/context';
import {
  CustomCategoryColorKey,
  CustomCategoryItem,
  MYKAS_CUSTOM_CATEGORY_PNG_ASSETS,
  getCustomColorStyle,
  getCustomLegacyIconComponent,
  resolveCustomCategoryImageSrc
} from '../kategori/KelolaKategoriPage';
import {
  MonthlyBudgetPlan,
  MyKasTransaction,
  MyKasWallet
} from '../../types/finance';

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

type AnalisisSectionTab = 'analisis' | 'tujuan';
type CategoryFlowMode = 'expense' | 'income';

export interface FinancialGoalItem {
  id: string;
  name: string;
  iconKey: string;
  targetAmount: number;
  savedAmount: number;
  targetDateISO: string;
  walletId?: string;
  createdAt: number;
  updatedAt: number;
}

interface CategoryStyleMeta {
  imageSrc: string;
  barColor: string;
  iconBg: string;
  iconText: string;
  Icon: IconCompType;
}

export interface AnalisisPageProps {
  transactions: MyKasTransaction[];
  wallets?: MyKasWallet[];
  customCategories?: CustomCategoryItem[];
  monthlyBudget: MonthlyBudgetPlan | null;
  goals?: FinancialGoalItem[];
  isLoading?: boolean;
  isRefreshing?: boolean;
  onSaveBudgetLimit?: (periodKey: string, totalLimit: number) => Promise<void>;
  onSaveGoals?: (goals: FinancialGoalItem[]) => Promise<void> | void;
  onRecordGoalDeposit?: (payload: {
    goal: FinancialGoalItem;
    amount: number;
    walletId?: string;
    deductWallet: boolean;
  }) => Promise<void> | void;
  /** @deprecated Ditangani otomatis oleh Global Back Handler (src/lib/back.ts) via BottomSheet */
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const CUSTOM_CATEGORIES_PREF_KEY = 'mykas_custom_categories_v1';
const CATEGORY_BUDGETS_PREF_KEY = 'mykas_category_budgets_v1';
const FINANCIAL_GOALS_PREF_KEY = 'mykas_financial_goals_v1';
const LOCAL_WALLETS_PREF_KEY = 'local_wallets_v1';
const EXPENSE_ICON_DIR = '/images/mykas/transaksi/pengeluaran/';
const INCOME_ICON_DIR = '/images/mykas/transaksi/pemasukan/';

const OUTLINE_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]';
const PRIMARY_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]';

const CUSTOM_BAR_COLOR_MAP: Record<CustomCategoryColorKey, string> = {
  maroon: 'bg-[#730217]',
  crimson: 'bg-[#BF0B2C]',
  orange: 'bg-[#F97316]',
  amber: 'bg-[#F28C0F]',
  emerald: 'bg-[#10B981]',
  sky: 'bg-[#0284C7]',
  violet: 'bg-[#7C3AED]',
  slate: 'bg-[#64748B]'
};

const EXPENSE_CATEGORY_STYLES: Record<
  string,
  [string, string, string, string, IconCompType]
> = {
  food_drink: ['konsumsi.png', 'bg-[#059669]', 'bg-[#059669]/[0.09]', 'text-[#059669]', Utensils],
  household: ['rumah-tangga.png', 'bg-[#0284C7]', 'bg-[#0284C7]/[0.09]', 'text-[#0284C7]', ShoppingCart],
  shopping: ['belanja.png', 'bg-[#BF0B2C]', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', ShoppingBag],
  transport: ['transportasi.png', 'bg-[#730217]', 'bg-[#730217]/[0.08]', 'text-[#730217]', Fuel],
  bills: ['tagihan.png', 'bg-[#F28C0F]', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', Receipt],
  housing: ['hunian.png', 'bg-[#730217]/80', 'bg-[#730217]/[0.08]', 'text-[#730217]', Home],
  health: ['kesehatan.png', 'bg-[#059669]', 'bg-[#059669]/[0.09]', 'text-[#059669]', HeartPulse],
  entertainment: ['hiburan.png', 'bg-[#9333EA]', 'bg-[#9333EA]/[0.09]', 'text-[#9333EA]', Film],
  travel: ['travel.png', 'bg-[#0284C7]', 'bg-[#0284C7]/[0.09]', 'text-[#0284C7]', Plane],
  education: ['pendidikan.png', 'bg-[#F28C0F]', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', GraduationCap],
  social: ['sosial.png', 'bg-[#BF0B2C]', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', Heart],
  other_expense: ['lainnya.png', 'bg-[#64748B]', 'bg-[#64748B]/[0.09]', 'text-[#64748B]', MoreHorizontal]
};

const INCOME_CATEGORY_STYLES: Record<
  string,
  [string, string, string, string, IconCompType]
> = {
  salary: ['gaji.png', 'bg-[#059669]', 'bg-[#059669]/[0.09]', 'text-[#059669]', ArrowDownLeft],
  bonus: ['bonus.png', 'bg-[#F28C0F]', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', Sparkles],
  business: ['usaha.png', 'bg-[#730217]', 'bg-[#730217]/[0.08]', 'text-[#730217]', TrendingUp],
  investment_return: ['investasi.png', 'bg-[#0284C7]', 'bg-[#0284C7]/[0.09]', 'text-[#0284C7]', TrendingUp],
  gift: ['hadiah.png', 'bg-[#BF0B2C]', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', Heart],
  other_income: ['lainnya.png', 'bg-[#64748B]', 'bg-[#64748B]/[0.09]', 'text-[#64748B]', MoreHorizontal]
};

const GOAL_ICON_PRESETS: ReadonlyArray<{
  key: string;
  label: Record<AppLanguage, string>;
  imageSrc: string;
  FallbackIcon: IconCompType;
}> = [
  {
    key: 'emergency',
    label: { id: 'Dana Darurat', en: 'Emergency Fund' },
    imageSrc: `${EXPENSE_ICON_DIR}kesehatan.png`,
    FallbackIcon: ShieldCheck
  },
  {
    key: 'housing',
    label: { id: 'Hunian / Rumah', en: 'Housing / Home' },
    imageSrc: `${EXPENSE_ICON_DIR}hunian.png`,
    FallbackIcon: Home
  },
  {
    key: 'travel',
    label: { id: 'Liburan', en: 'Vacation' },
    imageSrc: `${EXPENSE_ICON_DIR}travel.png`,
    FallbackIcon: Plane
  },
  {
    key: 'gadget',
    label: { id: 'Gadget', en: 'Gadget' },
    imageSrc: `${EXPENSE_ICON_DIR}gadget.png`,
    FallbackIcon: Sparkles
  },
  {
    key: 'education',
    label: { id: 'Pendidikan', en: 'Education' },
    imageSrc: `${EXPENSE_ICON_DIR}pendidikan.png`,
    FallbackIcon: GraduationCap
  },
  {
    key: 'investment',
    label: { id: 'Investasi', en: 'Investment' },
    imageSrc: `${INCOME_ICON_DIR}investasi.png`,
    FallbackIcon: TrendingUp
  },
  {
    key: 'vehicle',
    label: { id: 'Kendaraan', en: 'Vehicle' },
    imageSrc: `${EXPENSE_ICON_DIR}transportasi.png`,
    FallbackIcon: Fuel
  },
  {
    key: 'gift',
    label: { id: 'Hadiah / Acara', en: 'Gift / Event' },
    imageSrc: `${INCOME_ICON_DIR}hadiah.png`,
    FallbackIcon: Heart
  }
];

const DEFAULT_SAMPLE_GOALS: FinancialGoalItem[] = [
  {
    id: 'goal-dana-darurat',
    name: 'Dana Darurat',
    iconKey: 'emergency',
    targetAmount: 15000000,
    savedAmount: 8500000,
    targetDateISO: '2027-06-30',
    createdAt: 2,
    updatedAt: 2
  },
  {
    id: 'goal-liburan',
    name: 'Liburan Akhir Tahun',
    iconKey: 'travel',
    targetAmount: 5000000,
    savedAmount: 2250000,
    targetDateISO: '2027-03-31',
    createdAt: 1,
    updatedAt: 1
  }
];

const formatIDR = (val: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(val))}`;

const formatNumberID = (val: number): string =>
  val ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val) : '';

const formatCompactShort = (val: number): string => {
  if (val >= 1_000_000) {
    const jt = val / 1_000_000;
    return `${jt % 1 === 0 ? jt.toFixed(0) : jt.toFixed(1).replace('.', ',')}jt`;
  }
  if (val >= 1_000) {
    return `${Math.round(val / 1_000)}rb`;
  }
  return `${val}`;
};

function getRecentMonths(lang: AppLanguage): Array<{
  key: string;
  label: string;
  shortLabel: string;
}> {
  const base = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const dt = new Date(base.getFullYear(), base.getMonth() - i, 1);
    return {
      key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
      label: dt.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
        month: 'long',
        year: 'numeric'
      }),
      shortLabel: dt.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
        month: 'short'
      })
    };
  });
}

function getPreviousPeriodKey(periodKey: string): string {
  const [y, m] = periodKey.split('-').map(Number);
  if (!y || !m) return periodKey;
  const dt = new Date(y, m - 2, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function getDefaultGoalDeadlineISO(): string {
  const dt = new Date();
  dt.setMonth(dt.getMonth() + 6);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatGoalDateDisplay(iso: string, lang: AppLanguage): string {
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (!y || !m || !d) return iso || '-';
  return new Date(y, m - 1, d).toLocaleDateString(
    lang === 'id' ? 'id-ID' : 'en-GB',
    { day: 'numeric', month: 'short', year: 'numeric' }
  );
}

function computeGoalSchedule(goal: FinancialGoalItem) {
  const remaining = Math.max(0, goal.targetAmount - goal.savedAmount);
  const pct =
    goal.targetAmount > 0
      ? Math.min(100, Math.round((goal.savedAmount / goal.targetAmount) * 100))
      : 0;

  const now = new Date();
  const [ty, tm, td] = (goal.targetDateISO || '').split('-').map(Number);
  const targetDate =
    ty && tm && td ? new Date(ty, tm - 1, td, 23, 59, 59) : new Date(now.getTime() + 180 * 86400000);
  const daysLeft = Math.max(
    1,
    Math.ceil((targetDate.getTime() - now.getTime()) / 86400000)
  );
  const monthsLeft = Math.max(1, Math.ceil(daysLeft / 30));

  const createdDt = goal.createdAt > 1_000_000_000 ? new Date(goal.createdAt) : new Date(now.getTime() - 30 * 86400000);
  const totalSpanMs = Math.max(86400000, targetDate.getTime() - createdDt.getTime());
  const elapsedRatio = Math.max(
    0,
    Math.min(1, (now.getTime() - createdDt.getTime()) / totalSpanMs)
  );
  const behindSchedule = remaining > 0 && pct + 8 < Math.round(elapsedRatio * 100);

  return {
    remaining,
    pct,
    daysLeft,
    monthsLeft,
    monthlyNeeded: remaining > 0 ? Math.ceil(remaining / monthsLeft) : 0,
    dailyNeeded: remaining > 0 ? Math.ceil(remaining / daysLeft) : 0,
    isCompleted: remaining <= 0 && goal.targetAmount > 0,
    behindSchedule
  };
}

function getCategoryStyle(
  categoryKey: string,
  mode: CategoryFlowMode,
  customCategory?: CustomCategoryItem
): CategoryStyleMeta {
  if (customCategory) {
    const pngSrc = resolveCustomCategoryImageSrc(customCategory.iconKey);
    const colorStyle = getCustomColorStyle(customCategory.colorKey);
    return {
      imageSrc: pngSrc || '',
      barColor: CUSTOM_BAR_COLOR_MAP[customCategory.colorKey] || 'bg-[#730217]',
      iconBg: colorStyle.bgClass,
      iconText: colorStyle.textClass,
      Icon: getCustomLegacyIconComponent(customCategory.iconKey)
    };
  }
  const table = mode === 'income' ? INCOME_CATEGORY_STYLES : EXPENSE_CATEGORY_STYLES;
  const dir = mode === 'income' ? INCOME_ICON_DIR : EXPENSE_ICON_DIR;
  const hit = table[categoryKey];
  if (hit) {
    return {
      imageSrc: `${dir}${hit[0]}`,
      barColor: hit[1],
      iconBg: hit[2],
      iconText: hit[3],
      Icon: hit[4]
    };
  }
  return {
    imageSrc: `${dir}lainnya.png`,
    barColor: mode === 'income' ? 'bg-[#059669]' : 'bg-[#730217]',
    iconBg: 'bg-[#730217]/[0.08]',
    iconText: 'text-[#730217]',
    Icon: Receipt
  };
}

export const AnalisisPage: React.FC<AnalisisPageProps> = ({
  transactions,
  wallets: controlledWallets,
  customCategories: controlledCustomCategories,
  monthlyBudget,
  goals: controlledGoals,
  isLoading = false,
  isRefreshing = false,
  onSaveBudgetLimit,
  onSaveGoals,
  onRecordGoalDeposit
}) => {
  const { language, t } = useAppLanguage();
  const isID = language === 'id';

  const [sectionTab, setSectionTab] = useState<AnalisisSectionTab>('analisis');
  const [flowMode, setFlowMode] = useState<CategoryFlowMode>('expense');

  const periodOptions = useMemo(() => getRecentMonths(language), [language]);
  const defaultPeriodKey = periodOptions[0].key;

  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>(() =>
    readContextPreference<string>('analisis_period_key', defaultPeriodKey)
  );
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);

  // Anggaran Total & Per Kategori
  const [editBudgetSheetOpen, setEditBudgetSheetOpen] = useState(false);
  const [budgetLimitInput, setBudgetLimitInput] = useState<number>(12000000);
  const [savingBudget, setSavingBudget] = useState(false);
  const [isBudgetInputFocused, setIsBudgetInputFocused] = useState(false);
  const budgetInputRef = useRef<HTMLInputElement | null>(null);

  const [categoryBudgetsByPeriod, setCategoryBudgetsByPeriod] = useState<
    Record<string, Record<string, number>>
  >(() =>
    readContextPreference<Record<string, Record<string, number>>>(
      CATEGORY_BUDGETS_PREF_KEY,
      {}
    )
  );

  // Bottom Sheet Detail Kategori (Rincian Transaksi + Limit Kategori)
  const [inspectCategoryKey, setInspectCategoryKey] = useState<string | null>(null);
  const [catLimitDraft, setCatLimitDraft] = useState<number>(0);

  // Tujuan Finansial (Goals)
  const [localGoals, setLocalGoals] = useState<FinancialGoalItem[]>(() =>
    readContextPreference<FinancialGoalItem[]>(
      FINANCIAL_GOALS_PREF_KEY,
      DEFAULT_SAMPLE_GOALS
    )
  );
  const activeGoals = controlledGoals ?? localGoals;

  const [goalFormOpen, setGoalFormOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalNameInput, setGoalNameInput] = useState('');
  const [goalIconInput, setGoalIconInput] = useState('emergency');
  const [goalTargetInput, setGoalTargetInput] = useState(0);
  const [goalSavedInput, setGoalSavedInput] = useState(0);
  const [goalDeadlineInput, setGoalDeadlineInput] = useState(() =>
    getDefaultGoalDeadlineISO()
  );

  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [goalDeleteConfirm, setGoalDeleteConfirm] = useState(false);
  const [depositAmountInput, setDepositAmountInput] = useState(0);
  const [depositWalletId, setDepositWalletId] = useState('');
  const [deductFromWallet, setDeductFromWallet] = useState(true);

  const [noticeText, setNoticeText] = useState('');
  const noticeTimerRef = useRef<number | null>(null);

  const [failedCategoryImages, setFailedCategoryImages] = useState<
    Record<string, boolean>
  >({});
  const [, setCategoryAssetTick] = useState(0);

  const availableWallets = useMemo(
    () =>
      controlledWallets ??
      readContextPreference<MyKasWallet[]>(LOCAL_WALLETS_PREF_KEY, []),
    [controlledWallets]
  );

  useEffect(() => {
    if (availableWallets.length > 0 && !depositWalletId) {
      setDepositWalletId(availableWallets[0].id);
    }
  }, [availableWallets, depositWalletId]);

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

  // Pre-decode seluruh ikon PNG kategori utama & 22 ikon PNG kategori kustom
  useEffect(() => {
    let active = true;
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

  const showNotice = useCallback((msg: string) => {
    setNoticeText(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNoticeText('');
      noticeTimerRef.current = null;
    }, 2400);
  }, []);

  const blurBudgetInput = useCallback(() => {
    triggerHaptic(8);
    budgetInputRef.current?.blur();
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
    setIsBudgetInputFocused(false);
  }, []);

  // Prioritas 1 Back Handler (LIFO)
  useBackAction(editBudgetSheetOpen && isBudgetInputFocused, blurBudgetInput);
  useBackAction(selectedGoalId !== null && goalDeleteConfirm, () => {
    triggerHaptic(8);
    setGoalDeleteConfirm(false);
  });

  const activePeriod = useMemo(
    () =>
      periodOptions.find((p) => p.key === selectedPeriodKey) || periodOptions[0],
    [periodOptions, selectedPeriodKey]
  );

  const activeCategoryLimits = useMemo(
    () => categoryBudgetsByPeriod[activePeriod.key] || {},
    [activePeriod.key, categoryBudgetsByPeriod]
  );

  const { income, expense, categoryBreakdown, trendSixMonths } = useMemo(() => {
    let totalInc = 0;
    let totalExp = 0;
    const catMap = new Map<
      string,
      {
        key: string;
        label: Record<AppLanguage, string>;
        amount: number;
        txs: MyKasTransaction[];
      }
    >();

    const trendMap = new Map<string, { income: number; expense: number }>();
    periodOptions.forEach((p) => trendMap.set(p.key, { income: 0, expense: 0 }));

    transactions.forEach((tx) => {
      const bucket = trendMap.get(tx.periodKey);
      if (bucket) {
        if (tx.type === 'income') bucket.income += tx.amount;
        if (tx.type === 'expense') bucket.expense += tx.amount;
      }

      if (tx.periodKey !== activePeriod.key) return;
      if (tx.type === 'income') totalInc += tx.amount;
      if (tx.type === 'expense') totalExp += tx.amount;

      if (tx.type === flowMode) {
        const existing = catMap.get(tx.categoryKey);
        if (existing) {
          existing.amount += tx.amount;
          existing.txs.push(tx);
        } else {
          catMap.set(tx.categoryKey, {
            key: tx.categoryKey,
            label: tx.categoryLabel,
            amount: tx.amount,
            txs: [tx]
          });
        }
      }
    });

    const trendSixMonths = [...periodOptions].reverse().map((p) => {
      const stats = trendMap.get(p.key) || { income: 0, expense: 0 };
      return {
        key: p.key,
        shortLabel: p.shortLabel,
        income: stats.income,
        expense: stats.expense
      };
    });

    return {
      income: totalInc,
      expense: totalExp,
      categoryBreakdown: Array.from(catMap.values()).sort(
        (a, b) => b.amount - a.amount
      ),
      trendSixMonths
    };
  }, [transactions, activePeriod.key, flowMode, periodOptions]);

  const totalBudget =
    monthlyBudget && monthlyBudget.periodKey === activePeriod.key
      ? monthlyBudget.totalLimit
      : 12000000;

  const netCashflow = income - expense;
  const netSavings = Math.max(0, netCashflow);
  const savingRate = income > 0 ? Math.round((netSavings / income) * 100) : 0;
  const budgetUsagePct =
    totalBudget > 0
      ? Math.min(100, Math.round((expense / totalBudget) * 100))
      : 0;
  const remainingBudget = Math.max(0, totalBudget - expense);
  const isOverBudget = expense > totalBudget && totalBudget > 0;

  // Batas Harian Aman & Prediksi Akhir Bulan
  const budgetInsights = useMemo(() => {
    const now = new Date();
    const [py, pm] = activePeriod.key.split('-').map(Number);
    const totalDaysInMonth = py && pm ? new Date(py, pm, 0).getDate() : 30;
    const isCurrentMonth =
      py === now.getFullYear() && pm === now.getMonth() + 1;
    const elapsedDays = isCurrentMonth
      ? Math.max(1, now.getDate())
      : totalDaysInMonth;
    const remainingDays = isCurrentMonth
      ? Math.max(1, totalDaysInMonth - now.getDate() + 1)
      : 0;

    const dailyAvg = expense / elapsedDays;
    const projectedTotal = Math.round(dailyAvg * totalDaysInMonth);
    const safeDailyLimit =
      remainingDays > 0 ? Math.floor(remainingBudget / remainingDays) : 0;

    return {
      isCurrentMonth,
      remainingDays,
      safeDailyLimit,
      projectedTotal,
      projectedOver: projectedTotal > totalBudget && totalBudget > 0
    };
  }, [activePeriod.key, expense, remainingBudget, totalBudget]);

  const inspectedCategory = useMemo(
    () =>
      inspectCategoryKey
        ? categoryBreakdown.find((c) => c.key === inspectCategoryKey) || null
        : null,
    [categoryBreakdown, inspectCategoryKey]
  );

  const selectedGoal = useMemo(
    () =>
      selectedGoalId
        ? activeGoals.find((g) => g.id === selectedGoalId) || null
        : null,
    [activeGoals, selectedGoalId]
  );

  const goalsOverview = useMemo(() => {
    let totalTarget = 0;
    let totalSaved = 0;
    let completedCount = 0;
    activeGoals.forEach((g) => {
      totalTarget += g.targetAmount;
      totalSaved += g.savedAmount;
      if (g.targetAmount > 0 && g.savedAmount >= g.targetAmount) {
        completedCount += 1;
      }
    });
    const overallPct =
      totalTarget > 0
        ? Math.min(100, Math.round((totalSaved / totalTarget) * 100))
        : 0;
    return { totalTarget, totalSaved, completedCount, overallPct };
  }, [activeGoals]);

  const showSkeleton = isLoading || isRefreshing;
  const hasBudgetData =
    !showSkeleton && (monthlyBudget !== null || transactions.length > 0);
  const hasTransactionData = !showSkeleton && transactions.length > 0;

  const persistGoals = useCallback(
    async (nextGoals: FinancialGoalItem[]) => {
      if (!controlledGoals) {
        setLocalGoals(nextGoals);
      }
      writeContextPreference(FINANCIAL_GOALS_PREF_KEY, nextGoals);
      await Promise.resolve(onSaveGoals?.(nextGoals));
    },
    [controlledGoals, onSaveGoals]
  );

  const openPeriodSheet = useCallback(() => {
    triggerHaptic(10);
    setPeriodSheetOpen(true);
  }, []);

  const closePeriodSheet = useCallback(() => {
    setPeriodSheetOpen(false);
  }, []);

  const openBudgetSheet = useCallback(() => {
    triggerHaptic(10);
    setBudgetLimitInput(totalBudget);
    setIsBudgetInputFocused(false);
    setEditBudgetSheetOpen(true);
  }, [totalBudget]);

  const closeBudgetSheet = useCallback(() => {
    setIsBudgetInputFocused(false);
    setEditBudgetSheetOpen(false);
  }, []);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (budgetLimitInput <= 0 || savingBudget) return;
    triggerHaptic([12, 25, 12]);
    setSavingBudget(true);
    try {
      await onSaveBudgetLimit?.(activePeriod.key, budgetLimitInput);
      closeBudgetSheet();
      showNotice(
        isID ? 'Target anggaran diperbarui.' : 'Budget limit updated.'
      );
    } finally {
      setSavingBudget(false);
    }
  };

  const handleCopyPreviousCategoryBudgets = () => {
    const prevKey = getPreviousPeriodKey(activePeriod.key);
    const prevLimits = categoryBudgetsByPeriod[prevKey];
    if (!prevLimits || Object.keys(prevLimits).length === 0) {
      triggerHaptic([24, 34, 24]);
      showNotice(
        isID
          ? 'Belum ada batas kategori di bulan sebelumnya.'
          : 'No category limits found in previous month.'
      );
      return;
    }
    triggerHaptic([10, 22, 10]);
    const nextMap = {
      ...categoryBudgetsByPeriod,
      [activePeriod.key]: { ...prevLimits }
    };
    setCategoryBudgetsByPeriod(nextMap);
    writeContextPreference(CATEGORY_BUDGETS_PREF_KEY, nextMap);
    closeBudgetSheet();
    showNotice(
      isID
        ? 'Batas anggaran bulan lalu berhasil disalin.'
        : 'Previous month category budgets copied.'
    );
  };

  const handleSaveCategoryLimit = () => {
    if (!inspectedCategory) return;
    triggerHaptic(10);
    const currentForPeriod = { ...(categoryBudgetsByPeriod[activePeriod.key] || {}) };
    if (catLimitDraft > 0) {
      currentForPeriod[inspectedCategory.key] = catLimitDraft;
    } else {
      delete currentForPeriod[inspectedCategory.key];
    }
    const nextMap = {
      ...categoryBudgetsByPeriod,
      [activePeriod.key]: currentForPeriod
    };
    setCategoryBudgetsByPeriod(nextMap);
    writeContextPreference(CATEGORY_BUDGETS_PREF_KEY, nextMap);
    setInspectCategoryKey(null);
    showNotice(
      catLimitDraft > 0
        ? isID
          ? 'Batas anggaran kategori disimpan.'
          : 'Category budget limit saved.'
        : isID
          ? 'Batas anggaran kategori dihapus.'
          : 'Category budget limit removed.'
    );
  };

  const openCreateGoalSheet = () => {
    triggerHaptic(10);
    setEditingGoalId(null);
    setGoalNameInput('');
    setGoalIconInput('emergency');
    setGoalTargetInput(0);
    setGoalSavedInput(0);
    setGoalDeadlineInput(getDefaultGoalDeadlineISO());
    setGoalFormOpen(true);
  };

  const openEditGoalSheet = (goal: FinancialGoalItem) => {
    triggerHaptic(8);
    setEditingGoalId(goal.id);
    setGoalNameInput(goal.name);
    setGoalIconInput(goal.iconKey || 'emergency');
    setGoalTargetInput(goal.targetAmount);
    setGoalSavedInput(goal.savedAmount);
    setGoalDeadlineInput(goal.targetDateISO || getDefaultGoalDeadlineISO());
    setGoalFormOpen(true);
  };

  const handleSubmitGoalForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = goalNameInput.trim();
    if (cleanName.length < 2 || goalTargetInput <= 0) {
      triggerHaptic([24, 34, 24]);
      return;
    }
    triggerHaptic([10, 24, 12]);
    const now = Date.now();
    const existing = activeGoals.find((g) => g.id === editingGoalId);
    const payload: FinancialGoalItem = existing
      ? {
          ...existing,
          name: cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
          iconKey: goalIconInput,
          targetAmount: goalTargetInput,
          savedAmount: Math.min(goalTargetInput * 2, Math.max(0, goalSavedInput)),
          targetDateISO: goalDeadlineInput,
          updatedAt: now
        }
      : {
          id: `goal-${now}`,
          name: cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
          iconKey: goalIconInput,
          targetAmount: goalTargetInput,
          savedAmount: Math.max(0, goalSavedInput),
          targetDateISO: goalDeadlineInput,
          createdAt: now,
          updatedAt: now
        };

    const nextGoals = existing
      ? activeGoals.map((g) => (g.id === payload.id ? payload : g))
      : [payload, ...activeGoals];
    await persistGoals(nextGoals);
    setGoalFormOpen(false);
    showNotice(
      existing
        ? isID
          ? 'Tujuan finansial diperbarui.'
          : 'Financial goal updated.'
        : isID
          ? 'Tujuan finansial ditambahkan.'
          : 'Financial goal added.'
    );
  };

  const handleDepositToGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGoal || depositAmountInput <= 0) {
      triggerHaptic([24, 34, 24]);
      return;
    }
    triggerHaptic([12, 26, 12]);
    const updatedGoal: FinancialGoalItem = {
      ...selectedGoal,
      savedAmount: selectedGoal.savedAmount + depositAmountInput,
      updatedAt: Date.now()
    };
    const nextGoals = activeGoals.map((g) =>
      g.id === updatedGoal.id ? updatedGoal : g
    );
    await persistGoals(nextGoals);
    await Promise.resolve(
      onRecordGoalDeposit?.({
        goal: updatedGoal,
        amount: depositAmountInput,
        walletId: depositWalletId || undefined,
        deductWallet: deductFromWallet
      })
    );
    setDepositAmountInput(0);
    setSelectedGoalId(null);
    showNotice(
      isID
        ? `+${formatIDR(depositAmountInput)} ditambahkan ke ${selectedGoal.name}`
        : `+${formatIDR(depositAmountInput)} added to ${selectedGoal.name}`
    );
  };

  const handleDeleteGoal = async () => {
    if (!selectedGoal) return;
    triggerHaptic([14, 28, 14]);
    const nextGoals = activeGoals.filter((g) => g.id !== selectedGoal.id);
    await persistGoals(nextGoals);
    setGoalDeleteConfirm(false);
    setSelectedGoalId(null);
    showNotice(isID ? 'Tujuan finansial dihapus.' : 'Financial goal deleted.');
  };

  const maxTrendValue = useMemo(() => {
    let maxVal = 0;
    trendSixMonths.forEach((m) => {
      if (m.income > maxVal) maxVal = m.income;
      if (m.expense > maxVal) maxVal = m.expense;
    });
    return maxVal > 0 ? maxVal : 1;
  }, [trendSixMonths]);

  const totalFlowSum = flowMode === 'income' ? income : expense;

  const cashflowItems = [
    {
      key: 'income',
      label: t.common.income,
      amount: income,
      cardBg: 'bg-[#059669]/[0.06]',
      accentText: 'text-[#059669]',
      Icon: ArrowDownLeft
    },
    {
      key: 'expense',
      label: t.common.expense,
      amount: expense,
      cardBg: 'bg-[#BF0B2C]/[0.06]',
      accentText: 'text-[#BF0B2C]',
      Icon: ArrowUpRight
    }
  ] as const;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="space-y-[calc(24*var(--u))] pb-[calc(16*var(--u))] select-none"
    >
      {/* 0. Segmented Sub-Tab Utama: Analisis vs Tujuan Finansial */}
      <div className="bg-white rounded-[calc(10*var(--u))] p-[calc(4*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] grid grid-cols-2 gap-[calc(4*var(--u))]">
        {(
          [
            {
              key: 'analisis',
              label: isID ? 'Budget & Analisis' : 'Budget & Analytics',
              Icon: Target
            },
            {
              key: 'tujuan',
              label: isID ? 'Tujuan Finansial' : 'Financial Goals',
              Icon: Flag
            }
          ] as const
        ).map(({ key, label, Icon }) => {
          const active = sectionTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (sectionTab === key) return;
                triggerHaptic(8);
                setSectionTab(key);
              }}
              className={`h-[calc(36*var(--u))] px-[calc(10*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-center gap-[calc(6*var(--u))] text-[calc(12.5*var(--u))] font-semibold transition-[transform,background-color,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                active
                  ? 'bg-[#730217] text-white'
                  : 'bg-transparent text-[#64748B] active:bg-[#FAFAFA]'
              }`}
            >
              <Icon
                className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] shrink-0"
                strokeWidth={2.2}
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {sectionTab === 'analisis' ? (
        <>
          {/* 1. Header Periode */}
          <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
            {showSkeleton ? (
              <>
                <div className="space-y-[calc(6*var(--u))] min-w-0">
                  <SkeletonText width="56px" size="xs" />
                  <SkeletonTitle width="132px" size="sm" />
                </div>
                <div className="mykas-skeleton h-[calc(36*var(--u))] w-[calc(132*var(--u))] rounded-[calc(8*var(--u))] shrink-0" />
              </>
            ) : (
              <>
                <div className="min-w-0 mykas-skeleton-reveal">
                  <p className="text-[calc(10.5*var(--u))] font-medium tracking-[0.01em] text-[#64748B]">
                    {t.analisis.period}
                  </p>
                  <h2 className="text-[calc(15.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] capitalize truncate mt-[calc(2*var(--u))]">
                    {activePeriod.label}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={openPeriodSheet}
                  className="h-[calc(36*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center gap-[calc(6*var(--u))] text-[calc(12*var(--u))] font-semibold text-[#0F172A] capitalize shrink-0 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 mykas-skeleton-reveal"
                >
                  <Calendar
                    className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] text-[#730217]"
                    strokeWidth={2.1}
                  />
                  <span>{activePeriod.label}</span>
                  <ChevronDown
                    className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] text-[#64748B]"
                    strokeWidth={2.1}
                  />
                </button>
              </>
            )}
          </div>

          {/* 2. Kartu Budget & Anggaran Bulan Ini + Batas Harian Aman */}
          <SkeletonSection
            isLoading={showSkeleton}
            hasData={hasBudgetData}
            fallback={
              <SkeletonCard className="p-[calc(16*var(--u))]">
                <div className="space-y-[calc(12*var(--u))]">
                  <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
                    <SkeletonTitle width="48%" size="sm" />
                    <div className="flex items-center gap-[calc(6*var(--u))]">
                      <div className="mykas-skeleton w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(8*var(--u))]" />
                      <div className="mykas-skeleton w-[calc(42*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))]" />
                    </div>
                  </div>
                  <div className="mykas-skeleton h-[calc(11*var(--u))] w-full rounded-full" />
                  <div className="grid grid-cols-2 gap-[calc(10*var(--u))] pt-[calc(2*var(--u))]">
                    <div className="mykas-skeleton h-[calc(58*var(--u))] rounded-[calc(8*var(--u))]" />
                    <div className="mykas-skeleton h-[calc(58*var(--u))] rounded-[calc(8*var(--u))]" />
                  </div>
                </div>
              </SkeletonCard>
            }
          >
            <section className="bg-[#730217] text-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(16*var(--u))] space-y-[calc(12*var(--u))]">
              <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
                <div className="flex items-center gap-[calc(7*var(--u))] min-w-0">
                  <Target
                    className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] shrink-0"
                    strokeWidth={2.2}
                  />
                  <h3 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] truncate">
                    {isID ? 'Status Anggaran' : 'Budget Status'}
                  </h3>
                </div>

                <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
                  {onSaveBudgetLimit && (
                    <button
                      type="button"
                      onClick={openBudgetSheet}
                      aria-label={isID ? 'Atur Anggaran' : 'Edit Budget'}
                      className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(8*var(--u))] bg-white/15 text-white flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                    >
                      <Edit3 className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" />
                    </button>
                  )}
                  <span className="px-[calc(8.5*var(--u))] py-[calc(3*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#0F172A] text-[calc(11*var(--u))] font-semibold tabular-nums">
                    {budgetUsagePct}%
                  </span>
                </div>
              </div>

              <div className="relative h-[calc(11*var(--u))] rounded-full bg-white/20 overflow-hidden">
                <div
                  style={{ transform: `scaleX(${budgetUsagePct / 100})` }}
                  className={`absolute inset-y-0 left-0 w-full rounded-full origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                    isOverBudget ? 'bg-[#EF4444]' : 'bg-[#F28C0F]'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-[calc(10*var(--u))] pt-[calc(2*var(--u))]">
                {[
                  {
                    label: isID ? 'Terpakai' : 'Spent',
                    amount: expense
                  },
                  {
                    label: isID
                      ? `Sisa dari ${formatIDR(totalBudget)}`
                      : `Left of ${formatIDR(totalBudget)}`,
                    amount: remainingBudget
                  }
                ].map((stat, idx) => (
                  <div
                    key={idx}
                    className="rounded-[calc(8*var(--u))] bg-white/12 p-[calc(11*var(--u))] min-w-0"
                  >
                    <p className="text-[calc(10*var(--u))] font-medium text-white/80 truncate leading-none">
                      {stat.label}
                    </p>
                    <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.02em] mt-[calc(5*var(--u))] truncate tabular-nums">
                      {formatIDR(stat.amount)}
                    </p>
                  </div>
                ))}
              </div>

              {/* Batas Harian Aman & Estimasi Akhir Bulan */}
              <div className="rounded-[calc(8*var(--u))] bg-white/10 px-[calc(11*var(--u))] py-[calc(9*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-[calc(11*var(--u))]">
                <div className="min-w-0">
                  <p className="text-white/75 leading-tight">
                    {budgetInsights.isCurrentMonth
                      ? isID
                        ? `Batas aman (${budgetInsights.remainingDays} hari tersisa)`
                        : `Safe daily (${budgetInsights.remainingDays} days left)`
                      : isID
                        ? 'Total akhir periode'
                        : 'Period ending total'}
                  </p>
                  <p className="font-semibold text-white tabular-nums mt-[calc(2*var(--u))]">
                    {budgetInsights.isCurrentMonth
                      ? isOverBudget
                        ? isID
                          ? 'Anggaran sudah terlampaui'
                          : 'Budget exceeded'
                        : `${formatIDR(budgetInsights.safeDailyLimit)} / ${isID ? 'hari' : 'day'}`
                      : formatIDR(expense)}
                  </p>
                </div>

                {budgetInsights.isCurrentMonth && expense > 0 && (
                  <div className="text-right shrink-0">
                    <p className="text-white/75 leading-tight">
                      {isID ? 'Estimasi akhir bulan' : 'Month-end forecast'}
                    </p>
                    <p
                      className={`font-semibold tabular-nums mt-[calc(2*var(--u))] ${
                        budgetInsights.projectedOver
                          ? 'text-[#FDE68A]'
                          : 'text-white'
                      }`}
                    >
                      {formatIDR(budgetInsights.projectedTotal)}
                    </p>
                  </div>
                )}
              </div>
            </section>
          </SkeletonSection>

          {/* 3. Kartu Ringkasan Arus Kas & Rasio Tabungan */}
          <section>
            <div className="flex items-center justify-between gap-[calc(8*var(--u))] mb-[calc(12*var(--u))]">
              {showSkeleton ? (
                <>
                  <SkeletonTitle width="96px" size="sm" />
                  <div className="mykas-skeleton h-[calc(22*var(--u))] w-[calc(118*var(--u))] rounded-[calc(6*var(--u))] shrink-0" />
                </>
              ) : (
                <>
                  <h3 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] mykas-skeleton-reveal">
                    {t.analisis.cashflow}
                  </h3>
                  <span className="inline-flex items-center gap-[calc(4*var(--u))] px-[calc(8*var(--u))] py-[calc(3*var(--u))] rounded-[calc(6*var(--u))] bg-[#059669]/[0.09] text-[#059669] text-[calc(10.5*var(--u))] font-semibold tabular-nums shrink-0 mykas-skeleton-reveal">
                    <TrendingUp
                      className="w-[calc(12*var(--u))] h-[calc(12*var(--u))]"
                      strokeWidth={2.3}
                    />
                    <span>
                      {t.analisis.savingRate}: {savingRate}%
                    </span>
                  </span>
                </>
              )}
            </div>

            <SkeletonSection
              isLoading={showSkeleton}
              hasData={hasTransactionData}
              fallback={
                <SkeletonCard className="p-[calc(14*var(--u))]">
                  <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                    <div className="mykas-skeleton h-[calc(58*var(--u))] rounded-[calc(8*var(--u))]" />
                    <div className="mykas-skeleton h-[calc(58*var(--u))] rounded-[calc(8*var(--u))]" />
                  </div>
                </SkeletonCard>
              }
            >
              <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(14*var(--u))] space-y-[calc(10*var(--u))]">
                <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                  {cashflowItems.map(
                    ({ key, label, amount, cardBg, accentText, Icon }) => (
                      <div
                        key={key}
                        className={`p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] ${cardBg} space-y-[calc(4*var(--u))] min-w-0`}
                      >
                        <div
                          className={`flex items-center gap-[calc(5*var(--u))] ${accentText} text-[calc(10.5*var(--u))] font-medium`}
                        >
                          <Icon
                            className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] shrink-0"
                            strokeWidth={2.3}
                          />
                          <span className="truncate">{label}</span>
                        </div>
                        <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.02em] text-[#0F172A] truncate tabular-nums">
                          {formatIDR(amount)}
                        </p>
                      </div>
                    )
                  )}
                </div>

                <div className="rounded-[calc(8*var(--u))] bg-[#FAFAFA] px-[calc(12*var(--u))] py-[calc(9*var(--u))] flex items-center justify-between gap-[calc(8*var(--u))]">
                  <span className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                    {isID ? 'Selisih Bersih Bulan Ini' : 'Monthly Net Cashflow'}
                  </span>
                  <span
                    className={`text-[calc(13*var(--u))] font-bold tabular-nums ${
                      netCashflow >= 0 ? 'text-[#059669]' : 'text-[#BF0B2C]'
                    }`}
                  >
                    {netCashflow >= 0 ? '+' : '-'}
                    {formatIDR(Math.abs(netCashflow))}
                  </span>
                </div>
              </div>
            </SkeletonSection>
          </section>

          {/* 4. Grafik Tren 6 Bulan Terakhir */}
          {!showSkeleton && transactions.length > 0 && (
            <section>
              <div className="flex items-center justify-between gap-[calc(8*var(--u))] mb-[calc(12*var(--u))]">
                <h3 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
                  {isID ? 'Tren 6 Bulan Terakhir' : '6-Month Trend'}
                </h3>
                <div className="flex items-center gap-[calc(10*var(--u))] text-[calc(10.5*var(--u))] font-medium text-[#64748B]">
                  <span className="inline-flex items-center gap-[calc(4*var(--u))]">
                    <span className="w-[calc(7*var(--u))] h-[calc(7*var(--u))] rounded-full bg-[#059669]" />
                    {isID ? 'Masuk' : 'In'}
                  </span>
                  <span className="inline-flex items-center gap-[calc(4*var(--u))]">
                    <span className="w-[calc(7*var(--u))] h-[calc(7*var(--u))] rounded-full bg-[#730217]" />
                    {isID ? 'Keluar' : 'Out'}
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(14*var(--u))]">
                <div className="grid grid-cols-6 gap-[calc(6*var(--u))] items-end h-[calc(112*var(--u))]">
                  {trendSixMonths.map((item) => {
                    const isSelectedMonth = item.key === activePeriod.key;
                    const incPct =
                      item.income > 0
                        ? Math.max(8, Math.round((item.income / maxTrendValue) * 100))
                        : 4;
                    const expPct =
                      item.expense > 0
                        ? Math.max(8, Math.round((item.expense / maxTrendValue) * 100))
                        : 4;

                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          triggerHaptic(6);
                          setSelectedPeriodKey(item.key);
                          writeContextPreference('analisis_period_key', item.key);
                        }}
                        className="h-full flex flex-col items-center justify-end gap-[calc(6*var(--u))] transition-transform active:scale-95"
                      >
                        <div className="w-full flex-1 flex items-end justify-center gap-[calc(3*var(--u))] px-[calc(4*var(--u))]">
                          <span
                            style={{ height: `${incPct}%` }}
                            className={`w-[calc(8*var(--u))] rounded-t-[calc(4*var(--u))] transition-all duration-300 ${
                              item.income > 0 ? 'bg-[#059669]' : 'bg-[#E2E8F0]'
                            }`}
                          />
                          <span
                            style={{ height: `${expPct}%` }}
                            className={`w-[calc(8*var(--u))] rounded-t-[calc(4*var(--u))] transition-all duration-300 ${
                              item.expense > 0 ? 'bg-[#730217]' : 'bg-[#E2E8F0]'
                            }`}
                          />
                        </div>
                        <span
                          className={`text-[calc(10.5*var(--u))] capitalize leading-none ${
                            isSelectedMonth
                              ? 'font-bold text-[#730217]'
                              : 'font-medium text-[#64748B]'
                          }`}
                        >
                          {item.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* 5. Rincian per Kategori (Pengeluaran / Pemasukan + Limit per Kategori) */}
          <section>
            <div className="flex items-center justify-between gap-[calc(8*var(--u))] mb-[calc(12*var(--u))]">
              {showSkeleton ? (
                <SkeletonTitle width="136px" size="sm" />
              ) : (
                <>
                  <h3 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] mykas-skeleton-reveal">
                    {flowMode === 'expense'
                      ? t.analisis.topCategories
                      : isID
                        ? 'Rincian Pemasukan'
                        : 'Income Breakdown'}
                  </h3>

                  <div className="inline-flex rounded-[calc(8*var(--u))] bg-white p-[calc(2.5*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
                    {(
                      [
                        {
                          key: 'expense',
                          label: isID ? 'Keluar' : 'Expense'
                        },
                        {
                          key: 'income',
                          label: isID ? 'Masuk' : 'Income'
                        }
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          if (flowMode === opt.key) return;
                          triggerHaptic(6);
                          setFlowMode(opt.key);
                        }}
                        className={`px-[calc(10*var(--u))] h-[calc(26*var(--u))] rounded-[calc(6*var(--u))] text-[calc(11*var(--u))] font-semibold transition-colors ${
                          flowMode === opt.key
                            ? 'bg-[#730217] text-white'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <SkeletonSection
              isLoading={showSkeleton}
              hasData={hasTransactionData}
              fallback={<SkeletonList count={3} variant="transaction" />}
            >
              {categoryBreakdown.length === 0 ? (
                <div className="py-[calc(22*var(--u))] px-[calc(16*var(--u))] flex flex-col items-center justify-center text-center opacity-80">
                  <span className="w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-full bg-[#F1F5F9] text-[#94A3B8] flex items-center justify-center mb-[calc(8*var(--u))]">
                    <Receipt
                      className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                      strokeWidth={2}
                    />
                  </span>
                  <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#64748B]">
                    {flowMode === 'expense'
                      ? isID
                        ? 'Belum Ada Pengeluaran'
                        : 'No Expenses Yet'
                      : isID
                        ? 'Belum Ada Pemasukan'
                        : 'No Income Yet'}
                  </p>
                  <p className="mt-[calc(3*var(--u))] text-[calc(11*var(--u))] font-normal text-[#94A3B8] max-w-[calc(230*var(--u))] leading-snug">
                    {isID
                      ? 'Belum ada transaksi tercatat pada periode ini.'
                      : 'No transactions recorded in this period.'}
                  </p>
                </div>
              ) : (
                <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(14*var(--u))] space-y-[calc(14*var(--u))]">
                  {categoryBreakdown.map((cat) => {
                    const customCategory = customCategoryByKey.get(cat.key);
                    const {
                      imageSrc,
                      barColor,
                      iconBg,
                      iconText,
                      Icon: IconComp
                    } = getCategoryStyle(cat.key, flowMode, customCategory);

                    const catLimit =
                      flowMode === 'expense' ? activeCategoryLimits[cat.key] || 0 : 0;
                    const hasCatLimit = catLimit > 0;
                    const limitRatio = hasCatLimit
                      ? Math.min(100, Math.round((cat.amount / catLimit) * 100))
                      : 0;
                    const sharePct =
                      totalFlowSum > 0
                        ? Math.min(100, Math.round((cat.amount / totalFlowSum) * 100))
                        : 0;

                    const effectiveBarPct = hasCatLimit ? limitRatio : sharePct;
                    const effectiveBarColor = hasCatLimit
                      ? cat.amount > catLimit
                        ? 'bg-[#BF0B2C]'
                        : limitRatio >= 80
                          ? 'bg-[#F28C0F]'
                          : 'bg-[#059669]'
                      : barColor;

                    const showCatImage = Boolean(
                      imageSrc && !failedCategoryImages[imageSrc]
                    );

                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => {
                          triggerHaptic(8);
                          setInspectCategoryKey(cat.key);
                          setCatLimitDraft(activeCategoryLimits[cat.key] || 0);
                        }}
                        className="w-full text-left space-y-[calc(7*var(--u))] transition-transform active:scale-[0.99]"
                      >
                        <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
                          <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                            {showCatImage ? (
                              <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] p-0 flex items-center justify-center shrink-0 overflow-hidden">
                                <img
                                  src={imageSrc}
                                  alt={cat.label[language]}
                                  draggable={false}
                                  decoding="sync"
                                  onError={() =>
                                    setFailedCategoryImages((prev) => ({
                                      ...prev,
                                      [imageSrc]: true
                                    }))
                                  }
                                  className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
                                />
                              </span>
                            ) : (
                              <span
                                className={`w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
                              >
                                <IconComp
                                  className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                                  strokeWidth={2.1}
                                />
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-[calc(6*var(--u))]">
                                <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate">
                                  {cat.label[language]}
                                </p>
                                {hasCatLimit && (
                                  <span
                                    className={`px-[calc(5.5*var(--u))] py-[calc(1*var(--u))] rounded-[calc(5*var(--u))] text-[calc(9.5*var(--u))] font-semibold shrink-0 ${
                                      cat.amount > catLimit
                                        ? 'bg-[#BF0B2C]/10 text-[#BF0B2C]'
                                        : 'bg-[#730217]/[0.08] text-[#730217]'
                                    }`}
                                  >
                                    {isID ? 'Batas' : 'Limit'}
                                  </span>
                                )}
                              </div>
                              <p className="text-[calc(11*var(--u))] font-normal text-[#64748B] mt-[calc(1.5*var(--u))] tabular-nums truncate">
                                {formatIDR(cat.amount)}
                                {hasCatLimit
                                  ? ` / ${formatCompactShort(catLimit)}`
                                  : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-[calc(4*var(--u))] shrink-0">
                            <span className="text-[calc(12.5*var(--u))] font-semibold text-[#0F172A] tabular-nums">
                              {effectiveBarPct}%
                            </span>
                            <ChevronRight
                              className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] text-[#94A3B8]"
                              strokeWidth={2}
                            />
                          </div>
                        </div>

                        <div className="relative h-[calc(7*var(--u))] rounded-full bg-[#FAFAFA] overflow-hidden">
                          <div
                            style={{
                              transform: `scaleX(${effectiveBarPct / 100})`
                            }}
                            className={`absolute inset-y-0 left-0 w-full rounded-full origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${effectiveBarColor}`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </SkeletonSection>
          </section>
        </>
      ) : (
        /* ================= SUB-TAB: TUJUAN FINANSIAL (GOALS) ================= */
        <>
          {/* 1. Kartu Ringkasan Total Tujuan Finansial */}
          <section className="bg-[#730217] text-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(16*var(--u))] space-y-[calc(12*var(--u))]">
            <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
              <div className="flex items-center gap-[calc(7*var(--u))] min-w-0">
                <Flag
                  className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] shrink-0"
                  strokeWidth={2.2}
                />
                <h2 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] truncate">
                  {isID ? 'Total Dana Tujuan' : 'Total Goal Savings'}
                </h2>
              </div>

              <span className="px-[calc(8.5*var(--u))] py-[calc(3*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#0F172A] text-[calc(11*var(--u))] font-semibold tabular-nums shrink-0">
                {goalsOverview.overallPct}%
              </span>
            </div>

            <div>
              <p className="text-[calc(23*var(--u))] font-bold tracking-[-0.03em] leading-tight tabular-nums">
                {formatIDR(goalsOverview.totalSaved)}
              </p>
              <p className="text-[calc(11*var(--u))] text-white/80 mt-[calc(3*var(--u))] tabular-nums">
                {isID
                  ? `Dari total target ${formatIDR(goalsOverview.totalTarget)} • ${goalsOverview.completedCount}/${activeGoals.length} tercapai`
                  : `Of ${formatIDR(goalsOverview.totalTarget)} target • ${goalsOverview.completedCount}/${activeGoals.length} achieved`}
              </p>
            </div>

            <div className="relative h-[calc(10*var(--u))] rounded-full bg-white/20 overflow-hidden">
              <div
                style={{
                  transform: `scaleX(${goalsOverview.overallPct / 100})`
                }}
                className="absolute inset-y-0 left-0 w-full rounded-full bg-[#F28C0F] origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              />
            </div>
          </section>

          {/* 2. Daftar Tujuan Finansial */}
          <section className="space-y-[calc(12*var(--u))]">
            <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
              <h3 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
                {isID ? 'Daftar Tujuan' : 'Your Goals'}
              </h3>
              <button
                type="button"
                onClick={openCreateGoalSheet}
                className="h-[calc(32*var(--u))] px-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(11.5*var(--u))] font-semibold inline-flex items-center gap-[calc(4*var(--u))] transition-transform active:scale-95"
              >
                <Plus
                  className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                  strokeWidth={2.4}
                />
                <span>{isID ? 'Tujuan Baru' : 'New Goal'}</span>
              </button>
            </div>

            {activeGoals.length === 0 ? (
              <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(20*var(--u))] text-center space-y-[calc(8*var(--u))]">
                <Flag
                  className="w-[calc(26*var(--u))] h-[calc(26*var(--u))] text-[#730217] mx-auto"
                  strokeWidth={2}
                />
                <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A]">
                  {isID
                    ? 'Belum Ada Tujuan Finansial'
                    : 'No Financial Goals Yet'}
                </p>
                <p className="text-[calc(12*var(--u))] text-[#64748B] leading-relaxed">
                  {isID
                    ? 'Buat target dana darurat, liburan, atau DP rumah dan pantau setoran rutinmu.'
                    : 'Create goals for emergency fund, travel, or home down payment and track your progress.'}
                </p>
              </div>
            ) : (
              <div className="space-y-[calc(10*var(--u))]">
                {activeGoals.map((goal) => {
                  const preset =
                    GOAL_ICON_PRESETS.find((p) => p.key === goal.iconKey) ||
                    GOAL_ICON_PRESETS[0];
                  const FallbackIcon = preset.FallbackIcon;
                  const sched = computeGoalSchedule(goal);
                  const showImg = !failedCategoryImages[preset.imageSrc];

                  return (
                    <div
                      key={goal.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        triggerHaptic(8);
                        setGoalDeleteConfirm(false);
                        setDepositAmountInput(
                          sched.monthlyNeeded > 0 ? sched.monthlyNeeded : 100000
                        );
                        setSelectedGoalId(goal.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedGoalId(goal.id);
                        }
                      }}
                      className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(14*var(--u))] space-y-[calc(11*var(--u))] cursor-pointer transition-transform active:scale-[0.985]"
                    >
                      <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
                        <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                          {showImg ? (
                            <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] p-0 flex items-center justify-center shrink-0 overflow-hidden">
                              <img
                                src={preset.imageSrc}
                                alt={goal.name}
                                draggable={false}
                                decoding="sync"
                                onError={() =>
                                  setFailedCategoryImages((prev) => ({
                                    ...prev,
                                    [preset.imageSrc]: true
                                  }))
                                }
                                className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
                              />
                            </span>
                          ) : (
                            <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217]/[0.08] text-[#730217] flex items-center justify-center shrink-0">
                              <FallbackIcon
                                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                                strokeWidth={2}
                              />
                            </span>
                          )}

                          <div className="min-w-0">
                            <p className="text-[calc(14*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] truncate">
                              {goal.name}
                            </p>
                            <p className="text-[calc(11*var(--u))] text-[#64748B] mt-[calc(2*var(--u))] tabular-nums">
                              {isID ? 'Target:' : 'Target:'}{' '}
                              {formatGoalDateDisplay(goal.targetDateISO, language)}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`px-[calc(8*var(--u))] py-[calc(3*var(--u))] rounded-[calc(6*var(--u))] text-[calc(10.5*var(--u))] font-semibold shrink-0 ${
                            sched.isCompleted
                              ? 'bg-[#059669]/[0.10] text-[#059669]'
                              : sched.behindSchedule
                                ? 'bg-[#F28C0F]/[0.15] text-[#B45309]'
                                : 'bg-[#730217]/[0.08] text-[#730217]'
                          }`}
                        >
                          {sched.isCompleted
                            ? isID
                              ? 'Tercapai'
                              : 'Achieved'
                            : sched.behindSchedule
                              ? isID
                                ? 'Perlu Tambah'
                                : 'Behind'
                              : isID
                                ? 'Sesuai Jadwal'
                                : 'On Track'}
                        </span>
                      </div>

                      <div className="space-y-[calc(6*var(--u))]">
                        <div className="flex items-baseline justify-between gap-[calc(8*var(--u))] tabular-nums">
                          <p className="text-[calc(13*var(--u))] font-bold text-[#0F172A]">
                            {formatIDR(goal.savedAmount)}{' '}
                            <span className="text-[calc(11*var(--u))] font-normal text-[#64748B]">
                              / {formatIDR(goal.targetAmount)}
                            </span>
                          </p>
                          <span className="text-[calc(12*var(--u))] font-bold text-[#730217]">
                            {sched.pct}%
                          </span>
                        </div>

                        <div className="relative h-[calc(8*var(--u))] rounded-full bg-[#FAFAFA] overflow-hidden">
                          <div
                            style={{ transform: `scaleX(${sched.pct / 100})` }}
                            className={`absolute inset-y-0 left-0 w-full rounded-full origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                              sched.isCompleted ? 'bg-[#059669]' : 'bg-[#F28C0F]'
                            }`}
                          />
                        </div>
                      </div>

                      {!sched.isCompleted && (
                        <div className="rounded-[calc(8*var(--u))] bg-[#FAFAFA] px-[calc(11*var(--u))] py-[calc(8*var(--u))] flex items-center justify-between gap-[calc(8*var(--u))] text-[calc(11*var(--u))]">
                          <span className="text-[#64748B]">
                            {isID ? 'Saran setoran' : 'Suggested saving'}
                          </span>
                          <span className="font-semibold text-[#0F172A] tabular-nums">
                            {formatIDR(sched.monthlyNeeded)} /{' '}
                            {isID ? 'bulan' : 'mo'}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* Snackbar Notifikasi Ringan Bawah */}
      <div
        aria-live="polite"
        style={{
          bottom: 'calc(94 * var(--u) + var(--sab))',
          transform: noticeText
            ? 'translate3d(0, 0, 0)'
            : 'translate3d(0, 16px, 0)',
          opacity: noticeText ? 1 : 0
        }}
        className="fixed inset-x-0 z-40 flex justify-center px-[calc(16*var(--u))] transition-[transform,opacity] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,opacity] pointer-events-none"
      >
        <div className="w-full max-w-[calc(380*var(--u))] rounded-[calc(10*var(--u))] bg-[#0F172A] text-white px-[calc(14*var(--u))] py-[calc(10*var(--u))] shadow-[0_8px_24px_rgba(15,23,42,0.22)] text-[calc(12.5*var(--u))] font-medium text-center">
          {noticeText}
        </div>
      </div>

      {/* Bottom Sheet Pemilih Periode */}
      <BottomSheet
        open={periodSheetOpen}
        onClose={closePeriodSheet}
        title={t.analisis.period}
      >
        <div className="pb-[calc(4*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
            {periodOptions.map((item) => {
              const active = item.key === activePeriod.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setSelectedPeriodKey(item.key);
                    writeContextPreference('analisis_period_key', item.key);
                    closePeriodSheet();
                  }}
                  className={`w-full px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] capitalize text-left transition-colors duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:opacity-80 ${
                    active
                      ? 'bg-[#F1F5F9] text-[#730217] font-semibold'
                      : 'bg-[#FAFAFA] text-[#0F172A] font-medium'
                  }`}
                >
                  <span className="text-[calc(13.5*var(--u))] leading-snug">
                    {item.label}
                  </span>
                  {active && (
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

      {/* Bottom Sheet Ubah Target Anggaran Bulanan + Salin Bulan Lalu */}
      <BottomSheet
        open={editBudgetSheetOpen}
        onClose={closeBudgetSheet}
        title={
          isID ? 'Atur Total Anggaran Bulanan' : 'Set Monthly Budget Limit'
        }
        subtitle={activePeriod.label}
      >
        <form
          onSubmit={handleSaveBudget}
          className="space-y-[calc(14*var(--u))]"
        >
          <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(14*var(--u))] h-[calc(48*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
            <span className="text-[calc(17*var(--u))] font-bold text-[#0F172A] shrink-0">
              Rp
            </span>
            <input
              ref={budgetInputRef}
              type="text"
              inputMode="numeric"
              value={formatNumberID(budgetLimitInput)}
              onFocus={() => setIsBudgetInputFocused(true)}
              onBlur={() => setIsBudgetInputFocused(false)}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '');
                const num = digits ? Number(digits) : 0;
                if (num <= 999_999_999_999) {
                  setBudgetLimitInput(num);
                }
              }}
              placeholder="0"
              className="w-full bg-transparent text-[calc(18*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] placeholder:text-[#94A3B8] tabular-nums outline-none focus:outline-none select-text"
            />

            {budgetLimitInput > 0 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setBudgetLimitInput(0);
                }}
                aria-label={isID ? 'Batalkan nominal' : 'Clear amount'}
                className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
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
            onClick={handleCopyPreviousCategoryBudgets}
            className="w-full h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] active:bg-[#F1F5F9] text-[#730217] text-[calc(12.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-transform active:scale-[0.98]"
          >
            <Copy
              className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
              strokeWidth={2.1}
            />
            <span>
              {isID
                ? 'Salin Batas Kategori Bulan Lalu'
                : 'Copy Previous Month Category Limits'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                closeBudgetSheet();
              }}
              className={OUTLINE_BTN_CLS}
            >
              {t.common.cancel}
            </button>

            <button
              type="submit"
              disabled={budgetLimitInput <= 0 || savingBudget}
              className={`h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                budgetLimitInput > 0 && !savingBudget
                  ? 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.97]'
                  : 'bg-[#CBD5E1] text-white cursor-not-allowed'
              }`}
            >
              {savingBudget ? t.common.loading : t.common.save}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Bottom Sheet Detail Kategori & Atur Limit Kategori */}
      <BottomSheet
        open={inspectedCategory !== null}
        onClose={() => setInspectCategoryKey(null)}
        title={inspectedCategory?.label[language] || ''}
        subtitle={activePeriod.label}
      >
        {inspectedCategory && (
          <div className="space-y-[calc(14*var(--u))] max-h-[70dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]">
            {/* Atur Batas Anggaran Khusus Kategori (untuk mode Pengeluaran) */}
            {flowMode === 'expense' && (
              <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] p-[calc(12*var(--u))] space-y-[calc(8*var(--u))]">
                <div className="flex items-center justify-between">
                  <span className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]">
                    {isID
                      ? 'Batas Anggaran Kategori'
                      : 'Category Budget Limit'}
                  </span>
                  <span className="text-[calc(11*var(--u))] text-[#64748B]">
                    {isID ? 'Opsional' : 'Optional'}
                  </span>
                </div>

                <div className="flex items-center gap-[calc(8*var(--u))]">
                  <div className="flex-1 flex items-center gap-[calc(6*var(--u))] px-[calc(11*var(--u))] h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E2E8F0] focus-within:border-[#730217]">
                    <span className="text-[calc(13*var(--u))] font-bold text-[#64748B]">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatNumberID(catLimitDraft)}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '');
                        const num = digits ? Number(digits) : 0;
                        if (num <= 999_999_999_999) setCatLimitDraft(num);
                      }}
                      placeholder={isID ? 'Tanpa batas' : 'No limit'}
                      className="w-full bg-transparent text-[calc(13.5*var(--u))] font-bold text-[#0F172A] placeholder:text-[#94A3B8] placeholder:font-normal tabular-nums outline-none focus:outline-none select-text"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveCategoryLimit}
                    className="h-[calc(40*var(--u))] px-[calc(14*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold shrink-0 transition-transform active:scale-95"
                  >
                    {isID ? 'Terapkan' : 'Apply'}
                  </button>
                </div>
              </div>
            )}

            {/* Daftar Transaksi di Kategori Ini */}
            <div className="space-y-[calc(8*var(--u))]">
              <p className="text-[calc(12*var(--u))] font-semibold text-[#64748B]">
                {inspectedCategory.txs.length}{' '}
                {isID ? 'Transaksi pada periode ini' : 'Transactions in period'}
              </p>

              <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60 overflow-hidden">
                {inspectedCategory.txs.map((tx) => (
                  <div
                    key={tx.id}
                    className="px-[calc(13*var(--u))] py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]"
                  >
                    <div className="min-w-0">
                      <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] truncate">
                        {tx.note || inspectedCategory.label[language]}
                      </p>
                      <p className="text-[calc(11*var(--u))] text-[#64748B] truncate mt-[calc(1.5*var(--u))]">
                        {tx.walletName} •{' '}
                        {formatGoalDateDisplay(tx.dateISO, language)}
                      </p>
                    </div>
                    <p
                      className={`text-[calc(13*var(--u))] font-bold tabular-nums shrink-0 ${
                        tx.type === 'income'
                          ? 'text-[#059669]'
                          : 'text-[#BF0B2C]'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatIDR(tx.amount)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Bottom Sheet Detail & Tambah Dana Tujuan Finansial */}
      <BottomSheet
        open={selectedGoal !== null}
        onClose={() => {
          setGoalDeleteConfirm(false);
          setSelectedGoalId(null);
        }}
        title={
          goalDeleteConfirm
            ? isID
              ? 'Konfirmasi'
              : 'Confirmation'
            : selectedGoal?.name || ''
        }
      >
        {selectedGoal &&
          (goalDeleteConfirm ? (
            <div className="space-y-[calc(14*var(--u))] pt-[calc(4*var(--u))]">
              <div className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] p-[calc(14*var(--u))] space-y-[calc(4*var(--u))]">
                <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A]">
                  {isID
                    ? `Hapus tujuan "${selectedGoal.name}"?`
                    : `Delete goal "${selectedGoal.name}"?`}
                </p>
                <p className="text-[calc(12*var(--u))] text-[#64748B] leading-relaxed">
                  {isID
                    ? 'Progres tujuan ini akan dihapus dari daftar. Riwayat transaksi di wallet tetap aman.'
                    : 'This goal progress will be removed. Wallet transaction history remains safe.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setGoalDeleteConfirm(false);
                  }}
                  className={OUTLINE_BTN_CLS}
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteGoal()}
                  className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] active:bg-[#9F1239] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
                >
                  {t.common.delete}
                </button>
              </div>
            </div>
          ) : (
            (() => {
              const sched = computeGoalSchedule(selectedGoal);
              return (
                <form
                  onSubmit={(e) => void handleDepositToGoal(e)}
                  className="space-y-[calc(14*var(--u))] max-h-[74dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]"
                >
                  {/* Ringkasan Simulasi Tujuan */}
                  <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] p-[calc(13*var(--u))] space-y-[calc(8*var(--u))]">
                    <div className="flex justify-between text-[calc(12*var(--u))]">
                      <span className="text-[#64748B]">
                        {isID ? 'Terkumpul' : 'Saved'}
                      </span>
                      <span className="font-bold text-[#0F172A] tabular-nums">
                        {formatIDR(selectedGoal.savedAmount)} /{' '}
                        {formatIDR(selectedGoal.targetAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[calc(12*var(--u))]">
                      <span className="text-[#64748B]">
                        {isID ? 'Sisa Target' : 'Remaining'}
                      </span>
                      <span className="font-semibold text-[#730217] tabular-nums">
                        {formatIDR(sched.remaining)}
                      </span>
                    </div>
                    {!sched.isCompleted && (
                      <div className="flex justify-between text-[calc(12*var(--u))]">
                        <span className="text-[#64748B]">
                          {isID ? 'Rekomendasi Setoran' : 'Recommended'}
                        </span>
                        <span className="font-semibold text-[#059669] tabular-nums">
                          {formatIDR(sched.monthlyNeeded)}/{isID ? 'bln' : 'mo'}{' '}
                          ({formatIDR(sched.dailyNeeded)}/{isID ? 'hr' : 'day'})
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Form Setor Dana 1-Tap */}
                  <div className="space-y-[calc(8*var(--u))]">
                    <p className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]">
                      {isID ? 'Tambah Dana Tujuan' : 'Add Goal Deposit'}
                    </p>

                    <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E2E8F0] focus-within:border-[#730217]">
                      <span className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatNumberID(depositAmountInput)}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '');
                          const num = digits ? Number(digits) : 0;
                          if (num <= 999_999_999_999) {
                            setDepositAmountInput(num);
                          }
                        }}
                        placeholder="0"
                        className="w-full bg-transparent text-[calc(15*var(--u))] font-bold text-[#0F172A] placeholder:text-[#94A3B8] tabular-nums outline-none focus:outline-none select-text"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-[calc(6*var(--u))]">
                      {[100000, 250000, 500000].map((quickAmt) => (
                        <button
                          key={quickAmt}
                          type="button"
                          onClick={() => {
                            triggerHaptic(6);
                            setDepositAmountInput(quickAmt);
                          }}
                          className={`h-[calc(32*var(--u))] rounded-[calc(8*var(--u))] text-[calc(11.5*var(--u))] font-semibold tabular-nums transition-colors ${
                            depositAmountInput === quickAmt
                              ? 'bg-[#730217] text-white'
                              : 'bg-[#FAFAFA] text-[#475569]'
                          }`}
                        >
                          +{formatCompactShort(quickAmt)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sumber Wallet (Jika Tersedia) */}
                  {availableWallets.length > 0 && (
                    <div className="space-y-[calc(8*var(--u))]">
                      <div className="flex items-center justify-between">
                        <span className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]">
                          {isID ? 'Sumber Wallet' : 'Source Wallet'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(6);
                            setDeductFromWallet((prev) => !prev);
                          }}
                          className="text-[calc(11*var(--u))] font-semibold text-[#730217]"
                        >
                          {deductFromWallet
                            ? isID
                              ? 'Potong Saldo Wallet: Aktif'
                              : 'Deduct Wallet: On'
                            : isID
                              ? 'Catat Tanpa Potong Saldo'
                              : 'Record Only'}
                        </button>
                      </div>

                      <div className="flex gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar">
                        {availableWallets.map((w) => {
                          const picked = w.id === depositWalletId;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => {
                                triggerHaptic(6);
                                setDepositWalletId(w.id);
                              }}
                              className={`px-[calc(11*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] text-[calc(12*var(--u))] font-semibold shrink-0 flex items-center gap-[calc(5*var(--u))] transition-colors ${
                                picked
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
                    type="submit"
                    disabled={depositAmountInput <= 0}
                    className={`w-full ${PRIMARY_BTN_CLS} disabled:bg-[#CBD5E1] disabled:cursor-not-allowed`}
                  >
                    {isID ? 'Simpan Setoran' : 'Save Deposit'}
                  </button>

                  <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedGoal;
                        setSelectedGoalId(null);
                        openEditGoalSheet(target);
                      }}
                      className={`${OUTLINE_BTN_CLS} flex items-center justify-center gap-[calc(6*var(--u))]`}
                    >
                      <Pencil className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
                      <span>{isID ? 'Ubah Tujuan' : 'Edit Goal'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        setGoalDeleteConfirm(true);
                      }}
                      className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FDF2F5] active:bg-[#FCECEF] text-[#BF0B2C] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-transform active:scale-[0.98]"
                    >
                      <Trash2 className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
                      <span>{t.common.delete}</span>
                    </button>
                  </div>
                </form>
              );
            })()
          ))}
      </BottomSheet>

      {/* Bottom Sheet Tambah / Ubah Tujuan Finansial */}
      <BottomSheet
        open={goalFormOpen}
        onClose={() => setGoalFormOpen(false)}
        title={
          editingGoalId
            ? isID
              ? 'Ubah Tujuan Finansial'
              : 'Edit Financial Goal'
            : isID
              ? 'Tambah Tujuan Finansial'
              : 'Add Financial Goal'
        }
      >
        <form
          onSubmit={(e) => void handleSubmitGoalForm(e)}
          className="space-y-[calc(13*var(--u))] max-h-[75dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]"
        >
          <div className="space-y-[calc(6*var(--u))]">
            <label
              htmlFor="mk-goal-name"
              className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]"
            >
              {isID ? 'Nama Tujuan' : 'Goal Name'}
            </label>
            <input
              id="mk-goal-name"
              type="text"
              maxLength={32}
              autoCapitalize="sentences"
              value={goalNameInput}
              onChange={(e) => setGoalNameInput(e.target.value)}
              placeholder={
                isID
                  ? 'Contoh: Dana Darurat, DP Rumah'
                  : 'e.g. Emergency Fund, Home Down Payment'
              }
              className="w-full h-[calc(42*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E2E8F0] focus:border-[#730217] text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
            />
          </div>

          <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
            <div className="space-y-[calc(6*var(--u))]">
              <label
                htmlFor="mk-goal-target"
                className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]"
              >
                {isID ? 'Target Nominal' : 'Target Amount'}
              </label>
              <div className="flex items-center gap-[calc(5*var(--u))] px-[calc(10*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E2E8F0] focus-within:border-[#730217]">
                <span className="text-[calc(12.5*var(--u))] font-bold text-[#64748B]">
                  Rp
                </span>
                <input
                  id="mk-goal-target"
                  type="text"
                  inputMode="numeric"
                  value={formatNumberID(goalTargetInput)}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    const num = digits ? Number(digits) : 0;
                    if (num <= 999_999_999_999) setGoalTargetInput(num);
                  }}
                  placeholder="0"
                  className="w-full bg-transparent text-[calc(13.5*var(--u))] font-bold text-[#0F172A] placeholder:text-[#94A3B8] tabular-nums outline-none focus:outline-none select-text"
                />
              </div>
            </div>

            <div className="space-y-[calc(6*var(--u))]">
              <label
                htmlFor="mk-goal-saved"
                className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]"
              >
                {isID ? 'Dana Awal' : 'Initial Saved'}
              </label>
              <div className="flex items-center gap-[calc(5*var(--u))] px-[calc(10*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E2E8F0] focus-within:border-[#730217]">
                <span className="text-[calc(12.5*var(--u))] font-bold text-[#64748B]">
                  Rp
                </span>
                <input
                  id="mk-goal-saved"
                  type="text"
                  inputMode="numeric"
                  value={formatNumberID(goalSavedInput)}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    const num = digits ? Number(digits) : 0;
                    if (num <= 999_999_999_999) setGoalSavedInput(num);
                  }}
                  placeholder="0"
                  className="w-full bg-transparent text-[calc(13.5*var(--u))] font-bold text-[#0F172A] placeholder:text-[#94A3B8] tabular-nums outline-none focus:outline-none select-text"
                />
              </div>
            </div>
          </div>

          <div className="space-y-[calc(6*var(--u))]">
            <label
              htmlFor="mk-goal-date"
              className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]"
            >
              {isID ? 'Target Tanggal Tercapai' : 'Target Date'}
            </label>
            <input
              id="mk-goal-date"
              type="date"
              value={goalDeadlineInput}
              onChange={(e) => setGoalDeadlineInput(e.target.value)}
              className="w-full h-[calc(42*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E2E8F0] focus:border-[#730217] text-[calc(13*var(--u))] text-[#0F172A] tabular-nums outline-none focus:outline-none"
            />
          </div>

          <div className="space-y-[calc(7*var(--u))]">
            <p className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]">
              {isID ? 'Pilih Ikon Tujuan' : 'Choose Goal Icon'}
            </p>
            <div className="grid grid-cols-4 gap-[calc(8*var(--u))]">
              {GOAL_ICON_PRESETS.map((opt) => {
                const picked = goalIconInput === opt.key;
                const FallbackIcon = opt.FallbackIcon;
                const showImg = !failedCategoryImages[opt.imageSrc];
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      setGoalIconInput(opt.key);
                    }}
                    aria-label={opt.label[language]}
                    className={`h-[calc(58*var(--u))] rounded-[calc(10*var(--u))] border flex items-center justify-center transition-colors active:scale-95 ${
                      picked
                        ? 'bg-[#730217]/[0.07] border-[#730217]'
                        : 'bg-[#FAFAFA] border-[#F1F5F9]'
                    }`}
                  >
                    {showImg ? (
                      <span className="w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] p-0 flex items-center justify-center overflow-hidden">
                        <img
                          src={opt.imageSrc}
                          alt={opt.label[language]}
                          draggable={false}
                          decoding="sync"
                          onError={() =>
                            setFailedCategoryImages((prev) => ({
                              ...prev,
                              [opt.imageSrc]: true
                            }))
                          }
                          className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
                        />
                      </span>
                    ) : (
                      <FallbackIcon className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] text-[#730217]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-[calc(10*var(--u))] pt-[calc(4*var(--u))]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setGoalFormOpen(false);
              }}
              className={OUTLINE_BTN_CLS}
            >
              {t.common.cancel}
            </button>

            <button
              type="submit"
              disabled={goalNameInput.trim().length < 2 || goalTargetInput <= 0}
              className={`${PRIMARY_BTN_CLS} disabled:bg-[#CBD5E1] disabled:cursor-not-allowed`}
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};

export default AnalisisPage;
