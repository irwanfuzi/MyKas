import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Eye,
  EyeOff,
  SlidersHorizontal,
  Wallet
} from 'lucide-react';
import { useAppLanguage } from '../../lib/language';
import {
  readContextPreference,
  triggerHaptic,
  writeContextPreference
} from '../../lib/context';
import CustomizeQuickActionsSheet, {
  ALL_QUICK_ACTIONS,
  DEFAULT_QUICK_ACTION_IDS,
  QuickActionDefinition,
  QuickActionId
} from '../../components/CustomizeQuickActionsSheet';
import { MainTabKey } from '../../components/MkBottomNavBar';

export interface BerandaTransactionItem {
  id: string;
  type: 'income' | 'expense' | 'transfer';
  categoryKey: string;
  title: Record<'id' | 'en', string>;
  walletName: string;
  amount: number;
  dateLabel: Record<'id' | 'en', string>;
  timeLabel: string;
}

export interface BerandaPageProps {
  /** Navigasi ke tab utama lain (Catat, Analisis, Riwayat, Profil) */
  onNavigateTab?: (tab: MainTabKey) => void;
  /** Callback saat pengguna menekan salah satu Aksi Cepat */
  onTriggerQuickAction?: (actionId: QuickActionId) => void;
  /** Callback saat pengguna menekan item transaksi untuk membuka subpage detail */
  onSelectTransaction?: (transactionId: string) => void;
  /** Opsional: mendaftarkan overlay sheet ke stack back-navigation App.tsx */
  onOverlayOpenChange?: (overlayId: string, isOpen: boolean, closeFn: () => void) => void;
}

const SAMPLE_RECENT_TRANSACTIONS: ReadonlyArray<BerandaTransactionItem> = [
  {
    id: 'tx-001',
    type: 'expense',
    categoryKey: 'food_drink',
    title: { id: 'Makan Siang & Kopi', en: 'Lunch & Coffee' },
    walletName: 'QRIS • GoPay',
    amount: 42000,
    dateLabel: { id: 'Hari Ini', en: 'Today' },
    timeLabel: '12:35'
  },
  {
    id: 'tx-002',
    type: 'expense',
    categoryKey: 'transport',
    title: { id: 'Isi BBM Pertamax', en: 'Pertamax Fuel Refill' },
    walletName: 'BCA Debit',
    amount: 55000,
    dateLabel: { id: 'Hari Ini', en: 'Today' },
    timeLabel: '08:15'
  },
  {
    id: 'tx-003',
    type: 'income',
    categoryKey: 'salary',
    title: { id: 'Gaji Bulanan Utama', en: 'Primary Monthly Salary' },
    walletName: 'Bank Mandiri',
    amount: 8500000,
    dateLabel: { id: 'Kemarin', en: 'Yesterday' },
    timeLabel: '09:00'
  },
  {
    id: 'tx-004',
    type: 'expense',
    categoryKey: 'bills',
    title: { id: 'Tagihan Internet & Listrik', en: 'Internet & Electricity Bill' },
    walletName: 'Bank Mandiri',
    amount: 485000,
    dateLabel: { id: '2 Des 2026', en: 'Dec 2, 2026' },
    timeLabel: '19:20'
  }
] as const;

function formatCurrencyIDR(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(value);
}

