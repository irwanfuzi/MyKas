import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  Fuel,
  Home,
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

export interface PeriodOption {
  key: string; // Kunci netral bahasa (misal "2026-12")
  label: Record<AppLanguage, string>;
  income: number;
  expense: number;
  totalBudget: number;
  categories: ReadonlyArray<{
    key: string;
    label: Record<AppLanguage, string>;
    spent: number;
    budget: number;
    barColor: string;
    iconBg: string;
    iconText: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }>;
}

export interface AnalisisPageProps {
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const PERIOD_REPORTS: ReadonlyArray<PeriodOption> = [
  {
    key: '2026-12',
    label: { id: 'Desember 2026', en: 'December 2026' },
    income: 15000000,
    expense: 10420000,
    totalBudget: 12000000,
    categories: [
      {
        key: 'food_drink',
        label: { id: 'Makanan & Minuman', en: 'Food & Beverages' },
        spent: 3650000,
        budget: 4000000,
        barColor: 'bg-[#276BF2]',
        iconBg: 'bg-[#059669]/12',
        iconText: 'text-[#059669]',
        Icon: Utensils
      },
      {
        key: 'bills',
        label: { id: 'Tagihan & Hunian', en: 'Bills & Housing' },
        spent: 3200000,
        budget: 3500000,
        barColor: 'bg-[#5288F2]',
        iconBg: 'bg-[#F29F05]/15',
        iconText: 'text-[#F29F05]',
        Icon: Home
      },
      {
        key: 'shopping',
        label: { id: 'Belanja Kebutuhan', en: 'Shopping & Needs' },
        spent: 2320000,
        budget: 2500000,
        barColor: 'bg-[#F29F05]',
        iconBg: 'bg-[#E11D48]/12',
        iconText: 'text-[#E11D48]',
        Icon: ShoppingBag
      },
      {
        key: 'transport',
        label: { id: 'Transportasi & BBM', en: 'Transport & Fuel' },
        spent: 1250000,
        budget: 2000000,
        barColor: 'bg-[#F2BC57]',
        iconBg: 'bg-[#276BF2]/12',
        iconText: 'text-[#276BF2]',
        Icon: Fuel
      }
    ]
  },
  {
    key: '2026-11',
    label: { id: 'November 2026', en: 'November 2026' },
    income: 14500000,
    expense: 9680000,
    totalBudget: 12000000,
    categories: [
      {
        key: 'food_drink',
        label: { id: 'Makanan & Minuman', en: 'Food & Beverages' },
        spent: 3400000,
        budget: 4000000,
        barColor: 'bg-[#276BF2]',
        iconBg: 'bg-[#059669]/12',
        iconText: 'text-[#059669]',
        Icon: Utensils
      },
      {
        key: 'bills',
        label: { id: 'Tagihan & Hunian', en: 'Bills & Housing' },
        spent: 3150000,
        budget: 3500000,
        barColor: 'bg-[#5288F2]',
        iconBg: 'bg-[#F29F05]/15',
        iconText: 'text-[#F29F05]',
        Icon: Home
      },
      {
        key: 'shopping',
        label: { id: 'Belanja Kebutuhan', en: 'Shopping & Needs' },
        spent: 1980000,
        budget: 2500000,
        barColor: 'bg-[#F29F05]',
        iconBg: 'bg-[#E11D48]/12',
        iconText: 'text-[#E11D48]',
        Icon: ShoppingBag
      },
      {
        key: 'transport',
        label: { id: 'Transportasi & BBM', en: 'Transport & Fuel' },
        spent: 1150000,
        budget: 2000000,
        barColor: 'bg-[#F2BC57]',
        iconBg: 'bg-[#276BF2]/12',
        iconText: 'text-[#276BF2]',
        Icon: Fuel
      }
    ]
  }
] as const;

function formatIDR(val: number): string {
  return (
    'Rp' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val)
  );
}

