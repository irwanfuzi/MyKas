import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BarChart3,
  Bell,
  ChevronRight,
  Fuel,
  HeartPulse,
  Home,
  Landmark,
  LayoutGrid,
  Receipt,
  Repeat,
  ScanLine,
  ShoppingCart,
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
  QuickActionId
} from '../../components/CustomizeQuickActionsSheet';
import { MainTabKey } from '../../components/MkBottomNavBar';
import {
  MonthlyBudgetPlan,
  MyKasTransaction,
  MyKasWallet
} from '../../types/finance';

export type BerandaQuickActionId =
  | QuickActionId
  | 'scan_receipt'
  | 'recurring_transaction'
  | 'manage_categories';

const BERANDA_DEFAULT_QUICK_ACTIONS: BerandaQuickActionId[] = [
  'scan_receipt',
  'recurring_transaction',
  'manage_categories',
  'financial_report'
];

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
  onTriggerQuickAction?: (actionId: BerandaQuickActionId) => void;
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

function formatIDRCompact(amount: number): string {
  return (
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount)
  );
}

function resolveWalletImageSrc(wallet: MyKasWallet): string {
  const normalized = wallet.name.trim().toLowerCase();
  if (normalized.includes('bca')) return '/images/mykas/wallets/bca.svg';
  if (normalized.includes('gopay')) return '/images/mykas/wallets/gopay.svg';
  if (normalized.includes('tunai') || normalized.includes('cash')) {
    return '/images/mykas/wallets/tunai.svg';
  }
  if (normalized.includes('mandiri')) return '/images/mykas/wallets/mandiri.svg';
  if (normalized.includes('bri')) return '/images/mykas/wallets/bri.svg';
  if (normalized.includes('bni')) return '/images/mykas/wallets/bni.svg';
  if (normalized.includes('ovo')) return '/images/mykas/wallets/ovo.svg';
  if (normalized.includes('dana')) return '/images/mykas/wallets/dana.svg';
  if (normalized.includes('shopee')) return '/images/mykas/wallets/shopeepay.svg';
  return `/images/mykas/wallets/${wallet.kind}.svg`;
}

function getWalletFallbackIcon(kind: MyKasWallet['kind']) {
  switch (kind) {
    case 'bank':
      return Landmark;
    case 'ewallet':
      return Smartphone;
    default:
      return Wallet;
  }
}