export const BerandaPage: React.FC<BerandaPageProps> = ({
  onNavigateTab,
  onTriggerQuickAction,
  onSelectTransaction,
  onOverlayOpenChange
}) => {
  const { language, t } = useAppLanguage();

  // State visibilitas saldo disimpan terpisah per konteks tampilan
  const [hideBalance, setHideBalance] = useState<boolean>(() =>
    readContextPreference<boolean>('beranda_hide_balance', false)
  );

  // Urutan Aksi Cepat disimpan terpisah per konteks tampilan
  const [quickActionIds, setQuickActionIds] = useState<QuickActionId[]>(() =>
    readContextPreference<QuickActionId[]>(
      'beranda_quick_actions',
      DEFAULT_QUICK_ACTION_IDS
    )
  );

  const [customizeOpen, setCustomizeOpen] = useState(false);

  const openCustomizeSheet = () => {
    triggerHaptic(10);
    setCustomizeOpen(true);
    onOverlayOpenChange?.('customize-quick-actions', true, () =>
      setCustomizeOpen(false)
    );
  };

  const closeCustomizeSheet = () => {
    setCustomizeOpen(false);
    onOverlayOpenChange?.('customize-quick-actions', false, () =>
      setCustomizeOpen(false)
    );
  };

  const handleToggleBalanceVisibility = () => {
    triggerHaptic(10);
    setHideBalance((prev) => {
      const next = !prev;
      writeContextPreference('beranda_hide_balance', next);
      return next;
    });
  };

  const handleSaveQuickActions = (nextIds: QuickActionId[]) => {
    setQuickActionIds(nextIds);
    writeContextPreference('beranda_quick_actions', nextIds);
  };

  const activeQuickActions = useMemo(() => {
    return quickActionIds
      .map((id) => ALL_QUICK_ACTIONS.find((item) => item.id === id))
      .filter((item): item is QuickActionDefinition => Boolean(item));
  }, [quickActionIds]);

  const handleActionClick = (actionId: QuickActionId) => {
    triggerHaptic(12);
    if (onTriggerQuickAction) {
      onTriggerQuickAction(actionId);
      return;
    }

    // Fallback navigasi cerdas antar tab utama
    if (
      actionId === 'record_expense' ||
      actionId === 'record_income' ||
      actionId === 'transfer_wallet' ||
      actionId === 'scan_receipt' ||
      actionId === 'pay_bills'
    ) {
      onNavigateTab?.('catat');
    } else if (actionId === 'analytics_report' || actionId === 'budget_target') {
      onNavigateTab?.('analisis');
    } else if (actionId === 'manage_wallets') {
      onNavigateTab?.('profil');
    }
  };

  // Ringkasan angka keuangan
  const totalBalance = 12450000;
  const monthlyIncome = 8500000;
  const monthlyExpense = 2340000;

  return (
    <div className="space-y-[calc(16*var(--u))]">
      {/* 1. Kartu Ringkasan Saldo Utama (Law of Proximity: Terpisah dari Aksi Cepat) */}
      <section className="bg-[#276BF2] text-white rounded-[calc(22*var(--u))] p-[calc(20*var(--u))] relative overflow-hidden">
        {/* Aksen geometris flat halus */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-[calc(28*var(--u))] -top-[calc(28*var(--u))] w-[calc(132*var(--u))] h-[calc(132*var(--u))] rounded-full bg-[#5288F2]/35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-[calc(24*var(--u))] -bottom-[calc(44*var(--u))] w-[calc(104*var(--u))] h-[calc(104*var(--u))] rounded-full bg-[#F29F05]/20"
        />

        <div className="relative z-10">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-[calc(6*var(--u))] text-white/85 text-[calc(12.5*var(--u))] font-medium">
              <Wallet className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]" />
              <span>{t.beranda.totalBalance}</span>
            </div>

            <button
              type="button"
              onClick={handleToggleBalanceVisibility}
              aria-label={
                hideBalance
                  ? language === 'id'
                    ? 'Tampilkan saldo'
                    : 'Show balance'
                  : language === 'id'
                    ? 'Sembunyikan saldo'
                    : 'Hide balance'
              }
              className="w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded-full bg-white/15 text-white flex items-center justify-center transition-transform duration-200 active:scale-90"
            >
              {hideBalance ? (
                <EyeOff className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]" />
              ) : (
                <Eye className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]" />
              )}
            </button>
          </div>

          {/* Nominal Utama */}
          <div className="mt-[calc(6*var(--u))] mb-[calc(18*var(--u))]">
            <p className="text-[calc(28*var(--u))] font-bold tracking-tight leading-tight">
              {hideBalance ? 'Rp ••••••••' : formatCurrencyIDR(totalBalance)}
            </p>
          </div>

          {/* Ringkasan Pemasukan & Pengeluaran Bulan Ini */}
          <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
            <div className="rounded-[calc(14*var(--u))] bg-white/12 px-[calc(12*var(--u))] py-[calc(10*var(--u))]">
              <div className="flex items-center gap-[calc(6*var(--u))] text-white/80 text-[calc(11.5*var(--u))]">
                <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-white/15 flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="w-[calc(12*var(--u))] h-[calc(12*var(--u))] text-[#F2BC57]" />
                </span>
                <span className="truncate">{t.beranda.monthlyIncome}</span>
              </div>
              <p className="text-[calc(14*var(--u))] font-bold text-white mt-[calc(6*var(--u))] truncate">
                {hideBalance ? 'Rp ••••••' : formatCurrencyIDR(monthlyIncome)}
              </p>
            </div>

            <div className="rounded-[calc(14*var(--u))] bg-white/12 px-[calc(12*var(--u))] py-[calc(10*var(--u))]">
              <div className="flex items-center gap-[calc(6*var(--u))] text-white/80 text-[calc(11.5*var(--u))]">
                <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-white/15 flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-[calc(12*var(--u))] h-[calc(12*var(--u))] text-[#F2BC57]" />
                </span>
                <span className="truncate">{t.beranda.monthlyExpense}</span>
              </div>
              <p className="text-[calc(14*var(--u))] font-bold text-white mt-[calc(6*var(--u))] truncate">
                {hideBalance ? 'Rp ••••••' : formatCurrencyIDR(monthlyExpense)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Wadah Aksi Cepat (Terpisah jelas dari kartu saldo) */}
      <section className="bg-white rounded-[calc(20*var(--u))] p-[calc(16*var(--u))] border border-[#E2E8F0]">
        <div className="flex items-center justify-between mb-[calc(14*var(--u))]">
          <h2 className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
            {t.beranda.quickActions}
          </h2>

          <button
            type="button"
            onClick={openCustomizeSheet}
            className="inline-flex items-center gap-[calc(5*var(--u))] px-[calc(10*var(--u))] py-[calc(5*var(--u))] rounded-full bg-[#F2F2F2] text-[#276BF2] text-[calc(12*var(--u))] font-semibold transition-transform duration-200 active:scale-95"
          >
            <SlidersHorizontal className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" />
            <span>{t.beranda.customize}</span>
          </button>
        </div>

        <div className="grid grid-cols-4 gap-[calc(8*var(--u))]">
          {activeQuickActions.map((action) => {
            const IconComponent = action.Icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => handleActionClick(action.id)}
                className="flex flex-col items-center text-center gap-[calc(8*var(--u))] py-[calc(6*var(--u))] rounded-[calc(14*var(--u))] transition-transform duration-200 active:scale-92"
              >
                <div
                  className={`w-[calc(46*var(--u))] h-[calc(46*var(--u))] rounded-[calc(15*var(--u))] ${action.accentBg} ${action.accentText} flex items-center justify-center`}
                >
                  <IconComponent
                    className="w-[calc(21*var(--u))] h-[calc(21*var(--u))]"
                    strokeWidth={2.1}
                  />
                </div>
                <span className="text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] leading-tight line-clamp-2">
                  {action.label[language]}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Kartu Transaksi Terbaru */}
      <section className="bg-white rounded-[calc(20*var(--u))] p-[calc(16*var(--u))] border border-[#E2E8F0]">
        <div className="flex items-center justify-between mb-[calc(12*var(--u))]">
          <h2 className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
            {t.beranda.recentTransactions}
          </h2>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onNavigateTab?.('riwayat');
            }}
            className="inline-flex items-center gap-[calc(2*var(--u))] text-[calc(12.5*var(--u))] font-semibold text-[#276BF2] transition-opacity active:opacity-70"
          >
            <span>{t.beranda.seeAll}</span>
            <ChevronRight className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]" />
          </button>
        </div>

        {SAMPLE_RECENT_TRANSACTIONS.length === 0 ? (
          <div className="py-[calc(28*var(--u))] text-center">
            <p className="text-[calc(13.5*var(--u))] text-[#64748B]">
              {t.beranda.emptyTransactions}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {SAMPLE_RECENT_TRANSACTIONS.map((tx) => {
              const isIncome = tx.type === 'income';
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onSelectTransaction?.(tx.id);
                  }}
                  className="w-full py-[calc(12*var(--u))] first:pt-[calc(4*var(--u))] last:pb-[calc(4*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-150 active:scale-[0.99]"
                >
                  <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
                    <div
                      className={`w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-[calc(12*var(--u))] flex items-center justify-center shrink-0 ${
                        isIncome
                          ? 'bg-[#059669]/10 text-[#059669]'
                          : 'bg-[#E11D48]/10 text-[#E11D48]'
                      }`}
                    >
                      {isIncome ? (
                        <ArrowDownLeft className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]" />
                      ) : (
                        <ArrowUpRight className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] truncate">
                        {tx.title[language]}
                      </p>
                      <p className="text-[calc(11.5*var(--u))] text-[#64748B] truncate mt-[calc(2*var(--u))]">
                        {tx.walletName} • {tx.dateLabel[language]}, {tx.timeLabel}
                      </p>
                    </div>
                  </div>

                  <p
                    className={`text-[calc(13.5*var(--u))] font-bold shrink-0 ${
                      isIncome ? 'text-[#059669]' : 'text-[#0F172A]'
                    }`}
                  >
                    {hideBalance
                      ? '••••••'
                      : `${isIncome ? '+' : '-'}${formatCurrencyIDR(tx.amount)}`}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Sheet Kustomisasi Aksi Cepat */}
      <CustomizeQuickActionsSheet
        open={customizeOpen}
        onClose={closeCustomizeSheet}
        activeIds={quickActionIds}
        onSave={handleSaveQuickActions}
      />
    </div>
  );
};

export default BerandaPage;