export const AnalisisPage: React.FC<AnalisisPageProps> = ({
  onOverlayOpenChange
}) => {
  const { language, t } = useAppLanguage();

  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>(() =>
    readContextPreference<string>('analisis_period_key', '2026-12')
  );
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);

  const report = useMemo(() => {
    return (
      PERIOD_REPORTS.find((p) => p.key === selectedPeriodKey) || PERIOD_REPORTS[0]
    );
  }, [selectedPeriodKey]);

  const netSavings = Math.max(0, report.income - report.expense);
  const savingRate =
    report.income > 0 ? Math.round((netSavings / report.income) * 100) : 0;
  const budgetUsagePct =
    report.totalBudget > 0
      ? Math.min(100, Math.round((report.expense / report.totalBudget) * 100))
      : 0;
  const remainingBudget = Math.max(0, report.totalBudget - report.expense);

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

  return (
    <div className="space-y-[calc(16*var(--u))]">
      {/* 1. Header Periode (BottomSheet Native) */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[calc(12*var(--u))] text-[#64748B]">
            {t.analisis.period}
          </p>
          <h2 className="text-[calc(16*var(--u))] font-bold text-[#0F172A]">
            {report.label[language]}
          </h2>
        </div>

        <button
          type="button"
          onClick={openPeriodSheet}
          className="h-[calc(38*var(--u))] px-[calc(12*var(--u))] rounded-full bg-white border border-[#E2E8F0] flex items-center gap-[calc(6*var(--u))] text-[calc(12.5*var(--u))] font-semibold text-[#0F172A] transition-transform active:scale-95"
        >
          <Calendar className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#276BF2]" />
          <span>{report.label[language]}</span>
          <ChevronDown className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#64748B]" />
        </button>
      </div>

      {/* 2. Kartu Budget & Anggaran Bulan Ini */}
      <section className="bg-[#276BF2] text-white rounded-[calc(22*var(--u))] p-[calc(18*var(--u))] space-y-[calc(14*var(--u))]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-[calc(8*var(--u))]">
            <Target className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]" />
            <h3 className="text-[calc(15.5*var(--u))] font-bold">
              {language === 'id' ? 'Status Anggaran' : 'Budget Status'}
            </h3>
          </div>
          <span className="px-[calc(10*var(--u))] py-[calc(3*var(--u))] rounded-full bg-white text-[#0F172A] text-[calc(12*var(--u))] font-bold">
            {budgetUsagePct}%
          </span>
        </div>

        {/* Progress Bar */}
        <div className="h-[calc(12*var(--u))] rounded-full bg-white/25 overflow-hidden p-[calc(1.5*var(--u))]">
          <div
            style={{ width: `${budgetUsagePct}%` }}
            className="h-full rounded-full bg-[#F2BC57] transition-all duration-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-[calc(12*var(--u))] pt-[calc(4*var(--u))]">
          <div className="rounded-[calc(14*var(--u))] bg-white/12 p-[calc(12*var(--u))]">
            <p className="text-[calc(11*var(--u))] text-white/80">
              {language === 'id' ? 'Terpakai' : 'Spent'}
            </p>
            <p className="text-[calc(15*var(--u))] font-bold mt-[calc(3*var(--u))]">
              {formatIDR(report.expense)}
            </p>
          </div>
          <div className="rounded-[calc(14*var(--u))] bg-white/12 p-[calc(12*var(--u))]">
            <p className="text-[calc(11*var(--u))] text-white/80">
              {language === 'id' ? 'Sisa Anggaran' : 'Remaining Budget'}
            </p>
            <p className="text-[calc(15*var(--u))] font-bold mt-[calc(3*var(--u))]">
              {formatIDR(remainingBudget)}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Kartu Ringkasan Arus Kas & Rasio Tabungan */}
      <section className="bg-white rounded-[calc(20*var(--u))] p-[calc(16*var(--u))] border border-[#E2E8F0] space-y-[calc(14*var(--u))]">
        <div className="flex items-center justify-between">
          <h3 className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
            {t.analisis.cashflow}
          </h3>
          <span className="inline-flex items-center gap-[calc(4*var(--u))] px-[calc(9*var(--u))] py-[calc(3*var(--u))] rounded-full bg-[#059669]/10 text-[#059669] text-[calc(11.5*var(--u))] font-bold">
            <TrendingUp className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" />
            <span>
              {t.analisis.savingRate}: {savingRate}%
            </span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
          <div className="p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] bg-[#F2F2F2] space-y-[calc(4*var(--u))]">
            <div className="flex items-center gap-[calc(6*var(--u))] text-[#059669] text-[calc(11.5*var(--u))] font-semibold">
              <ArrowDownLeft className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
              <span>{t.common.income}</span>
            </div>
            <p className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
              {formatIDR(report.income)}
            </p>
          </div>

          <div className="p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] bg-[#F2F2F2] space-y-[calc(4*var(--u))]">
            <div className="flex items-center gap-[calc(6*var(--u))] text-[#E11D48] text-[calc(11.5*var(--u))] font-semibold">
              <ArrowUpRight className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
              <span>{t.common.expense}</span>
            </div>
            <p className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
              {formatIDR(report.expense)}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Rincian Budget per Kategori */}
      <section className="bg-white rounded-[calc(20*var(--u))] p-[calc(16*var(--u))] border border-[#E2E8F0] space-y-[calc(14*var(--u))]">
        <h3 className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
          {t.analisis.topCategories}
        </h3>

        <div className="space-y-[calc(14*var(--u))]">
          {report.categories.map((cat) => {
            const IconComp = cat.Icon;
            const pct = Math.min(100, Math.round((cat.spent / cat.budget) * 100));

            return (
              <div key={cat.key} className="space-y-[calc(8*var(--u))]">
                <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
                  <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                    <span
                      className={`w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(10*var(--u))] ${cat.iconBg} ${cat.iconText} flex items-center justify-center shrink-0`}
                    >
                      <IconComp className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] truncate">
                        {cat.label[language]}
                      </p>
                      <p className="text-[calc(11.5*var(--u))] text-[#64748B]">
                        {formatIDR(cat.spent)} / {formatIDR(cat.budget)}
                      </p>
                    </div>
                  </div>

                  <span className="text-[calc(12.5*var(--u))] font-bold text-[#0F172A] shrink-0">
                    {pct}%
                  </span>
                </div>

                <div className="h-[calc(8*var(--u))] rounded-full bg-[#F2F2F2] overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full ${cat.barColor}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Sheet Pemilih Periode */}
      <BottomSheet
        open={periodSheetOpen}
        onClose={closePeriodSheet}
        title={t.analisis.period}
      >
        <div className="space-y-[calc(8*var(--u))]">
          {PERIOD_REPORTS.map((item) => {
            const active = item.key === report.key;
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
                className={`w-full px-[calc(14*var(--u))] py-[calc(13*var(--u))] rounded-[calc(14*var(--u))] border flex items-center justify-between transition-transform active:scale-[0.99] ${
                  active
                    ? 'border-[#276BF2] bg-[#276BF2]/[0.05] text-[#276BF2] font-semibold'
                    : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                }`}
              >
                <span className="text-[calc(14*var(--u))]">
                  {item.label[language]}
                </span>
                {active && (
                  <Check className="w-[calc(18*var(--u))] h-[calc(18*var(--u))] text-[#276BF2]" />
                )}
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
};

export default AnalisisPage;
