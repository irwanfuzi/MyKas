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
import { MonthlyBudgetPlan, MyKasTransaction } from '../../types/finance';

export interface AnalisisPageProps {
  transactions: MyKasTransaction[];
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

function getRecentMonths(lang: AppLanguage): Array<{
  key: string;
  label: string;
}> {
  const results: Array<{ key: string; label: string }> = [];
  const base = new Date();
  for (let i = 0; i < 6; i++) {
    const dt = new Date(base.getFullYear(), base.getMonth() - i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = dt.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
      month: 'long',
      year: 'numeric'
    });
    results.push({ key, label });
  }
  return results;
}

function formatIDR(val: number): string {
  return (
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val)
  );
}

function getCategoryStyle(categoryKey: string) {
  switch (categoryKey) {
    case 'food_drink':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-konsumsi.png',
        barColor: 'bg-[#059669]',
        iconBg: 'bg-[#059669]/[0.09]',
        iconText: 'text-[#059669]',
        Icon: Utensils
      };
    case 'household':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-rumah-tangga.png',
        barColor: 'bg-[#0284C7]',
        iconBg: 'bg-[#0284C7]/[0.09]',
        iconText: 'text-[#0284C7]',
        Icon: ShoppingCart
      };
    case 'shopping':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-belanja.png',
        barColor: 'bg-[#BF0B2C]',
        iconBg: 'bg-[#BF0B2C]/[0.08]',
        iconText: 'text-[#BF0B2C]',
        Icon: ShoppingBag
      };
    case 'transport':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-transportasi.png',
        barColor: 'bg-[#730217]',
        iconBg: 'bg-[#730217]/[0.08]',
        iconText: 'text-[#730217]',
        Icon: Fuel
      };
    case 'bills':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-tagihan.png',
        barColor: 'bg-[#F28C0F]',
        iconBg: 'bg-[#F28C0F]/[0.12]',
        iconText: 'text-[#D97706]',
        Icon: Receipt
      };
    case 'housing':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-hunian.png',
        barColor: 'bg-[#730217]/80',
        iconBg: 'bg-[#730217]/[0.08]',
        iconText: 'text-[#730217]',
        Icon: Home
      };
    case 'health':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-kesehatan.png',
        barColor: 'bg-[#059669]',
        iconBg: 'bg-[#059669]/[0.09]',
        iconText: 'text-[#059669]',
        Icon: HeartPulse
      };
    case 'entertainment':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-hiburan.png',
        barColor: 'bg-[#9333EA]',
        iconBg: 'bg-[#9333EA]/[0.09]',
        iconText: 'text-[#9333EA]',
        Icon: Film
      };
    case 'travel':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-travel.png',
        barColor: 'bg-[#0284C7]',
        iconBg: 'bg-[#0284C7]/[0.09]',
        iconText: 'text-[#0284C7]',
        Icon: Plane
      };
    case 'education':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-pendidikan.png',
        barColor: 'bg-[#F28C0F]',
        iconBg: 'bg-[#F28C0F]/[0.12]',
        iconText: 'text-[#D97706]',
        Icon: GraduationCap
      };
    case 'social':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-sosial.png',
        barColor: 'bg-[#BF0B2C]',
        iconBg: 'bg-[#BF0B2C]/[0.08]',
        iconText: 'text-[#BF0B2C]',
        Icon: Heart
      };
    case 'other_expense':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-lainnya.png',
        barColor: 'bg-[#64748B]',
        iconBg: 'bg-[#64748B]/[0.09]',
        iconText: 'text-[#64748B]',
        Icon: MoreHorizontal
      };
    default:
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-lainnya.png',
        barColor: 'bg-[#730217]',
        iconBg: 'bg-[#730217]/[0.08]',
        iconText: 'text-[#730217]',
        Icon: Receipt
      };
  }
}

