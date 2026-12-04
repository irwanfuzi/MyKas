import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Bell,
  ChevronRight,
  Fuel,
  HeartPulse,
  Home,
  Landmark,
  Receipt,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Target,
  Utensils,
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
import {
  MonthlyBudgetPlan,
  MyKasTransaction,
  MyKasWallet
} from '../../types/finance';

export interface BerandaPageProps {
  userName?: string;
  wallets: MyKasWallet[];
  transactions: MyKasTransaction[];
  monthlyBudget: MonthlyBudgetPlan | null;
  unreadNotifications?: number;
  onNavigateTab?: (tab: MainTabKey) => void;
  onOpenNotifications?: () => void;
  onOpenWallets?: () => void;
  onSelectWallet?: (walletId: string) => void;
  onSelectTransaction?: (transactionId: string) => void;
  onTriggerQuickAction?: (actionId: QuickActionId) => void;
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

function formatIDRCompact(amount: number): string {
  return (
    'Rp' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount)
  );
}

function getWalletVisual(kind: MyKasWallet['kind']) {
  switch (kind) {
    case 'bank':
      return {
        accentBg: 'bg-[#276BF2]/12',
        accentText: 'text-[#276BF2]',
        Icon: Landmark
      };
    case 'ewallet':
      return {
        accentBg: 'bg-[#0EA5E9]/14',
        accentText: 'text-[#0284C7]',
        Icon: Smartphone
      };
    default:
      return {
        accentBg: 'bg-[#7C3AED]/12',
        accentText: 'text-[#7C3AED]',
        Icon: Wallet
      };
  }
}

function getCategoryVisual(categoryKey: string, type: MyKasTransaction['type']) {
  if (type === 'transfer') {
    return {
      iconBg: 'bg-[#276BF2]/12',
      iconText: 'text-[#276BF2]',
      Icon: ArrowLeftRight
    };
  }
  switch (categoryKey) {
    case 'food_drink':
      return {
        iconBg: 'bg-[#059669]/12',
        iconText: 'text-[#059669]',
        Icon: Utensils
      };
    case 'shopping':
      return {
        iconBg: 'bg-[#E11D48]/12',
        iconText: 'text-[#E11D48]',
        Icon: ShoppingCart
      };
    case 'transport':
      return {
        iconBg: 'bg-[#276BF2]/12',
        iconText: 'text-[#276BF2]',
        Icon: Fuel
      };
    case 'bills':
      return {
        iconBg: 'bg-[#F29F05]/15',
        iconText: 'text-[#F29F05]',
        Icon: Home
      };
    case 'health':
      return {
        iconBg: 'bg-[#059669]/12',
        iconText: 'text-[#059669]',
        Icon: HeartPulse
      };
    case 'salary':
      return {
        iconBg: 'bg-[#059669]/12',
        iconText: 'text-[#059669]',
        Icon: ArrowDown
      };
    case 'bonus':
      return {
        iconBg: 'bg-[#276BF2]/12',
        iconText: 'text-[#276BF2]',
        Icon: Sparkles
      };
    default:
      return {
        iconBg: 'bg-[#5288F2]/12',
        iconText: 'text-[#276BF2]',
        Icon: Receipt
      };
  }
}

function formatTxTimeLabel(tx: MyKasTransaction, lang: 'id' | 'en'): string {
  const now = new Date();
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestISO = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;

  const timePart = (() => {
    const dt = new Date(tx.createdAt);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit'
    });
  })();

  if (tx.dateISO === todayISO) {
    const base = lang === 'id' ? 'Hari ini' : 'Today';
    return timePart ? `${base}, ${timePart}` : base;
  }
  if (tx.dateISO === yestISO) {
    const base = lang === 'id' ? 'Kemarin' : 'Yesterday';
    return timePart ? `${base}, ${timePart}` : base;
  }
  return timePart ? `${tx.dateISO}, ${timePart}` : tx.dateISO;
}

