import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BarChart2,
  Briefcase,
  Car,
  Check,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Film,
  Flag,
  Fuel,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  History,
  Home,
  Laptop,
  Layers,
  MoreHorizontal,
  PiggyBank,
  Plane,
  Plus,
  Receipt,
  RotateCcw,
  ShieldAlert,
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
import { RoutineFrequency, RoutineItem } from '../rutin/PosRutinPage';
import {
  BudgetFrequency,
  BudgetHistoryEntry,
  BudgetTimePattern,
  CategoryBudgetItem,
  FinancialGoal,
  MonthlyBudgetPlan,
  MyKasTransaction,
  MyKasWallet
} from '../../types/finance';

type AnalisisSubTabKey = 'ringkasan' | 'budget' | 'tujuan';
type FlowKindKey = 'expense' | 'income';

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

interface CategoryStyleMeta {
  imageSrc: string;
  hexColor: string;
  barColor: string;
  iconBg: string;
  iconText: string;
  Icon: IconCompType;
}

interface UnifiedBudgetRow {
  id: string;
  categoryKey: string;
  baseCategoryKey: string;
  name: string;
  parentLabel: Record<AppLanguage, string>;
  pattern: BudgetTimePattern;
  frequency: BudgetFrequency;
  amountPerCycle: number;
  limit: number;
  spent: number;
  txCount: number;
  walletId?: string;
  syncedFromRoutine?: boolean;
}

interface OutOfBudgetCategoryGroup {
  categoryKey: string;
  label: Record<AppLanguage, string>;
  total: number;
  count: number;
  transactions: MyKasTransaction[];
}