export const AnalisisPage: React.FC<AnalisisPageProps> = ({
  transactions,
  monthlyBudget,
  isLoading = false,
  isRefreshing = false,
  onSaveBudgetLimit
}) => {
  const { language, t } = useAppLanguage();

  const periodOptions = useMemo(() => getRecentMonths(language), [language]);
  const defaultPeriodKey = periodOptions[0].key;

  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>(() =>
    readContextPreference<string>('analisis_period_key', defaultPeriodKey)
  );
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);

  // Sheet edit batas anggaran bulanan (back handling sheet otomatis via BottomSheet -> useBackAction)
  const [editBudgetSheetOpen, setEditBudgetSheetOpen] = useState(false);
  const [budgetLimitInput, setBudgetLimitInput] = useState<number>(12000000);
  const [savingBudget, setSavingBudget] = useState(false);
  const [isBudgetInputFocused, setIsBudgetInputFocused] = useState(false);
  const [failedCategoryImages, setFailedCategoryImages] = useState<
    Record<string, boolean>
  >({});
  const [, setCategoryAssetTick] = useState(0);

  const budgetInputRef = useRef<HTMLInputElement | null>(null);

  // Pastikan seluruh ikon PNG kategori transaksi sudah ter-decode di cache sesi
  useEffect(() => {
    let active = true;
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
  useBackAction(
    editBudgetSheetOpen && isBudgetInputFocused,
    blurBudgetInput
  );

  const activePeriod = useMemo(() => {
    return (
      periodOptions.find((p) => p.key === selectedPeriodKey) || periodOptions[0]
    );
  }, [periodOptions, selectedPeriodKey]);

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

    const sortedCats = Array.from(catMap.values()).sort(
      (a, b) => b.spent - a.spent
    );

    return {
      income: totalInc,
      expense: totalExp,
      categoryBreakdown: sortedCats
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

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="space-y-[calc(24*var(--u))] pb-[calc(16*var(--u))] select-none"
    >
      {/* 1. Header Periode — Ikut Skeleton Shimmer Penuh saat Loading/Refreshing */}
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

      {/* 2. Kartu Budget & Anggaran Bulan Ini — Solid Primary Maroon, Radius 10px, Progress GPU-Only */}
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
                {language === 'id' ? 'Status Anggaran' : 'Budget Status'}
              </h3>
            </div>

            <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
              {onSaveBudgetLimit && (
                <button
                  type="button"
                  onClick={openBudgetSheet}
                  aria-label={language === 'id' ? 'Atur Anggaran' : 'Edit Budget'}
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
            <div className="rounded-[calc(8*var(--u))] bg-white/12 p-[calc(11*var(--u))] min-w-0">
              <p className="text-[calc(10*var(--u))] font-medium text-white/80 truncate leading-none">
                {language === 'id' ? 'Terpakai' : 'Spent'}
              </p>
              <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.02em] mt-[calc(5*var(--u))] truncate tabular-nums">
                {formatIDR(expense)}
              </p>
            </div>
            <div className="rounded-[calc(8*var(--u))] bg-white/12 p-[calc(11*var(--u))] min-w-0">
              <p className="text-[calc(10*var(--u))] font-medium text-white/80 truncate leading-none">
                {language === 'id'
                  ? `Sisa dari ${formatIDR(totalBudget)}`
                  : `Left of ${formatIDR(totalBudget)}`}
              </p>
              <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.02em] mt-[calc(5*var(--u))] truncate tabular-nums">
                {formatIDR(remainingBudget)}
              </p>
            </div>
          </div>
        </section>
      </SkeletonSection>

      {/* 3. Kartu Ringkasan Arus Kas & Rasio Tabungan — Judul & Konten Ikut Skeleton */}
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
              <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#059669]/[0.06] space-y-[calc(4*var(--u))] min-w-0">
                <div className="flex items-center gap-[calc(5*var(--u))] text-[#059669] text-[calc(10.5*var(--u))] font-medium">
                  <ArrowDownLeft
                    className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] shrink-0"
                    strokeWidth={2.3}
                  />
                  <span className="truncate">{t.common.income}</span>
                </div>
                <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.02em] text-[#0F172A] truncate tabular-nums">
                  {formatIDR(income)}
                </p>
              </div>

              <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/[0.06] space-y-[calc(4*var(--u))] min-w-0">
                <div className="flex items-center gap-[calc(5*var(--u))] text-[#BF0B2C] text-[calc(10.5*var(--u))] font-medium">
                  <ArrowUpRight
                    className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] shrink-0"
                    strokeWidth={2.3}
                  />
                  <span className="truncate">{t.common.expense}</span>
                </div>
                <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.02em] text-[#0F172A] truncate tabular-nums">
                  {formatIDR(expense)}
                </p>
              </div>
            </div>
          </div>
        </SkeletonSection>
      </section>

      {/* 4. Rincian Pengeluaran per Kategori — Judul & Konten Ikut Skeleton */}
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
                {language === 'id'
                  ? 'Belum Ada Pengeluaran'
                  : 'No Expenses Yet'}
              </p>
              <p className="mt-[calc(3*var(--u))] text-[calc(11*var(--u))] font-normal text-[#94A3B8] max-w-[calc(230*var(--u))] leading-snug">
                {language === 'id'
                  ? 'Belum ada pengeluaran tercatat pada periode ini.'
                  : 'No expenses recorded in this period.'}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(14*var(--u))] space-y-[calc(14*var(--u))]">
              {categoryBreakdown.map((cat) => {
                const {
                  imageSrc,
                  barColor,
                  iconBg,
                  iconText,
                  Icon: IconComp
                } = getCategoryStyle(cat.key);
                const sharePct =
                  expense > 0
                    ? Math.min(100, Math.round((cat.spent / expense) * 100))
                    : 0;
                const showCatImage = Boolean(
                  imageSrc &&
                    !failedCategoryImages[imageSrc] &&
                    isImagePredecoded(imageSrc)
                );

                return (
                  <div key={cat.key} className="space-y-[calc(7*var(--u))]">
                    <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
                      <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                        {showCatImage && imageSrc ? (
                          <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] p-[calc(4*var(--u))] flex items-center justify-center shrink-0 overflow-hidden">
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
                              className="w-full h-full object-contain pointer-events-none select-none"
                            />
                          </span>
                        ) : (
                          <span
                            className={`w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
                          >
                            <IconComp
                              className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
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
          language === 'id'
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
                aria-label={
                  language === 'id' ? 'Batalkan nominal' : 'Clear amount'
                }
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
              className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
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
