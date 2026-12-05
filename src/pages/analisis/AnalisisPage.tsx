import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  Edit3,
  Fuel,
  HeartPulse,
  Home,
  Receipt,
  ShoppingBag,
  Target,
  TrendingUp,
  Utensils
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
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
  onSaveBudgetLimit?: (periodKey: string, totalLimit: number) => Promise<void>;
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
        barColor: 'bg-[#730217]',
        iconBg: 'bg-[#059669]/10',
        iconText: 'text-[#059669]',
        Icon: Utensils
      };
    case 'bills':
      return {
        barColor: 'bg-[#F28C0F]',
        iconBg: 'bg-[#F28C0F]/15',
        iconText: 'text-[#D97706]',
        Icon: Home
      };
    case 'shopping':
      return {
        barColor: 'bg-[#BF0B2C]',
        iconBg: 'bg-[#BF0B2C]/10',
        iconText: 'text-[#BF0B2C]',
        Icon: ShoppingBag
      };
    case 'transport':
      return {
        barColor: 'bg-[#730217]/75',
        iconBg: 'bg-[#730217]/10',
        iconText: 'text-[#730217]',
        Icon: Fuel
      };
    case 'health':
      return {
        barColor: 'bg-[#059669]',
        iconBg: 'bg-[#059669]/10',
        iconText: 'text-[#059669]',
        Icon: HeartPulse
      };
    default:
      return {
        barColor: 'bg-[#730217]',
        iconBg: 'bg-[#730217]/10',
        iconText: 'text-[#730217]',
        Icon: Receipt
      };
  }
}

