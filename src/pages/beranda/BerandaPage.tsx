import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BarChart3,
  Bell,
  ChevronRight,
  Eye,
  EyeOff,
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

function getWalletStatusBadge(
  wallet: MyKasWallet,
  index: number,
  lang: 'id' | 'en'
): { label: string; className: string } {
  if (Number(wallet.balance || 0) <= 0) {
    return {
      label: lang === 'id' ? 'Kosong' : 'Empty',
      className: 'bg-[#F2F2F2] text-[#64748B]'
    };
  }
  if (index === 0) {
    return {
      label: lang === 'id' ? 'Utama' : 'Primary',
      className: 'bg-[#0656BF]/10 text-[#0656BF]'
    };
  }
  return {
    label: lang === 'id' ? 'Aktif' : 'Active',
    className: 'bg-[#059669]/10 text-[#059669]'
  };
}

function getQuickActionMeta(actionId: BerandaQuickActionId): {
  label: { id: string; en: string };
  imageSrc: string;
  imageScaleClass: string;
  FallbackIcon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
} {
  switch (actionId) {
    case 'scan_receipt':
      return {
        label: { id: 'Scan Struk', en: 'Scan Receipt' },
        imageSrc: '/images/mykas/beranda/aksicepat-scan-struk.png',
        imageScaleClass: 'scale-[1.06]',
        FallbackIcon: ScanLine
      };
    case 'recurring_transaction':
      return {
        label: { id: 'Transaksi Berulang', en: 'Recurring' },
        imageSrc: '/images/mykas/beranda/aksicepat-transaksi-berulang.png',
        imageScaleClass: 'scale-[1.06]',
        FallbackIcon: Repeat
      };
    case 'manage_categories':
      return {
        label: { id: 'Kelola Kategori', en: 'Categories' },
        imageSrc: '/images/mykas/beranda/aksicepat-kelola-kategori.png',
        imageScaleClass: 'scale-[1.24]',
        FallbackIcon: LayoutGrid
      };
    case 'financial_report':
      return {
        label: { id: 'Laporan Keuangan', en: 'Finance Report' },
        imageSrc: '/images/mykas/beranda/aksicepat-laporan-keuangan.png',
        imageScaleClass: 'scale-[1.06]',
        FallbackIcon: BarChart3
      };
    case 'manage_wallets':
      return {
        label: { id: 'Kelola Wallet', en: 'Manage Wallets' },
        imageSrc: '/images/mykas/beranda/kelola-wallet.png',
        imageScaleClass: 'scale-[1.06]',
        FallbackIcon: Wallet
      };
    case 'manage_budget':
      return {
        label: { id: 'Kelola Budget', en: 'Manage Budget' },
        imageSrc: '/images/mykas/beranda/kelola-budget.png',
        imageScaleClass: 'scale-[1.06]',
        FallbackIcon: Target
      };
    default:
      return {
        label: { id: 'Catat Transaksi', en: 'Record Tx' },
        imageSrc: '/images/mykas/beranda/catat-transaksi.png',
        imageScaleClass: 'scale-[1.06]',
        FallbackIcon: Receipt
      };
  }
}

