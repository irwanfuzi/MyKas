import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  Edit3,
  Film,
  Fuel,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  MoreHorizontal,
  Plane,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Target,
  TrendingUp,
  Utensils,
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
import { MonthlyBudgetPlan, MyKasTransaction } from '../../types/finance';

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

interface CategoryStyleMeta {
  imageSrc: string;
  barColor: string;
  iconBg: string;
  iconText: string;
  Icon: IconCompType;
}

export interface AnalisisPageProps {
  transactions: MyKasTransaction[];
  customCategories?: CustomCategoryItem[];
  monthlyBudget: MonthlyBudgetPlan | null;
  isLoading?: boolean;
  isRefreshing?: boolean;
  onSaveBudgetLimit?: (periodKey: string, totalLimit: number) => Promise<void>;
  /** @deprecated Ditangani otomatis oleh Global Back Handler (src/lib/back.ts) via BottomSheet */
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const CUSTOM_CATEGORIES_PREF_KEY = 'mykas_custom_categories_v1';
const EXPENSE_ICON_DIR = '/images/mykas/transaksi/pengeluaran/';
const OUTLINE_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]';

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

const formatIDR = (val: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val)}`;

function getRecentMonths(lang: AppLanguage): Array<{
  key: string;
  label: string;
}> {
  const base = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const dt = new Date(base.getFullYear(), base.getMonth() - i, 1);
    return {
      key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
      label: dt.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
        month: 'long',
        year: 'numeric'
      })
    };
  });
}

function getCategoryStyle(
  categoryKey: string,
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
  const hit = EXPENSE_CATEGORY_STYLES[categoryKey];
  if (hit) {
    return {
      imageSrc: `${EXPENSE_ICON_DIR}${hit[0]}`,
      barColor: hit[1],
      iconBg: hit[2],
      iconText: hit[3],
      Icon: hit[4]
    };
  }
  return {
    imageSrc: `${EXPENSE_ICON_DIR}lainnya.png`,
    barColor: 'bg-[#730217]',
    iconBg: 'bg-[#730217]/[0.08]',
    iconText: 'text-[#730217]',
    Icon: Receipt
  };
}

export const AnalisisPage: React.FC<AnalisisPageProps> = ({
  transactions,
  customCategories: controlledCustomCategories,
  monthlyBudget,
  isLoading = false,
  isRefreshing = false,
  onSaveBudgetLimit
}) => {
  const { language, t } = useAppLanguage();
  const isID = language === 'id';

  const periodOptions = useMemo(() => getRecentMonths(language), [language]);
  const defaultPeriodKey = periodOptions[0].key;

  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>(() =>
    readContextPreference<string>('analisis_period_key', defaultPeriodKey)
  );
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);

  const [editBudgetSheetOpen, setEditBudgetSheetOpen] = useState(false);
  const [budgetLimitInput, setBudgetLimitInput] = useState<number>(12000000);
  const [savingBudget, setSavingBudget] = useState(false);
  const [isBudgetInputFocused, setIsBudgetInputFocused] = useState(false);
  const [failedCategoryImages, setFailedCategoryImages] = useState<
    Record<string, boolean>
  >({});
  const [, setCategoryAssetTick] = useState(0);

  const budgetInputRef = useRef<HTMLInputElement | null>(null);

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

  // Lepas fokus input (tutup keyboard) dulu saat swipe-back sebelum menutup BottomSheet anggaran
  useBackAction(editBudgetSheetOpen && isBudgetInputFocused, blurBudgetInput);

  const activePeriod = useMemo(
    () =>
      periodOptions.find((p) => p.key === selectedPeriodKey) || periodOptions[0],
    [periodOptions, selectedPeriodKey]
  );

  const { income, expense, categoryBreakdown } = useMemo(() => {
    let totalInc = 0;
    let totalExp = 0;
    const catMap = new Map<
      string,
      {
        key: string;
        label: Record<AppLanguage, string>;
        spent: number;
      }
    >();

    transactions.forEach((tx) => {
      if (tx.periodKey !== activePeriod.key) return;
      if (tx.type === 'income') {
        totalInc += tx.amount;
      } else if (tx.type === 'expense') {
        totalExp += tx.amount;
        const existing = catMap.get(tx.categoryKey);
        if (existing) {
          existing.spent += tx.amount;
        } else {
          catMap.set(tx.categoryKey, {
            key: tx.categoryKey,
            label: tx.categoryLabel,
            spent: tx.amount
          });
        }
      }
    });

    return {
      income: totalInc,
      expense: totalExp,
      categoryBreakdown: Array.from(catMap.values()).sort(
        (a, b) => b.spent - a.spent
      )
    };
  }, [transactions, activePeriod.key]);

  const totalBudget =
    monthlyBudget && monthlyBudget.periodKey === activePeriod.key
      ? monthlyBudget.totalLimit
      : 12000000;

  const netSavings = Math.max(0, income - expense);
  const savingRate = income > 0 ? Math.round((netSavings / income) * 100) : 0;
  const budgetUsagePct =
    totalBudget > 0
      ? Math.min(100, Math.round((expense / totalBudget) * 100))
      : 0;
  const remainingBudget = Math.max(0, totalBudget - expense);

  const showSkeleton = isLoading || isRefreshing;
  const hasBudgetData =
    !showSkeleton && (monthlyBudget !== null || transactions.length > 0);
  const hasTransactionData = !showSkeleton && transactions.length > 0;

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
    } finally {
      setSavingBudget(false);
    }
  };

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

      {/* 2. Kartu Budget & Anggaran Bulan Ini */}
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
              className="absolute inset-y-0 left-0 w-full rounded-full bg-[#F28C0F] origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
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
          <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(14*var(--u))]">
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
          </div>
        </SkeletonSection>
      </section>

      {/* 4. Rincian Pengeluaran per Kategori */}
      <section>
        <div className="mb-[calc(12*var(--u))]">
          {showSkeleton ? (
            <SkeletonTitle width="136px" size="sm" />
          ) : (
            <h3 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] mykas-skeleton-reveal">
              {t.analisis.topCategories}
            </h3>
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
                {isID ? 'Belum Ada Pengeluaran' : 'No Expenses Yet'}
              </p>
              <p className="mt-[calc(3*var(--u))] text-[calc(11*var(--u))] font-normal text-[#94A3B8] max-w-[calc(230*var(--u))] leading-snug">
                {isID
                  ? 'Belum ada pengeluaran tercatat pada periode ini.'
                  : 'No expenses recorded in this period.'}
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
                } = getCategoryStyle(cat.key, customCategory);
                const sharePct =
                  expense > 0
                    ? Math.min(100, Math.round((cat.spent / expense) * 100))
                    : 0;
                const showCatImage = Boolean(
                  imageSrc && !failedCategoryImages[imageSrc]
                );

                return (
                  <div key={cat.key} className="space-y-[calc(7*var(--u))]">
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
                          <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate">
                            {cat.label[language]}
                          </p>
                          <p className="text-[calc(11*var(--u))] font-normal text-[#64748B] mt-[calc(1.5*var(--u))] tabular-nums">
                            {formatIDR(cat.spent)}
                          </p>
                        </div>
                      </div>

                      <span className="text-[calc(12.5*var(--u))] font-semibold text-[#0F172A] tabular-nums shrink-0">
                        {sharePct}%
                      </span>
                    </div>

                    <div className="relative h-[calc(7*var(--u))] rounded-full bg-[#FAFAFA] overflow-hidden">
                      <div
                        style={{ transform: `scaleX(${sharePct / 100})` }}
                        className={`absolute inset-y-0 left-0 w-full rounded-full origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${barColor}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SkeletonSection>
      </section>

      {/* Bottom Sheet Pemilih Periode — Inset Grouped 1 Kartu Utuh Tanpa Celah */}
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

      {/* Bottom Sheet Ubah Target Anggaran Bulanan */}
      <BottomSheet
        open={editBudgetSheetOpen}
        onClose={closeBudgetSheet}
        title={
          isID
            ? 'Atur Total Anggaran Bulanan'
            : 'Set Monthly Budget Limit'
        }
        subtitle={activePeriod.label}
      >
        <form onSubmit={handleSaveBudget} className="space-y-[calc(14*var(--u))]">
          <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(14*var(--u))] h-[calc(48*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
            <span className="text-[calc(17*var(--u))] font-bold text-[#0F172A] shrink-0">
              Rp
            </span>
            <input
              ref={budgetInputRef}
              type="text"
              inputMode="numeric"
              value={
                budgetLimitInput
                  ? new Intl.NumberFormat('id-ID', {
                      maximumFractionDigits: 0
                    }).format(budgetLimitInput)
                  : ''
              }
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
    </div>
  );
};

export default AnalisisPage;