export const BerandaPage: React.FC<BerandaPageProps> = ({
  userName = 'Budi Santoso',
  wallets,
  transactions,
  monthlyBudget,
  unreadNotifications = 7,
  onNavigateTab,
  onOpenNotifications,
  onOpenWallets,
  onSelectWallet,
  onSelectTransaction,
  onTriggerQuickAction,
  onOverlayOpenChange
}) => {
  const { language, t } = useAppLanguage();

  const [quickActionIds, setQuickActionIds] = useState<QuickActionId[]>(() =>
    readContextPreference<QuickActionId[]>(
      'beranda_quick_actions',
      DEFAULT_QUICK_ACTION_IDS
    )
  );

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [activeWalletDot, setActiveWalletDot] = useState(0);
  const [budgetIllustrationError, setBudgetIllustrationError] = useState(false);
  const walletScrollRef = useRef<HTMLDivElement | null>(null);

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

  const handleSaveQuickActions = (nextIds: QuickActionId[]) => {
    setQuickActionIds(nextIds);
    writeContextPreference('beranda_quick_actions', nextIds);
  };

  const activeQuickActions = useMemo(() => {
    return quickActionIds
      .map((id) => ALL_QUICK_ACTIONS.find((item) => item.id === id))
      .filter((item): item is QuickActionDefinition => Boolean(item));
  }, [quickActionIds]);

  const handleWalletScroll = () => {
    const el = walletScrollRef.current;
    if (!el || wallets.length <= 1) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setActiveWalletDot(0);
      return;
    }
    const ratio = el.scrollLeft / maxScroll;
    const index = Math.round(ratio * (wallets.length - 1));
    setActiveWalletDot(Math.min(wallets.length - 1, Math.max(0, index)));
  };

  const handleQuickActionTap = (actionId: QuickActionId) => {
    triggerHaptic(12);
    if (onTriggerQuickAction) {
      onTriggerQuickAction(actionId);
      return;
    }

    switch (actionId) {
      case 'record_transaction':
      case 'record_expense':
      case 'record_income':
      case 'transfer_wallet':
      case 'pay_bills':
        onNavigateTab?.('catat');
        break;
      case 'manage_wallets':
        if (onOpenWallets) {
          onOpenWallets();
        } else {
          onNavigateTab?.('profil');
        }
        break;
      case 'financial_report':
      case 'manage_budget':
        onNavigateTab?.('analisis');
        break;
    }
  };

  const currentPeriodKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const totalBalance = useMemo(
    () => wallets.reduce((acc, w) => acc + Number(w.balance || 0), 0),
    [wallets]
  );

  const { monthlyIncome, monthlyExpense, growthBadgeText } = useMemo(() => {
    let income = 0;
    let expense = 0;
    transactions.forEach((tx) => {
      if (tx.periodKey !== currentPeriodKey) return;
      if (tx.type === 'income') income += tx.amount;
      if (tx.type === 'expense') expense += tx.amount;
    });

    const pct =
      income > 0
        ? (((income - expense) / income) * 100).toFixed(1).replace('.', ',')
        : '4,8';

    return {
      monthlyIncome: income,
      monthlyExpense: expense,
      growthBadgeText: `${Number(pct.replace(',', '.')) >= 0 ? '+' : ''}${pct}%`
    };
  }, [transactions, currentPeriodKey]);

  const totalBudget = monthlyBudget?.totalLimit || 12000000;
  const remainingBudget = Math.max(0, totalBudget - monthlyExpense);
  const budgetPercentage =
    totalBudget > 0
      ? Math.min(100, Math.round((monthlyExpense / totalBudget) * 100))
      : 0;

  const recentTransactions = useMemo(
    () => transactions.slice(0, 4),
    [transactions]
  );

  return (
    <div className="pb-[calc(12*var(--u))]">
      {/* 1. Header Biru Utama (#276BF2) + Kartu Ringkasan Saldo */}
      <section className="relative">
        <div
          style={{ paddingTop: 'calc(14 * var(--u) + var(--sat))' }}
          className="bg-[#276BF2] text-white px-[calc(18*var(--u))] pb-[calc(86*var(--u))] rounded-b-[calc(26*var(--u))]"
        >
          {/* Baris Logo MyKas + Ikon Notifikasi */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-[calc(8*var(--u))]">
              <img
                src="/images/mykas/logo/logo_mykas.png"
                alt="MyKas"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(8*var(--u))] object-contain"
              />
              <span className="text-[calc(20*var(--u))] font-bold tracking-tight text-white">
                {t.appName}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onOpenNotifications?.();
              }}
              aria-label={language === 'id' ? 'Notifikasi' : 'Notifications'}
              className="relative w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-full flex items-center justify-center text-white transition-transform duration-200 active:scale-90"
            >
              <Bell
                className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                strokeWidth={2}
              />
              {unreadNotifications > 0 && (
                <span className="absolute top-[calc(2*var(--u))] right-[calc(2*var(--u))] min-w-[calc(17*var(--u))] h-[calc(17*var(--u))] px-[calc(4*var(--u))] rounded-full bg-[#E11D48] text-white text-[calc(10*var(--u))] font-bold flex items-center justify-center">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>
          </div>

          {/* Sapaan Halo + Subteks */}
          <div className="mt-[calc(16*var(--u))]">
            <h1 className="text-[calc(22*var(--u))] font-bold text-white leading-snug">
              {language === 'id'
                ? `Halo, ${userName} 👋`
                : `Hello, ${userName} 👋`}
            </h1>
            <p className="text-[calc(13*var(--u))] text-white/90 mt-[calc(4*var(--u))] leading-relaxed max-w-[calc(270*var(--u))]">
              {language === 'id'
                ? 'Kelola keuanganmu dengan lebih mudah dan terencana.'
                : 'Manage your finances more easily and thoughtfully.'}
            </p>
          </div>
        </div>

        {/* Kartu Ringkasan Saldo Mengambang */}
        <div className="px-[calc(16*var(--u))] -mt-[calc(66*var(--u))]">
          <div className="bg-white rounded-[calc(22*var(--u))] p-[calc(18*var(--u))] border border-[#E2E8F0]">
            <div className="flex items-start justify-between gap-[calc(10*var(--u))]">
              <div>
                <p className="text-[calc(12.5*var(--u))] font-semibold text-[#64748B]">
                  {t.beranda.totalBalance}
                </p>
                <p className="text-[calc(27*var(--u))] font-bold text-[#0F172A] tracking-tight mt-[calc(3*var(--u))]">
                  {formatIDRCompact(totalBalance)}
                </p>
              </div>

              <div className="text-right shrink-0">
                <span className="inline-flex items-center gap-[calc(3*var(--u))] px-[calc(9*var(--u))] py-[calc(3*var(--u))] rounded-full bg-[#059669]/12 text-[#059669] text-[calc(12*var(--u))] font-bold">
                  <ArrowUp
                    className="w-[calc(12*var(--u))] h-[calc(12*var(--u))]"
                    strokeWidth={2.6}
                  />
                  <span>{growthBadgeText}</span>
                </span>
                <p className="text-[calc(10.5*var(--u))] text-[#64748B] mt-[calc(4*var(--u))]">
                  {language === 'id' ? 'dibanding bulan lalu' : 'vs last month'}
                </p>
              </div>
            </div>

            {/* Kotak Pemasukan & Pengeluaran dengan Pemisah Vertikal */}
            <div className="flex items-stretch gap-[calc(10*var(--u))] mt-[calc(16*var(--u))]">
              <div className="flex-1 min-w-0 rounded-[calc(14*var(--u))] bg-[#059669]/[0.06] px-[calc(10*var(--u))] py-[calc(10*var(--u))] flex items-center gap-[calc(9*var(--u))]">
                <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-[#059669]/15 text-[#059669] flex items-center justify-center shrink-0">
                  <ArrowDown
                    className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                    strokeWidth={2.5}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[calc(11*var(--u))] text-[#64748B] leading-none">
                    {t.common.income}
                  </p>
                  <p className="text-[calc(13.5*var(--u))] font-bold text-[#0F172A] truncate mt-[calc(4*var(--u))]">
                    {formatIDRCompact(monthlyIncome)}
                  </p>
                </div>
              </div>

              <div className="w-[1px] bg-[#E2E8F0] my-[calc(4*var(--u))] shrink-0" />

              <div className="flex-1 min-w-0 rounded-[calc(14*var(--u))] bg-[#E11D48]/[0.06] px-[calc(10*var(--u))] py-[calc(10*var(--u))] flex items-center gap-[calc(9*var(--u))]">
                <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-[#E11D48]/15 text-[#E11D48] flex items-center justify-center shrink-0">
                  <ArrowUp
                    className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                    strokeWidth={2.5}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[calc(11*var(--u))] text-[#64748B] leading-none">
                    {t.common.expense}
                  </p>
                  <p className="text-[calc(13.5*var(--u))] font-bold text-[#0F172A] truncate mt-[calc(4*var(--u))]">
                    {formatIDRCompact(monthlyExpense)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="px-[calc(16*var(--u))] mt-[calc(18*var(--u))] space-y-[calc(18*var(--u))]">
        {/* 2. Rincian Wallet */}
        <section>
          <div className="flex items-center justify-between mb-[calc(10*var(--u))]">
            <h2 className="text-[calc(16*var(--u))] font-bold text-[#0F172A]">
              {language === 'id' ? 'Rincian Wallet' : 'Wallet Breakdown'}
            </h2>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onOpenWallets ? onOpenWallets() : onNavigateTab?.('profil');
              }}
              className="inline-flex items-center gap-[calc(2*var(--u))] text-[calc(12.5*var(--u))] font-semibold text-[#0F172A] transition-opacity active:opacity-70"
            >
              <span>{t.beranda.seeAll}</span>
              <ChevronRight className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]" />
            </button>
          </div>

          <div
            ref={walletScrollRef}
            onScroll={handleWalletScroll}
            className="flex gap-[calc(10*var(--u))] overflow-x-auto no-scrollbar snap-x snap-mandatory pb-[calc(2*var(--u))]"
          >
            {wallets.map((wallet) => {
              const { accentBg, accentText, Icon: IconComp } = getWalletVisual(
                wallet.kind
              );
              return (
                <button
                  key={wallet.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onSelectWallet?.(wallet.id);
                  }}
                  className="snap-start min-w-[calc(136*var(--u))] flex-1 bg-white rounded-[calc(16*var(--u))] p-[calc(12*var(--u))] border border-[#E2E8F0] text-left transition-transform duration-200 active:scale-95"
                >
                  <div className="flex items-center gap-[calc(6*var(--u))]">
                    <span
                      className={`w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] ${accentBg} ${accentText} flex items-center justify-center shrink-0`}
                    >
                      <IconComp
                        className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]"
                        strokeWidth={2.2}
                      />
                    </span>
                    <span className="text-[calc(12*var(--u))] font-semibold text-[#0F172A] truncate">
                      {wallet.name}
                    </span>
                  </div>

                  <p className="text-[calc(14.5*var(--u))] font-bold text-[#0F172A] mt-[calc(8*var(--u))] truncate">
                    {formatIDRCompact(wallet.balance)}
                  </p>
                </button>
              );
            })}
          </div>

          {wallets.length > 1 && (
            <div className="flex items-center justify-center gap-[calc(5*var(--u))] mt-[calc(8*var(--u))]">
              {wallets.map((w, idx) => (
                <span
                  key={w.id}
                  className={`h-[calc(6*var(--u))] rounded-full transition-all duration-300 ${
                    activeWalletDot === idx
                      ? 'w-[calc(14*var(--u))] bg-[#276BF2]'
                      : 'w-[calc(6*var(--u))] bg-[#CBD5E1]'
                  }`}
                />
              ))}
            </div>
          )}
        </section>

        {/* 3. Banner Anggaran Bulan Ini */}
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
          className="bg-[#276BF2] text-white rounded-[calc(20*var(--u))] p-[calc(16*var(--u))] relative overflow-hidden cursor-pointer transition-transform duration-200 active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-[calc(7*var(--u))]">
                <Target className="w-[calc(19*var(--u))] h-[calc(19*var(--u))] text-white shrink-0" />
                <h2 className="text-[calc(15.5*var(--u))] font-bold text-white truncate">
                  {language === 'id' ? 'Anggaran Bulan Ini' : 'Monthly Budget'}
                </h2>
              </div>

              {/* Bar Progres + Pill Persentase */}
              <div className="flex items-center gap-[calc(8*var(--u))] mt-[calc(12*var(--u))]">
                <div className="flex-1 h-[calc(14*var(--u))] rounded-full bg-white/30 overflow-hidden p-[calc(1.5*var(--u))]">
                  <div
                    style={{ width: `${budgetPercentage}%` }}
                    className="h-full rounded-full bg-[#F2BC57] transition-all duration-500"
                  />
                </div>
                <span className="px-[calc(9*var(--u))] py-[calc(2*var(--u))] rounded-full bg-white text-[#0F172A] text-[calc(11.5*var(--u))] font-bold shrink-0">
                  {budgetPercentage}%
                </span>
              </div>

              {/* Total Anggaran & Sisa Anggaran */}
              <div className="grid grid-cols-2 gap-[calc(8*var(--u))] mt-[calc(14*var(--u))]">
                <div className="flex items-start gap-[calc(6*var(--u))]">
                  <span className="w-[calc(9*var(--u))] h-[calc(9*var(--u))] rounded-full bg-[#F2BC57] mt-[calc(3*var(--u))] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[calc(10.5*var(--u))] text-white/85 leading-none">
                      {language === 'id' ? 'Total Anggaran' : 'Total Budget'}
                    </p>
                    <p className="text-[calc(13*var(--u))] font-bold text-white truncate mt-[calc(4*var(--u))]">
                      {formatIDRCompact(totalBudget)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-[calc(6*var(--u))] border-l border-white/25 pl-[calc(8*var(--u))]">
                  <span className="w-[calc(9*var(--u))] h-[calc(9*var(--u))] rounded-full bg-white mt-[calc(3*var(--u))] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[calc(10.5*var(--u))] text-white/85 leading-none">
                      {language === 'id' ? 'Sisa Anggaran' : 'Remaining'}
                    </p>
                    <p className="text-[calc(13*var(--u))] font-bold text-white truncate mt-[calc(4*var(--u))]">
                      {formatIDRCompact(remainingBudget)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {!budgetIllustrationError && (
              <img
                src="/images/mykas/beranda/budget-clipboard.png"
                alt=""
                aria-hidden="true"
                onError={() => setBudgetIllustrationError(true)}
                className="w-[calc(74*var(--u))] h-[calc(86*var(--u))] object-contain shrink-0"
              />
            )}
          </div>
        </section>

        {/* 4. Aksi Cepat */}
        <section>
          <div className="flex items-center justify-between mb-[calc(12*var(--u))]">
            <h2 className="text-[calc(16*var(--u))] font-bold text-[#0F172A]">
              {t.beranda.quickActions}
            </h2>
            <button
              type="button"
              onClick={openCustomizeSheet}
              className="inline-flex items-center gap-[calc(4*var(--u))] px-[calc(10*var(--u))] py-[calc(4*var(--u))] rounded-full bg-white border border-[#E2E8F0] text-[#276BF2] text-[calc(11.5*var(--u))] font-semibold transition-transform active:scale-95"
            >
              <SlidersHorizontal className="w-[calc(12*var(--u))] h-[calc(12*var(--u))]" />
              <span>{t.beranda.customize}</span>
            </button>
          </div>

          <div className="grid grid-cols-4 gap-[calc(10*var(--u))]">
            {activeQuickActions.map((action) => {
              const IconComp = action.Icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => handleQuickActionTap(action.id)}
                  className="flex flex-col items-center text-center gap-[calc(8*var(--u))] transition-transform duration-200 active:scale-90"
                >
                  <div className="w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-[calc(16*var(--u))] bg-[#276BF2] text-white flex items-center justify-center">
                    <IconComp
                      className="w-[calc(23*var(--u))] h-[calc(23*var(--u))]"
                      strokeWidth={2.2}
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

        {/* 5. Transaksi Terbaru */}
        <section>
          <div className="flex items-center justify-between mb-[calc(10*var(--u))]">
            <h2 className="text-[calc(16*var(--u))] font-bold text-[#0F172A]">
              {t.beranda.recentTransactions}
            </h2>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onNavigateTab?.('riwayat');
              }}
              className="inline-flex items-center gap-[calc(2*var(--u))] text-[calc(12.5*var(--u))] font-semibold text-[#0F172A] transition-opacity active:opacity-70"
            >
              <span>{t.beranda.seeAll}</span>
              <ChevronRight className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="bg-white rounded-[calc(20*var(--u))] p-[calc(24*var(--u))] border border-[#E2E8F0] text-center space-y-[calc(8*var(--u))]">
              <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                {t.beranda.emptyTransactions}
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab?.('catat')}
                className="px-[calc(14*var(--u))] py-[calc(8*var(--u))] rounded-full bg-[#276BF2] text-white text-[calc(12*var(--u))] font-semibold"
              >
                {language === 'id' ? '+ Catat Sekarang' : '+ Record Now'}
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-[calc(20*var(--u))] px-[calc(14*var(--u))] py-[calc(4*var(--u))] border border-[#E2E8F0] divide-y divide-[#F1F5F9]">
              {recentTransactions.map((tx) => {
                const { iconBg, iconText, Icon: IconComp } = getCategoryVisual(
                  tx.categoryKey,
                  tx.type
                );
                const isIncome = tx.type === 'income';
                const isTransfer = tx.type === 'transfer';

                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onSelectTransaction?.(tx.id);
                    }}
                    className="w-full py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-150 active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
                      <span
                        className={`w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-[calc(12*var(--u))] ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
                      >
                        <IconComp
                          className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                          strokeWidth={2.2}
                        />
                      </span>

                      <div className="min-w-0">
                        <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A] truncate">
                          {tx.categoryLabel[language]}
                        </p>
                        <p className="text-[calc(11.5*var(--u))] text-[#64748B] truncate mt-[calc(2*var(--u))]">
                          {formatTxTimeLabel(tx, language)}
                          {tx.note ? ` • ${tx.note}` : ''}
                        </p>
                      </div>
                    </div>

                    <p
                      className={`text-[calc(14*var(--u))] font-bold shrink-0 ${
                        isIncome
                          ? 'text-[#059669]'
                          : isTransfer
                            ? 'text-[#276BF2]'
                            : 'text-[#E11D48]'
                      }`}
                    >
                      {`${isIncome ? '+' : isTransfer ? '' : '-'}${formatIDRCompact(tx.amount)}`}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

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