function getCategoryVisual(categoryKey: string, type: MyKasTransaction['type']) {
  if (type === 'transfer') {
    return {
      iconBg: 'bg-[#0656BF]/10',
      iconText: 'text-[#0656BF]',
      Icon: ArrowLeftRight
    };
  }
  switch (categoryKey) {
    case 'food_drink':
      return {
        iconBg: 'bg-[#059669]/10',
        iconText: 'text-[#059669]',
        Icon: Utensils
      };
    case 'shopping':
      return {
        iconBg: 'bg-[#E11D48]/10',
        iconText: 'text-[#E11D48]',
        Icon: ShoppingCart
      };
    case 'transport':
      return {
        iconBg: 'bg-[#0B79D9]/10',
        iconText: 'text-[#0B79D9]',
        Icon: Fuel
      };
    case 'bills':
      return {
        iconBg: 'bg-[#F2B807]/15',
        iconText: 'text-[#B48300]',
        Icon: Home
      };
    case 'health':
      return {
        iconBg: 'bg-[#059669]/10',
        iconText: 'text-[#059669]',
        Icon: HeartPulse
      };
    case 'salary':
      return {
        iconBg: 'bg-[#059669]/10',
        iconText: 'text-[#059669]',
        Icon: ArrowDown
      };
    case 'bonus':
      return {
        iconBg: 'bg-[#0B79D9]/10',
        iconText: 'text-[#0B79D9]',
        Icon: Sparkles
      };
    default:
      return {
        iconBg: 'bg-[#0656BF]/10',
        iconText: 'text-[#0656BF]',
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

  const [hideAmounts, setHideAmounts] = useState<boolean>(() =>
    readContextPreference<boolean>('beranda_hide_amounts', false)
  );
  const [isMaskAnimating, setIsMaskAnimating] = useState(false);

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
  const maskAnimTimerRef = useRef<number | null>(null);

  const toggleHideAmounts = () => {
    triggerHaptic(10);
    setIsMaskAnimating(true);
    if (maskAnimTimerRef.current) {
      clearTimeout(maskAnimTimerRef.current);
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

  const amountMotionClass = `inline-block transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
    isMaskAnimating
      ? 'opacity-0 translate-y-[calc(2*var(--u))] scale-[0.98]'
      : 'opacity-100 translate-y-0 scale-100'
  }`;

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

  return (
    <div className="pb-[calc(10*var(--u))]">
      {/* 1. Header Biru Solid Primary Blue MyKas (#0656BF) + Kartu Ringkasan Saldo Semi-Rounded */}
      <section className="relative">
        <div
          style={{ paddingTop: 'calc(12 * var(--u) + var(--sat))' }}
          className="bg-[#0656BF] text-white px-[calc(16*var(--u))] pb-[calc(64*var(--u))]"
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
              className="relative h-[calc(32*var(--u))] w-[calc(32*var(--u))] flex items-center justify-end text-white transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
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

          {/* Sapaan Halo Ringkas 1 Baris */}
          <div className="mt-[calc(16*var(--u))]">
            <h1 className="text-[calc(16.5*var(--u))] font-semibold tracking-[-0.015em] text-white leading-tight">
              {language === 'id'
                ? `Halo, ${userName} 👋`
                : `Hello, ${userName} 👋`}
            </h1>
            <p className="text-[calc(11.5*var(--u))] font-normal text-white/85 mt-[calc(2*var(--u))] leading-tight truncate">
              {language === 'id'
                ? 'Ringkasan keuanganmu bulan ini.'
                : 'Your monthly finance summary.'}
            </p>
          </div>
        </div>

        {/* Kartu Ringkasan Saldo — Semi-Rounded */}
        <div className="px-[calc(16*var(--u))] -mt-[calc(48*var(--u))]">
          <div className="bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(12*var(--u))] border border-[#E8EDF5]">
            <div className="flex items-start justify-between gap-[calc(8*var(--u))]">
              <div>
                <div className="flex items-center gap-[calc(6*var(--u))]">
                  <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
                    {t.beranda.totalBalance}
                  </p>
                  <button
                    type="button"
                    onClick={toggleHideAmounts}
                    aria-label={
                      hideAmounts
                        ? language === 'id'
                          ? 'Tampilkan nominal'
                          : 'Show amounts'
                        : language === 'id'
                          ? 'Sembunyikan nominal'
                          : 'Hide amounts'
                    }
                    aria-pressed={hideAmounts}
                    className="relative w-[calc(24*var(--u))] h-[calc(24*var(--u))] -my-[calc(4*var(--u))] rounded-full text-[#64748B] hover:bg-[#F2F2F2] active:bg-[#E2E8F0]/70 flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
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
                <p className="text-[calc(24*var(--u))] font-bold text-[#0F172A] tracking-[-0.025em] leading-tight mt-[calc(2*var(--u))]">
                  <span className={amountMotionClass}>
                    {displayAmount(totalBalance, 'Rp ••••••••')}
                  </span>
                </p>
              </div>

              <span className="inline-flex items-center gap-[calc(3*var(--u))] px-[calc(8*var(--u))] py-[calc(2.5*var(--u))] rounded-[calc(6*var(--u))] bg-[#059669]/10 text-[#059669] text-[calc(10.5*var(--u))] font-semibold shrink-0">
                <ArrowUp
                  className="w-[calc(10.5*var(--u))] h-[calc(10.5*var(--u))]"
                  strokeWidth={2.5}
                />
                <span>{growthBadgeText}</span>
              </span>
            </div>

            {/* Garis Divider Tipis antara Total Saldo dan Pemasukan–Pengeluaran */}
            <div className="h-[1px] bg-[#EEF2F7] my-[calc(10*var(--u))]" />

            {/* Kartu Pemasukan & Pengeluaran Terpisah — Semi-Rounded */}
            <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
              <div className="min-w-0 rounded-[calc(8*var(--u))] bg-[#059669]/[0.055] px-[calc(10*var(--u))] py-[calc(8*var(--u))] flex items-center gap-[calc(8*var(--u))]">
                <span className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-full bg-[#059669]/14 text-[#059669] flex items-center justify-center shrink-0">
                  <ArrowDown
                    className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                    strokeWidth={2.4}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[calc(10*var(--u))] font-medium text-[#64748B] leading-none">
                    {t.common.income}
                  </p>
                  <p className="text-[calc(12.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate mt-[calc(3*var(--u))]">
                    <span className={amountMotionClass}>
                      {displayAmount(monthlyIncome)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="min-w-0 rounded-[calc(8*var(--u))] bg-[#E11D48]/[0.055] px-[calc(10*var(--u))] py-[calc(8*var(--u))] flex items-center gap-[calc(8*var(--u))]">
                <span className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-full bg-[#E11D48]/14 text-[#E11D48] flex items-center justify-center shrink-0">
                  <ArrowUp
                    className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                    strokeWidth={2.4}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[calc(10*var(--u))] font-medium text-[#64748B] leading-none">
                    {t.common.expense}
                  </p>
                  <p className="text-[calc(12.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate mt-[calc(3*var(--u))]">
                    <span className={amountMotionClass}>
                      {displayAmount(monthlyExpense)}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="px-[calc(16*var(--u))] mt-[calc(16*var(--u))] space-y-[calc(16*var(--u))]">
        {/* 2. Rincian Wallet — Lebih Rapat, Lebih Panjang & Ada Badge Status */}
        <section>
          <div className="flex items-center justify-between mb-[calc(8*var(--u))]">
            <h2 className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
              {language === 'id' ? 'Rincian Wallet' : 'Wallet Breakdown'}
            </h2>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onOpenWallets ? onOpenWallets() : onNavigateTab?.('profil');
              }}
              className="inline-flex items-center gap-[calc(1.5*var(--u))] text-[calc(11.5*var(--u))] font-medium text-[#0B79D9] transition-opacity duration-[240ms] active:opacity-65"
            >
              <span>{t.beranda.seeAll}</span>
              <ChevronRight className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" />
            </button>
          </div>

          <div
            ref={walletScrollRef}
            onScroll={handleWalletScroll}
            className="flex gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar snap-x snap-mandatory"
          >
            {wallets.map((wallet, idx) => {
              const FallbackIcon = getWalletFallbackIcon(wallet.kind);
              const iconSrc = resolveWalletImageSrc(wallet);
              const hasFailed = Boolean(failedWalletIcons[wallet.id]);
              const statusBadge = getWalletStatusBadge(wallet, idx, language);

              return (
                <button
                  key={wallet.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onSelectWallet?.(wallet.id);
                  }}
                  className="snap-start min-w-[calc(146*var(--u))] shrink-0 bg-white rounded-[calc(10*var(--u))] px-[calc(10*var(--u))] py-[calc(8.5*var(--u))] border border-[#E8EDF5] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96]"
                >
                  <div className="flex items-center justify-between gap-[calc(6*var(--u))]">
                    <div className="flex items-center gap-[calc(5.5*var(--u))] min-w-0">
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
                      <span className="text-[calc(11*var(--u))] font-medium text-[#475569] truncate">
                        {wallet.name}
                      </span>
                    </div>

                    <span
                      className={`px-[calc(5.5*var(--u))] py-[calc(1.5*var(--u))] rounded-[calc(5*var(--u))] text-[calc(9*var(--u))] font-semibold leading-none shrink-0 ${statusBadge.className}`}
                    >
                      {statusBadge.label}
                    </span>
                  </div>

                  <p className="text-[calc(13*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] mt-[calc(6*var(--u))] truncate">
                    <span className={amountMotionClass}>
                      {displayAmount(wallet.balance)}
                    </span>
                  </p>
                </button>
              );
            })}
          </div>

          {/* Indikator Titik Carousel */}
          <div className="flex items-center justify-center gap-[calc(5*var(--u))] mt-[calc(8*var(--u))]">
            {(wallets.length > 0 ? wallets : [1, 2, 3]).map((item, idx) => (
              <span
                key={typeof item === 'number' ? item : item.id}
                className={`h-[calc(5*var(--u))] rounded-full transition-all duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  activeWalletDot === idx
                    ? 'w-[calc(14*var(--u))] bg-[#0656BF]'
                    : 'w-[calc(5*var(--u))] bg-[#CBD5E1]'
                }`}
              />
            ))}
          </div>
        </section>

        {/* 3. Kartu Anggaran Bulan Ini — Semi-Rounded dengan Palet MyKas Baru */}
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
          className="bg-gradient-to-r from-[#0656BF] to-[#0B79D9] text-white rounded-[calc(10*var(--u))] pt-[calc(11*var(--u))] pl-[calc(14*var(--u))] pr-[calc(84*var(--u))] pb-[calc(11*var(--u))] relative overflow-hidden cursor-pointer transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
        >
          <div className="relative z-10">
            {/* Baris Atas: Ikon Target + Anggaran Bulan Ini */}
            <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
              <Target
                className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] text-white shrink-0"
                strokeWidth={2.2}
              />
              <h2 className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-white leading-none truncate">
                {language === 'id' ? 'Anggaran Bulan Ini' : 'Monthly Budget'}
              </h2>
            </div>

            {/* Bar Progres Warm Gold (#F2B807) dengan Pill Putih Persentase di Ujung Kanan */}
            <div className="relative h-[calc(18*var(--u))] rounded-full bg-white/25 overflow-hidden flex items-center mt-[calc(8*var(--u))]">
              <div
                style={{ width: `${budgetPercentage}%` }}
                className="h-full rounded-full bg-[#F2B807] transition-all duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              />
              <span className="ml-auto h-full px-[calc(8*var(--u))] rounded-full bg-white text-[#0F172A] text-[calc(10*var(--u))] font-semibold flex items-center justify-center shrink-0">
                {budgetPercentage}%
              </span>
            </div>

            {/* Baris Bawah: Sisa Anggaran (kiri) & Total Anggaran (kanan) */}
            <div className="grid grid-cols-2 gap-[calc(4*var(--u))] mt-[calc(8*var(--u))]">
              <div className="flex items-center gap-[calc(5*var(--u))] min-w-0">
                <span className="w-[calc(8.5*var(--u))] h-[calc(8.5*var(--u))] rounded-full bg-[#F2B807] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[calc(9*var(--u))] font-normal text-white/85 leading-none truncate">
                    {language === 'id' ? 'Sisa Anggaran' : 'Remaining'}
                  </p>
                  <p className="text-[calc(11.5*var(--u))] font-semibold text-white leading-tight tracking-[-0.015em] whitespace-nowrap mt-[calc(2*var(--u))]">
                    <span className={amountMotionClass}>
                      {displayAmount(remainingBudget)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-[calc(5*var(--u))] border-l border-white/25 pl-[calc(6*var(--u))] min-w-0">
                <span className="w-[calc(8.5*var(--u))] h-[calc(8.5*var(--u))] rounded-full bg-white shrink-0" />
                <div className="min-w-0">
                  <p className="text-[calc(9*var(--u))] font-normal text-white/85 leading-none truncate">
                    {language === 'id' ? 'Total Anggaran' : 'Total Budget'}
                  </p>
                  <p className="text-[calc(11.5*var(--u))] font-semibold text-white leading-tight tracking-[-0.015em] whitespace-nowrap mt-[calc(2*var(--u))]">
                    <span className={amountMotionClass}>
                      {displayAmount(totalBudget)}
                    </span>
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

        {/* 4. Aksi Cepat — Semi-Rounded, Skala Optik Seragam, Label Rapat, Divider Tipis */}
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
              className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] select-none"
            >
              {t.beranda.quickActions}
            </h2>
          </div>

          <div className="bg-white rounded-[calc(10*var(--u))] border border-[#E8EDF5] py-[calc(8*var(--u))] grid grid-cols-4 divide-x divide-[#EEF2F7]">
            {quickActionIds.map((actionId) => {
              const meta = getQuickActionMeta(actionId);
              const FallbackIcon = meta.FallbackIcon;
              const imgFailed = Boolean(failedQuickActionImages[actionId]);

              return (
                <button
                  key={actionId}
                  type="button"
                  onClick={() => handleQuickActionTap(actionId)}
                  className="group flex flex-col items-center justify-start text-center px-[calc(4*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94]"
                >
                  <div className="w-[calc(58*var(--u))] h-[calc(54*var(--u))] flex items-center justify-center overflow-visible">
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
                        className={`w-full h-full object-contain transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${meta.imageScaleClass} group-active:scale-95`}
                      />
                    ) : (
                      <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#0656BF]/10 text-[#0656BF] flex items-center justify-center">
                        <FallbackIcon
                          className="w-[calc(21*var(--u))] h-[calc(21*var(--u))]"
                          strokeWidth={2}
                        />
                      </span>
                    )}
                  </div>
                  <span className="relative z-10 text-[calc(10.5*var(--u))] font-medium text-[#334155] leading-[1.18] -mt-[calc(6*var(--u))] line-clamp-2">
                    {meta.label[language]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 5. Transaksi Terbaru — Semi-Rounded */}
        <section>
          <div className="flex items-center justify-between mb-[calc(8*var(--u))]">
            <h2 className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
              {t.beranda.recentTransactions}
            </h2>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onNavigateTab?.('riwayat');
              }}
              className="inline-flex items-center gap-[calc(1.5*var(--u))] text-[calc(11.5*var(--u))] font-medium text-[#0B79D9] transition-opacity duration-[240ms] active:opacity-65"
            >
              <span>{t.beranda.seeAll}</span>
              <ChevronRight className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="bg-white rounded-[calc(10*var(--u))] border border-[#E8EDF5] pt-[calc(0*var(--u))] pb-[calc(16*var(--u))] px-[calc(16*var(--u))] flex flex-col items-center justify-center text-center select-none overflow-hidden">
              {!emptyTxIllustrationError && (
                <img
                  src="/images/mykas/beranda/transaksi-terbaru.png"
                  alt=""
                  aria-hidden="true"
                  onError={() => setEmptyTxIllustrationError(true)}
                  className="w-[calc(154*var(--u))] h-[calc(154*var(--u))] object-contain opacity-45 grayscale-[12%] pointer-events-none"
                />
              )}
              <p className="relative z-10 text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] text-[#94A3B8] -mt-[calc(18*var(--u))]">
                {language === 'id'
                  ? 'Belum Ada Transaksi'
                  : 'No Transactions Yet'}
              </p>
              <p className="relative z-10 text-[calc(11*var(--u))] font-normal text-[#94A3B8]/80 mt-[calc(2*var(--u))] max-w-[calc(215*var(--u))] leading-snug">
                {language === 'id'
                  ? 'Mulai catat transaksi pertamamu di MyKas.'
                  : 'Start recording your first transaction in MyKas.'}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-[calc(10*var(--u))] px-[calc(13*var(--u))] py-[calc(2*var(--u))] border border-[#E8EDF5] divide-y divide-[#F1F5F9]">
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
                    className="w-full py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
                  >
                    <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                      <span
                        className={`w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
                      >
                        <IconComp
                          className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                          strokeWidth={2.1}
                        />
                      </span>

                      <div className="min-w-0">
                        <p className="text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                          {tx.categoryLabel[language]}
                        </p>
                        <p className="text-[calc(11*var(--u))] font-normal text-[#64748B] truncate mt-[calc(1.5*var(--u))]">
                          {formatTxTimeLabel(tx, language)}
                          {tx.note ? ` • ${tx.note}` : ''}
                        </p>
                      </div>
                    </div>

                    <p
                      className={`text-[calc(13*var(--u))] font-semibold tracking-[-0.015em] shrink-0 ${
                        isIncome
                          ? 'text-[#059669]'
                          : isTransfer
                            ? 'text-[#0656BF]'
                            : 'text-[#E11D48]'
                      }`}
                    >
                      <span className={amountMotionClass}>
                        {`${isIncome ? '+' : isTransfer ? '' : '-'}${displayAmount(tx.amount)}`}
                      </span>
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