export const AnalisisPage: React.FC<AnalisisPageProps> = ({
  transactions,
  monthlyBudget,
  onSaveBudgetLimit,
  onOverlayOpenChange
}) => {
  const { language, t } = useAppLanguage();

  const periodOptions = useMemo(() => getRecentMonths(language), [language]);
  const defaultPeriodKey = periodOptions[0].key;

  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>(() =>
    readContextPreference<string>('analisis_period_key', defaultPeriodKey)
  );
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);

  // Sheet edit batas anggaran bulanan
  const [editBudgetSheetOpen, setEditBudgetSheetOpen] = useState(false);
  const [budgetLimitInput, setBudgetLimitInput] = useState<number>(12000000);
  const [savingBudget, setSavingBudget] = useState(false);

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

  const openPeriodSheet = () => {
    triggerHaptic(10);
    setPeriodSheetOpen(true);
    onOverlayOpenChange?.('analisis-period-sheet', true, () =>
      setPeriodSheetOpen(false)
    );
  };

  const closePeriodSheet = () => {
    setPeriodSheetOpen(false);
    onOverlayOpenChange?.('analisis-period-sheet', false, () =>
      setPeriodSheetOpen(false)
    );
  };

  const openBudgetSheet = () => {
    triggerHaptic(10);
    setBudgetLimitInput(totalBudget);
    setEditBudgetSheetOpen(true);
    onOverlayOpenChange?.('analisis-budget-sheet', true, () =>
      setEditBudgetSheetOpen(false)
    );
  };

  const closeBudgetSheet = () => {
    setEditBudgetSheetOpen(false);
    onOverlayOpenChange?.('analisis-budget-sheet', false, () =>
      setEditBudgetSheetOpen(false)
    );
  };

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
    <div className="space-y-[calc(14*var(--u))]">
      {/* 1. Header Periode */}
      <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
        <div className="min-w-0">
          <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
            {t.analisis.period}
          </p>
          <h2 className="text-[calc(15.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] capitalize truncate">
            {activePeriod.label}
          </h2>
        </div>

        <button
          type="button"
          onClick={openPeriodSheet}
          className="h-[calc(36*var(--u))] px-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E5E7EB] flex items-center gap-[calc(6*var(--u))] text-[calc(12*var(--u))] font-semibold text-[#0F172A] capitalize shrink-0 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
        >
          <Calendar className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] text-[#730217]" />
          <span>{activePeriod.label}</span>
          <ChevronDown className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] text-[#64748B]" />
        </button>
      </div>

      {/* 2. Kartu Budget & Anggaran Bulan Ini — Solid Primary Maroon & Progress Warm Amber */}
      <section className="bg-[#730217] text-white rounded-[calc(10*var(--u))] p-[calc(15*var(--u))] space-y-[calc(12*var(--u))]">
        <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
          <div className="flex items-center gap-[calc(7*var(--u))] min-w-0">
            <Target
              className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] shrink-0"
              strokeWidth={2.2}
            />
            <h3 className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.01em] truncate">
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
            <span className="px-[calc(9*var(--u))] py-[calc(3*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#0F172A] text-[calc(11.5*var(--u))] font-semibold">
              {budgetUsagePct}%
            </span>
          </div>
        </div>

        <div className="h-[calc(11*var(--u))] rounded-full bg-white/20 overflow-hidden p-[calc(1.5*var(--u))]">
          <div
            style={{ width: `${budgetUsagePct}%` }}
            className="h-full rounded-full bg-[#F28C0F] transition-all duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          />
        </div>

        <div className="grid grid-cols-2 gap-[calc(8*var(--u))] pt-[calc(2*var(--u))]">
          <div className="rounded-[calc(8*var(--u))] bg-white/12 p-[calc(11*var(--u))] min-w-0">
            <p className="text-[calc(10.5*var(--u))] font-normal text-white/85 truncate">
              {language === 'id' ? 'Terpakai' : 'Spent'}
            </p>
            <p className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] mt-[calc(3*var(--u))] truncate">
              {formatIDR(expense)}
            </p>
          </div>
          <div className="rounded-[calc(8*var(--u))] bg-white/12 p-[calc(11*var(--u))] min-w-0">
            <p className="text-[calc(10.5*var(--u))] font-normal text-white/85 truncate">
              {language === 'id'
                ? `Sisa dari ${formatIDR(totalBudget)}`
                : `Left of ${formatIDR(totalBudget)}`}
            </p>
            <p className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] mt-[calc(3*var(--u))] truncate">
              {formatIDR(remainingBudget)}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Kartu Ringkasan Arus Kas & Rasio Tabungan */}
      <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(14*var(--u))] border border-[#E5E7EB] space-y-[calc(12*var(--u))]">
        <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
          <h3 className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
            {t.analisis.cashflow}
          </h3>
          <span className="inline-flex items-center gap-[calc(4*var(--u))] px-[calc(8.5*var(--u))] py-[calc(3*var(--u))] rounded-[calc(6*var(--u))] bg-[#059669]/10 text-[#059669] text-[calc(11*var(--u))] font-semibold shrink-0">
            <TrendingUp className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]" />
            <span>
              {t.analisis.savingRate}: {savingRate}%
            </span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
          <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#059669]/[0.055] space-y-[calc(4*var(--u))] min-w-0">
            <div className="flex items-center gap-[calc(5*var(--u))] text-[#059669] text-[calc(11*var(--u))] font-semibold">
              <ArrowDownLeft className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] shrink-0" />
              <span className="truncate">{t.common.income}</span>
            </div>
            <p className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate">
              {formatIDR(income)}
            </p>
          </div>

          <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/[0.055] space-y-[calc(4*var(--u))] min-w-0">
            <div className="flex items-center gap-[calc(5*var(--u))] text-[#BF0B2C] text-[calc(11*var(--u))] font-semibold">
              <ArrowUpRight className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] shrink-0" />
              <span className="truncate">{t.common.expense}</span>
            </div>
            <p className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate">
              {formatIDR(expense)}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Rincian Pengeluaran per Kategori */}
      <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(14*var(--u))] border border-[#E5E7EB] space-y-[calc(12*var(--u))]">
        <h3 className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
          {t.analisis.topCategories}
        </h3>

        {categoryBreakdown.length === 0 ? (
          <p className="text-[calc(12.5*var(--u))] text-[#94A3B8] text-center py-[calc(18*var(--u))]">
            {language === 'id'
              ? 'Belum ada pengeluaran pada periode ini.'
              : 'No expenses recorded in this period.'}
          </p>
        ) : (
          <div className="space-y-[calc(12*var(--u))]">
            {categoryBreakdown.map((cat) => {
              const { barColor, iconBg, iconText, Icon: IconComp } =
                getCategoryStyle(cat.key);
              const sharePct =
                expense > 0
                  ? Math.min(100, Math.round((cat.spent / expense) * 100))
                  : 0;

              return (
                <div key={cat.key} className="space-y-[calc(7*var(--u))]">
                  <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
                    <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                      <span
                        className={`w-[calc(35*var(--u))] h-[calc(35*var(--u))] rounded-[calc(8*var(--u))] ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
                      >
                        <IconComp className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                          {cat.label[language]}
                        </p>
                        <p className="text-[calc(11*var(--u))] text-[#64748B]">
                          {formatIDR(cat.spent)}
                        </p>
                      </div>
                    </div>

                    <span className="text-[calc(12.5*var(--u))] font-semibold text-[#0F172A] shrink-0">
                      {sharePct}%
                    </span>
                  </div>

                  <div className="h-[calc(7.5*var(--u))] rounded-full bg-[#F2F2F2] overflow-hidden">
                    <div
                      style={{ width: `${sharePct}%` }}
                      className={`h-full rounded-full transition-all duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${barColor}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Sheet Pemilih Periode */}
      <BottomSheet
        open={periodSheetOpen}
        onClose={closePeriodSheet}
        title={t.analisis.period}
      >
        <div className="space-y-[calc(8*var(--u))]">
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
                className={`w-full px-[calc(13*var(--u))] py-[calc(12*var(--u))] rounded-[calc(8*var(--u))] border flex items-center justify-between capitalize transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] ${
                  active
                    ? 'border-[#730217] bg-[#730217]/[0.05] text-[#730217] font-semibold'
                    : 'border-[#E5E7EB] bg-white text-[#0F172A]'
                }`}
              >
                <span className="text-[calc(13.5*var(--u))]">{item.label}</span>
                {active && (
                  <Check className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#730217]" />
                )}
              </button>
            );
          })}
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
        <form onSubmit={handleSaveBudget} className="space-y-[calc(12*var(--u))]">
          <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(13*var(--u))] h-[calc(50*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
            <span className="text-[calc(17*var(--u))] font-semibold text-[#64748B]">
              Rp
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={
                budgetLimitInput
                  ? new Intl.NumberFormat('id-ID').format(budgetLimitInput)
                  : ''
              }
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '');
                setBudgetLimitInput(digits ? Number(digits) : 0);
              }}
              className="w-full bg-transparent text-[calc(21*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A]"
            />
          </div>

          <button
            type="submit"
            disabled={budgetLimitInput <= 0 || savingBudget}
            className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold disabled:opacity-50 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
          >
            {savingBudget ? t.common.loading : t.common.save}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export default AnalisisPage;