function getQuickActionMeta(actionId: BerandaQuickActionId): {
  label: { id: string; en: string };
  imageSrc: string;
  FallbackIcon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
} {
  switch (actionId) {
    case 'scan_receipt':
      return {
        label: { id: 'Scan Struk', en: 'Scan Receipt' },
        imageSrc: '/images/mykas/beranda/aksicepat-scan-struk.png',
        FallbackIcon: ScanLine
      };
    case 'recurring_transaction':
      return {
        label: { id: 'Transaksi Berulang', en: 'Recurring' },
        imageSrc: '/images/mykas/beranda/aksicepat-transaksi-berulang.png',
        FallbackIcon: Repeat
      };
    case 'manage_categories':
      return {
        label: { id: 'Kelola Kategori', en: 'Categories' },
        imageSrc: '/images/mykas/beranda/aksicepat-kelola-kategori.png',
        FallbackIcon: LayoutGrid
      };
    case 'financial_report':
      return {
        label: { id: 'Laporan Keuangan', en: 'Finance Report' },
        imageSrc: '/images/mykas/beranda/aksicepat-laporan-keuangan.png',
        FallbackIcon: BarChart3
      };
    case 'manage_wallets':
      return {
        label: { id: 'Kelola Wallet', en: 'Manage Wallets' },
        imageSrc: '/images/mykas/beranda/kelola-wallet.png',
        FallbackIcon: Wallet
      };
    case 'manage_budget':
      return {
        label: { id: 'Kelola Budget', en: 'Manage Budget' },
        imageSrc: '/images/mykas/beranda/kelola-budget.png',
        FallbackIcon: Target
      };
    default:
      return {
        label: { id: 'Catat Transaksi', en: 'Record Tx' },
        imageSrc: '/images/mykas/beranda/catat-transaksi.png',
        FallbackIcon: Receipt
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

  const [quickActionIds, setQuickActionIds] = useState<BerandaQuickActionId[]>(
    () =>
      readContextPreference<BerandaQuickActionId[]>(
        'beranda_quick_actions_v2',
        BERANDA_DEFAULT_QUICK_ACTIONS
      )
  );

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [activeWalletDot, setActiveWalletDot] = useState(0);
  const [failedWalletIcons, setFailedWalletIcons] = useState<
    Record<string, boolean>
  >({});
  const [failedQuickActionImages, setFailedQuickActionImages] = useState<
    Record<string, boolean>
  >({});
  const [logoError, setLogoError] = useState(false);
  const [budgetIllustrationError, setBudgetIllustrationError] = useState(false);
  const [emptyTxIllustrationError, setEmptyTxIllustrationError] =
    useState(false);

  const walletScrollRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const openCustomizeSheet = () => {
    triggerHaptic(12);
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
    writeContextPreference('beranda_quick_actions_v2', nextIds);
  };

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

  const handleQuickActionTap = (actionId: BerandaQuickActionId) => {
    triggerHaptic(12);
    if (onTriggerQuickAction) {
      onTriggerQuickAction(actionId);
      return;
    }

    switch (actionId) {
      case 'scan_receipt':
      case 'recurring_transaction':
      case 'record_transaction':
      case 'record_expense':
      case 'record_income':
      case 'transfer_wallet':
      case 'pay_bills':
        onNavigateTab?.('catat');
        break;
      case 'manage_categories':
      case 'manage_wallets':
        if (actionId === 'manage_wallets' && onOpenWallets) {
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
    () => transactions.slice(0, 3),
    [transactions]
  );

  const isThreeOrLessWallets = wallets.length <= 3;

  return (
    <div className="pb-[calc(8*var(--u))]">
      {/* 1. Header Biru Datar + Kartu Ringkasan Saldo */}
      <section className="relative">
        <div
          style={{ paddingTop: 'calc(12 * var(--u) + var(--sat))' }}
          className="bg-gradient-to-b from-[#174EBA] to-[#276BF2] text-white px-[calc(16*var(--u))] pb-[calc(68*var(--u))]"
        >
          {/* Baris Logo MyKas Putih Sejajar Horizontal dengan Notifikasi */}
          <div className="flex items-center justify-between h-[calc(32*var(--u))]">
            <div className="flex items-center h-full">
              {!logoError ? (
                <img
                  src="/images/mykas/logo/logo-putih-tulisan.svg"
                  alt={t.appName}
                  onError={() => setLogoError(true)}
                  className="h-[calc(32*var(--u))] w-auto object-contain object-left block"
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
              aria-label={language === 'id' ? 'Notifikasi' : 'Notifications'}
              className="relative h-[calc(32*var(--u))] w-[calc(32*var(--u))] flex items-center justify-end text-white transition-transform duration-200 active:scale-90"
            >
              <Bell
                className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                strokeWidth={2}
              />
              {unreadNotifications > 0 && (
                <span className="absolute top-[calc(1*var(--u))] -right-[calc(3*var(--u))] min-w-[calc(16*var(--u))] h-[calc(16*var(--u))] px-[calc(3.5*var(--u))] rounded-full bg-[#E11D48] text-white text-[calc(9.5*var(--u))] font-bold flex items-center justify-center">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>
          </div>

          {/* Sapaan Halo — Rapat Secara Vertikal */}
          <div className="mt-[calc(16*var(--u))]">
            <h1 className="text-[calc(17*var(--u))] font-bold text-white leading-tight">
              {language === 'id'
                ? `Halo, ${userName} 👋`
                : `Hello, ${userName} 👋`}
            </h1>
            <p className="text-[calc(11.5*var(--u))] text-white/90 mt-[calc(1.5*var(--u))] leading-tight max-w-[calc(245*var(--u))]">
              {language === 'id'
                ? 'Kelola keuanganmu dengan lebih mudah dan terencana.'
                : 'Manage your finances more easily and thoughtfully.'}
            </p>
          </div>
        </div>

        {/* Kartu Ringkasan Saldo */}
        <div className="px-[calc(16*var(--u))] -mt-[calc(52*var(--u))]">
          <div className="bg-white rounded-[calc(20*var(--u))] px-[calc(15*var(--u))] py-[calc(13*var(--u))] border border-[#E2E8F0]">
            <div className="flex items-start justify-between gap-[calc(8*var(--u))]">
              <div>
                <p className="text-[calc(11.5*var(--u))] font-semibold text-[#64748B]">
                  {t.beranda.totalBalance}
                </p>
                <p className="text-[calc(23*var(--u))] font-bold text-[#0F172A] tracking-tight leading-tight mt-[calc(1*var(--u))]">
                  {formatIDRCompact(totalBalance)}
                </p>
              </div>

              <div className="text-right shrink-0">
                <span className="inline-flex items-center gap-[calc(3*var(--u))] px-[calc(8*var(--u))] py-[calc(2.5*var(--u))] rounded-full bg-[#059669]/12 text-[#059669] text-[calc(11*var(--u))] font-bold">
                  <ArrowUp
                    className="w-[calc(11*var(--u))] h-[calc(11*var(--u))]"
                    strokeWidth={2.6}
                  />
                  <span>{growthBadgeText}</span>
                </span>
                <p className="text-[calc(10*var(--u))] text-[#64748B] mt-[calc(3*var(--u))]">
                  {language === 'id' ? 'dibanding bulan lalu' : 'vs last month'}
                </p>
              </div>
            </div>

            {/* Garis Divider Tipis antara Total Saldo dan Pemasukan–Pengeluaran */}
            <div className="h-[1px] bg-[#E2E8F0]/80 my-[calc(10*var(--u))]" />

            {/* Pemasukan & Pengeluaran Digabung Tanpa Divider dengan Variasi Latar Halus */}
            <div className="flex items-stretch rounded-[calc(13*var(--u))] overflow-hidden border border-[#E2E8F0]/70">
              <div className="flex-1 min-w-0 bg-gradient-to-r from-[#059669]/[0.08] to-[#059669]/[0.03] px-[calc(10*var(--u))] py-[calc(8*var(--u))] flex items-center gap-[calc(8*var(--u))]">
                <span className="w-[calc(29*var(--u))] h-[calc(29*var(--u))] rounded-full bg-[#059669]/15 text-[#059669] flex items-center justify-center shrink-0">
                  <ArrowDown
                    className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]"
                    strokeWidth={2.5}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[calc(10.5*var(--u))] text-[#64748B] leading-none">
                    {t.common.income}
                  </p>
                  <p className="text-[calc(12.5*var(--u))] font-bold text-[#0F172A] truncate mt-[calc(3*var(--u))]">
                    {formatIDRCompact(monthlyIncome)}
                  </p>
                </div>
              </div>

              <div className="flex-1 min-w-0 bg-gradient-to-l from-[#E11D48]/[0.08] to-[#E11D48]/[0.03] px-[calc(10*var(--u))] py-[calc(8*var(--u))] flex items-center gap-[calc(8*var(--u))]">
                <span className="w-[calc(29*var(--u))] h-[calc(29*var(--u))] rounded-full bg-[#E11D48]/15 text-[#E11D48] flex items-center justify-center shrink-0">
                  <ArrowUp
                    className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]"
                    strokeWidth={2.5}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[calc(10.5*var(--u))] text-[#64748B] leading-none">
                    {t.common.expense}
                  </p>
                  <p className="text-[calc(12.5*var(--u))] font-bold text-[#0F172A] truncate mt-[calc(3*var(--u))]">
                    {formatIDRCompact(monthlyExpense)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="px-[calc(16*var(--u))] mt-[calc(14*var(--u))] space-y-[calc(14*var(--u))]">
        {/* 2. Rincian Wallet */}
        <section>
          <div className="flex items-center justify-between mb-[calc(8*var(--u))]">
            <h2 className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
              {language === 'id' ? 'Rincian Wallet' : 'Wallet Breakdown'}
            </h2>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onOpenWallets ? onOpenWallets() : onNavigateTab?.('profil');
              }}
              className="inline-flex items-center gap-[calc(2*var(--u))] text-[calc(12*var(--u))] font-semibold text-[#0F172A] transition-opacity active:opacity-70"
            >
              <span>{t.beranda.seeAll}</span>
              <ChevronRight className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
            </button>
          </div>

          <div
            ref={walletScrollRef}
            onScroll={handleWalletScroll}
            className={
              isThreeOrLessWallets
                ? 'grid grid-cols-3 gap-[calc(7*var(--u))]'
                : 'flex gap-[calc(7*var(--u))] overflow-x-auto no-scrollbar snap-x snap-mandatory'
            }
          >
            {wallets.map((wallet) => {
              const FallbackIcon = getWalletFallbackIcon(wallet.kind);
              const iconSrc = resolveWalletImageSrc(wallet);
              const hasFailed = Boolean(failedWalletIcons[wallet.id]);

              return (
                <button
                  key={wallet.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onSelectWallet?.(wallet.id);
                  }}
                  className={`${
                    isThreeOrLessWallets
                      ? 'w-full min-w-0'
                      : 'snap-start min-w-[calc(108*var(--u))] shrink-0'
                  } bg-white rounded-[calc(13*var(--u))] px-[calc(9*var(--u))] py-[calc(8*var(--u))] border border-[#E2E8F0] text-left transition-transform duration-200 active:scale-95`}
                >
                  <div className="flex items-center gap-[calc(5*var(--u))]">
                    <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-[calc(6*var(--u))] bg-[#F7F8FA] text-[#0F172A] flex items-center justify-center shrink-0 overflow-hidden">
                      {!hasFailed ? (
                        <img
                          src={iconSrc}
                          alt={wallet.name}
                          onError={() =>
                            setFailedWalletIcons((prev) => ({
                              ...prev,
                              [wallet.id]: true
                            }))
                          }
                          className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] object-contain"
                        />
                      ) : (
                        <FallbackIcon
                          className="w-[calc(12*var(--u))] h-[calc(12*var(--u))] text-[#475569]"
                          strokeWidth={2.2}
                        />
                      )}
                    </span>
                    <span className="text-[calc(11*var(--u))] font-semibold text-[#0F172A] truncate">
                      {wallet.name}
                    </span>
                  </div>

                  <p className="text-[calc(12*var(--u))] font-bold text-[#0F172A] mt-[calc(5*var(--u))] truncate">
                    {formatIDRCompact(wallet.balance)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Indikator Titik Carousel */}
          <div className="flex items-center justify-center gap-[calc(5*var(--u))] mt-[calc(7*var(--u))]">
            {(wallets.length > 0 ? wallets : [1, 2, 3]).map((item, idx) => (
              <span
                key={typeof item === 'number' ? item : item.id}
                className={`h-[calc(5.5*var(--u))] rounded-full transition-all duration-300 ${
                  activeWalletDot === idx
                    ? 'w-[calc(13*var(--u))] bg-[#276BF2]'
                    : 'w-[calc(5.5*var(--u))] bg-[#CBD5E1]'
                }`}
              />
            ))}
          </div>
        </section>

        {/* 3. Kartu Anggaran Bulan Ini */}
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
          className="bg-gradient-to-r from-[#0255C7] to-[#0E69E2] text-white rounded-[calc(16*var(--u))] pt-[calc(10*var(--u))] pl-[calc(13*var(--u))] pr-[calc(84*var(--u))] pb-[calc(10*var(--u))] relative overflow-hidden cursor-pointer transition-transform duration-200 active:scale-[0.99]"
        >
          <div className="relative z-10">
            {/* Baris Atas: Ikon Target + Anggaran Bulan Ini */}
            <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
              <Target
                className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-white shrink-0"
                strokeWidth={2.2}
              />
              <h2 className="text-[calc(13.5*var(--u))] font-bold text-white leading-none truncate">
                {language === 'id' ? 'Anggaran Bulan Ini' : 'Monthly Budget'}
              </h2>
            </div>

            {/* Bar Progres Kuning dengan Pill Putih Persentase di Ujung Kanan */}
            <div className="relative h-[calc(18*var(--u))] rounded-full bg-white/25 overflow-hidden flex items-center mt-[calc(8*var(--u))]">
              <div
                style={{ width: `${budgetPercentage}%` }}
                className="h-full rounded-full bg-[#FFF000] transition-all duration-500"
              />
              <span className="ml-auto h-full px-[calc(8*var(--u))] rounded-full bg-white text-[#0F172A] text-[calc(10*var(--u))] font-bold flex items-center justify-center shrink-0">
                {budgetPercentage}%
              </span>
            </div>

            {/* Baris Bawah: Sisa Anggaran (kiri) & Total Anggaran (kanan) */}
            <div className="grid grid-cols-2 gap-[calc(4*var(--u))] mt-[calc(8*var(--u))]">
              <div className="flex items-center gap-[calc(5*var(--u))] min-w-0">
                <span className="w-[calc(9*var(--u))] h-[calc(9*var(--u))] rounded-full bg-[#FFF000] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[calc(9*var(--u))] text-white/90 leading-none truncate">
                    {language === 'id' ? 'Sisa Anggaran' : 'Remaining'}
                  </p>
                  <p className="text-[calc(11*var(--u))] font-bold text-white leading-tight tracking-tight whitespace-nowrap mt-[calc(2*var(--u))]">
                    {formatIDRCompact(remainingBudget)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-[calc(5*var(--u))] border-l border-white/25 pl-[calc(6*var(--u))] min-w-0">
                <span className="w-[calc(9*var(--u))] h-[calc(9*var(--u))] rounded-full bg-white shrink-0" />
                <div className="min-w-0">
                  <p className="text-[calc(9*var(--u))] text-white/90 leading-none truncate">
                    {language === 'id' ? 'Total Anggaran' : 'Total Budget'}
                  </p>
                  <p className="text-[calc(11*var(--u))] font-bold text-white leading-tight tracking-tight whitespace-nowrap mt-[calc(2*var(--u))]">
                    {formatIDRCompact(totalBudget)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Ilustrasi Clipboard 3D Proporsional di Pojok Kanan */}
          {!budgetIllustrationError && (
            <img
              src="/images/mykas/beranda/budget-clipboard.png"
              alt=""
              aria-hidden="true"
              onError={() => setBudgetIllustrationError(true)}
              className="h-[calc(104*var(--u))] w-auto max-w-none absolute -right-[calc(30*var(--u))] top-1/2 -translate-y-[42%] object-contain pointer-events-none select-none z-0"
            />
          )}
        </section>

        {/* 4. Aksi Cepat dengan Ilustrasi Lebih Besar & Garis Divider Tipis */}
        <section>
          <div className="flex items-center justify-between mb-[calc(8*var(--u))]">
            <h2
              onPointerDown={() => {
                longPressTimerRef.current = window.setTimeout(() => {
                  openCustomizeSheet();
                }, 550);
              }}
              onPointerUp={() => {
                if (longPressTimerRef.current) {
                  clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onPointerLeave={() => {
                if (longPressTimerRef.current) {
                  clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              className="text-[calc(15*var(--u))] font-bold text-[#0F172A] select-none"
            >
              {t.beranda.quickActions}
            </h2>
          </div>

          <div className="bg-white rounded-[calc(16*var(--u))] border border-[#E2E8F0] py-[calc(10*var(--u))] grid grid-cols-4 divide-x divide-[#E2E8F0]/80">
            {quickActionIds.map((actionId) => {
              const meta = getQuickActionMeta(actionId);
              const FallbackIcon = meta.FallbackIcon;
              const imgFailed = Boolean(failedQuickActionImages[actionId]);

              return (
                <button
                  key={actionId}
                  type="button"
                  onClick={() => handleQuickActionTap(actionId)}
                  className="flex flex-col items-center justify-start text-center px-[calc(4*var(--u))] gap-[calc(5*var(--u))] transition-transform duration-200 active:scale-95"
                >
                  <div className="w-[calc(54*var(--u))] h-[calc(54*var(--u))] flex items-center justify-center overflow-hidden">
                    {!imgFailed ? (
                      <img
                        src={meta.imageSrc}
                        alt={meta.label[language]}
                        onError={() =>
                          setFailedQuickActionImages((prev) => ({
                            ...prev,
                            [actionId]: true
                          }))
                        }
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(12*var(--u))] bg-[#276BF2]/10 text-[#276BF2] flex items-center justify-center">
                        <FallbackIcon
                          className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                          strokeWidth={2}
                        />
                      </span>
                    )}
                  </div>
                  <span className="text-[calc(10.5*var(--u))] font-semibold text-[#0F172A] leading-[1.2] line-clamp-2">
                    {meta.label[language]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 5. Transaksi Terbaru */}
        <section>
          <div className="flex items-center justify-between mb-[calc(8*var(--u))]">
            <h2 className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
              {t.beranda.recentTransactions}
            </h2>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onNavigateTab?.('riwayat');
              }}
              className="inline-flex items-center gap-[calc(2*var(--u))] text-[calc(12*var(--u))] font-semibold text-[#0F172A] transition-opacity active:opacity-70"
            >
              <span>{t.beranda.seeAll}</span>
              <ChevronRight className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="bg-white rounded-[calc(18*var(--u))] border border-[#E2E8F0] pt-[calc(8*var(--u))] pb-[calc(16*var(--u))] px-[calc(16*var(--u))] flex flex-col items-center justify-center text-center select-none">
              {!emptyTxIllustrationError && (
                <img
                  src="/images/mykas/beranda/transaksi-terbaru.png"
                  alt=""
                  aria-hidden="true"
                  onError={() => setEmptyTxIllustrationError(true)}
                  className="w-[calc(148*var(--u))] h-[calc(148*var(--u))] object-contain opacity-45 grayscale-[15%] pointer-events-none"
                />
              )}
              <p className="text-[calc(13*var(--u))] font-semibold text-[#94A3B8] -mt-[calc(4*var(--u))]">
                {language === 'id'
                  ? 'Belum Ada Transaksi'
                  : 'No Transactions Yet'}
              </p>
              <p className="text-[calc(11*var(--u))] text-[#94A3B8]/80 mt-[calc(2*var(--u))] max-w-[calc(220*var(--u))]">
                {language === 'id'
                  ? 'Mulai catat transaksi pertamamu di MyKas.'
                  : 'Start recording your first transaction in MyKas.'}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-[calc(18*var(--u))] px-[calc(13*var(--u))] py-[calc(2*var(--u))] border border-[#E2E8F0] divide-y divide-[#F1F5F9]">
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
                    className="w-full py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-150 active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                      <span
                        className={`w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-[calc(11*var(--u))] ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
                      >
                        <IconComp
                          className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                          strokeWidth={2.2}
                        />
                      </span>

                      <div className="min-w-0">
                        <p className="text-[calc(13.5*var(--u))] font-bold text-[#0F172A] truncate">
                          {tx.categoryLabel[language]}
                        </p>
                        <p className="text-[calc(11*var(--u))] text-[#64748B] truncate mt-[calc(1.5*var(--u))]">
                          {formatTxTimeLabel(tx, language)}
                          {tx.note ? ` • ${tx.note}` : ''}
                        </p>
                      </div>
                    </div>

                    <p
                      className={`text-[calc(13.5*var(--u))] font-bold shrink-0 ${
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

      {/* Bottom Sheet Kustomisasi Aksi Cepat (Dibuka via long-press judul Aksi Cepat) */}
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