export interface AnalisisPageProps {
  transactions: MyKasTransaction[];
  wallets?: MyKasWallet[];
  routineItems?: RoutineItem[];
  customCategories?: CustomCategoryItem[];
  hiddenCategoryKeys?: string[];
  monthlyBudget: MonthlyBudgetPlan | null;
  allMonthlyBudgets?: MonthlyBudgetPlan[];
  goals?: FinancialGoal[];
  isLoading?: boolean;
  isRefreshing?: boolean;
  selectedPeriodKey?: string;
  onSelectedPeriodChange?: (periodKey: string) => void;
  periodTriggerSignal?: number;
  exportTriggerSignal?: number;
  onSaveBudgetLimit?: (
    periodKey: string,
    totalLimit: number,
    isCustomTotal?: boolean
  ) => Promise<void>;
  onSaveCategoryBudget?: (
    periodKey: string,
    item: CategoryBudgetItem
  ) => Promise<void>;
  onApplyBudgetItems?: (
    periodKey: string,
    items: CategoryBudgetItem[]
  ) => Promise<void>;
  onSaveGoal?: (goal: FinancialGoal, isNew: boolean) => Promise<void>;
  onDeleteGoal?: (goalId: string) => Promise<void>;
  onDepositGoal?: (payload: {
    goalId: string;
    amount: number;
    walletId?: string;
  }) => Promise<void>;
  /** @deprecated Ditangani otomatis oleh Global Back Handler (src/lib/back.ts) via BottomSheet */
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const ANALISIS_TABS: readonly AnalisisSubTabKey[] = [
  'ringkasan',
  'budget',
  'tujuan'
];
const BUDGET_FREQUENCIES: readonly BudgetFrequency[] = [
  'daily',
  'weekly',
  'biweekly',
  'monthly'
];
const BUDGET_FREQ_MULTIPLIER: Record<BudgetFrequency, number> = {
  daily: 30,
  weekly: 4,
  biweekly: 2,
  monthly: 1
};
const ROUTINE_FREQ_MULTIPLIER: Record<RoutineFrequency, number> = {
  daily: 30,
  weekly: 4,
  biweekly: 2,
  monthly: 1
};

const PAGER_SNAP_MS = 300;
const GOAL_SWIPE_ACTIONS_WIDTH = 128;
const GOAL_SWIPE_OPEN_THRESHOLD = 44;
const CUSTOM_CATEGORIES_PREF_KEY = 'mykas_custom_categories_v1';
const HIDDEN_CATEGORIES_PREF_KEY = 'mykas_hidden_category_keys_v1';
const GOALS_PREF_KEY = 'mykas_financial_goals_v1';
const MANUAL_BUDGET_KEY_PREFIX = 'manual::';
const BUDGET_ITEM_ID_PREFIX = 'bgt::';
const BUDGET_ILLUSTRATION_SRC = '/images/mykas/analisis/analisis-budget.png';
const INSIGHT_TUJUAN_SRC =
  '/images/mykas/tujuan finansial/insight-tujuan.png';
const EXPENSE_ICON_DIR = '/images/mykas/transaksi/pengeluaran/';
const INCOME_ICON_DIR = '/images/mykas/transaksi/pemasukan/';

const UPPERCASE_ACRONYMS = new Set([
  'BCA', 'BNI', 'BRI', 'BSI', 'BTN', 'BJB', 'BNC', 'CIMB', 'OCBC', 'UOB', 'DKI',
  'OVO', 'QRIS', 'ATM', 'VA', 'PLN', 'PDAM', 'BPJS', 'KAI', 'KRL', 'MRT', 'LRT',
  'SPBU', 'BBM', 'STNK', 'SIM', 'PBB', 'PPN', 'PPH', 'NPWP', 'THR', 'DP', 'COD',
  'KPR', 'CC', 'KTA', 'TV', 'AC', 'HP', 'PC', 'USB', 'VIP', 'UMKM', 'RT', 'RW',
  'RS', 'RSUD', 'IGD', 'UGD', 'MCU', 'KTP', 'KK', 'SPP', 'UKT', 'PT', 'CV', 'IPO',
  'RDN', 'SBN', 'ORI', 'SBR', 'USD', 'IDR', 'SGD', 'S1', 'S2', 'S3', 'WIFI'
]);

const CARD_CLS =
  'bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(15*var(--u))]';
const SHEET_LIST_CLS =
  'rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] dark:bg-[#202229] divide-y divide-[#E2E8F0]/60 dark:divide-[#292B33]';
const OUTLINE_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] dark:border-[#E06A7D] bg-white dark:bg-[#191A20] text-[#730217] dark:text-[#E06A7D] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]';
const PRIMARY_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] dark:bg-[#BF0B2C] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]';

const DONUT_SLICE_COLORS = ['#730217', '#F97316', '#F28C0F', '#F4C2C2'];

const CUSTOM_HEX_MAP: Record<CustomCategoryColorKey, string> = {
  maroon: '#730217',
  crimson: '#BF0B2C',
  orange: '#F97316',
  amber: '#F28C0F',
  emerald: '#065F46',
  sky: '#0284C7',
  violet: '#7C3AED',
  slate: '#64748B'
};

const CUSTOM_BAR_COLOR_MAP: Record<CustomCategoryColorKey, string> = {
  maroon: 'bg-[#730217]',
  crimson: 'bg-[#BF0B2C]',
  orange: 'bg-[#F97316]',
  amber: 'bg-[#F28C0F]',
  emerald: 'bg-[#065F46]',
  sky: 'bg-[#0284C7]',
  violet: 'bg-[#7C3AED]',
  slate: 'bg-[#64748B]'
};

const SYSTEM_EXPENSE_META: ReadonlyArray<{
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

const CATEGORY_SPECS: Record<
  string,
  ['exp' | 'inc', string, string, string, string, string, IconCompType]
> = {
  food_drink: ['exp', 'konsumsi.png', '#730217', 'bg-[#059669]', 'bg-[#059669]/[0.09]', 'text-[#059669]', Utensils],
  household: ['exp', 'rumah-tangga.png', '#0284C7', 'bg-[#0284C7]', 'bg-[#0284C7]/[0.09]', 'text-[#0284C7]', ShoppingCart],
  shopping: ['exp', 'belanja.png', '#F97316', 'bg-[#BF0B2C]', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', ShoppingBag],
  transport: ['exp', 'transportasi.png', '#F28C0F', 'bg-[#730217]', 'bg-[#730217]/[0.08]', 'text-[#730217]', Fuel],
  bills: ['exp', 'tagihan.png', '#D97706', 'bg-[#F28C0F]', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', Receipt],
  housing: ['exp', 'hunian.png', '#9F1239', 'bg-[#730217]/80', 'bg-[#730217]/[0.08]', 'text-[#730217]', Home],
  health: ['exp', 'kesehatan.png', '#059669', 'bg-[#059669]', 'bg-[#059669]/[0.09]', 'text-[#059669]', HeartPulse],
  entertainment: ['exp', 'hiburan.png', '#9333EA', 'bg-[#9333EA]', 'bg-[#9333EA]/[0.09]', 'text-[#9333EA]', Film],
  travel: ['exp', 'travel.png', '#0284C7', 'bg-[#0284C7]', 'bg-[#0284C7]/[0.09]', 'text-[#0284C7]', Plane],
  education: ['exp', 'pendidikan.png', '#F59E0B', 'bg-[#F28C0F]', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', GraduationCap],
  social: ['exp', 'sosial.png', '#E11D48', 'bg-[#BF0B2C]', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', Heart],
  other_expense: ['exp', 'lainnya.png', '#F4C2C2', 'bg-[#64748B]', 'bg-[#64748B]/[0.09]', 'text-[#64748B]', MoreHorizontal],
  salary: ['inc', 'gaji.png', '#065F46', 'bg-[#065F46]', 'bg-[#065F46]/[0.09]', 'text-[#065F46]', ArrowDown],
  bonus: ['inc', 'bonus.png', '#F28C0F', 'bg-[#F28C0F]', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', Sparkles],
  business: ['inc', 'usaha.png', '#730217', 'bg-[#730217]', 'bg-[#730217]/[0.08]', 'text-[#730217]', Briefcase],
  investment_return: ['inc', 'investasi.png', '#0284C7', 'bg-[#0284C7]', 'bg-[#0284C7]/[0.09]', 'text-[#0284C7]', TrendingUp],
  gift: ['inc', 'hadiah.png', '#BF0B2C', 'bg-[#BF0B2C]', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', Gift],
  other_income: ['inc', 'lainnya.png', '#64748B', 'bg-[#64748B]', 'bg-[#64748B]/[0.09]', 'text-[#64748B]', MoreHorizontal]
};

const GOAL_ICON_RULES: ReadonlyArray<{
  pattern: RegExp;
  Icon: IconCompType;
  bgClass: string;
  textClass: string;
}> = [
  {
    pattern: /darurat|emergency|jaga|cadangan/i,
    Icon: ShieldAlert,
    bgClass: 'bg-[#FDF2F5] dark:bg-[#3B1720]',
    textClass: 'text-[#BF0B2C] dark:text-[#F07178]'
  },
  {
    pattern: /libur|vacation|travel|wisata|pantai|jalan|umroh|haji/i,
    Icon: Plane,
    bgClass: 'bg-[#FDF2F5] dark:bg-[#3B1720]',
    textClass: 'text-[#0284C7] dark:text-[#69A7F5]'
  },
  {
    pattern: /laptop|macbook|pc|komputer|hp|gadget|iphone|kamera/i,
    Icon: Laptop,
    bgClass: 'bg-[#FDF2F5] dark:bg-[#3B1720]',
    textClass: 'text-[#7C3AED] dark:text-[#C4B5FD]'
  },
  {
    pattern: /rumah|hunian|kpr|kos|apartemen|renov/i,
    Icon: Home,
    bgClass: 'bg-[#FDF2F5] dark:bg-[#3B1720]',
    textClass: 'text-[#730217] dark:text-[#E06A7D]'
  },
  {
    pattern: /mobil|motor|kendaraan|vespa|sepeda/i,
    Icon: Car,
    bgClass: 'bg-[#FDF2F5] dark:bg-[#3B1720]',
    textClass: 'text-[#D97706] dark:text-[#F2B84B]'
  },
  {
    pattern: /nikah|wedding|keluarga|anak/i,
    Icon: Heart,
    bgClass: 'bg-[#FDF2F5] dark:bg-[#3B1720]',
    textClass: 'text-[#BF0B2C] dark:text-[#F07178]'
  },
  {
    pattern: /kuliah|sekolah|pendidikan|kursus|beasiswa/i,
    Icon: GraduationCap,
    bgClass: 'bg-[#FDF2F5] dark:bg-[#3B1720]',
    textClass: 'text-[#065F46] dark:text-[#4CCB82]'
  }
];

function getGoalIconMeta(title: string): {
  Icon: IconCompType;
  bgClass: string;
  textClass: string;
} {
  const matched = GOAL_ICON_RULES.find((rule) => rule.pattern.test(title));
  if (matched) {
    return {
      Icon: matched.Icon,
      bgClass: matched.bgClass,
      textClass: matched.textClass
    };
  }
  return {
    Icon: PiggyBank,
    bgClass: 'bg-[#FDF2F5] dark:bg-[#3B1720]',
    textClass: 'text-[#730217] dark:text-[#E06A7D]'
  };
}

function formatSmartTitleCase(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[A-Za-zÀ-ÖØ-öø-ÿ0-9]+/g, (word) => {
    const upper = word.toUpperCase();
    if (UPPERCASE_ACRONYMS.has(upper)) return upper;
    if (word.length >= 2 && word === upper && /[A-Z]/.test(word)) return word;
    return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
  });
}

const formatIDR = (val: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(
    Math.max(0, Math.round(val))
  )}`;

const formatNumberID = (num: number): string =>
  num ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num) : '';

function parseBaseCategoryKey(key: string): string {
  if (key.startsWith(MANUAL_BUDGET_KEY_PREFIX) || key.startsWith(BUDGET_ITEM_ID_PREFIX)) {
    const parts = key.split('::');
    return parts[1] || 'other_expense';
  }
  return key;
}

function buildBudgetItemKey(baseCategoryKey: string): string {
  return `${BUDGET_ITEM_ID_PREFIX}${baseCategoryKey}::${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function formatPeriodLabel(periodKey: string, lang: AppLanguage): string {
  const [y, m] = periodKey.split('-').map(Number);
  const dt = new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
  return dt.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    month: 'long',
    year: 'numeric'
  });
}

function formatAxisShort(val: number, isID: boolean): string {
  if (val <= 0) return '0';
  if (val >= 1_000_000) {
    const jt = Math.round((val / 1_000_000) * 10) / 10;
    const formatted = Number.isInteger(jt)
      ? String(jt)
      : jt.toFixed(1).replace('.', ',');
    return `${formatted} ${isID ? 'jt' : 'M'}`;
  }
  return `${Math.round(val / 1000)} ${isID ? 'rb' : 'K'}`;
}

function computeNiceScale(rawMax: number): { yMax: number; ticks: number[] } {
  const safeMax = Math.max(rawMax, 500_000);
  const roughStep = safeMax / 5;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / magnitude;

  const niceNormalized =
    normalized <= 1
      ? 1
      : normalized <= 2
        ? 2
        : normalized <= 2.5
          ? 2.5
          : normalized <= 5
            ? 5
            : 10;

  const step = niceNormalized * magnitude;
  const intervals = Math.max(4, Math.ceil(safeMax / step));
  const yMax = step * intervals;

  return {
    yMax,
    ticks: Array.from({ length: intervals + 1 }, (_, i) =>
      Math.round(yMax - step * i)
    )
  };
}

function getRecentMonths(lang: AppLanguage): Array<{
  key: string;
  label: string;
  shortLabel: string;
}> {
  const base = new Date();
  const locale = lang === 'id' ? 'id-ID' : 'en-US';
  return Array.from({ length: 6 }, (_, i) => {
    const dt = new Date(base.getFullYear(), base.getMonth() - i, 1);
    return {
      key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
      label: dt.toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
      shortLabel: dt
        .toLocaleDateString(locale, { month: 'short' })
        .replace('.', '')
        .slice(0, 3)
    };
  });
}

function getPreviousMonthMeta(periodKey: string, lang: AppLanguage): {
  key: string;
  shortName: string;
  fullLabel: string;
} {
  const [y, m] = periodKey.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 2, 1);
  const locale = lang === 'id' ? 'id-ID' : 'en-US';
  return {
    key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
    shortName: dt
      .toLocaleDateString(locale, { month: 'short' })
      .replace('.', '')
      .slice(0, 3),
    fullLabel: dt.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
  };
}

function getCategoryStyle(
  categoryKey: string,
  flowType: FlowKindKey,
  customCategory?: CustomCategoryItem
): CategoryStyleMeta {
  const baseKey = parseBaseCategoryKey(categoryKey);
  if (customCategory) {
    const colorStyle = getCustomColorStyle(customCategory.colorKey);
    return {
      imageSrc: resolveCustomCategoryImageSrc(customCategory.iconKey) || '',
      hexColor: CUSTOM_HEX_MAP[customCategory.colorKey] || '#730217',
      barColor: CUSTOM_BAR_COLOR_MAP[customCategory.colorKey] || 'bg-[#730217]',
      iconBg: colorStyle.bgClass,
      iconText: colorStyle.textClass,
      Icon: getCustomLegacyIconComponent(customCategory.iconKey)
    };
  }
  const hit = CATEGORY_SPECS[baseKey];
  if (hit) {
    return {
      imageSrc: `${hit[0] === 'inc' ? INCOME_ICON_DIR : EXPENSE_ICON_DIR}${hit[1]}`,
      hexColor: hit[2],
      barColor: hit[3],
      iconBg: hit[4],
      iconText: hit[5],
      Icon: hit[6]
    };
  }
  return {
    imageSrc: `${flowType === 'income' ? INCOME_ICON_DIR : EXPENSE_ICON_DIR}lainnya.png`,
    hexColor: '#730217',
    barColor: 'bg-[#730217]',
    iconBg: 'bg-[#730217]/[0.08]',
    iconText: 'text-[#730217]',
    Icon: Receipt
  };
}

function buildSmoothSvgPath(
  points: Array<{ x: number; y: number }>,
  minY: number,
  maxY: number
): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  const clampY = (val: number) => Math.max(minY, Math.min(maxY, val));
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

interface SwipeableGoalRowProps {
  goal: FinancialGoal;
  isID: boolean;
  isOpen: boolean;
  onOpenSwipe: (goalId: string) => void;
  onCloseSwipe: () => void;
  onDeposit: (goal: FinancialGoal) => void;
  onEdit: (goal: FinancialGoal) => void;
  onDelete: (goal: FinancialGoal) => void;
}

const SwipeableGoalRow: React.FC<SwipeableGoalRowProps> = ({
  goal,
  isID,
  isOpen,
  onOpenSwipe,
  onCloseSwipe,
  onDeposit,
  onEdit,
  onDelete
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

  const currentOffset =
    dragOffset !== null ? dragOffset : isOpen ? GOAL_SWIPE_ACTIONS_WIDTH : 0;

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
    if (e.touches.length !== 1) return;
    rowOwnsGestureRef.current = true;
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    baseOffsetRef.current = isOpen ? GOAL_SWIPE_ACTIONS_WIDTH : 0;
    lockAxisRef.current = null;
    didSwipeRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      !rowOwnsGestureRef.current ||
      startXRef.current === null ||
      startYRef.current === null
    ) {
      return;
    }

    const dx = startXRef.current - e.touches[0].clientX;
    const dy = Math.abs(e.touches[0].clientY - startYRef.current);

    if (lockAxisRef.current === null) {
      if (Math.abs(dx) < 8 && dy < 8) return;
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
    const clamped = Math.max(0, Math.min(GOAL_SWIPE_ACTIONS_WIDTH + 14, raw));
    setDragOffset(clamped);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lockAxisRef.current === 'x' && dragOffset !== null) {
      e.stopPropagation();
      const shouldOpen =
        baseOffsetRef.current > 0
          ? dragOffset > GOAL_SWIPE_ACTIONS_WIDTH - GOAL_SWIPE_OPEN_THRESHOLD
          : dragOffset >= GOAL_SWIPE_OPEN_THRESHOLD;

      if (shouldOpen) {
        if (!isOpen) triggerHaptic(8);
        onOpenSwipe(goal.id);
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

  const handleRowClick = () => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    if (isOpen) {
      triggerHaptic(6);
      onCloseSwipe();
      return;
    }
    onDeposit(goal);
  };

  const pct =
    goal.targetAmount > 0
      ? Math.min(100, Math.round((goal.savedAmount / goal.targetAmount) * 100))
      : 0;
  const barScale = goal.savedAmount > 0 ? Math.max(pct / 100, 0.06) : 0;
  const formattedTitle = formatSmartTitleCase(goal.title);
  const { Icon: GoalIcon, bgClass, textClass } = getGoalIconMeta(formattedTitle);

  return (
    <div className="relative overflow-hidden bg-white dark:bg-[#191A20]">
      {actionsMounted && (
        <div
          style={{ width: `${GOAL_SWIPE_ACTIONS_WIDTH}px` }}
          className="absolute top-[1px] bottom-[1px] right-0 flex items-stretch select-none"
        >
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onCloseSwipe();
              onEdit(goal);
            }}
            aria-label={isID ? 'Ubah Tujuan' : 'Edit Goal'}
            className="flex-1 bg-[#F28C0F] active:bg-[#D97706] text-white flex flex-col items-center justify-center gap-[calc(3*var(--u))] transition-colors"
          >
            <Edit3
              className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
              strokeWidth={2.2}
            />
            <span className="text-[calc(10*var(--u))] font-semibold leading-none">
              {isID ? 'Ubah' : 'Edit'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              onCloseSwipe();
              onDelete(goal);
            }}
            aria-label={isID ? 'Hapus Tujuan' : 'Delete Goal'}
            className="flex-1 bg-[#BF0B2C] active:bg-[#991B1B] text-white flex flex-col items-center justify-center gap-[calc(3*var(--u))] transition-colors"
          >
            <Trash2
              className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
              strokeWidth={2.2}
            />
            <span className="text-[calc(10*var(--u))] font-semibold leading-none">
              {isID ? 'Hapus' : 'Delete'}
            </span>
          </button>
        </div>
      )}

      <div
        role="button"
        tabIndex={0}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClick={handleRowClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleRowClick();
          }
        }}
        style={{
          transform: `translate3d(${-currentOffset}px, 0, 0)`,
          transition:
            dragOffset !== null
              ? 'none'
              : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="relative z-10 bg-white dark:bg-[#191A20] px-[calc(15*var(--u))] py-[calc(10.5*var(--u))] flex items-center gap-[calc(11*var(--u))] text-left will-change-transform active:bg-[#FAFAFA] dark:active:bg-[#202229]"
      >
        <span
          className={`w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-[calc(10*var(--u))] ${bgClass} ${textClass} flex items-center justify-center shrink-0`}
        >
          <GoalIcon
            className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
            strokeWidth={2}
          />
        </span>

        <div className="min-w-0 flex-1 space-y-[calc(6.5*var(--u))]">
          <div className="min-w-0">
            <p className="text-[calc(13.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] truncate leading-tight">
              {formattedTitle}
            </p>
            <p className="text-[calc(11*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] tabular-nums truncate mt-[calc(2*var(--u))]">
              {formatIDR(goal.savedAmount)} /{' '}
              {formatNumberID(goal.targetAmount) || '0'}
            </p>
          </div>

          <div className="flex items-center gap-[calc(8*var(--u))]">
            <div className="relative flex-1 h-[calc(18*var(--u))] rounded-full bg-[#E2E8F0]/75 dark:bg-[#292B34] overflow-hidden">
              <div
                style={{ transform: `scaleX(${barScale})` }}
                className="absolute inset-y-0 left-0 w-full rounded-full bg-[#730217] dark:bg-[#BF0B2C] origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              />
            </div>

            <span className="min-w-[calc(42*var(--u))] h-[calc(18*var(--u))] px-[calc(7.5*var(--u))] rounded-full bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] text-[calc(10.5*var(--u))] font-bold tabular-nums leading-none flex items-center justify-center shrink-0">
              {pct}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const AnalisisPage: React.FC<AnalisisPageProps> = ({
  transactions,
  wallets = [],
  routineItems = [],
  customCategories: controlledCustomCategories,
  hiddenCategoryKeys: controlledHiddenCategoryKeys,
  monthlyBudget,
  allMonthlyBudgets,
  goals: controlledGoals,
  isLoading = false,
  isRefreshing = false,
  selectedPeriodKey: controlledPeriodKey,
  onSelectedPeriodChange,
  periodTriggerSignal = 0,
  exportTriggerSignal = 0,
  onSaveBudgetLimit,
  onSaveCategoryBudget,
  onApplyBudgetItems,
  onSaveGoal,
  onDeleteGoal,
  onDepositGoal
}) => {
  const { language, t } = useAppLanguage();
  const isID = language === 'id';

  const [activeSubTab, setActiveSubTab] =
    useState<AnalisisSubTabKey>('ringkasan');
  const periodOptions = useMemo(() => getRecentMonths(language), [language]);
  const [localPeriodKey, setLocalPeriodKey] = useState<string>(
    periodOptions[0].key
  );
  const selectedPeriodKey = controlledPeriodKey ?? localPeriodKey;
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);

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

  const [openSwipeGoalId, setOpenSwipeGoalId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (pagerSnapTimerRef.current !== null) {
        window.clearTimeout(pagerSnapTimerRef.current);
      }
    };
  }, []);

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

  const switchSubTab = useCallback(
    (nextTab: AnalisisSubTabKey) => {
      if (nextTab === activeSubTab) return;
      triggerHaptic(8);
      setOpenSwipeGoalId(null);
      triggerPagerSnapWindow();
      setActiveSubTab(nextTab);
    },
    [activeSubTab, triggerPagerSnapWindow]
  );

  const handleSelectPeriod = useCallback(
    (nextKey: string) => {
      setLocalPeriodKey(nextKey);
      onSelectedPeriodChange?.(nextKey);
    },
    [onSelectedPeriodChange]
  );

  // State Ringkasan
  const [compositionType, setCompositionType] =
    useState<FlowKindKey>('expense');
  const [trendType, setTrendType] = useState<FlowKindKey>('expense');
  const [selectedTrendMonthKey, setSelectedTrendMonthKey] =
    useState<string>(selectedPeriodKey);
  const [selectedCompositionCatKey, setSelectedCompositionCatKey] = useState<
    string | null
  >(null);

  // State Budget Terpadu
  const [editBudgetSheetOpen, setEditBudgetSheetOpen] = useState(false);
  const [budgetLimitInput, setBudgetLimitInput] = useState<number>(0);
  const [savingBudget, setSavingBudget] = useState(false);
  const [isBudgetInputFocused, setIsBudgetInputFocused] = useState(false);
  const [budgetIllustrationError, setBudgetIllustrationError] = useState(false);
  const [insightGoalIllustrationError, setInsightGoalIllustrationError] =
    useState(false);

  // Form Pos Budget (Fleksibel vs Berkala)
  const [budgetItemSheetOpen, setBudgetItemSheetOpen] = useState(false);
  const [editingBudgetRow, setEditingBudgetRow] =
    useState<UnifiedBudgetRow | null>(null);
  const [budgetItemNameInput, setBudgetItemNameInput] = useState('');
  const [budgetItemParentKey, setBudgetItemParentKey] =
    useState<string>('food_drink');
  const [budgetItemPattern, setBudgetItemPattern] =
    useState<BudgetTimePattern>('flexible');
  const [budgetItemFrequency, setBudgetItemFrequency] =
    useState<BudgetFrequency>('monthly');
  const [budgetItemAmountInput, setBudgetItemAmountInput] = useState<number>(0);

  // Riwayat & Pakai Ulang Budget Bulan Sebelumnya
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const [selectedHistoryIds, setSelectedHistoryIds] = useState<Set<string>>(
    () => new Set()
  );
  const [applyingHistory, setApplyingHistory] = useState(false);

  // Pengeluaran Di Luar Budget
  const [outOfBudgetSheetOpen, setOutOfBudgetSheetOpen] = useState(false);

  // State Tujuan Finansial
  const [localGoals, setLocalGoals] = useState<FinancialGoal[]>(() =>
    readContextPreference<FinancialGoal[]>(GOALS_PREF_KEY, [])
  );
  const activeGoals = controlledGoals ?? localGoals;
  const [goalFormOpen, setGoalFormOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalTitleInput, setGoalTitleInput] = useState('');
  const [goalTargetInput, setGoalTargetInput] = useState<number>(0);
  const [goalSavedInput, setGoalSavedInput] = useState<number>(0);
  const [deletingGoal, setDeletingGoal] = useState<FinancialGoal | null>(null);
  const [depositGoalTarget, setDepositGoalTarget] =
    useState<FinancialGoal | null>(null);
  const [depositAmountInput, setDepositAmountInput] = useState<number>(0);
  const [depositWalletId, setDepositWalletId] = useState<string>('');
  const [savingDeposit, setSavingDeposit] = useState(false);

  // State Ekspor Laporan
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
  const [exportFeedback, setExportFeedback] = useState('');
  const prevPeriodSignalRef = useRef(periodTriggerSignal);
  const prevExportSignalRef = useRef(exportTriggerSignal);
  const [failedCategoryImages, setFailedCategoryImages] = useState<
    Record<string, boolean>
  >({});
  const budgetInputRef = useRef<HTMLInputElement | null>(null);

  useBackAction(
    Boolean(openSwipeGoalId) &&
      !periodSheetOpen &&
      !exportSheetOpen &&
      !editBudgetSheetOpen &&
      !budgetItemSheetOpen &&
      !historySheetOpen &&
      !outOfBudgetSheetOpen &&
      !goalFormOpen &&
      !deletingGoal &&
      !depositGoalTarget,
    useCallback(() => setOpenSwipeGoalId(null), [])
  );

  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [wallets]
  );

  useEffect(() => {
    if (periodTriggerSignal !== prevPeriodSignalRef.current) {
      prevPeriodSignalRef.current = periodTriggerSignal;
      if (periodTriggerSignal > 0) setPeriodSheetOpen(true);
    }
  }, [periodTriggerSignal]);

  useEffect(() => {
    if (exportTriggerSignal !== prevExportSignalRef.current) {
      prevExportSignalRef.current = exportTriggerSignal;
      if (exportTriggerSignal > 0) {
        setExportFeedback('');
        setExportSheetOpen(true);
      }
    }
  }, [exportTriggerSignal]);

  useEffect(() => {
    setSelectedTrendMonthKey(selectedPeriodKey);
    setSelectedCompositionCatKey(null);
  }, [selectedPeriodKey]);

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

  useEffect(() => {
    [
      BUDGET_ILLUSTRATION_SRC,
      INSIGHT_TUJUAN_SRC,
      ...MYKAS_TRANSACTION_CATEGORY_ASSETS,
      ...MYKAS_CUSTOM_CATEGORY_PNG_ASSETS
    ].forEach((src) => {
      if (!isImagePredecoded(src)) void preloadAndDecodeImage(src);
    });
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

  useBackAction(editBudgetSheetOpen && isBudgetInputFocused, blurBudgetInput);

  const activePeriod = useMemo(
    () =>
      periodOptions.find((p) => p.key === selectedPeriodKey) || periodOptions[0],
    [periodOptions, selectedPeriodKey]
  );

  const prevMonthMeta = useMemo(
    () => getPreviousMonthMeta(activePeriod.key, language),
    [activePeriod.key, language]
  );

  const resolveParentCategoryLabel = useCallback(
    (baseKey: string, fallback?: Record<AppLanguage, string>): Record<AppLanguage, string> => {
      const custom = customCategoryByKey.get(baseKey);
      if (custom) return { id: custom.name, en: custom.name };
      const sys = SYSTEM_EXPENSE_META.find((s) => s.key === baseKey);
      if (sys) return sys.label;
      if (fallback) return fallback;
      return { id: 'Lainnya', en: 'Others' };
    },
    [customCategoryByKey]
  );

  const getFrequencyLabel = useCallback(
    (freq: BudgetFrequency): string => {
      switch (freq) {
        case 'daily':
          return t.budget.daily;
        case 'weekly':
          return t.budget.weekly;
        case 'biweekly':
          return t.budget.biweekly;
        case 'monthly':
        default:
          return t.budget.monthly;
      }
    },
    [t.budget]
  );

  // Pilih rencana budget untuk periode aktif (dari allMonthlyBudgets bila tersedia, fallback ke monthlyBudget)
  const activePeriodBudgetPlan = useMemo<MonthlyBudgetPlan | null>(() => {
    if (allMonthlyBudgets && allMonthlyBudgets.length > 0) {
      const exact = allMonthlyBudgets.find(
        (p) => p.periodKey === activePeriod.key
      );
      if (exact) return exact;
      if (monthlyBudget?.periodKey === activePeriod.key) return monthlyBudget;
      return null;
    }
    if (monthlyBudget && monthlyBudget.periodKey === activePeriod.key) {
      return monthlyBudget;
    }
    return monthlyBudget;
  }, [allMonthlyBudgets, activePeriod.key, monthlyBudget]);

  // Transaksi periode aktif & periode sebelumnya
  const {
    income,
    expense,
    budgetEligibleExpense,
    prevIncome,
    prevExpense,
    expenseBreakdown,
    incomeBreakdown,
    periodExpenseTxs
  } = useMemo(() => {
    let totalInc = 0;
    let totalExp = 0;
    let totalBudgetEligibleExp = 0;
    let lastInc = 0;
    let lastExp = 0;

    type AggItem = {
      key: string;
      label: Record<AppLanguage, string>;
      amount: number;
      count: number;
    };
    const expMap = new Map<string, AggItem>();
    const incMap = new Map<string, AggItem>();
    const periodExpenses: MyKasTransaction[] = [];

    transactions.forEach((tx) => {
      if (tx.periodKey === prevMonthMeta.key) {
        if (tx.type === 'income') lastInc += tx.amount;
        else if (tx.type === 'expense') lastExp += tx.amount;
        return;
      }
      if (tx.periodKey !== activePeriod.key) return;

      if (tx.type === 'income') {
        totalInc += tx.amount;
        const hit = incMap.get(tx.categoryKey);
        if (hit) {
          hit.amount += tx.amount;
          hit.count += 1;
        } else {
          incMap.set(tx.categoryKey, {
            key: tx.categoryKey,
            label: tx.categoryLabel,
            amount: tx.amount,
            count: 1
          });
        }
      } else if (tx.type === 'expense') {
        totalExp += tx.amount;
        periodExpenses.push(tx);
        const hit = expMap.get(tx.categoryKey);
        if (hit) {
          hit.amount += tx.amount;
          hit.count += 1;
        } else {
          expMap.set(tx.categoryKey, {
            key: tx.categoryKey,
            label: tx.categoryLabel,
            amount: tx.amount,
            count: 1
          });
        }
        if (!tx.excludeFromBudget || tx.budgetItemId || tx.routineId) {
          totalBudgetEligibleExp += tx.amount;
        }
      }
    });

    return {
      income: totalInc,
      expense: totalExp,
      budgetEligibleExpense: totalBudgetEligibleExp,
      prevIncome: lastInc,
      prevExpense: lastExp,
      expenseBreakdown: Array.from(expMap.values()).sort(
        (a, b) => b.amount - a.amount
      ),
      incomeBreakdown: Array.from(incMap.values()).sort(
        (a, b) => b.amount - a.amount
      ),
      periodExpenseTxs: periodExpenses
    };
  }, [transactions, activePeriod.key, prevMonthMeta.key]);

  const netCashflow = income - expense;
  const savingRate =
    income > 0 ? Math.max(0, Math.round((netCashflow / income) * 100)) : 0;
  const incomeDeltaPct =
    prevIncome > 0 ? ((income - prevIncome) / prevIncome) * 100 : null;
  const expenseDeltaPct =
    prevExpense > 0 ? ((expense - prevExpense) / prevExpense) * 100 : null;

  // Ringkasan & Insight Tujuan Finansial
  const goalsSummary = useMemo(() => {
    let totalSaved = 0;
    let totalTarget = 0;
    let overHalfCount = 0;
    let reachedCount = 0;

    activeGoals.forEach((goal) => {
      const saved = Math.max(0, Math.round(goal.savedAmount || 0));
      const target = Math.max(0, Math.round(goal.targetAmount || 0));
      totalSaved += saved;
      totalTarget += target;
      if (target > 0) {
        const ratio = saved / target;
        if (ratio >= 1) reachedCount += 1;
        if (ratio > 0.5) overHalfCount += 1;
      }
    });

    const overallPct =
      totalTarget > 0
        ? Math.min(100, Math.round((totalSaved / totalTarget) * 100))
        : 0;

    return {
      count: activeGoals.length,
      totalSaved,
      totalTarget,
      overallPct,
      overHalfCount,
      reachedCount
    };
  }, [activeGoals]);

  const activeCompositionList =
    compositionType === 'expense' ? expenseBreakdown : incomeBreakdown;
  const activeCompositionTotal =
    compositionType === 'expense' ? expense : income;

  const donutSegments = useMemo(() => {
    if (activeCompositionList.length === 0 || activeCompositionTotal <= 0) {
      return [];
    }
    const topItems = activeCompositionList.slice(0, 3);
    const restItems = activeCompositionList.slice(3);
    const combined =
      restItems.length > 0
        ? [
            ...topItems,
            {
              key: '__grouped_others__',
              label: { id: 'Lainnya', en: 'Others' },
              amount: restItems.reduce((acc, it) => acc + it.amount, 0),
              count: restItems.reduce((acc, it) => acc + it.count, 0)
            }
          ]
        : topItems;

    let cumulativePct = 0;
    return combined.map((item, idx) => {
      const rawPct = (item.amount / activeCompositionTotal) * 100;
      const startPct = cumulativePct;
      cumulativePct += rawPct;
      return {
        ...item,
        pct: Math.max(1, Math.round(rawPct)),
        rawPct,
        startPct,
        colorHex: DONUT_SLICE_COLORS[idx % DONUT_SLICE_COLORS.length]
      };
    });
  }, [activeCompositionList, activeCompositionTotal]);

  const selectableBudgetCategories = useMemo(() => {
    const list: Array<{ key: string; label: Record<AppLanguage, string> }> = [];
    const seen = new Set<string>();

    activeCustomCategories
      .filter((c) => c.type === 'expense')
      .sort((a, b) => b.createdAt - a.createdAt)
      .forEach((cat) => {
        if (hiddenCategorySet.has(cat.key)) return;
        seen.add(cat.key);
        list.push({ key: cat.key, label: { id: cat.name, en: cat.name } });
      });

    SYSTEM_EXPENSE_META.forEach((sys) => {
      if (hiddenCategorySet.has(sys.key) || seen.has(sys.key)) return;
      seen.add(sys.key);
      list.push(sys);
    });

    return list;
  }, [activeCustomCategories, hiddenCategorySet]);

  // Normalisasi Pos Budget Terpadu (Berkala & Fleksibel) + Kalkulasi Realisasi & Di Luar Budget
  const {
    allBudgetRows,
    recurringRows,
    flexibleRows,
    outOfBudgetGroups,
    outOfBudgetTotal,
    outOfBudgetCount
  } = useMemo(() => {
    const rawItems = (activePeriodBudgetPlan?.categories || []).filter(
      (c) => Math.round(c.limit || 0) > 0
    );

    const normalizedMap = new Map<string, UnifiedBudgetRow>();

    rawItems.forEach((item) => {
      const id = (item.id || item.categoryKey).trim();
      const baseCategoryKey =
        item.baseCategoryKey?.trim() || parseBaseCategoryKey(item.categoryKey);
      const parentLabel = resolveParentCategoryLabel(
        baseCategoryKey,
        item.categoryLabel
      );
      const name =
        item.name?.trim() ||
        item.categoryLabel?.[language] ||
        parentLabel[language];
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

      normalizedMap.set(id, {
        id,
        categoryKey: item.categoryKey,
        baseCategoryKey,
        name,
        parentLabel,
        pattern,
        frequency,
        amountPerCycle,
        limit,
        spent: 0,
        txCount: 0,
        walletId: item.walletId,
        syncedFromRoutine: item.syncedFromRoutine
      });
    });

    // Kompatibilitas data lama: jika masih ada routineItems yang belum masuk daftar, tampilkan sebagai Berkala
    if (rawItems.length === 0 && routineItems.length > 0 && activePeriod.key === periodOptions[0].key) {
      routineItems.forEach((rt) => {
        const limit =
          Math.max(0, Math.round(rt.amountPerCycle || 0)) *
          (ROUTINE_FREQ_MULTIPLIER[rt.frequency] || 1);
        if (limit <= 0 || normalizedMap.has(rt.id)) return;
        normalizedMap.set(rt.id, {
          id: rt.id,
          categoryKey: rt.id,
          baseCategoryKey: rt.categoryKey,
          name: rt.name,
          parentLabel: resolveParentCategoryLabel(rt.categoryKey),
          pattern: 'recurring',
          frequency: rt.frequency,
          amountPerCycle: Math.max(0, Math.round(rt.amountPerCycle || 0)),
          limit,
          spent: 0,
          txCount: 0,
          walletId: rt.walletId,
          syncedFromRoutine: true
        });
      });
    }

    const rows = Array.from(normalizedMap.values());
    const rowsByBaseCategory = new Map<string, UnifiedBudgetRow[]>();
    rows.forEach((r) => {
      const list = rowsByBaseCategory.get(r.baseCategoryKey) || [];
      list.push(r);
      rowsByBaseCategory.set(r.baseCategoryKey, list);
    });

    const outOfBudgetMap = new Map<string, OutOfBudgetCategoryGroup>();
    let outTotal = 0;
    let outCount = 0;

    const addOutOfBudgetTx = (tx: MyKasTransaction) => {
      outTotal += tx.amount;
      outCount += 1;
      const existing = outOfBudgetMap.get(tx.categoryKey);
      if (existing) {
        existing.total += tx.amount;
        existing.count += 1;
        existing.transactions.push(tx);
      } else {
        outOfBudgetMap.set(tx.categoryKey, {
          categoryKey: tx.categoryKey,
          label: resolveParentCategoryLabel(tx.categoryKey, tx.categoryLabel),
          total: tx.amount,
          count: 1,
          transactions: [tx]
        });
      }
    };

    periodExpenseTxs.forEach((tx) => {
      if (tx.excludeFromBudget) {
        addOutOfBudgetTx(tx);
        return;
      }

      // 1. Cocokkan langsung lewat budgetItemId atau routineId
      const directId = tx.budgetItemId || tx.routineId;
      if (directId) {
        const directHit =
          normalizedMap.get(directId) ||
          rows.find((r) => r.categoryKey === directId);
        if (directHit) {
          directHit.spent += tx.amount;
          directHit.txCount += 1;
          return;
        }
      }

      // 2. Fallback cerdas untuk transaksi lama tanpa budgetItemId
      const candidates = rowsByBaseCategory.get(tx.categoryKey) || [];
      if (candidates.length === 1) {
        candidates[0].spent += tx.amount;
        candidates[0].txCount += 1;
        return;
      }
      if (candidates.length > 1) {
        const noteLower = (tx.note || '').trim().toLowerCase();
        const noteMatch = noteLower
          ? candidates.find((c) => noteLower.includes(c.name.toLowerCase()))
          : undefined;
        if (noteMatch) {
          noteMatch.spent += tx.amount;
          noteMatch.txCount += 1;
          return;
        }
      }

      addOutOfBudgetTx(tx);
    });

    const sortRows = (list: UnifiedBudgetRow[]) =>
      list.sort((a, b) => {
        if (b.limit !== a.limit) return b.limit - a.limit;
        return a.name.localeCompare(b.name);
      });

    return {
      allBudgetRows: rows,
      recurringRows: sortRows(rows.filter((r) => r.pattern === 'recurring')),
      flexibleRows: sortRows(rows.filter((r) => r.pattern === 'flexible')),
      outOfBudgetGroups: Array.from(outOfBudgetMap.values()).sort(
        (a, b) => b.total - a.total
      ),
      outOfBudgetTotal: outTotal,
      outOfBudgetCount: outCount
    };
  }, [
    activePeriod.key,
    activePeriodBudgetPlan?.categories,
    language,
    periodExpenseTxs,
    periodOptions,
    resolveParentCategoryLabel,
    routineItems
  ]);

  // Katalog Riwayat Pos Budget dari bulan-bulan sebelumnya + Paket Bulan Lalu
  const { historyEntries, previousMonthPlan, previousMonthEntries } = useMemo(() => {
    const otherPlans = (allMonthlyBudgets || [])
      .filter(
        (p) =>
          p.periodKey !== activePeriod.key &&
          Array.isArray(p.categories) &&
          p.categories.length > 0
      )
      .sort((a, b) => b.periodKey.localeCompare(a.periodKey));

    const prevPlan =
      otherPlans.find((p) => p.periodKey < activePeriod.key) || null;

    const dedupeMap = new Map<string, BudgetHistoryEntry>();
    const prevList: BudgetHistoryEntry[] = [];

    const toHistoryEntry = (
      item: CategoryBudgetItem,
      plan: MonthlyBudgetPlan
    ): BudgetHistoryEntry | null => {
      const limit = Math.max(0, Math.round(item.limit || 0));
      if (limit <= 0) return null;
      const baseCategoryKey =
        item.baseCategoryKey?.trim() || parseBaseCategoryKey(item.categoryKey);
      const parentLabel = resolveParentCategoryLabel(
        baseCategoryKey,
        item.categoryLabel
      );
      const name =
        item.name?.trim() ||
        item.categoryLabel?.[language] ||
        parentLabel[language];
      const pattern: BudgetTimePattern =
        item.pattern || (item.syncedFromRoutine ? 'recurring' : 'flexible');
      const frequency: BudgetFrequency | undefined =
        pattern === 'recurring' ? item.frequency || 'monthly' : undefined;
      const multiplier = frequency ? BUDGET_FREQ_MULTIPLIER[frequency] || 1 : 1;
      const amountPerCycle =
        pattern === 'recurring'
          ? Math.max(
              0,
              Math.round(
                item.amountPerCycle || Math.round(limit / Math.max(1, multiplier))
              )
            )
          : undefined;

      return {
        id: `${baseCategoryKey}::${name.toLowerCase()}`,
        name,
        categoryKey: baseCategoryKey,
        categoryLabel: parentLabel,
        pattern,
        ...(frequency ? { frequency } : {}),
        ...(amountPerCycle !== undefined ? { amountPerCycle } : {}),
        limit,
        ...(item.walletId ? { walletId: item.walletId } : {}),
        lastPeriodKey: plan.periodKey,
        updatedAt: plan.updatedAt
      };
    };

    otherPlans.forEach((plan) => {
      plan.categories.forEach((item) => {
        const entry = toHistoryEntry(item, plan);
        if (!entry) return;
        if (!dedupeMap.has(entry.id)) {
          dedupeMap.set(entry.id, entry);
        }
        if (prevPlan && plan.periodKey === prevPlan.periodKey) {
          prevList.push(entry);
        }
      });
    });

    return {
      historyEntries: Array.from(dedupeMap.values()),
      previousMonthPlan: prevPlan,
      previousMonthEntries: prevList
    };
  }, [allMonthlyBudgets, activePeriod.key, language, resolveParentCategoryLabel]);

  const activeBudgetSignatureSet = useMemo(() => {
    const set = new Set<string>();
    allBudgetRows.forEach((r) => {
      set.add(`${r.baseCategoryKey}::${r.name.toLowerCase()}`);
    });
    return set;
  }, [allBudgetRows]);

  const autoAllocatedTotalBudget = useMemo(
    () => allBudgetRows.reduce((acc, r) => acc + r.limit, 0),
    [allBudgetRows]
  );

  const isUsingCustomTotalBudget = Boolean(
    activePeriodBudgetPlan?.isCustomTotal &&
      activePeriodBudgetPlan.totalLimit > autoAllocatedTotalBudget
  );

  const totalBudget = isUsingCustomTotalBudget
    ? Math.max(
        Math.round(activePeriodBudgetPlan?.totalLimit || 0),
        autoAllocatedTotalBudget
      )
    : autoAllocatedTotalBudget > 0
      ? autoAllocatedTotalBudget
      : Math.max(0, Math.round(activePeriodBudgetPlan?.totalLimit || 0));

  const budgetSpent = useMemo(() => {
    if (totalBudget <= 0) return 0;
    if (allBudgetRows.length === 0) return budgetEligibleExpense;
    return allBudgetRows.reduce((acc, r) => acc + r.spent, 0);
  }, [allBudgetRows, budgetEligibleExpense, totalBudget]);

  const budgetUsagePct =
    totalBudget > 0
      ? Math.min(100, Math.round((budgetSpent / totalBudget) * 100))
      : 0;
  const budgetVisualRatio =
    totalBudget > 0 ? Math.max(budgetUsagePct / 100, 0.14) : 0;
  const remainingBudget = Math.max(0, totalBudget - budgetSpent);
  const isTotalBudgetOver = totalBudget > 0 && budgetSpent > totalBudget;

  const trendMonthsChronological = useMemo(
    () => [...periodOptions].reverse(),
    [periodOptions]
  );

  const trendSeries = useMemo(
    () =>
      trendMonthsChronological.map((m) => {
        let sum = 0;
        transactions.forEach((tx) => {
          if (tx.periodKey === m.key && tx.type === trendType) sum += tx.amount;
        });
        return {
          key: m.key,
          shortLabel: m.shortLabel,
          fullLabel: m.label,
          value: sum
        };
      }),
    [transactions, trendMonthsChronological, trendType]
  );

  const trendAverage = useMemo(() => {
    const nonZero = trendSeries.filter((p) => p.value > 0);
    if (nonZero.length === 0) return 0;
    return Math.round(
      nonZero.reduce((acc, p) => acc + p.value, 0) / nonZero.length
    );
  }, [trendSeries]);

  const activeTrendPoint = useMemo(
    () =>
      trendSeries.find((p) => p.key === selectedTrendMonthKey) ||
      trendSeries[trendSeries.length - 1],
    [selectedTrendMonthKey, trendSeries]
  );

  const activeTrendComparison = useMemo(() => {
    if (!activeTrendPoint) {
      return { deltaPct: 0, prevFullLabel: prevMonthMeta.fullLabel };
    }
    const prevMeta = getPreviousMonthMeta(activeTrendPoint.key, language);
    let prevValue = 0;
    transactions.forEach((tx) => {
      if (tx.periodKey === prevMeta.key && tx.type === trendType) {
        prevValue += tx.amount;
      }
    });
    const currValue = activeTrendPoint.value;
    const deltaPct =
      prevValue > 0
        ? ((currValue - prevValue) / prevValue) * 100
        : currValue > 0
          ? 100
          : 0;
    return { deltaPct, prevFullLabel: prevMeta.fullLabel };
  }, [activeTrendPoint, language, prevMonthMeta.fullLabel, transactions, trendType]);

  const showSkeleton = isLoading || isRefreshing;
  const hasTransactionData = !showSkeleton && transactions.length > 0;

  const openBudgetSheet = useCallback(() => {
    triggerHaptic(10);
    setBudgetLimitInput(totalBudget);
    setIsBudgetInputFocused(false);
    setEditBudgetSheetOpen(true);
  }, [totalBudget]);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (budgetLimitInput <= 0 || savingBudget) return;
    triggerHaptic([12, 25, 12]);
    const finalTotal = Math.max(budgetLimitInput, autoAllocatedTotalBudget);
    setSavingBudget(true);
    try {
      await onSaveBudgetLimit?.(
        activePeriod.key,
        finalTotal,
        finalTotal > autoAllocatedTotalBudget
      );
      setEditBudgetSheetOpen(false);
    } finally {
      setSavingBudget(false);
    }
  };

  const handleResetBudgetToAuto = async () => {
    if (savingBudget) return;
    triggerHaptic(10);
    setSavingBudget(true);
    try {
      await onSaveBudgetLimit?.(
        activePeriod.key,
        autoAllocatedTotalBudget,
        false
      );
      setEditBudgetSheetOpen(false);
    } finally {
      setSavingBudget(false);
    }
  };

  const openAddBudgetItemSheet = useCallback(
    (prefill?: {
      name?: string;
      parentKey?: string;
      amount?: number;
      pattern?: BudgetTimePattern;
    }) => {
      triggerHaptic(8);
      setEditingBudgetRow(null);
      setBudgetItemNameInput(prefill?.name || '');
      setBudgetItemParentKey(
        prefill?.parentKey || selectableBudgetCategories[0]?.key || 'food_drink'
      );
      setBudgetItemPattern(prefill?.pattern || 'flexible');
      setBudgetItemFrequency('monthly');
      setBudgetItemAmountInput(prefill?.amount || 0);
      setBudgetItemSheetOpen(true);
    },
    [selectableBudgetCategories]
  );

  const openEditBudgetItemSheet = useCallback((row: UnifiedBudgetRow) => {
    triggerHaptic(8);
    setEditingBudgetRow(row);
    setBudgetItemNameInput(row.name);
    setBudgetItemParentKey(row.baseCategoryKey);
    setBudgetItemPattern(row.pattern);
    setBudgetItemFrequency(row.frequency);
    setBudgetItemAmountInput(
      row.pattern === 'recurring' ? row.amountPerCycle : row.limit
    );
    setBudgetItemSheetOpen(true);
  }, []);

  const computedMonthlyEstimate =
    budgetItemPattern === 'recurring'
      ? Math.max(0, Math.round(budgetItemAmountInput)) *
        (BUDGET_FREQ_MULTIPLIER[budgetItemFrequency] || 1)
      : Math.max(0, Math.round(budgetItemAmountInput));

  const handleSaveBudgetItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formatSmartTitleCase(budgetItemNameInput).trim();
    const cleanAmount = Math.max(0, Math.round(budgetItemAmountInput));
    if (!cleanName || cleanAmount <= 0) return;

    triggerHaptic([10, 22, 12]);
    const finalLimit = computedMonthlyEstimate;
    const itemId = editingBudgetRow?.id || buildBudgetItemKey(budgetItemParentKey);
    const itemKey = editingBudgetRow?.categoryKey || itemId;

    const payload: CategoryBudgetItem = {
      id: itemId,
      name: cleanName,
      categoryKey: itemKey,
      baseCategoryKey: budgetItemParentKey,
      categoryLabel: { id: cleanName, en: cleanName },
      limit: finalLimit,
      spent: editingBudgetRow?.spent || 0,
      pattern: budgetItemPattern,
      ...(budgetItemPattern === 'recurring'
        ? {
            frequency: budgetItemFrequency,
            amountPerCycle: cleanAmount
          }
        : {}),
      ...(editingBudgetRow?.walletId
        ? { walletId: editingBudgetRow.walletId }
        : {}),
      syncedFromRoutine: false
    };

    setBudgetItemSheetOpen(false);
    await onSaveCategoryBudget?.(activePeriod.key, payload);
  };

  const handleDeleteBudgetItem = async () => {
    if (!editingBudgetRow) return;
    triggerHaptic(12);
    setBudgetItemSheetOpen(false);
    await onSaveCategoryBudget?.(activePeriod.key, {
      id: editingBudgetRow.id,
      name: editingBudgetRow.name,
      categoryKey: editingBudgetRow.categoryKey,
      baseCategoryKey: editingBudgetRow.baseCategoryKey,
      categoryLabel: { id: editingBudgetRow.name, en: editingBudgetRow.name },
      limit: 0,
      spent: 0,
      syncedFromRoutine: false
    });
  };

  const applyBudgetEntriesBatch = useCallback(
    async (entries: BudgetHistoryEntry[]) => {
      const toAdd = entries.filter(
        (entry) => !activeBudgetSignatureSet.has(entry.id)
      );
      if (toAdd.length === 0) return;

      const itemsToCreate: CategoryBudgetItem[] = toAdd.map((entry, idx) => {
        const key = `${BUDGET_ITEM_ID_PREFIX}${entry.categoryKey}::${Date.now() + idx}`;
        return {
          id: key,
          name: entry.name,
          categoryKey: key,
          baseCategoryKey: entry.categoryKey,
          categoryLabel: { id: entry.name, en: entry.name },
          limit: entry.limit,
          spent: 0,
          pattern: entry.pattern,
          ...(entry.pattern === 'recurring' && entry.frequency
            ? {
                frequency: entry.frequency,
                amountPerCycle: entry.amountPerCycle ?? entry.limit
              }
            : {}),
          ...(entry.walletId ? { walletId: entry.walletId } : {}),
          syncedFromRoutine: false
        };
      });

      setApplyingHistory(true);
      try {
        if (onApplyBudgetItems) {
          await onApplyBudgetItems(activePeriod.key, itemsToCreate);
        } else if (onSaveCategoryBudget) {
          for (const item of itemsToCreate) {
            await onSaveCategoryBudget(activePeriod.key, item);
          }
        }
      } finally {
        setApplyingHistory(false);
      }
    },
    [
      activeBudgetSignatureSet,
      activePeriod.key,
      onApplyBudgetItems,
      onSaveCategoryBudget
    ]
  );

  const openHistorySheet = useCallback(
    (preselectEntries?: BudgetHistoryEntry[]) => {
      triggerHaptic(8);
      const source = preselectEntries ?? [];
      const initialIds = new Set<string>();
      source.forEach((e) => {
        if (!activeBudgetSignatureSet.has(e.id)) {
          initialIds.add(e.id);
        }
      });
      setSelectedHistoryIds(initialIds);
      setHistorySheetOpen(true);
    },
    [activeBudgetSignatureSet]
  );

  const handleToggleHistoryEntry = (entryId: string) => {
    triggerHaptic(6);
    setSelectedHistoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  };

  const handleConfirmApplyHistory = async () => {
    const picked = historyEntries.filter((e) => selectedHistoryIds.has(e.id));
    if (picked.length === 0 || applyingHistory) return;
    triggerHaptic([10, 22, 12]);
    await applyBudgetEntriesBatch(picked);
    setHistorySheetOpen(false);
  };

  const openCreateGoalSheet = () => {
    triggerHaptic(10);
    setOpenSwipeGoalId(null);
    setEditingGoalId(null);
    setGoalTitleInput('');
    setGoalTargetInput(0);
    setGoalSavedInput(0);
    setGoalFormOpen(true);
  };

  const openEditGoalSheet = (goal: FinancialGoal) => {
    triggerHaptic(8);
    setOpenSwipeGoalId(null);
    setEditingGoalId(goal.id);
    setGoalTitleInput(formatSmartTitleCase(goal.title));
    setGoalTargetInput(goal.targetAmount);
    setGoalSavedInput(goal.savedAmount);
    setGoalFormOpen(true);
  };

  const openDepositGoalSheet = (goal: FinancialGoal) => {
    triggerHaptic(8);
    setOpenSwipeGoalId(null);
    setDepositGoalTarget(goal);
    setDepositAmountInput(0);
    setDepositWalletId(sortedWallets[0]?.id || '');
  };

  const handleSaveGoalForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formatSmartTitleCase(goalTitleInput).trim();
    if (!trimmed || goalTargetInput <= 0) return;
    triggerHaptic([10, 22, 12]);
    const existing = activeGoals.find((g) => g.id === editingGoalId);
    const isNew = !existing;
    const payload: FinancialGoal = existing
      ? {
          ...existing,
          title: trimmed,
          targetAmount: goalTargetInput,
          savedAmount: Math.min(goalTargetInput, goalSavedInput),
          updatedAt: new Date().toISOString()
        }
      : {
          id: `goal-${Date.now()}`,
          title: trimmed,
          targetAmount: goalTargetInput,
          savedAmount: Math.min(goalTargetInput, goalSavedInput),
          createdAt: Date.now(),
          updatedAt: new Date().toISOString()
        };

    if (!controlledGoals) {
      setLocalGoals((prev) => {
        const next = isNew
          ? [payload, ...prev]
          : prev.map((it) => (it.id === payload.id ? payload : it));
        writeContextPreference(GOALS_PREF_KEY, next);
        return next;
      });
    }

    setGoalFormOpen(false);
    await Promise.resolve(onSaveGoal?.(payload, isNew));
  };

  const handleDeleteGoalAction = async (goalId: string) => {
    triggerHaptic(12);
    if (!controlledGoals) {
      setLocalGoals((prev) => {
        const next = prev.filter((it) => it.id !== goalId);
        writeContextPreference(GOALS_PREF_KEY, next);
        return next;
      });
    }
    setGoalFormOpen(false);
    setDeletingGoal(null);
    await Promise.resolve(onDeleteGoal?.(goalId));
  };

  const handleConfirmGoalDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositGoalTarget || depositAmountInput <= 0 || savingDeposit) return;
    triggerHaptic([12, 24, 12]);
    setSavingDeposit(true);
    try {
      if (!controlledGoals) {
        setLocalGoals((prev) => {
          const next = prev.map((g) =>
            g.id === depositGoalTarget.id
              ? { ...g, savedAmount: g.savedAmount + depositAmountInput }
              : g
          );
          writeContextPreference(GOALS_PREF_KEY, next);
          return next;
        });
      }
      await Promise.resolve(
        onDepositGoal?.({
          goalId: depositGoalTarget.id,
          amount: depositAmountInput,
          walletId: depositWalletId || undefined
        })
      );
      setDepositGoalTarget(null);
      setDepositAmountInput(0);
    } finally {
      setSavingDeposit(false);
    }
  };

  const handleDownloadCsv = () => {
    triggerHaptic(10);
    const periodTxs = transactions.filter(
      (tx) => tx.periodKey === activePeriod.key
    );
    const header = 'Tanggal,Jenis,Kategori,Wallet,Nominal,Catatan\n';
    const rows = periodTxs
      .map((tx) => {
        const cleanNote = (tx.note || '').replace(/"/g, '""');
        return `${tx.dateISO},${tx.type},"${tx.categoryLabel[language]}","${tx.walletName}",${tx.amount},"${cleanNote}"`;
      })
      .join('\n');
    const blob = new Blob([header + rows], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan-MyKas-${activePeriod.key}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setExportFeedback(
      isID
        ? `File CSV ${activePeriod.label} berhasil diunduh.`
        : `CSV report for ${activePeriod.label} downloaded.`
    );
  };

  const handleCopyReportSummary = async () => {
    triggerHaptic(10);
    const text = [
      `Laporan Keuangan MyKas — ${activePeriod.label}`,
      `• Pemasukan: ${formatIDR(income)}`,
      `• Pengeluaran: ${formatIDR(expense)}`,
      `• Selisih: ${netCashflow >= 0 ? '+' : '-'}${formatIDR(Math.abs(netCashflow))}`,
      `• Rasio Tabungan: ${savingRate}%`
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setExportFeedback(
        isID
          ? 'Ringkasan laporan berhasil disalin.'
          : 'Report summary copied to clipboard.'
      );
    } catch {
      setExportFeedback(
        isID ? 'Gagal menyalin ringkasan.' : 'Failed to copy summary.'
      );
    }
  };

  const renderFlowToggle = (
    value: FlowKindKey,
    onChange: (next: FlowKindKey) => void
  ) => {
    const isIncome = value === 'income';
    return (
      <div
        role="tablist"
        aria-label={isID ? 'Pilih arus dana' : 'Select cashflow type'}
        className="relative grid grid-cols-2 w-[calc(114*var(--u))] h-[calc(28*var(--u))] p-[calc(2.5*var(--u))] rounded-full bg-[#F1F5F9] dark:bg-[#292B34] shrink-0"
      >
        <span
          aria-hidden="true"
          style={{
            transform: isIncome ? 'translate3d(100%, 0, 0)' : 'translate3d(0, 0, 0)'
          }}
          className={`pointer-events-none absolute top-[calc(2.5*var(--u))] bottom-[calc(2.5*var(--u))] left-[calc(2.5*var(--u))] w-[calc(50%-2.5*var(--u))] rounded-full transition-[transform,background-color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
            isIncome ? 'bg-[#065F46]' : 'bg-[#730217]'
          }`}
        />
        {(
          [
            { key: 'expense', label: isID ? 'Keluar' : 'Out' },
            { key: 'income', label: isID ? 'Masuk' : 'In' }
          ] as const
        ).map((opt) => {
          const active = value === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (active) return;
                triggerHaptic(6);
                onChange(opt.key);
              }}
              className={`relative z-10 text-[calc(11*var(--u))] font-semibold leading-none transition-colors duration-[220ms] ${
                active ? 'text-white' : 'text-[#64748B] dark:text-[#8D94A3]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  };

  const renderCategoryIcon = (
    categoryKey: string,
    flowType: FlowKindKey,
    label: string,
    sizeClass = 'w-[calc(42*var(--u))] h-[calc(42*var(--u))]',
    iconInnerClass = 'w-[calc(18*var(--u))] h-[calc(18*var(--u))]',
    shapeClass = 'rounded-full',
    surfaceClass = 'bg-[#F1F5F9]'
  ) => {
    const baseKey = parseBaseCategoryKey(categoryKey);
    const customCat = customCategoryByKey.get(baseKey);
    const { imageSrc, iconBg, iconText, Icon } = getCategoryStyle(
      baseKey,
      flowType,
      customCat
    );
    const showImage = Boolean(imageSrc) && !failedCategoryImages[imageSrc];

    if (showImage) {
      return (
        <span
          className={`${sizeClass} ${shapeClass} ${surfaceClass} dark:bg-[#292B34] p-0 flex items-center justify-center shrink-0 overflow-hidden`}
        >
          <img
            src={imageSrc}
            alt={label}
            draggable={false}
            decoding="sync"
            onError={() =>
              setFailedCategoryImages((prev) => ({ ...prev, [imageSrc]: true }))
            }
            className="w-full h-full object-contain scale-[1.06] pointer-events-none select-none"
          />
        </span>
      );
    }

    return (
      <span
        className={`${sizeClass} ${shapeClass} ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
      >
        <Icon className={iconInnerClass} strokeWidth={2} />
      </span>
    );
  };

  const renderBudgetRow = (row: UnifiedBudgetRow) => {
    const ratioPct =
      row.limit > 0 ? Math.min(100, Math.round((row.spent / row.limit) * 100)) : 0;
    const barScale = row.spent > 0 ? Math.max(ratioPct / 100, 0.04) : 0;
    const isOver = row.spent > row.limit;
    const isNear = !isOver && ratioPct >= 80;
    const isRecurring = row.pattern === 'recurring';
    const targetCycles = BUDGET_FREQ_MULTIPLIER[row.frequency] || 1;
    const isMonthlyPaid =
      isRecurring && row.frequency === 'monthly' && row.spent > 0 && !isOver;

    const barColorClass = isOver
      ? 'bg-[#BF0B2C] dark:bg-[#F07178]'
      : isMonthlyPaid
        ? 'bg-[#065F46] dark:bg-[#4CCB82]'
        : isNear
          ? 'bg-[#F28C0F] dark:bg-[#F2B84B]'
          : 'bg-[#730217] dark:bg-[#BF0B2C]';

    let statusText = '';
    let statusClass = 'text-[#64748B] dark:text-[#8D94A3]';

    if (isRecurring) {
      if (row.frequency === 'monthly') {
        if (row.spent > 0) {
          statusText = t.budget.paid;
          statusClass = isOver
            ? 'text-[#BF0B2C] dark:text-[#F07178] font-semibold'
            : 'text-[#065F46] dark:text-[#4CCB82] font-semibold';
        } else {
          statusText = t.budget.unpaid;
        }
      } else {
        const doneCycles = Math.min(
          targetCycles,
          row.txCount > 0
            ? row.txCount
            : row.amountPerCycle > 0
              ? Math.floor(row.spent / row.amountPerCycle)
              : 0
        );
        statusText = `${doneCycles}/${targetCycles}x`;
        if (doneCycles >= targetCycles && !isOver) {
          statusClass = 'text-[#065F46] dark:text-[#4CCB82] font-semibold';
        }
      }
    }

    const remainingVal = Math.max(0, row.limit - row.spent);
    const overVal = Math.max(0, row.spent - row.limit);

    return (
      <button
        key={row.id}
        type="button"
        onClick={() => openEditBudgetItemSheet(row)}
        className="w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center gap-[calc(10*var(--u))] text-left transition-colors active:bg-[#FAFAFA] dark:active:bg-[#202229]"
      >
        {renderCategoryIcon(
          row.baseCategoryKey,
          'expense',
          row.name,
          'w-[calc(36*var(--u))] h-[calc(36*var(--u))]',
          'w-[calc(17*var(--u))] h-[calc(17*var(--u))]'
        )}

        <div className="min-w-0 flex-1 space-y-[calc(6*var(--u))]">
          <div className="space-y-[calc(2*var(--u))]">
            <div className="flex items-baseline justify-between gap-[calc(8*var(--u))]">
              <p className="text-[calc(13*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] truncate leading-tight">
                {row.name}
              </p>
              <p className="text-[calc(11*var(--u))] tabular-nums whitespace-nowrap shrink-0 leading-tight">
                <span
                  className={`font-bold ${
                    isOver
                      ? 'text-[#BF0B2C] dark:text-[#F07178]'
                      : 'text-[#0F172A] dark:text-[#E7E8EC]'
                  }`}
                >
                  {formatIDR(row.spent)}
                </span>
                <span className="font-medium text-[#64748B] dark:text-[#8D94A3]">
                  {' '}
                  / {formatIDR(row.limit)}
                </span>
              </p>
            </div>

            <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
              <p className="text-[calc(10.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] truncate leading-tight">
                <span>{row.parentLabel[language]}</span>
                {isRecurring && (
                  <>
                    <span> · {getFrequencyLabel(row.frequency)}</span>
                    {statusText && (
                      <>
                        <span> · </span>
                        <span className={statusClass}>{statusText}</span>
                      </>
                    )}
                  </>
                )}
              </p>

              {!isRecurring && (
                <p
                  className={`text-[calc(10.5*var(--u))] font-medium tabular-nums whitespace-nowrap shrink-0 leading-tight ${
                    isOver
                      ? 'text-[#BF0B2C] dark:text-[#F07178]'
                      : 'text-[#64748B] dark:text-[#8D94A3]'
                  }`}
                >
                  {isOver
                    ? `${t.budget.overBy} ${formatIDR(overVal)}`
                    : `${t.budget.remaining} ${formatIDR(remainingVal)}`}
                </p>
              )}
            </div>
          </div>

          <div className="relative h-[calc(5*var(--u))] rounded-full bg-[#F1F5F9] dark:bg-[#292B34] overflow-hidden">
            <div
              style={{ transform: `scaleX(${barScale})` }}
              className={`absolute inset-y-0 left-0 w-full rounded-full origin-left transition-transform duration-[420ms] ease-[cubic-bezier(0.22,0.61,0.36,1)] will-change-transform ${barColorClass}`}
            />
          </div>
        </div>
      </button>
    );
  };

  const renderDonutChart = () => {
    const radius = 61;
    const strokeWidth = 34;
    const circumference = 2 * Math.PI * radius;

    return (
      <div className="relative w-[calc(124*var(--u))] h-[calc(124*var(--u))] shrink-0 flex items-center justify-center">
        <svg
          viewBox="0 0 160 160"
          className="w-full h-full -rotate-90 overflow-visible"
          aria-hidden="true"
        >
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="#F1F5F9"
            strokeWidth={strokeWidth}
          />
          {donutSegments.map((seg) => {
            const dashLength = (seg.rawPct / 100) * circumference;
            const dashOffset = -(seg.startPct / 100) * circumference;
            const isDimmed =
              selectedCompositionCatKey !== null &&
              selectedCompositionCatKey !== seg.key;

            return (
              <circle
                key={seg.key}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={seg.colorHex}
                strokeWidth={strokeWidth}
                strokeDasharray={`${Math.max(0, dashLength - 1.8)} ${circumference}`}
                strokeDashoffset={dashOffset}
                style={{ opacity: isDimmed ? 0.35 : 1 }}
                className="transition-opacity duration-200 cursor-pointer"
                onClick={() => {
                  triggerHaptic(6);
                  setSelectedCompositionCatKey((prev) =>
                    prev === seg.key ? null : seg.key
                  );
                }}
              />
            );
          })}
        </svg>

        {donutSegments.map((seg) => {
          if (seg.pct < 8) return null;
          const midPct = seg.startPct + seg.rawPct / 2;
          const angleRad = ((midPct / 100) * 360 - 90) * (Math.PI / 180);
          const lx = 50 + Math.cos(angleRad) * 38.125;
          const ly = 50 + Math.sin(angleRad) * 38.125;
          const isLightSlice = seg.colorHex === '#F4C2C2';

          return (
            <span
              key={`lbl-${seg.key}`}
              style={{ left: `${lx}%`, top: `${ly}%` }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[calc(9.5*var(--u))] font-bold tabular-nums leading-none ${
                isLightSlice ? 'text-[#730217]' : 'text-white'
              }`}
            >
              {seg.pct}%
            </span>
          );
        })}

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-[calc(28*var(--u))]">
          <span className="text-[calc(9.5*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] leading-none">
            Rp
          </span>
          <span className="text-[calc(11*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#E7E8EC] tabular-nums leading-tight mt-[calc(2*var(--u))] truncate max-w-full">
            {formatNumberID(activeCompositionTotal)}
          </span>
        </div>
      </div>
    );
  };

  const renderTrendChart = () => {
    const rawMax = Math.max(...trendSeries.map((p) => p.value), 0);
    const { yMax, ticks: yTicks } = computeNiceScale(rawMax);
    const tickIntervals = Math.max(1, yTicks.length - 1);

    const chartLeft = 48;
    const chartRight = 326;
    const chartTop = 20;
    const chartBottom = 136;
    const plotW = chartRight - chartLeft;
    const plotH = chartBottom - chartTop;

    const coords = trendSeries.map((pt, idx) => {
      const ratioX =
        trendSeries.length > 1 ? idx / (trendSeries.length - 1) : 0.5;
      const ratioY = yMax > 0 ? Math.min(1, pt.value / yMax) : 0;
      return {
        ...pt,
        x: chartLeft + ratioX * plotW,
        y: chartBottom - ratioY * plotH
      };
    });

    const linePath = buildSmoothSvgPath(coords, chartTop, chartBottom);
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${chartBottom} L ${coords[0].x.toFixed(1)} ${chartBottom} Z`
        : '';

    const activeCoord =
      coords.find((c) => c.key === activeTrendPoint?.key) ||
      coords[coords.length - 1];

    const isIncomeTrend = trendType === 'income';
    const strokeMain = isIncomeTrend ? '#065F46' : '#730217';
    const strokeActive = isIncomeTrend ? '#047857' : '#881337';
    const gradColor = isIncomeTrend ? '#065F46' : '#BF0B2C';

    const { deltaPct, prevFullLabel } = activeTrendComparison;
    const isDeltaUp = deltaPct >= 0;
    const formattedDelta = `${deltaPct > 0 ? '+' : deltaPct < 0 ? '-' : ''}${Math.abs(
      deltaPct
    )
      .toFixed(1)
      .replace('.', ',')}%`;

    return (
      <div className="space-y-[calc(12*var(--u))]">
        <div className="relative w-full">
          <svg
            viewBox="0 0 340 162"
            className="w-full h-auto overflow-visible select-none"
          >
            <defs>
              <linearGradient
                id="mykasTrendAreaGrad"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={gradColor} stopOpacity="0.22" />
                <stop offset="100%" stopColor={gradColor} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {yTicks.map((val, i) => {
              const yPos = chartTop + (plotH / tickIntervals) * i;
              return (
                <g key={`${val}-${i}`}>
                  {val > 0 && (
                    <line
                      x1={chartLeft}
                      y1={yPos}
                      x2={chartRight}
                      y2={yPos}
                      stroke="#E2E8F0"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                  )}
                  <text
                    x={chartLeft - 8}
                    y={yPos + 3.5}
                    textAnchor="end"
                    className="fill-[#64748B] dark:fill-[#8D94A3] text-[9.5px] font-medium tabular-nums"
                  >
                    {formatAxisShort(val, isID)}
                  </text>
                </g>
              );
            })}

            {areaPath && <path d={areaPath} fill="url(#mykasTrendAreaGrad)" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke={strokeMain}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            )}

            {coords.map((pt) => {
              const isSelected = pt.key === activeCoord?.key;
              return (
                <g
                  key={pt.key}
                  className="cursor-pointer"
                  onClick={() => {
                    triggerHaptic(6);
                    setSelectedTrendMonthKey(pt.key);
                  }}
                >
                  <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 4.8 : 3.8}
                    fill="#FFFFFF"
                    stroke={isSelected ? strokeActive : strokeMain}
                    strokeWidth={isSelected ? 2.6 : 2.2}
                  />
                </g>
              );
            })}

            {activeCoord && (
              <g
                transform={`translate(${Math.max(
                  chartLeft + 46,
                  Math.min(chartRight - 36, activeCoord.x)
                )}, ${Math.max(16, activeCoord.y - 26)})`}
              >
                <rect
                  x="-46"
                  y="-12"
                  width="92"
                  height="22"
                  rx="6"
                  fill={strokeMain}
                />
                <polygon points="-4,10 4,10 0,14" fill={strokeMain} />
                <text
                  x="0"
                  y="2.5"
                  textAnchor="middle"
                  className="fill-white text-[10px] font-bold tabular-nums"
                >
                  {formatIDR(activeCoord.value)}
                </text>
              </g>
            )}
          </svg>

          <div className="flex items-center justify-between pl-[calc(42*var(--u))] pr-[calc(6*var(--u))] -mt-[calc(14*var(--u))]">
            {coords.map((pt) => {
              const isSelected = pt.key === activeCoord?.key;
              return (
                <button
                  key={pt.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    setSelectedTrendMonthKey(pt.key);
                  }}
                  className={`px-[calc(7*var(--u))] py-[calc(2.5*var(--u))] rounded-[calc(6*var(--u))] text-[calc(10.5*var(--u))] font-semibold transition-colors ${
                    isSelected
                      ? isIncomeTrend
                        ? 'bg-[#ECFDF5] dark:bg-[#4CCB82]/15 text-[#065F46] dark:text-[#4CCB82]'
                        : 'bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D]'
                      : 'text-[#64748B] dark:text-[#8D94A3]'
                  }`}
                >
                  {pt.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-[calc(10*var(--u))] bg-[#F8FAFC] dark:bg-[#202229] px-[calc(11*var(--u))] py-[calc(10*var(--u))] flex items-center gap-[calc(10*var(--u))]">
          <div className="flex items-center gap-[calc(9*var(--u))] min-w-0 flex-[1.15]">
            <span
              className={`w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded-full flex items-center justify-center shrink-0 ${
                isIncomeTrend
                  ? 'bg-[#ECFDF5] dark:bg-[#4CCB82]/15 text-[#065F46] dark:text-[#4CCB82]'
                  : 'bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D]'
              }`}
            >
              <BarChart2
                className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                strokeWidth={2.4}
              />
            </span>
            <div className="min-w-0">
              <p className="text-[calc(10*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] leading-tight truncate">
                {isIncomeTrend
                  ? isID
                    ? 'Rata-rata Pemasukan'
                    : 'Avg. Income'
                  : isID
                    ? 'Rata-rata Pengeluaran'
                    : 'Avg. Expense'}
              </p>
              <p className="text-[calc(12.5*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#E7E8EC] tabular-nums leading-tight mt-[calc(2*var(--u))] truncate">
                {formatIDR(trendAverage)}
              </p>
            </div>
          </div>

          <span
            aria-hidden="true"
            className="w-px self-stretch my-[calc(2*var(--u))] bg-[#E2E8F0] dark:bg-[#292B33] shrink-0"
          />

          <div className="flex items-center gap-[calc(8*var(--u))] min-w-0 flex-1">
            <span
              className={`w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-full flex items-center justify-center shrink-0 ${
                isDeltaUp
                  ? 'bg-[#ECFDF5] dark:bg-[#4CCB82]/15 text-[#065F46] dark:text-[#4CCB82]'
                  : 'bg-[#FCECEF] dark:bg-[#3B1720] text-[#BF0B2C] dark:text-[#F07178]'
              }`}
            >
              {isDeltaUp ? (
                <ArrowUp
                  className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]"
                  strokeWidth={2.4}
                />
              ) : (
                <ArrowDown
                  className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]"
                  strokeWidth={2.4}
                />
              )}
            </span>
            <div className="min-w-0">
              <p
                className={`text-[calc(12*var(--u))] font-bold tabular-nums leading-tight ${
                  isDeltaUp
                    ? 'text-[#065F46] dark:text-[#4CCB82]'
                    : 'text-[#BF0B2C] dark:text-[#F07178]'
                }`}
              >
                {formattedDelta}
              </p>
              <p className="text-[calc(10*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] leading-tight mt-[calc(2*var(--u))] truncate capitalize">
                vs. {prevFullLabel}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const activeSubTabIndex = ANALISIS_TABS.indexOf(activeSubTab);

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
      switchSubTab(ANALISIS_TABS[targetIdx]);
    }
    segStartXRef.current = null;
    setSegDragIndex(null);
  };

  // Gestur ViewPager slide layar penuh pada konten Analisis
  const handlePagerTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || openSwipeGoalId !== null) return;
    const targetEl = e.target as HTMLElement | null;
    const horizontalScroller = targetEl?.closest<HTMLElement>(
      '[data-no-pager-swipe="true"]'
    );
    if (
      horizontalScroller &&
      horizontalScroller.scrollWidth > horizontalScroller.clientWidth + 2
    ) {
      pagerStartXRef.current = null;
      return;
    }

    pagerStartXRef.current = e.touches[0].clientX;
    pagerStartYRef.current = e.touches[0].clientY;
    pagerStartTimeRef.current = Date.now();
    pagerLockAxisRef.current = null;
  };

  const handlePagerTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      pagerStartXRef.current === null ||
      pagerStartYRef.current === null ||
      openSwipeGoalId !== null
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

    const isPullingPastLeftEdge = activeSubTabIndex === 0 && dx > 0;
    const isPullingPastRightEdge =
      activeSubTabIndex === ANALISIS_TABS.length - 1 && dx < 0;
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

      let nextIdx = activeSubTabIndex;
      if (shouldSwitch) {
        if (pagerDragX < 0 && activeSubTabIndex < ANALISIS_TABS.length - 1) {
          nextIdx = activeSubTabIndex + 1;
        } else if (pagerDragX > 0 && activeSubTabIndex > 0) {
          nextIdx = activeSubTabIndex - 1;
        }
      }

      triggerPagerSnapWindow();
      setIsPagerDragging(false);
      setPagerDragX(0);

      if (nextIdx !== activeSubTabIndex) {
        triggerHaptic(8);
        setOpenSwipeGoalId(null);
        setActiveSubTab(ANALISIS_TABS[nextIdx]);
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
      : Math.max(0, Math.min(2, activeSubTabIndex + pagerProgress));
  const isInteractingTab = isPagerDragging || segDragIndex !== null;
  const keepAllPanesExpanded = isInteractingTab || isPagerSnapping;

  const goalInsightHeadline =
    goalsSummary.count === 0
      ? isID
        ? 'Mulai tujuan pertamamu'
        : 'Start your first goal'
      : goalsSummary.reachedCount === goalsSummary.count
        ? isID
          ? 'Semua tujuan tercapai'
          : 'All goals reached'
        : goalsSummary.overHalfCount > 0
          ? isID
            ? `${goalsSummary.overHalfCount} dari ${goalsSummary.count} tujuan`
            : `${goalsSummary.overHalfCount} of ${goalsSummary.count} goals`
          : isID
            ? `${goalsSummary.count} tujuan aktif`
            : `${goalsSummary.count} active goals`;

  const goalInsightSubtext =
    goalsSummary.count === 0
      ? isID
        ? 'Buat target tabungan agar rencana keuanganmu makin terarah.'
        : 'Create savings targets to keep your financial plan focused.'
      : goalsSummary.reachedCount === goalsSummary.count
        ? isID
          ? 'Seluruh target tabunganmu sudah penuh. Siap buat target baru?'
          : 'All your savings targets are complete. Ready for a new one?'
        : goalsSummary.overHalfCount > 0
          ? isID
            ? 'Sudah mencapai lebih dari 50% target.'
            : 'Have reached more than 50% of target.'
          : isID
            ? 'Sisihkan dana secara rutin untuk mendekati targetmu.'
            : 'Set aside funds regularly to get closer to your target.';

  const showReusePreviousMonthBanner =
    allBudgetRows.length === 0 &&
    Boolean(previousMonthPlan) &&
    previousMonthEntries.length > 0;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="bg-[#FAFAFA] dark:bg-[#111216] min-h-[calc(100dvh-110px)] flex flex-col select-none"
    >
      {/* Bahu Lengkungan Kanvas Menyatu Utuh & Sticky di Bawah Header Maroon */}
      <div
        style={{ top: 'calc(58 * var(--u) + var(--sat) - 1px)' }}
        className="sticky z-20 -mt-[2px] pt-[1px] bg-[#FAFAFA] dark:bg-[#111216]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[calc(28*var(--u))] bg-[#730217]"
        />
        <div className="relative bg-[#FAFAFA] dark:bg-[#111216] rounded-t-[calc(24*var(--u))] px-[calc(16*var(--u))] pt-[calc(18*var(--u))] pb-[calc(10*var(--u))]">
          {/* Segmented Control 3 Tab Borderless */}
          <div
            ref={segBarRef}
            role="tablist"
            aria-label={
              isID ? 'Menu analisis keuangan' : 'Financial analytics tabs'
            }
            onTouchStart={handleSegTouchStart}
            onTouchMove={handleSegTouchMove}
            onTouchEnd={handleSegTouchEnd}
            onTouchCancel={handleSegTouchEnd}
            className="grid grid-cols-3 h-[calc(40*var(--u))] p-[calc(3*var(--u))] rounded-full bg-white dark:bg-[#191A20] shadow-[0_1px_4px_rgba(15,23,42,0.05)] touch-pan-y"
          >
            {(
              [
                { key: 'ringkasan', label: isID ? 'Ringkasan' : 'Summary' },
                { key: 'budget', label: 'Budget' },
                { key: 'tujuan', label: isID ? 'Tujuan' : 'Goals' }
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
                  aria-selected={activeSubTab === tab.key}
                  onClick={() => {
                    if (segDidDragRef.current) {
                      segDidDragRef.current = false;
                      return;
                    }
                    switchSubTab(tab.key);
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
        </div>
      </div>

      {/* Konten Utama Analisis: 3-Pane Horizontal ViewPager */}
      <div
        ref={pagerViewportRef}
        onTouchStart={handlePagerTouchStart}
        onTouchMove={handlePagerTouchMove}
        onTouchEnd={handlePagerTouchEnd}
        onTouchCancel={handlePagerTouchEnd}
        className="flex-1 bg-[#FAFAFA] dark:bg-[#111216] pt-[calc(4*var(--u))] pb-[calc(20*var(--u))] overflow-x-hidden"
      >
        <div
          style={{
            transform: `translate3d(calc(${-activeSubTabIndex * 100}% + ${pagerDragX}px), 0, 0)`,
            transition: isPagerDragging
              ? 'none'
              : `transform ${PAGER_SNAP_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
          }}
          className="flex items-start w-full will-change-transform"
        >
          {/* ==================== PANE 1: RINGKASAN ==================== */}
          <div
            aria-hidden={activeSubTab !== 'ringkasan'}
            className={`w-full shrink-0 px-[calc(16*var(--u))] space-y-[calc(14*var(--u))] ${
              activeSubTab !== 'ringkasan' && !keepAllPanesExpanded
                ? 'h-0 overflow-hidden'
                : ''
            }`}
          >
            {/* Kartu 1: Arus Kas */}
            <SkeletonSection
              isLoading={showSkeleton}
              hasData={hasTransactionData || wallets.length > 0 || !showSkeleton}
              fallback={
                <SkeletonCard className="p-[calc(15*var(--u))]">
                  <div className="space-y-[calc(12*var(--u))]">
                    <SkeletonTitle width="84px" size="sm" />
                    <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                      <div className="mykas-skeleton h-[calc(66*var(--u))] rounded-[calc(10*var(--u))]" />
                      <div className="mykas-skeleton h-[calc(66*var(--u))] rounded-[calc(10*var(--u))]" />
                    </div>
                    <div className="mykas-skeleton h-[calc(42*var(--u))] rounded-[calc(8*var(--u))]" />
                  </div>
                </SkeletonCard>
              }
            >
              <section className={`${CARD_CLS} space-y-[calc(12*var(--u))]`}>
                <h2 className="text-[calc(14.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC]">
                  {t.analisis.cashflow}
                </h2>

                <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                  <div className="rounded-[calc(10*var(--u))] bg-[#ECFDF5] dark:bg-[#4CCB82]/12 p-[calc(11*var(--u))] flex items-center gap-[calc(9*var(--u))] min-w-0">
                    <span className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-full bg-[#065F46] text-white flex items-center justify-center shrink-0">
                      <ArrowDown
                        className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
                        strokeWidth={2.4}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[calc(10.5*var(--u))] font-semibold text-[#065F46] dark:text-[#4CCB82] leading-none">
                        {t.common.income}
                      </p>
                      <p className="text-[calc(13.5*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#E7E8EC] truncate mt-[calc(4*var(--u))] tabular-nums">
                        {formatIDR(income)}
                      </p>
                      {incomeDeltaPct !== null && (
                        <p className="mt-[calc(3*var(--u))] flex items-center gap-[calc(2*var(--u))] text-[calc(9.5*var(--u))] font-semibold tabular-nums truncate">
                          <span
                            className={
                              incomeDeltaPct >= 0
                                ? 'text-[#065F46] dark:text-[#4CCB82]'
                                : 'text-[#BF0B2C] dark:text-[#F07178]'
                            }
                          >
                            {incomeDeltaPct >= 0 ? '↑' : '↓'}{' '}
                            {incomeDeltaPct >= 0 ? '+' : ''}
                            {incomeDeltaPct.toFixed(1).replace('.', ',')}%
                          </span>
                          <span className="text-[#64748B] dark:text-[#8D94A3] font-medium truncate">
                            vs {prevMonthMeta.shortName}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-[calc(10*var(--u))] bg-[#FEF2F2] dark:bg-[#F07178]/12 p-[calc(11*var(--u))] flex items-center gap-[calc(9*var(--u))] min-w-0">
                    <span className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-full bg-[#BF0B2C] text-white flex items-center justify-center shrink-0">
                      <ArrowUp
                        className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
                        strokeWidth={2.4}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[calc(10.5*var(--u))] font-semibold text-[#BF0B2C] dark:text-[#F07178] leading-none">
                        {t.common.expense}
                      </p>
                      <p className="text-[calc(13.5*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#E7E8EC] truncate mt-[calc(4*var(--u))] tabular-nums">
                        {formatIDR(expense)}
                      </p>
                      {expenseDeltaPct !== null && (
                        <p className="mt-[calc(3*var(--u))] flex items-center gap-[calc(2*var(--u))] text-[calc(9.5*var(--u))] font-semibold tabular-nums truncate">
                          <span
                            className={
                              expenseDeltaPct <= 0
                                ? 'text-[#065F46] dark:text-[#4CCB82]'
                                : 'text-[#BF0B2C] dark:text-[#F07178]'
                            }
                          >
                            {expenseDeltaPct <= 0 ? '↓' : '↑'}{' '}
                            {expenseDeltaPct > 0 ? '+' : ''}
                            {expenseDeltaPct.toFixed(1).replace('.', ',')}%
                          </span>
                          <span className="text-[#64748B] dark:text-[#8D94A3] font-medium truncate">
                            vs {prevMonthMeta.shortName}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-[calc(8*var(--u))] bg-[#F1F5F9] dark:bg-[#202229] px-[calc(13*var(--u))] py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
                  <span className="text-[calc(12.5*var(--u))] font-semibold text-[#475569] dark:text-[#B8BDC8]">
                    {isID ? 'Selisih' : 'Net Difference'}
                  </span>
                  <span
                    className={`text-[calc(14.5*var(--u))] font-bold tracking-[-0.02em] tabular-nums ${
                      netCashflow < 0
                        ? 'text-[#BF0B2C] dark:text-[#F07178]'
                        : 'text-[#0F172A] dark:text-[#E7E8EC]'
                    }`}
                  >
                    {netCashflow > 0 ? '+' : netCashflow < 0 ? '-' : ''}
                    {formatIDR(Math.abs(netCashflow))}
                  </span>
                </div>
              </section>
            </SkeletonSection>

            {/* Kartu 2: Komposisi Keuangan */}
            <SkeletonSection
              isLoading={showSkeleton}
              hasData={!showSkeleton}
              fallback={<SkeletonList count={3} variant="transaction" />}
            >
              <section className={`${CARD_CLS} space-y-[calc(14*var(--u))]`}>
                <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
                  <h2 className="text-[calc(14.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] truncate">
                    {isID ? 'Komposisi Keuangan' : 'Financial Composition'}
                  </h2>

                  {renderFlowToggle(compositionType, (next) => {
                    setSelectedCompositionCatKey(null);
                    setCompositionType(next);
                  })}
                </div>

                {donutSegments.length === 0 ? (
                  <div className="py-[calc(22*var(--u))] text-center space-y-[calc(4*var(--u))]">
                    <p className="text-[calc(13*var(--u))] font-semibold text-[#64748B] dark:text-[#8D94A3]">
                      {compositionType === 'expense'
                        ? isID
                          ? 'Belum Ada Pengeluaran'
                          : 'No Expenses Yet'
                        : isID
                          ? 'Belum Ada Pemasukan'
                          : 'No Income Yet'}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] text-[#94A3B8] dark:text-[#656B78]">
                      {isID
                        ? 'Belum ada catatan transaksi pada periode ini.'
                        : 'No transactions recorded in this period.'}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center gap-[calc(8*var(--u))]">
                    {renderDonutChart()}

                    <div className="w-px self-stretch bg-[#F1F5F9] dark:bg-[#292B33] shrink-0" />

                    <div className="flex-1 min-w-0 divide-y divide-[#F1F5F9] dark:divide-[#292B33]">
                      {donutSegments.map((seg) => {
                        const isDimmed =
                          selectedCompositionCatKey !== null &&
                          selectedCompositionCatKey !== seg.key;
                        return (
                          <button
                            key={seg.key}
                            type="button"
                            onClick={() => {
                              triggerHaptic(6);
                              setSelectedCompositionCatKey((prev) =>
                                prev === seg.key ? null : seg.key
                              );
                            }}
                            style={{ opacity: isDimmed ? 0.45 : 1 }}
                            className="w-full py-[calc(6.5*var(--u))] first:pt-0 last:pb-0 flex items-center justify-between gap-[calc(6*var(--u))] text-left transition-opacity duration-200"
                          >
                            <div className="flex items-center gap-[calc(7*var(--u))] min-w-0 flex-1">
                              {renderCategoryIcon(
                                seg.key === '__grouped_others__'
                                  ? compositionType === 'income'
                                    ? 'other_income'
                                    : 'other_expense'
                                  : seg.key,
                                compositionType,
                                seg.label[language],
                                'w-[calc(26*var(--u))] h-[calc(26*var(--u))]',
                                'w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]',
                                'rounded-[calc(7*var(--u))]',
                                compositionType === 'income'
                                  ? 'bg-[#ECFDF5]'
                                  : 'bg-[#FDF2F5]'
                              )}

                              <div className="min-w-0">
                                <p className="text-[calc(11*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] truncate leading-tight">
                                  {seg.label[language]}
                                </p>
                                <p className="text-[calc(9.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] tabular-nums leading-tight mt-[calc(2*var(--u))] truncate">
                                  {seg.count}{' '}
                                  {isID ? 'transaksi' : 'transactions'}
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <p className="text-[calc(10.5*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] tabular-nums leading-tight whitespace-nowrap">
                                {formatIDR(seg.amount)}
                              </p>
                              <p className="text-[calc(9.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] tabular-nums leading-tight mt-[calc(2*var(--u))]">
                                {seg.pct}%
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            </SkeletonSection>

            {/* Kartu 3: Tren Keuangan 6 Bulan Terakhir */}
            <section className={`${CARD_CLS} space-y-[calc(12*var(--u))]`}>
              <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
                <h2 className="text-[calc(14.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] truncate">
                  {isID ? 'Tren Keuangan' : 'Financial Trend'}
                </h2>

                {renderFlowToggle(trendType, setTrendType)}
              </div>

              {renderTrendChart()}
            </section>
          </div>

          {/* ==================== PANE 2: BUDGET TERPADU ==================== */}
          <div
            aria-hidden={activeSubTab !== 'budget'}
            className={`w-full shrink-0 px-[calc(16*var(--u))] space-y-[calc(14*var(--u))] ${
              activeSubTab !== 'budget' && !keepAllPanesExpanded
                ? 'h-0 overflow-hidden'
                : ''
            }`}
          >
            {/* Kartu 1: Anggaran Bulanan (Maroon #730217 + Ilustrasi Asli MyKas) */}
            <section className="relative overflow-hidden bg-[#730217] text-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(16*var(--u))]">
              <div className="relative z-10 flex items-center justify-between gap-[calc(8*var(--u))]">
                <h2 className="text-[calc(15.5*var(--u))] font-bold tracking-[-0.015em] text-white truncate">
                  {isID ? 'Anggaran Bulanan' : 'Monthly Budget'}
                </h2>

                {onSaveBudgetLimit && (
                  <button
                    type="button"
                    onClick={openBudgetSheet}
                    aria-label={isID ? 'Atur Anggaran' : 'Edit Budget'}
                    className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] -mr-[calc(4*var(--u))] rounded-[calc(8*var(--u))] active:bg-white/15 text-white flex items-center justify-center shrink-0 transition-transform duration-200 active:scale-90"
                  >
                    <Edit3
                      className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))]"
                      strokeWidth={2}
                    />
                  </button>
                )}
              </div>

              <div className="relative z-10 mt-[calc(14*var(--u))] flex items-center justify-between gap-[calc(8*var(--u))]">
                <div className="min-w-0 flex-1 space-y-[calc(10*var(--u))]">
                  <div>
                    <p className="text-[calc(11.5*var(--u))] font-semibold text-white/90 leading-none">
                      {isTotalBudgetOver
                        ? isID
                          ? 'Melebihi Batas'
                          : 'Over Budget'
                        : isID
                          ? 'Sisa Anggaran'
                          : 'Remaining Budget'}
                    </p>
                    <p className="text-[calc(23*var(--u))] font-bold tracking-[-0.03em] text-white leading-tight mt-[calc(4*var(--u))] tabular-nums truncate">
                      {isTotalBudgetOver
                        ? `-${formatIDR(budgetSpent - totalBudget)}`
                        : formatIDR(remainingBudget)}
                    </p>
                  </div>

                  <div className="relative h-[calc(19*var(--u))] rounded-full bg-white/20 flex items-center pr-[calc(4*var(--u))] overflow-hidden">
                    <div
                      style={{ transform: `scaleX(${budgetVisualRatio})` }}
                      className={`absolute inset-y-0 left-0 w-full rounded-full origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                        isTotalBudgetOver ? 'bg-[#FCA5A5]' : 'bg-white'
                      }`}
                    />
                    <span className="relative z-10 ml-auto px-[calc(7.5*var(--u))] py-[calc(2*var(--u))] rounded-full bg-[#5A0212]/65 text-white text-[calc(10.5*var(--u))] font-bold tabular-nums leading-none">
                      {budgetUsagePct}%
                    </span>
                  </div>
                </div>

                {!budgetIllustrationError && (
                  <img
                    src={BUDGET_ILLUSTRATION_SRC}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    decoding="sync"
                    onError={() => setBudgetIllustrationError(true)}
                    className="w-[calc(114*var(--u))] h-[calc(110*var(--u))] -my-[calc(15*var(--u))] -mr-[calc(6*var(--u))] object-contain scale-x-[1.036] shrink-0 block pointer-events-none select-none"
                  />
                )}
              </div>

              <div className="relative z-10 mt-[calc(16*var(--u))] pt-[calc(2*var(--u))] flex items-center gap-[calc(12*var(--u))]">
                <div className="flex-1 min-w-0 flex items-center gap-[calc(9*var(--u))]">
                  <ExternalLink
                    className="w-[calc(19*var(--u))] h-[calc(19*var(--u))] text-white/95 shrink-0"
                    strokeWidth={2}
                  />
                  <div className="min-w-0">
                    <p className="text-[calc(10.5*var(--u))] font-medium text-white/80 leading-none">
                      {isID ? 'Terpakai' : 'Spent'}
                    </p>
                    <p className="text-[calc(13.5*var(--u))] font-bold tracking-[-0.02em] text-white leading-tight mt-[calc(3*var(--u))] tabular-nums truncate">
                      {formatIDR(budgetSpent)}
                    </p>
                  </div>
                </div>

                <span
                  aria-hidden="true"
                  className="w-[1px] h-[calc(28*var(--u))] bg-white/25 shrink-0"
                />

                <div className="flex-1 min-w-0 flex items-center gap-[calc(9*var(--u))]">
                  <Layers
                    className="w-[calc(19*var(--u))] h-[calc(19*var(--u))] text-white/95 shrink-0"
                    strokeWidth={2}
                  />
                  <div className="min-w-0">
                    <p className="text-[calc(10.5*var(--u))] font-medium text-white/80 leading-none">
                      {isID ? 'Total Anggaran' : 'Total Budget'}
                    </p>
                    <p className="text-[calc(13.5*var(--u))] font-bold tracking-[-0.02em] text-white leading-tight mt-[calc(3*var(--u))] tabular-nums truncate">
                      {formatIDR(totalBudget)}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Banner Pakai Ulang Bulan Lalu (Hanya tampil saat bulan aktif belum punya pos budget) */}
            {showReusePreviousMonthBanner && previousMonthPlan && (
              <section className={`${CARD_CLS} space-y-[calc(11*var(--u))]`}>
                <div className="flex items-start gap-[calc(10*var(--u))]">
                  <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center shrink-0">
                    <History
                      className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                      strokeWidth={2.1}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[calc(13.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] leading-tight">
                      {t.budget.reuseBannerTitle}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] leading-snug mt-[calc(3*var(--u))]">
                      {t.budget.reuseBannerDesc
                        .replace('{count}', String(previousMonthEntries.length))
                        .replace(
                          '{period}',
                          formatPeriodLabel(previousMonthPlan.periodKey, language)
                        )}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
                  <button
                    type="button"
                    disabled={applyingHistory}
                    onClick={() => openHistorySheet(previousMonthEntries)}
                    className="h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] dark:border-[#E06A7D] text-[#730217] dark:text-[#E06A7D] text-[calc(12*var(--u))] font-semibold active:scale-[0.98] transition-transform"
                  >
                    {t.budget.reuseSelect}
                  </button>
                  <button
                    type="button"
                    disabled={applyingHistory}
                    onClick={() => {
                      triggerHaptic([10, 22, 12]);
                      void applyBudgetEntriesBatch(previousMonthEntries);
                    }}
                    className="h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] dark:bg-[#BF0B2C] text-white text-[calc(12*var(--u))] font-semibold active:scale-[0.98] transition-transform disabled:opacity-60"
                  >
                    {applyingHistory ? t.common.loading : t.budget.reuseAll}
                  </button>
                </div>
              </section>
            )}

            {/* Header Section Pos Budget + Riwayat + Tambah */}
            <div className="flex items-center justify-between gap-[calc(8*var(--u))] px-[calc(2*var(--u))]">
              <h3 className="text-[calc(15*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] truncate">
                {t.budget.title}
              </h3>

              <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
                {historyEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openHistorySheet()}
                    className="h-[calc(30*var(--u))] px-[calc(10*var(--u))] rounded-[calc(8*var(--u))] bg-white dark:bg-[#191A20] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#475569] dark:text-[#B8BDC8] active:bg-[#F1F5F9] dark:active:bg-[#292B34] text-[calc(11.5*var(--u))] font-semibold flex items-center gap-[calc(5*var(--u))] transition-transform active:scale-95"
                  >
                    <History
                      className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]"
                      strokeWidth={2.2}
                    />
                    <span>{t.budget.history}</span>
                  </button>
                )}

                {allBudgetRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openAddBudgetItemSheet()}
                    aria-label={
                      isID ? 'Tambah Pos Budget' : 'Add Budget Item'
                    }
                    className="h-[calc(30*var(--u))] px-[calc(10*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] dark:bg-[#BF0B2C] active:bg-[#BF0B2C] text-white text-[calc(11.5*var(--u))] font-semibold flex items-center gap-[calc(4*var(--u))] transition-transform active:scale-95"
                  >
                    <Plus
                      className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]"
                      strokeWidth={2.5}
                    />
                    <span>{t.budget.addBudget}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Daftar Pos Budget: Dipisah Tipis (Berkala di atas, Fleksibel di bawah) */}
            {allBudgetRows.length === 0 ? (
              <section className={`${CARD_CLS} py-[calc(22*var(--u))] text-center space-y-[calc(7*var(--u))]`}>
                <span className="w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-full bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center mx-auto">
                  <Target
                    className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                    strokeWidth={2}
                  />
                </span>
                <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                  {t.budget.emptyUseBudgetTitle}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] max-w-[calc(250*var(--u))] mx-auto leading-snug">
                  {isID
                    ? 'Buat pos berkala (Listrik, Bensin) maupun fleksibel (Jajan, Belanja) sesuai kebutuhanmu.'
                    : 'Create recurring items (Electricity, Fuel) or flexible items (Snacks, Groceries) as needed.'}
                </p>
                <button
                  type="button"
                  onClick={() => openAddBudgetItemSheet()}
                  className="mt-[calc(4*var(--u))] h-[calc(38*var(--u))] px-[calc(16*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] dark:bg-[#BF0B2C] active:bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold transition-transform active:scale-95"
                >
                  {isID ? '+ Tambah Pos Budget' : '+ Add Budget Item'}
                </button>
              </section>
            ) : (
              <div className="space-y-[calc(12*var(--u))]">
                {recurringRows.length > 0 && (
                  <div className="space-y-[calc(6*var(--u))]">
                    <p className="px-[calc(2*var(--u))] text-[calc(10.5*var(--u))] font-bold uppercase tracking-[0.04em] text-[#64748B] dark:text-[#8D94A3]">
                      {t.budget.recurring}
                    </p>
                    <section className="overflow-hidden bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] divide-y divide-[#F1F5F9] dark:divide-[#292B33]">
                      {recurringRows.map(renderBudgetRow)}
                    </section>
                  </div>
                )}

                {flexibleRows.length > 0 && (
                  <div className="space-y-[calc(6*var(--u))]">
                    <p className="px-[calc(2*var(--u))] text-[calc(10.5*var(--u))] font-bold uppercase tracking-[0.04em] text-[#64748B] dark:text-[#8D94A3]">
                      {t.budget.flexible}
                    </p>
                    <section className="overflow-hidden bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] divide-y divide-[#F1F5F9] dark:divide-[#292B33]">
                      {flexibleRows.map(renderBudgetRow)}
                    </section>
                  </div>
                )}
              </div>
            )}

            {/* Kartu Kompak: Pengeluaran Di Luar Budget (Otomatis hilang jika Rp 0) */}
            {outOfBudgetTotal > 0 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setOutOfBudgetSheetOpen(true);
                }}
                className="w-full bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors active:bg-[#FAFAFA] dark:active:bg-[#202229]"
              >
                <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                  <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-[#FEF3C7] dark:bg-[#F2B84B]/15 text-[#D97706] dark:text-[#F2B84B] flex items-center justify-center shrink-0">
                    <AlertCircle
                      className="w-[calc(17.5*var(--u))] h-[calc(17.5*var(--u))]"
                      strokeWidth={2.1}
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[calc(13*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] truncate leading-tight">
                      {t.budget.outOfBudgetTitle}
                    </p>
                    <p className="text-[calc(11*var(--u))] text-[#64748B] dark:text-[#8D94A3] truncate leading-tight mt-[calc(2*var(--u))]">
                      {t.budget.outOfBudgetSubtitle.replace(
                        '{count}',
                        String(outOfBudgetCount)
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-[calc(4*var(--u))] shrink-0">
                  <span className="text-[calc(13*var(--u))] font-bold text-[#D97706] dark:text-[#F2B84B] tabular-nums whitespace-nowrap">
                    {formatIDR(outOfBudgetTotal)}
                  </span>
                  <ChevronRight
                    className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] dark:text-[#656B78]"
                    strokeWidth={2.2}
                  />
                </div>
              </button>
            )}
          </div>

          {/* ==================== PANE 3: TUJUAN ==================== */}
          <div
            aria-hidden={activeSubTab !== 'tujuan'}
            className={`w-full shrink-0 px-[calc(16*var(--u))] space-y-[calc(13*var(--u))] ${
              activeSubTab !== 'tujuan' && !keepAllPanesExpanded
                ? 'h-0 overflow-hidden'
                : ''
            }`}
          >
            {/* Kartu 1: Ringkasan Tujuan */}
            <section className={`${CARD_CLS} space-y-[calc(12*var(--u))]`}>
              <h2 className="text-[calc(15*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] truncate">
                {isID ? 'Ringkasan Tujuan' : 'Goals Summary'}
              </h2>

              <div className="flex items-center gap-[calc(14*var(--u))]">
                <div className="w-[37%] shrink-0">
                  <p className="text-[calc(32*var(--u))] font-bold tracking-[-0.03em] text-[#730217] dark:text-[#E06A7D] leading-none tabular-nums">
                    {goalsSummary.overallPct}%
                  </p>
                  <p className="text-[calc(11*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] leading-snug mt-[calc(6*var(--u))]">
                    {isID ? 'Progres Keseluruhan' : 'Overall Progress'}
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className="w-px self-stretch bg-[#E2E8F0]/80 dark:bg-[#292B33] shrink-0"
                />

                <div className="flex-1 min-w-0 space-y-[calc(8.5*var(--u))]">
                  <div className="flex items-center gap-[calc(8*var(--u))] min-w-0">
                    <Target
                      className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#730217] dark:text-[#E06A7D] shrink-0"
                      strokeWidth={2.1}
                    />
                    <p className="text-[calc(12*var(--u))] leading-tight truncate tabular-nums">
                      <span className="font-bold text-[#0F172A] dark:text-[#E7E8EC]">
                        {goalsSummary.count}
                      </span>{' '}
                      <span className="font-medium text-[#64748B] dark:text-[#8D94A3]">
                        {isID ? 'Tujuan Aktif' : 'Active Goals'}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-[calc(8*var(--u))] min-w-0">
                    <Layers
                      className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#730217] dark:text-[#E06A7D] shrink-0"
                      strokeWidth={2.1}
                    />
                    <p className="text-[calc(12*var(--u))] leading-tight truncate tabular-nums">
                      <span className="font-bold text-[#0F172A] dark:text-[#E7E8EC]">
                        {formatIDR(goalsSummary.totalSaved)}
                      </span>{' '}
                      <span className="font-medium text-[#64748B] dark:text-[#8D94A3]">
                        {isID ? 'Terkumpul' : 'Saved'}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-[calc(8*var(--u))] min-w-0">
                    <Flag
                      className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#730217] dark:text-[#E06A7D] shrink-0"
                      strokeWidth={2.1}
                    />
                    <p className="text-[calc(12*var(--u))] leading-tight truncate tabular-nums">
                      <span className="font-bold text-[#0F172A] dark:text-[#E7E8EC]">
                        {formatIDR(goalsSummary.totalTarget)}
                      </span>{' '}
                      <span className="font-medium text-[#64748B] dark:text-[#8D94A3]">
                        {isID ? 'Total Target' : 'Total Target'}
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Kartu 2: Daftar Tujuan */}
            <section className="overflow-hidden bg-white dark:bg-[#191A20] rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
              <div className="px-[calc(15*var(--u))] pt-[calc(13*var(--u))] pb-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
                <h2 className="text-[calc(15*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC]">
                  {isID ? 'Daftar Tujuan' : 'Goals List'}
                </h2>

                {activeGoals.length > 0 && (
                  <button
                    type="button"
                    onClick={openCreateGoalSheet}
                    aria-label={isID ? 'Tambah Tujuan' : 'Add Goal'}
                    className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] -mr-[calc(4*var(--u))] rounded-[calc(8*var(--u))] active:bg-[#730217]/[0.08] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center shrink-0 transition-transform duration-200 active:scale-90"
                  >
                    <Plus
                      className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                      strokeWidth={2.3}
                    />
                  </button>
                )}
              </div>

              {activeGoals.length === 0 ? (
                <div className="px-[calc(15*var(--u))] pb-[calc(20*var(--u))] pt-[calc(6*var(--u))] text-center space-y-[calc(7*var(--u))]">
                  <span className="w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-full bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center mx-auto">
                    <PiggyBank
                      className="w-[calc(21*var(--u))] h-[calc(21*var(--u))]"
                      strokeWidth={2}
                    />
                  </span>
                  <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                    {isID ? 'Belum Ada Tujuan Finansial' : 'No Financial Goals Yet'}
                  </p>
                  <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] max-w-[calc(240*var(--u))] mx-auto leading-snug">
                    {isID
                      ? 'Buat target tabungan seperti Dana Darurat, Liburan, atau Laptop Baru.'
                      : 'Create savings targets like Emergency Fund, Vacation, or New Laptop.'}
                  </p>
                  <button
                    type="button"
                    onClick={openCreateGoalSheet}
                    className="mt-[calc(4*var(--u))] h-[calc(36*var(--u))] px-[calc(15*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] dark:bg-[#BF0B2C] active:bg-[#BF0B2C] text-white text-[calc(12*var(--u))] font-semibold transition-transform active:scale-95"
                  >
                    {isID ? '+ Tambah Tujuan' : '+ Add Goal'}
                  </button>
                </div>
              ) : (
                <div className="border-t border-[#F1F5F9] dark:border-[#292B33] divide-y divide-[#F1F5F9] dark:divide-[#292B33]">
                  {activeGoals.map((goal) => (
                    <SwipeableGoalRow
                      key={goal.id}
                      goal={goal}
                      isID={isID}
                      isOpen={
                        activeSubTab === 'tujuan' && openSwipeGoalId === goal.id
                      }
                      onOpenSwipe={(id) => setOpenSwipeGoalId(id)}
                      onCloseSwipe={() => setOpenSwipeGoalId(null)}
                      onDeposit={openDepositGoalSheet}
                      onEdit={openEditGoalSheet}
                      onDelete={(target) => setDeletingGoal(target)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Kartu 3: Insight Tujuan */}
            <section className="overflow-hidden rounded-[calc(10*var(--u))] bg-[#F3F5F8] dark:bg-[#191A20] px-[calc(14*var(--u))] py-[calc(11*var(--u))] space-y-[calc(6*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
              <h2 className="text-[calc(14.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] truncate">
                {isID ? 'Insight Tujuan' : 'Goals Insight'}
              </h2>

              <div className="flex items-center gap-[calc(12*var(--u))]">
                {!insightGoalIllustrationError ? (
                  <img
                    src={INSIGHT_TUJUAN_SRC}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    decoding="sync"
                    onError={() => setInsightGoalIllustrationError(true)}
                    className="w-[calc(110*var(--u))] h-[calc(88*var(--u))] -my-[calc(11*var(--u))] -ml-[calc(6*var(--u))] object-contain scale-[1.06] shrink-0 block pointer-events-none select-none"
                  />
                ) : (
                  <span className="w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-full bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center shrink-0">
                    <Target
                      className="w-[calc(25*var(--u))] h-[calc(25*var(--u))]"
                      strokeWidth={2}
                    />
                  </span>
                )}

                <span
                  aria-hidden="true"
                  className="w-px h-[calc(44*var(--u))] bg-[#E2E8F0] dark:bg-[#292B33] shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <p className="text-[calc(14.5*var(--u))] font-bold tracking-[-0.015em] text-[#730217] dark:text-[#E06A7D] leading-snug">
                    {goalInsightHeadline}
                  </p>
                  <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] leading-snug mt-[calc(2*var(--u))]">
                    {goalInsightSubtext}
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* ==================== BOTTOM SHEETS ==================== */}

      {/* 1. BottomSheet Pemilih Periode */}
      <BottomSheet
        open={periodSheetOpen}
        onClose={() => setPeriodSheetOpen(false)}
        title={t.analisis.period}
      >
        <div className="pb-[calc(4*var(--u))]">
          <div className={SHEET_LIST_CLS}>
            {periodOptions.map((item) => {
              const active = item.key === activePeriod.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    handleSelectPeriod(item.key);
                    setPeriodSheetOpen(false);
                  }}
                  className={`w-full px-[calc(14*var(--u))] py-[calc(13*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] capitalize text-left transition-colors ${
                    active
                      ? 'bg-[#FCECEF] dark:bg-[#3B1720]'
                      : 'bg-[#FAFAFA] dark:bg-[#202229] active:bg-[#F1F5F9] dark:active:bg-[#292B34]'
                  }`}
                >
                  <span
                    className={`text-[calc(14*var(--u))] leading-snug text-[#0F172A] dark:text-[#E7E8EC] ${
                      active ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span
                    className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      active
                        ? 'bg-[#730217] text-white'
                        : 'border-[1.75px] border-[#CBD5E1] dark:border-[#656B78]'
                    }`}
                  >
                    {active && (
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

      {/* 2. BottomSheet Ekspor Laporan Keuangan */}
      <BottomSheet
        open={exportSheetOpen}
        onClose={() => setExportSheetOpen(false)}
        title={isID ? 'Ekspor Laporan' : 'Export Report'}
        subtitle={activePeriod.label}
      >
        <div className="space-y-[calc(12*var(--u))]">
          <div className={SHEET_LIST_CLS}>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="w-full px-[calc(14*var(--u))] py-[calc(13*var(--u))] flex items-center gap-[calc(11*var(--u))] text-left active:bg-[#F1F5F9] dark:active:bg-[#292B34]"
            >
              <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-white dark:bg-[#292B34] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center shrink-0">
                <FileSpreadsheet
                  className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                  strokeWidth={2}
                />
              </span>
              <div className="min-w-0">
                <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                  {isID ? 'Unduh File CSV' : 'Download CSV File'}
                </p>
                <p className="text-[calc(11*var(--u))] text-[#64748B] dark:text-[#8D94A3]">
                  {isID
                    ? 'Cocok dibuka di Excel atau Google Sheets.'
                    : 'Ready for Excel or Google Sheets.'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyReportSummary()}
              className="w-full px-[calc(14*var(--u))] py-[calc(13*var(--u))] flex items-center gap-[calc(11*var(--u))] text-left active:bg-[#F1F5F9] dark:active:bg-[#292B34]"
            >
              <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-white dark:bg-[#292B34] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center shrink-0">
                <Copy
                  className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                  strokeWidth={2}
                />
              </span>
              <div className="min-w-0">
                <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                  {isID ? 'Salin Ringkasan Teks' : 'Copy Text Summary'}
                </p>
                <p className="text-[calc(11*var(--u))] text-[#64748B] dark:text-[#8D94A3]">
                  {isID
                    ? 'Salin laporan ringkas untuk dibagikan.'
                    : 'Copy concise summary to share.'}
                </p>
              </div>
            </button>
          </div>

          {exportFeedback && (
            <p className="text-[calc(12*var(--u))] font-medium text-[#065F46] dark:text-[#4CCB82] text-center">
              {exportFeedback}
            </p>
          )}
        </div>
      </BottomSheet>

      {/* 3. BottomSheet Ubah Batas Anggaran Total Bulanan */}
      <BottomSheet
        open={editBudgetSheetOpen}
        onClose={() => {
          setIsBudgetInputFocused(false);
          setEditBudgetSheetOpen(false);
        }}
        title={
          isID ? 'Atur Total Anggaran Bulanan' : 'Set Monthly Budget Limit'
        }
        subtitle={activePeriod.label}
      >
        <form onSubmit={handleSaveBudget} className="space-y-[calc(14*var(--u))]">
          <div className="space-y-[calc(6*var(--u))]">
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(14*var(--u))] h-[calc(48*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-transparent focus-within:border-[#730217] dark:focus-within:border-[#E06A7D] focus-within:bg-white dark:focus-within:bg-[#292B34] transition-colors">
              <span className="text-[calc(17*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] shrink-0">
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
                  const num = Number(e.target.value.replace(/\D/g, '') || 0);
                  if (num <= 999_999_999_999) setBudgetLimitInput(num);
                }}
                placeholder="0"
                className="w-full bg-transparent text-[calc(18*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#E7E8EC] placeholder:text-[#94A3B8] dark:placeholder:text-[#8D94A3] tabular-nums outline-none focus:outline-none select-text"
              />
              {budgetLimitInput > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setBudgetLimitInput(0);
                  }}
                  aria-label={isID ? 'Batalkan nominal' : 'Clear amount'}
                  className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white dark:bg-[#323540] text-[#64748B] dark:text-[#B8BDC8] flex items-center justify-center shrink-0"
                >
                  <X className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" />
                </button>
              )}
            </div>

            {autoAllocatedTotalBudget > 0 &&
              budgetLimitInput > 0 &&
              budgetLimitInput < autoAllocatedTotalBudget && (
                <p className="text-[calc(11*var(--u))] text-[#B45309] dark:text-[#F2B84B] leading-snug">
                  {isID
                    ? `Minimal mengikuti total seluruh pos budget (${formatIDR(autoAllocatedTotalBudget)}).`
                    : `Minimum follows total of all budget items (${formatIDR(autoAllocatedTotalBudget)}).`}
                </p>
              )}
          </div>

          {autoAllocatedTotalBudget > 0 && (
            <button
              type="button"
              disabled={savingBudget}
              onClick={() => void handleResetBudgetToAuto()}
              className="w-full px-[calc(12*var(--u))] py-[calc(10*var(--u))] rounded-[calc(8*var(--u))] bg-[#FDF2F5] dark:bg-[#3B1720] active:bg-[#FCECEF] dark:active:bg-[#46101D] text-[#730217] dark:text-[#E06A7D] text-[calc(12*var(--u))] font-semibold flex items-center justify-between gap-[calc(8*var(--u))] transition-colors"
            >
              <span className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                <RotateCcw className="w-[calc(14*var(--u))] h-[calc(14*var(--u))] shrink-0" />
                <span className="truncate">
                  {isID
                    ? 'Ikuti Total Pos Budget'
                    : 'Auto from Budget Items'}
                </span>
              </span>
              <span className="font-bold tabular-nums shrink-0">
                {formatIDR(autoAllocatedTotalBudget)}
              </span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
            <button
              type="button"
              onClick={() => setEditBudgetSheetOpen(false)}
              className={OUTLINE_BTN_CLS}
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={budgetLimitInput <= 0 || savingBudget}
              className={`${PRIMARY_BTN_CLS} disabled:bg-[#CBD5E1] dark:disabled:bg-[#323540] dark:disabled:text-[#656B78] disabled:cursor-not-allowed`}
            >
              {savingBudget ? t.common.loading : t.common.save}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* 4. BottomSheet Tambah / Ubah Pos Budget (Fleksibel vs Berkala) */}
      <BottomSheet
        open={budgetItemSheetOpen}
        onClose={() => setBudgetItemSheetOpen(false)}
        title={
          editingBudgetRow
            ? isID
              ? 'Ubah Pos Budget'
              : 'Edit Budget Item'
            : isID
              ? 'Tambah Pos Budget'
              : 'Add Budget Item'
        }
      >
        <form
          onSubmit={(e) => void handleSaveBudgetItem(e)}
          className="space-y-[calc(13*var(--u))]"
        >
          {/* Nama Pos Budget */}
          <div className="space-y-[calc(6*var(--u))]">
            <label
              htmlFor="mk-budget-item-name"
              className="block text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]"
            >
              {t.budget.itemNameLabel}
            </label>
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-[#E2E8F0] dark:border-[#30333D] focus-within:border-[#730217] dark:focus-within:border-[#E06A7D] focus-within:bg-white dark:focus-within:bg-[#292B34] transition-colors">
              <input
                id="mk-budget-item-name"
                type="text"
                autoCapitalize="words"
                maxLength={32}
                value={budgetItemNameInput}
                onChange={(e) =>
                  setBudgetItemNameInput(formatSmartTitleCase(e.target.value))
                }
                placeholder={t.budget.itemNamePlaceholder}
                className="w-full bg-transparent text-[calc(13.5*var(--u))] font-medium text-[#0F172A] dark:text-[#E7E8EC] placeholder:text-[#94A3B8] dark:placeholder:text-[#8D94A3] outline-none focus:outline-none select-text"
              />
              {budgetItemNameInput.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    setBudgetItemNameInput('');
                  }}
                  aria-label={isID ? 'Hapus nama' : 'Clear name'}
                  className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-white dark:bg-[#323540] text-[#64748B] dark:text-[#B8BDC8] flex items-center justify-center shrink-0"
                >
                  <X className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]" />
                </button>
              )}
            </div>
          </div>

          {/* Kategori Induk (Grafik Analisis) */}
          <div className="space-y-[calc(6*var(--u))]">
            <p className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
              {t.budget.parentCategoryLabel}
            </p>
            <div className="grid grid-cols-4 gap-[calc(6*var(--u))] max-h-[calc(154*var(--u))] overflow-y-auto pr-[calc(2*var(--u))]">
              {selectableBudgetCategories.map((cat) => {
                const selected = cat.key === budgetItemParentKey;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      setBudgetItemParentKey(cat.key);
                    }}
                    className={`rounded-[calc(8*var(--u))] py-[calc(7*var(--u))] px-[calc(4*var(--u))] flex flex-col items-center gap-[calc(4*var(--u))] transition-colors active:scale-95 ${
                      selected
                        ? 'bg-[#FCECEF] dark:bg-[#3B1720] ring-1 ring-[#730217] dark:ring-[#E06A7D]'
                        : 'bg-[#FAFAFA] dark:bg-[#202229]'
                    }`}
                  >
                    {renderCategoryIcon(
                      cat.key,
                      'expense',
                      cat.label[language],
                      'w-[calc(30*var(--u))] h-[calc(30*var(--u))]',
                      'w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]'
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

          {/* Pola Waktu: Fleksibel vs Berkala */}
          <div className="space-y-[calc(6*var(--u))]">
            <p className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
              {t.budget.patternLabel}
            </p>
            <div className="grid grid-cols-2 p-[calc(3*var(--u))] rounded-[calc(8*var(--u))] bg-[#F1F5F9] dark:bg-[#292B34] gap-[calc(4*var(--u))]">
              {(
                [
                  { key: 'flexible', label: t.budget.flexible },
                  { key: 'recurring', label: t.budget.recurring }
                ] as const
              ).map((opt) => {
                const active = budgetItemPattern === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      if (active) return;
                      triggerHaptic(6);
                      setBudgetItemPattern(opt.key);
                    }}
                    className={`h-[calc(34*var(--u))] rounded-[calc(6*var(--u))] text-[calc(12*var(--u))] font-semibold transition-colors ${
                      active
                        ? 'bg-[#730217] text-white'
                        : 'text-[#475569] dark:text-[#B8BDC8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Siklus (Khusus Berkala) */}
          {budgetItemPattern === 'recurring' && (
            <div className="space-y-[calc(6*var(--u))]">
              <p className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                {t.budget.frequencyLabel}
              </p>
              <div className="grid grid-cols-4 gap-[calc(6*var(--u))]">
                {BUDGET_FREQUENCIES.map((freq) => {
                  const active = budgetItemFrequency === freq;
                  return (
                    <button
                      key={freq}
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setBudgetItemFrequency(freq);
                      }}
                      className={`h-[calc(34*var(--u))] px-[calc(4*var(--u))] rounded-[calc(8*var(--u))] text-[calc(11*var(--u))] font-semibold transition-colors ${
                        active
                          ? 'bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] ring-1 ring-[#730217] dark:ring-[#E06A7D]'
                          : 'bg-[#FAFAFA] dark:bg-[#202229] text-[#475569] dark:text-[#B8BDC8]'
                      }`}
                    >
                      {getFrequencyLabel(freq)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Nominal */}
          <div className="space-y-[calc(6*var(--u))]">
            <label
              htmlFor="mk-budget-item-amount"
              className="block text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]"
            >
              {budgetItemPattern === 'recurring'
                ? t.budget.amountPerCycle
                : t.budget.monthlyLimit}
            </label>
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(14*var(--u))] h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-[#E2E8F0] dark:border-[#30333D] focus-within:border-[#730217] dark:focus-within:border-[#E06A7D] focus-within:bg-white dark:focus-within:bg-[#292B34] transition-colors">
              <span className="text-[calc(16*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] shrink-0">
                Rp
              </span>
              <input
                id="mk-budget-item-amount"
                type="text"
                inputMode="numeric"
                value={formatNumberID(budgetItemAmountInput)}
                onChange={(e) => {
                  const num = Number(e.target.value.replace(/\D/g, '') || 0);
                  if (num <= 999_999_999_999) setBudgetItemAmountInput(num);
                }}
                placeholder="0"
                className="w-full bg-transparent text-[calc(17*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] placeholder:text-[#94A3B8] dark:placeholder:text-[#8D94A3] tabular-nums outline-none focus:outline-none select-text"
              />
            </div>

            {budgetItemPattern === 'recurring' && budgetItemAmountInput > 0 && (
              <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] flex items-center justify-between">
                <span>
                  {t.budget.monthlyEstimate} (
                  {BUDGET_FREQ_MULTIPLIER[budgetItemFrequency]}x)
                </span>
                <span className="font-bold text-[#730217] dark:text-[#E06A7D] tabular-nums">
                  {formatIDR(computedMonthlyEstimate)}
                </span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-[calc(10*var(--u))] pt-[calc(2*var(--u))]">
            <button
              type="button"
              onClick={() => setBudgetItemSheetOpen(false)}
              className={OUTLINE_BTN_CLS}
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={!budgetItemNameInput.trim() || budgetItemAmountInput <= 0}
              className={`${PRIMARY_BTN_CLS} disabled:bg-[#CBD5E1] dark:disabled:bg-[#323540] dark:disabled:text-[#656B78] disabled:cursor-not-allowed`}
            >
              {t.common.save}
            </button>
          </div>

          {editingBudgetRow && (
            <button
              type="button"
              onClick={() => void handleDeleteBudgetItem()}
              className="w-full h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] bg-[#FDF2F5] dark:bg-[#3B1720] text-[#BF0B2C] dark:text-[#F07178] text-[calc(12.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))]"
            >
              <Trash2 className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
              <span>{isID ? 'Hapus Pos Budget' : 'Delete Budget Item'}</span>
            </button>
          )}
        </form>
      </BottomSheet>

      {/* 5. BottomSheet Riwayat Pos Budget (Pakai Ulang Bulan Sebelumnya) */}
      <BottomSheet
        open={historySheetOpen}
        onClose={() => setHistorySheetOpen(false)}
        title={t.budget.historyTitle}
        subtitle={t.budget.historySubtitle}
        footer={
          historyEntries.length > 0 ? (
            <button
              type="button"
              disabled={selectedHistoryIds.size === 0 || applyingHistory}
              onClick={() => void handleConfirmApplyHistory()}
              className={`w-full ${PRIMARY_BTN_CLS} disabled:bg-[#CBD5E1] dark:disabled:bg-[#323540] dark:disabled:text-[#656B78] disabled:cursor-not-allowed`}
            >
              {applyingHistory
                ? t.common.loading
                : t.budget.applySelected.replace(
                    '{count}',
                    String(selectedHistoryIds.size)
                  )}
            </button>
          ) : undefined
        }
      >
        {historyEntries.length === 0 ? (
          <p className="py-[calc(18*var(--u))] text-center text-[calc(12.5*var(--u))] text-[#64748B] dark:text-[#8D94A3]">
            {t.budget.historyEmpty}
          </p>
        ) : (
          <div className={SHEET_LIST_CLS}>
            {historyEntries.map((entry) => {
              const alreadyAdded = activeBudgetSignatureSet.has(entry.id);
              const checked = selectedHistoryIds.has(entry.id);
              return (
                <button
                  key={entry.id}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => handleToggleHistoryEntry(entry.id)}
                  className={`w-full px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors ${
                    alreadyAdded
                      ? 'opacity-55 cursor-not-allowed'
                      : checked
                        ? 'bg-[#FCECEF] dark:bg-[#3B1720]'
                        : 'bg-[#FAFAFA] dark:bg-[#202229] active:bg-[#F1F5F9] dark:active:bg-[#292B34]'
                  }`}
                >
                  <div className="flex items-center gap-[calc(10*var(--u))] min-w-0 flex-1">
                    {renderCategoryIcon(
                      entry.categoryKey,
                      'expense',
                      entry.name,
                      'w-[calc(32*var(--u))] h-[calc(32*var(--u))]',
                      'w-[calc(15*var(--u))] h-[calc(15*var(--u))]'
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[calc(13*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] truncate leading-tight">
                        {entry.name}
                      </p>
                      <p className="text-[calc(10.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] truncate leading-tight mt-[calc(2*var(--u))]">
                        {entry.categoryLabel[language]} ·{' '}
                        {entry.pattern === 'recurring' && entry.frequency
                          ? getFrequencyLabel(entry.frequency)
                          : t.budget.flexible}{' '}
                        · {formatIDR(entry.limit)}
                      </p>
                    </div>
                  </div>

                  {alreadyAdded ? (
                    <span className="text-[calc(10.5*var(--u))] font-semibold text-[#64748B] dark:text-[#8D94A3] shrink-0">
                      {t.budget.alreadyAdded}
                    </span>
                  ) : (
                    <span
                      className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-[#730217] text-white'
                          : 'border-[1.75px] border-[#CBD5E1] dark:border-[#656B78]'
                      }`}
                    >
                      {checked && (
                        <Check
                          className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
                          strokeWidth={2.8}
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* 6. BottomSheet Rincian Pengeluaran Di Luar Budget */}
      <BottomSheet
        open={outOfBudgetSheetOpen}
        onClose={() => setOutOfBudgetSheetOpen(false)}
        title={t.budget.outOfBudgetTitle}
        subtitle={`${activePeriod.label} · ${formatIDR(outOfBudgetTotal)}`}
      >
        <div className="space-y-[calc(10*var(--u))]">
          <div className={SHEET_LIST_CLS}>
            {outOfBudgetGroups.map((grp) => (
              <div
                key={grp.categoryKey}
                className="px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]"
              >
                <div className="flex items-center gap-[calc(10*var(--u))] min-w-0 flex-1">
                  {renderCategoryIcon(
                    grp.categoryKey,
                    'expense',
                    grp.label[language],
                    'w-[calc(34*var(--u))] h-[calc(34*var(--u))]',
                    'w-[calc(16*var(--u))] h-[calc(16*var(--u))]'
                  )}
                  <div className="min-w-0">
                    <p className="text-[calc(13*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] truncate leading-tight">
                      {grp.label[language]}
                    </p>
                    <p className="text-[calc(11*var(--u))] text-[#64748B] dark:text-[#8D94A3] tabular-nums leading-tight mt-[calc(2*var(--u))]">
                      {grp.count} {isID ? 'transaksi' : 'transactions'} ·{' '}
                      <span className="font-semibold text-[#D97706] dark:text-[#F2B84B]">
                        {formatIDR(grp.total)}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setOutOfBudgetSheetOpen(false);
                    openAddBudgetItemSheet({
                      name: grp.label[language],
                      parentKey: grp.categoryKey,
                      amount: grp.total,
                      pattern: 'flexible'
                    });
                  }}
                  className="h-[calc(30*var(--u))] px-[calc(10*var(--u))] rounded-[calc(8*var(--u))] bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] text-[calc(11*var(--u))] font-semibold shrink-0 active:scale-95 transition-transform"
                >
                  {t.budget.createBudgetFromOut}
                </button>
              </div>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* 7. BottomSheet Tambah / Ubah Tujuan Finansial */}
      <BottomSheet
        open={goalFormOpen}
        onClose={() => setGoalFormOpen(false)}
        title={
          editingGoalId
            ? isID
              ? 'Ubah Tujuan'
              : 'Edit Goal'
            : isID
              ? 'Tambah Tujuan'
              : 'Add Goal'
        }
      >
        <form
          onSubmit={(e) => void handleSaveGoalForm(e)}
          className="space-y-[calc(12*var(--u))]"
        >
          <div className="space-y-[calc(6*var(--u))]">
            <label className="text-[calc(12*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
              {isID ? 'Nama Tujuan' : 'Goal Name'}
            </label>
            <input
              type="text"
              autoCapitalize="words"
              maxLength={32}
              value={goalTitleInput}
              onChange={(e) =>
                setGoalTitleInput(formatSmartTitleCase(e.target.value))
              }
              placeholder={
                isID
                  ? 'Contoh: Dana Darurat, Liburan'
                  : 'e.g. Emergency Fund, Vacation'
              }
              className="w-full h-[calc(44*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-[#E2E8F0] dark:border-[#30333D] focus:border-[#730217] dark:focus:border-[#E06A7D] focus:bg-white dark:focus:bg-[#292B34] text-[calc(13.5*var(--u))] text-[#0F172A] dark:text-[#E7E8EC] outline-none focus:outline-none select-text"
            />
          </div>

          <div className="space-y-[calc(6*var(--u))]">
            <label className="text-[calc(12*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
              {isID ? 'Target Nominal' : 'Target Amount'}
            </label>
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-[#E2E8F0] dark:border-[#30333D] focus-within:border-[#730217] dark:focus-within:border-[#E06A7D] focus-within:bg-white dark:focus-within:bg-[#292B34]">
              <span className="text-[calc(14*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC]">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={formatNumberID(goalTargetInput)}
                onChange={(e) => {
                  const num = Number(e.target.value.replace(/\D/g, '') || 0);
                  if (num <= 999_999_999_999) setGoalTargetInput(num);
                }}
                placeholder="0"
                className="w-full bg-transparent text-[calc(15*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] tabular-nums outline-none focus:outline-none select-text"
              />
            </div>
          </div>

          <div className="space-y-[calc(6*var(--u))]">
            <label className="text-[calc(12*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
              {isID ? 'Dana Terkumpul' : 'Saved Amount'}
            </label>
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-[#E2E8F0] dark:border-[#30333D] focus-within:border-[#730217] dark:focus-within:border-[#E06A7D] focus-within:bg-white dark:focus-within:bg-[#292B34]">
              <span className="text-[calc(14*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC]">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={formatNumberID(goalSavedInput)}
                onChange={(e) => {
                  const num = Number(e.target.value.replace(/\D/g, '') || 0);
                  if (num <= 999_999_999_999) setGoalSavedInput(num);
                }}
                placeholder="0"
                className="w-full bg-transparent text-[calc(15*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] tabular-nums outline-none focus:outline-none select-text"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-[calc(10*var(--u))] pt-[calc(4*var(--u))]">
            <button
              type="button"
              onClick={() => setGoalFormOpen(false)}
              className={OUTLINE_BTN_CLS}
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={!goalTitleInput.trim() || goalTargetInput <= 0}
              className={`${PRIMARY_BTN_CLS} disabled:bg-[#CBD5E1] disabled:dark:bg-[#323540] disabled:dark:text-[#656B78] disabled:cursor-not-allowed`}
            >
              {t.common.save}
            </button>
          </div>

          {editingGoalId && (
            <button
              type="button"
              onClick={() => void handleDeleteGoalAction(editingGoalId)}
              className="w-full h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FDF2F5] dark:bg-[#3B1720] text-[#BF0B2C] dark:text-[#F07178] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))]"
            >
              <Trash2 className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]" />
              <span>{isID ? 'Hapus Tujuan' : 'Delete Goal'}</span>
            </button>
          )}
        </form>
      </BottomSheet>

      {/* 8. BottomSheet Setor Dana ke Tujuan */}
      <BottomSheet
        open={depositGoalTarget !== null}
        onClose={() => setDepositGoalTarget(null)}
        title={
          depositGoalTarget
            ? `${isID ? 'Setor ke' : 'Deposit to'} ${formatSmartTitleCase(depositGoalTarget.title)}`
            : ''
        }
        subtitle={
          depositGoalTarget
            ? `${formatIDR(depositGoalTarget.savedAmount)} / ${formatIDR(depositGoalTarget.targetAmount)}`
            : undefined
        }
      >
        <form
          onSubmit={(e) => void handleConfirmGoalDeposit(e)}
          className="space-y-[calc(14*var(--u))]"
        >
          <div className="space-y-[calc(6*var(--u))]">
            <label className="text-[calc(12*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
              {isID ? 'Nominal Setoran' : 'Deposit Amount'}
            </label>
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(14*var(--u))] h-[calc(48*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#292B34] border border-transparent focus-within:border-[#730217] dark:focus-within:border-[#E06A7D] focus-within:bg-white dark:focus-within:bg-[#292B34]">
              <span className="text-[calc(17*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC]">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={formatNumberID(depositAmountInput)}
                onChange={(e) => {
                  const num = Number(e.target.value.replace(/\D/g, '') || 0);
                  if (num <= 999_999_999_999) setDepositAmountInput(num);
                }}
                placeholder="0"
                className="w-full bg-transparent text-[calc(18*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] tabular-nums outline-none focus:outline-none select-text"
              />
            </div>
          </div>

          {sortedWallets.length > 0 && (
            <div className="space-y-[calc(6*var(--u))]">
              <p className="text-[calc(12*var(--u))] font-semibold text-[#0F172A] dark:text-[#E7E8EC]">
                {isID ? 'Sumber Dana (Wallet)' : 'Funding Source (Wallet)'}
              </p>
              <div className={`${SHEET_LIST_CLS} max-h-[calc(156*var(--u))] overflow-y-auto`}>
                {sortedWallets.map((w) => {
                  const selected = w.id === depositWalletId;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setDepositWalletId(w.id);
                      }}
                      className={`w-full px-[calc(12*var(--u))] py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(8*var(--u))] text-left ${
                        selected
                          ? 'bg-[#FCECEF] dark:bg-[#3B1720]'
                          : 'bg-[#FAFAFA] dark:bg-[#202229]'
                      }`}
                    >
                      <div className="flex items-center gap-[calc(8*var(--u))] min-w-0">
                        <Wallet
                          className={`w-[calc(15*var(--u))] h-[calc(15*var(--u))] shrink-0 ${
                            selected
                              ? 'text-[#730217] dark:text-[#E06A7D]'
                              : 'text-[#64748B] dark:text-[#8D94A3]'
                          }`}
                        />
                        <span className="text-[calc(13*var(--u))] font-semibold truncate text-[#0F172A] dark:text-[#E7E8EC]">
                          {w.name}
                        </span>
                      </div>
                      <span className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#8D94A3] tabular-nums shrink-0">
                        {formatIDR(w.balance)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
            <button
              type="button"
              onClick={() => setDepositGoalTarget(null)}
              className={OUTLINE_BTN_CLS}
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={depositAmountInput <= 0 || savingDeposit}
              className={`${PRIMARY_BTN_CLS} disabled:bg-[#CBD5E1] disabled:dark:bg-[#323540] disabled:dark:text-[#656B78] disabled:cursor-not-allowed`}
            >
              {savingDeposit
                ? t.common.loading
                : isID
                  ? 'Simpan Setoran'
                  : 'Save Deposit'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* 9. BottomSheet Konfirmasi Hapus Tujuan */}
      <BottomSheet
        open={deletingGoal !== null}
        onClose={() => setDeletingGoal(null)}
        title={isID ? 'Hapus Tujuan?' : 'Delete Goal?'}
      >
        {deletingGoal && (
          <div className="space-y-[calc(14*var(--u))]">
            <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] dark:bg-[#202229] px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
              <div className="min-w-0">
                <p className="text-[calc(13.5*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] truncate">
                  {formatSmartTitleCase(deletingGoal.title)}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] tabular-nums truncate mt-[calc(2*var(--u))]">
                  {formatIDR(deletingGoal.savedAmount)} /{' '}
                  {formatIDR(deletingGoal.targetAmount)}
                </p>
              </div>
              <span className="px-[calc(8*var(--u))] py-[calc(3*var(--u))] rounded-full bg-[#FCECEF] dark:bg-[#3B1720] text-[#730217] dark:text-[#E06A7D] text-[calc(11*var(--u))] font-bold tabular-nums shrink-0">
                {deletingGoal.targetAmount > 0
                  ? Math.min(
                      100,
                      Math.round(
                        (deletingGoal.savedAmount / deletingGoal.targetAmount) *
                          100
                      )
                    )
                  : 0}
                %
              </span>
            </div>

            <p className="text-[calc(12*var(--u))] text-[#64748B] dark:text-[#8D94A3] leading-snug">
              {isID
                ? 'Tujuan finansial ini akan dihapus dari daftar. Saldo wallet kamu tidak berubah.'
                : 'This financial goal will be removed from your list. Your wallet balances remain unchanged.'}
            </p>

            <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={() => setDeletingGoal(null)}
                className={OUTLINE_BTN_CLS}
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteGoalAction(deletingGoal.id)}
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

export default AnalisisPage;
