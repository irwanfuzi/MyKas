import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BarChart3,
  Bell,
  Briefcase,
  Eye,
  EyeOff,
  Film,
  Fuel,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Landmark,
  LayoutGrid,
  MoreHorizontal,
  Plane,
  Receipt,
  Repeat,
  ScanLine,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Target,
  TrendingUp,
  Utensils,
  Wallet
} from 'lucide-react';
import { useAppLanguage } from '../../lib/language';
import {
  readContextPreference,
  triggerHaptic,
  writeContextPreference
} from '../../lib/context';
import {
  MYKAS_TRANSACTION_CATEGORY_ASSETS,
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import CustomizeQuickActionsSheet, {
  QuickActionId
} from '../../components/CustomizeQuickActionsSheet';
import { MainTabKey } from '../../components/MkBottomNavBar';
import {
  SkeletonAvatar,
  SkeletonBalance,
  SkeletonCard,
  SkeletonList,
  SkeletonSection,
  SkeletonText,
  SkeletonTitle
} from '../../components/skeleton';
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

const PTR_MAX_PULL = 112;
const PTR_DAMPING = 150;
const PTR_THRESHOLD = 54;
const PTR_HOLD_DISTANCE = 64;

const WALLET_LOGO_MATCHERS: Array<{ keywords: string[]; file: string }> = [
  { keywords: ['bca syariah', 'bcasyariah'], file: 'bank-bca-syariah.svg' },
  { keywords: ['bjb syariah', 'bjbsyariah'], file: 'bank-bjb-syariah.svg' },
  { keywords: ['allo bank', 'allobank', 'allo'], file: 'allo-bank.svg' },
  { keywords: ['nanobank', 'nano bank'], file: 'nanobank-syariah.svg' },
  { keywords: ['bank jakarta', 'bank dki', 'dki'], file: 'bank-jakarta.svg' },
  { keywords: ['shopee pay', 'shopeepay', 'spay'], file: 'shopee-pay.svg' },
  { keywords: ['link aja', 'linkaja'], file: 'link-aja.svg' },
  { keywords: ['bank saqu', 'saqu'], file: 'bank-saqu.svg' },
  { keywords: ['neobank', 'neo bank', 'neo', 'bnc'], file: 'neobank.svg' },
  { keywords: ['seabank', 'sea bank'], file: 'seabank.svg' },
  { keywords: ['maybank'], file: 'bank-maybank.svg' },
  { keywords: ['muamalat'], file: 'bank-muamalat.svg' },
  { keywords: ['danamon'], file: 'bank-danamon.svg' },
  { keywords: ['citibank', 'citi'], file: 'bank-citibank.svg' },
  { keywords: ['mandiri', 'livin'], file: 'bank-mandiri.svg' },
  { keywords: ['permata'], file: 'bank-permata.svg' },
  { keywords: ['cimb', 'niaga', 'octo'], file: 'bank-cimb.svg' },
  { keywords: ['ocbc', 'nisp'], file: 'bank-ocbc.svg' },
  { keywords: ['panin'], file: 'bank-panin.svg' },
  { keywords: ['mega'], file: 'bank-mega.svg' },
  { keywords: ['uob', 'tmrw'], file: 'bank-uob.svg' },
  { keywords: ['bca'], file: 'bank-bca.svg' },
  { keywords: ['bjb'], file: 'bank-bjb.svg' },
  { keywords: ['bni', 'wondr'], file: 'bank-bni.svg' },
  { keywords: ['bri', 'brimo'], file: 'bank-bri.svg' },
  { keywords: ['bsi', 'byond'], file: 'bank-bsi.svg' },
  { keywords: ['btn'], file: 'bank-btn.svg' },
  { keywords: ['blu'], file: 'blu.svg' },
  { keywords: ['dana'], file: 'dana.svg' },
  { keywords: ['doku'], file: 'doku.svg' },
  { keywords: ['gopay', 'go-pay', 'go pay'], file: 'gopay.svg' },
  { keywords: ['jago'], file: 'jago.svg' },
  { keywords: ['jenius'], file: 'jenius.svg' },
  { keywords: ['krom'], file: 'krom.svg' },
  { keywords: ['ovo'], file: 'ovo.svg' }
];

export interface BerandaPageProps {
  userName?: string;
  wallets: MyKasWallet[];
  transactions: MyKasTransaction[];
  monthlyBudget: MonthlyBudgetPlan | null;
  unreadNotifications?: number;
  isLoading?: boolean;
  onRefresh?: () => Promise<void> | void;
  onNavigateTab?: (tab: MainTabKey) => void;
  onOpenNotifications?: () => void;
  onOpenWallets?: () => void;
  onSelectWallet?: (walletId: string) => void;
  onSelectTransaction?: (transactionId: string) => void;
  onTriggerQuickAction?: (actionId: BerandaQuickActionId) => void;
  /** @deprecated Ditangani otomatis oleh Global Back Handler (src/lib/back.ts) via BottomSheet */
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

function resolveWalletImageSrc(wallet: MyKasWallet): string | null {
  const normalized = wallet.name
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return null;

  for (const matcher of WALLET_LOGO_MATCHERS) {
    if (matcher.keywords.some((kw) => normalized.includes(kw))) {
      return `/images/mykas/wallets/${matcher.file}`;
    }
  }

  return null;
}

function getWalletFallbackIcon(kind: MyKasWallet['kind']) {
  switch (kind) {
    case 'bank':
      return Landmark;
    case 'ewallet':
      return Smartphone;
    case 'investment':
      return TrendingUp;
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
      className: 'bg-[#FAFAFA] text-[#64748B]'
    };
  }
  if (index === 0) {
    return {
      label: lang === 'id' ? 'Utama' : 'Primary',
      className: 'bg-[#730217]/[0.08] text-[#730217]'
    };
  }
  return {
    label: lang === 'id' ? 'Aktif' : 'Active',
    className: 'bg-[#059669]/[0.09] text-[#059669]'
  };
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
      imageSrc: null as string | null,
      iconBg: 'bg-[#730217]/[0.08]',
      iconText: 'text-[#730217]',
      Icon: ArrowLeftRight
    };
  }
  switch (categoryKey) {
    // Pengeluaran (12 Kategori)
    case 'food_drink':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-konsumsi.png',
        iconBg: 'bg-[#059669]/[0.09]',
        iconText: 'text-[#059669]',
        Icon: Utensils
      };
    case 'household':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-rumah-tangga.png',
        iconBg: 'bg-[#0284C7]/[0.09]',
        iconText: 'text-[#0284C7]',
        Icon: ShoppingCart
      };
    case 'shopping':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-belanja.png',
        iconBg: 'bg-[#BF0B2C]/[0.08]',
        iconText: 'text-[#BF0B2C]',
        Icon: ShoppingBag
      };
    case 'transport':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-transportasi.png',
        iconBg: 'bg-[#730217]/[0.08]',
        iconText: 'text-[#730217]',
        Icon: Fuel
      };
    case 'bills':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-tagihan.png',
        iconBg: 'bg-[#F28C0F]/[0.12]',
        iconText: 'text-[#D97706]',
        Icon: Receipt
      };
    case 'housing':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-hunian.png',
        iconBg: 'bg-[#730217]/[0.08]',
        iconText: 'text-[#730217]',
        Icon: Home
      };
    case 'health':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-kesehatan.png',
        iconBg: 'bg-[#059669]/[0.09]',
        iconText: 'text-[#059669]',
        Icon: HeartPulse
      };
    case 'entertainment':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-hiburan.png',
        iconBg: 'bg-[#9333EA]/[0.09]',
        iconText: 'text-[#9333EA]',
        Icon: Film
      };
    case 'travel':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-travel.png',
        iconBg: 'bg-[#0284C7]/[0.09]',
        iconText: 'text-[#0284C7]',
        Icon: Plane
      };
    case 'education':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-pendidikan.png',
        iconBg: 'bg-[#F28C0F]/[0.12]',
        iconText: 'text-[#D97706]',
        Icon: GraduationCap
      };
    case 'social':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-sosial.png',
        iconBg: 'bg-[#BF0B2C]/[0.08]',
        iconText: 'text-[#BF0B2C]',
        Icon: Heart
      };
    case 'other_expense':
      return {
        imageSrc: '/images/mykas/transaksi/pengeluaran-lainnya.png',
        iconBg: 'bg-[#64748B]/[0.09]',
        iconText: 'text-[#64748B]',
        Icon: MoreHorizontal
      };

    // Pemasukan (6 Kategori)
    case 'salary':
      return {
        imageSrc: '/images/mykas/transaksi/pemasukan-gaji.png',
        iconBg: 'bg-[#059669]/[0.09]',
        iconText: 'text-[#059669]',
        Icon: ArrowDown
      };
    case 'bonus':
      return {
        imageSrc: '/images/mykas/transaksi/pemasukan-bonus.png',
        iconBg: 'bg-[#F28C0F]/[0.12]',
        iconText: 'text-[#D97706]',
        Icon: Sparkles
      };
    case 'business':
      return {
        imageSrc: '/images/mykas/transaksi/pemasukan-usaha.png',
        iconBg: 'bg-[#730217]/[0.08]',
        iconText: 'text-[#730217]',
        Icon: Briefcase
      };
    case 'investment_return':
      return {
        imageSrc: '/images/mykas/transaksi/pemasukan-investasi.png',
        iconBg: 'bg-[#059669]/[0.09]',
        iconText: 'text-[#059669]',
        Icon: TrendingUp
      };
    case 'gift':
      return {
        imageSrc: '/images/mykas/transaksi/pemasukan-hadiah.png',
        iconBg: 'bg-[#BF0B2C]/[0.08]',
        iconText: 'text-[#BF0B2C]',
        Icon: Gift
      };
    case 'other_income':
      return {
        imageSrc: '/images/mykas/transaksi/pemasukan-lainnya.png',
        iconBg: 'bg-[#64748B]/[0.09]',
        iconText: 'text-[#64748B]',
        Icon: MoreHorizontal
      };
    default:
      return {
        imageSrc:
          type === 'income'
            ? '/images/mykas/transaksi/pemasukan-lainnya.png'
            : '/images/mykas/transaksi/pengeluaran-lainnya.png',
        iconBg: 'bg-[#730217]/[0.08]',
        iconText: 'text-[#730217]',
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
  isLoading = false,
  onRefresh,
  onNavigateTab,
  onOpenNotifications,
  onOpenWallets,
  onSelectWallet,
  onSelectTransaction,
  onTriggerQuickAction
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
  const [failedTxCategoryImages, setFailedTxCategoryImages] = useState<
    Record<string, boolean>
  >({});
  const [logoError, setLogoError] = useState(false);
  const [budgetIllustrationError, setBudgetIllustrationError] = useState(false);
  const [emptyTxIllustrationError, setEmptyTxIllustrationError] =
    useState(false);
  const [, setSecondaryAssetsTick] = useState(0);

  // Pastikan logo wallet sekunder & ikon kategori transaksi ter-decode halus tanpa garis tepi <img>
  useEffect(() => {
    let active = true;
    wallets.forEach((w) => {
      const src = resolveWalletImageSrc(w);
      if (src && !isImagePredecoded(src)) {
        void preloadAndDecodeImage(src).then(() => {
          if (active) setSecondaryAssetsTick((n) => n + 1);
        });
      }
    });
    MYKAS_TRANSACTION_CATEGORY_ASSETS.forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src).then(() => {
          if (active) setSecondaryAssetsTick((n) => n + 1);
        });
      }
    });
    return () => {
      active = false;
    };
  }, [wallets]);

  // State Floating Pull-to-Refresh Maskot MyKas (Halaman Tetap Diam)
  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const touchStartYRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const thresholdReachedRef = useRef(false);

  const walletScrollRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const maskAnimTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
      if (maskAnimTimerRef.current !== null) {
        window.clearTimeout(maskAnimTimerRef.current);
      }
    };
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isRefreshing || e.touches.length !== 1) return;
    if (typeof window !== 'undefined' && window.scrollY > 2) return;
    touchStartYRef.current = e.touches[0].clientY;
    touchStartXRef.current = e.touches[0].clientX;
    thresholdReachedRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      isRefreshing ||
      touchStartYRef.current === null ||
      touchStartXRef.current === null
    ) {
      return;
    }

    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    const dy = currentY - touchStartYRef.current;
    const dx = Math.abs(currentX - touchStartXRef.current);

    if (!isPulling && !thresholdReachedRef.current && dx > dy) {
      return;
    }

    // Jika didorong balik ke atas hingga 0 atau mulai scroll, sembunyikan indikator
    // tetapi JANGAN reset thresholdReachedRef agar refresh tetap berjalan saat jari dilepas
    if ((typeof window !== 'undefined' && window.scrollY > 2) || dy <= 0) {
      if (pullDistance > 0 || isPulling) {
        setPullDistance(0);
        setIsPulling(false);
      }
      return;
    }

    const damped = PTR_MAX_PULL * (1 - Math.exp(-dy / PTR_DAMPING));
    setIsPulling(true);
    setPullDistance(damped);

    if (damped >= PTR_THRESHOLD && !thresholdReachedRef.current) {
      thresholdReachedRef.current = true;
      triggerHaptic(12);
    }
  };

  const handleTouchEnd = async () => {
    const shouldRefresh = thresholdReachedRef.current;

    touchStartYRef.current = null;
    touchStartXRef.current = null;
    thresholdReachedRef.current = false;
    setIsPulling(false);

    // Refresh tetap berjalan saat tangan dilepas jika sebelumnya sudah melewati ambang tarik
    if (shouldRefresh && !isRefreshing) {
      setIsRefreshing(true);
      setPullDistance(PTR_HOLD_DISTANCE);
      triggerHaptic([10, 20]);

      const minDelay = new Promise((resolve) => setTimeout(resolve, 900));
      try {
        await Promise.all([Promise.resolve(onRefresh?.()), minDelay]);
      } finally {
        setIsRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  };

  const pullProgress = Math.min(1, pullDistance / PTR_THRESHOLD);
  const ringCircumference = 2 * Math.PI * 15;
  const ringDashOffset = ringCircumference * (1 - pullProgress * 0.85);
  const isIndicatorVisible = isPulling || isRefreshing || pullDistance > 0;
  const indicatorOffsetY = isIndicatorVisible
    ? -42 + pullDistance * 0.88
    : -64;

  const toggleHideAmounts = () => {
    triggerHaptic(10);
    setIsMaskAnimating(true);
    if (maskAnimTimerRef.current !== null) {
      window.clearTimeout(maskAnimTimerRef.current);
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

  const amountMotionClass = `inline-block tabular-nums transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
    isMaskAnimating
      ? 'opacity-0 translate-y-[calc(2*var(--u))] scale-[0.98]'
      : 'opacity-100 translate-y-0 scale-100'
  }`;

  const openCustomizeSheet = useCallback(() => {
    triggerHaptic(12);
    setCustomizeOpen(true);
  }, []);

  const closeCustomizeSheet = useCallback(() => {
    setCustomizeOpen(false);
  }, []);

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

  // Skeleton tampil saat initial load data maupun setiap kali pull-to-refresh aktif
  const showSkeleton = isLoading || isRefreshing;
  const hasWalletData = !isRefreshing && wallets.length > 0;
  const hasTransactionData = !isRefreshing && transactions.length > 0;
  const hasBalanceData = hasWalletData || hasTransactionData;
  const hasBudgetData =
    !isRefreshing && (monthlyBudget !== null || transactions.length > 0);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onContextMenu={(e) => e.preventDefault()}
      className="relative pb-[calc(16*var(--u))] select-none overflow-x-clip"
    >
      {/* Top Bleed Maroon Solid Anti Garis Putih Status Bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none"
      />

      {/* Baris Top App Bar (Logo & Notifikasi) — Latar Solid Maroon Menyatu dengan Header */}
      <div
        style={{ paddingTop: 'calc(14 * var(--u) + var(--sat))' }}
        className="relative z-20 bg-[#730217] px-[calc(16*var(--u))] text-white"
      >
        <div className="flex items-center justify-between h-[calc(32*var(--u))]">
          <div className="flex items-center h-full pl-[2px]">
            {!logoError ? (
              <img
                src="/images/mykas/logo/logo-putih-tulisan.svg"
                alt={t.appName}
                draggable={false}
                decoding="sync"
                onError={() => setLogoError(true)}
                className="h-[calc(32*var(--u))] w-auto object-contain object-left block pointer-events-none"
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
              <span className="absolute top-[calc(1*var(--u))] -right-[calc(3*var(--u))] min-w-[calc(16*var(--u))] h-[calc(16*var(--u))] px-[calc(3.5*var(--u))] rounded-full bg-[#BF0B2C] text-white text-[calc(9.5*var(--u))] font-bold tabular-nums flex items-center justify-center">
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Konten Utama (Tetap Diam di Tempat saat Floating Pull-to-Refresh) */}
      <div className="relative z-10">
        {/* 1. Bagian Sapaan + Kartu Total Saldo (Overlap 2px ke Atas Anti Sub-Pixel Seam) */}
        <section className="relative">
          <div className="bg-[#730217] text-white -mt-[2px] px-[calc(16*var(--u))] pt-[calc(28*var(--u)+2px)] pb-[calc(80*var(--u))]">
            <div className="pl-[2px]">
              {showSkeleton ? (
                <div className="space-y-[calc(6*var(--u))] py-[calc(1*var(--u))]">
                  <div className="mykas-skeleton !bg-white/20 h-[calc(18*var(--u))] w-[calc(176*var(--u))] rounded-[calc(6*var(--u))]" />
                  <div className="mykas-skeleton !bg-white/15 h-[calc(12*var(--u))] w-[calc(210*var(--u))] rounded-[calc(5*var(--u))]" />
                </div>
              ) : (
                <div className="mykas-skeleton-reveal">
                  <h1 className="text-[calc(17*var(--u))] font-semibold tracking-[-0.02em] text-white leading-tight">
                    {language === 'id'
                      ? `Halo, ${userName} 👋`
                      : `Hello, ${userName} 👋`}
                  </h1>
                  <p className="text-[calc(11.5*var(--u))] font-normal text-white/80 mt-[calc(3*var(--u))] leading-tight truncate">
                    {language === 'id'
                      ? 'Ringkasan keuanganmu bulan ini.'
                      : 'Your monthly finance summary.'}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Kartu Ringkasan Saldo — Borderless, Radius 10px, Shadow Blur 4px */}
          <div className="relative px-[calc(16*var(--u))] -mt-[calc(64*var(--u))]">
            <SkeletonSection
              isLoading={showSkeleton}
              hasData={hasBalanceData}
              fallback={<SkeletonBalance showSummaryRow />}
            >
              <div className="bg-white rounded-[calc(10*var(--u))] p-[calc(16*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
                <div className="flex items-start justify-between gap-[calc(8*var(--u))]">
                  <div>
                    <div className="flex items-center gap-[calc(6*var(--u))]">
                      <p className="text-[calc(10.5*var(--u))] font-medium tracking-[0.01em] text-[#64748B]">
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
                        className="relative w-[calc(24*var(--u))] h-[calc(24*var(--u))] -my-[calc(4*var(--u))] rounded-full text-[#64748B] hover:bg-[#FAFAFA] active:bg-[#E2E8F0]/70 flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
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
                    <p className="text-[calc(24*var(--u))] font-bold text-[#0F172A] tracking-[-0.03em] leading-tight mt-[calc(4*var(--u))] tabular-nums">
                      <span className={amountMotionClass}>
                        {displayAmount(totalBalance, 'Rp ••••••••')}
                      </span>
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-[calc(3*var(--u))] px-[calc(8*var(--u))] py-[calc(3*var(--u))] rounded-[calc(6*var(--u))] bg-[#059669]/[0.09] text-[#059669] text-[calc(10.5*var(--u))] font-semibold tabular-nums shrink-0">
                    <ArrowUp
                      className="w-[calc(10.5*var(--u))] h-[calc(10.5*var(--u))]"
                      strokeWidth={2.5}
                    />
                    <span>{growthBadgeText}</span>
                  </span>
                </div>

                {/* Sub-kartu Pemasukan & Pengeluaran — Tonal Surface Separation */}
                <div className="grid grid-cols-2 gap-[calc(10*var(--u))] mt-[calc(14*var(--u))]">
                  <div className="min-w-0 rounded-[calc(8*var(--u))] bg-[#059669]/[0.06] px-[calc(11*var(--u))] py-[calc(10*var(--u))] flex items-center gap-[calc(9*var(--u))]">
                    <span className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-full bg-[#059669]/[0.14] text-[#059669] flex items-center justify-center shrink-0">
                      <ArrowDown
                        className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                        strokeWidth={2.4}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[calc(10*var(--u))] font-medium text-[#64748B] leading-none">
                        {t.common.income}
                      </p>
                      <p className="text-[calc(13*var(--u))] font-semibold tracking-[-0.02em] text-[#0F172A] truncate mt-[calc(4*var(--u))] tabular-nums">
                        <span className={amountMotionClass}>
                          {displayAmount(monthlyIncome)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="min-w-0 rounded-[calc(8*var(--u))] bg-[#BF0B2C]/[0.06] px-[calc(11*var(--u))] py-[calc(10*var(--u))] flex items-center gap-[calc(9*var(--u))]">
                    <span className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-full bg-[#BF0B2C]/[0.14] text-[#BF0B2C] flex items-center justify-center shrink-0">
                      <ArrowUp
                        className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]"
                        strokeWidth={2.4}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[calc(10*var(--u))] font-medium text-[#64748B] leading-none">
                        {t.common.expense}
                      </p>
                      <p className="text-[calc(13*var(--u))] font-semibold tracking-[-0.02em] text-[#0F172A] truncate mt-[calc(4*var(--u))] tabular-nums">
                        <span className={amountMotionClass}>
                          {displayAmount(monthlyExpense)}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </SkeletonSection>
          </div>
        </section>

        {/* Ritme Vertikal Seragam: 24px antar-bagian, 12px judul ke konten */}
        <div className="bg-[#FAFAFA] px-[calc(16*var(--u))] pt-[calc(24*var(--u))] space-y-[calc(24*var(--u))]">
          {/* 2. Rincian Wallet — Batas Slide Sejajar Margin Kiri/Kanan, Radius 10px, Shadow Blur 4px */}
          <section>
            <div className="flex items-center justify-between mb-[calc(12*var(--u))]">
              {showSkeleton ? (
                <>
                  <SkeletonTitle width="112px" size="sm" />
                  <SkeletonText width="64px" size="xs" />
                </>
              ) : (
                <>
                  <h2 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] mykas-skeleton-reveal">
                    {language === 'id' ? 'Rincian Wallet' : 'Wallet Breakdown'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      onOpenWallets ? onOpenWallets() : onNavigateTab?.('profil');
                    }}
                    className="text-[calc(11.5*var(--u))] font-medium text-[#730217] transition-opacity duration-[240ms] active:opacity-65 mykas-skeleton-reveal"
                  >
                    {t.beranda.seeAll}
                  </button>
                </>
              )}
            </div>

            <SkeletonSection
              isLoading={showSkeleton}
              hasData={hasWalletData}
              fallback={
                <div className="flex gap-[calc(8*var(--u))] overflow-hidden lg:grid lg:grid-cols-3 lg:gap-4">
                  {[1, 2, 3].map((item) => (
                    <SkeletonCard
                      key={item}
                      className="min-w-[calc(150*var(--u))] shrink-0 lg:min-w-0 px-[calc(12*var(--u))] py-[calc(11*var(--u))] lg:p-4"
                    >
                      <div className="space-y-[calc(10*var(--u))] lg:space-y-2.5">
                        <div className="flex items-center justify-between gap-[calc(6*var(--u))]">
                          <div className="flex items-center gap-[calc(6*var(--u))] flex-1 min-w-0">
                            <SkeletonAvatar
                              size="sm"
                              shape="rounded"
                              className="!w-[calc(22*var(--sk-u))] !h-[calc(22*var(--sk-u))] lg:!w-6 lg:!h-6"
                            />
                            <SkeletonText width="56%" size="xs" />
                          </div>
                          <SkeletonText width="36px" size="xs" />
                        </div>
                        <SkeletonTitle width="78%" size="sm" />
                      </div>
                    </SkeletonCard>
                  ))}
                </div>
              }
            >
              <>
                <div
                  ref={walletScrollRef}
                  onScroll={handleWalletScroll}
                  className="py-[calc(6*var(--u))] -my-[calc(6*var(--u))] flex gap-[calc(8*var(--u))] overflow-x-auto no-scrollbar snap-x snap-mandatory"
                >
                  {wallets.map((wallet, idx) => {
                    const FallbackIcon = getWalletFallbackIcon(wallet.kind);
                    const iconSrc = resolveWalletImageSrc(wallet);
                    const showLogo = Boolean(
                      iconSrc &&
                        !failedWalletIcons[wallet.id] &&
                        isImagePredecoded(iconSrc)
                    );
                    const statusBadge = getWalletStatusBadge(wallet, idx, language);

                    return (
                      <button
                        key={wallet.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          onSelectWallet?.(wallet.id);
                        }}
                        className="snap-start min-w-[calc(150*var(--u))] shrink-0 bg-white rounded-[calc(10*var(--u))] px-[calc(12*var(--u))] py-[calc(11*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96]"
                      >
                        <div className="flex items-center justify-between gap-[calc(6*var(--u))]">
                          <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                            <span className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-[#FAFAFA] text-[#0F172A] flex items-center justify-center shrink-0 overflow-hidden">
                              {showLogo && iconSrc ? (
                                <img
                                  src={iconSrc}
                                  alt={wallet.name}
                                  draggable={false}
                                  decoding="sync"
                                  onError={() =>
                                    setFailedWalletIcons((prev) => ({
                                      ...prev,
                                      [wallet.id]: true
                                    }))
                                  }
                                  className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] object-contain block pointer-events-none select-none"
                                />
                              ) : (
                                <FallbackIcon
                                  className="w-[calc(12*var(--u))] h-[calc(12*var(--u))] text-[#475569]"
                                  strokeWidth={2.2}
                                />
                              )}
                            </span>
                            <span className="text-[calc(11*var(--u))] font-medium text-[#64748B] truncate">
                              {wallet.name}
                            </span>
                          </div>

                          <span
                            className={`px-[calc(5.5*var(--u))] py-[calc(2*var(--u))] rounded-[calc(5*var(--u))] text-[calc(9*var(--u))] font-semibold leading-none shrink-0 ${statusBadge.className}`}
                          >
                            {statusBadge.label}
                          </span>
                        </div>

                        <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.02em] text-[#0F172A] mt-[calc(8*var(--u))] truncate tabular-nums">
                          <span className={amountMotionClass}>
                            {displayAmount(wallet.balance)}
                          </span>
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Indikator Titik Carousel */}
                <div className="flex items-center justify-center gap-[calc(5*var(--u))] mt-[calc(10*var(--u))]">
                  {(wallets.length > 0 ? wallets : [1, 2, 3]).map((item, idx) => (
                    <span
                      key={typeof item === 'number' ? item : item.id}
                      className={`h-[calc(4.5*var(--u))] rounded-full transition-[width,background-color] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        activeWalletDot === idx
                          ? 'w-[calc(14*var(--u))] bg-[#730217]'
                          : 'w-[calc(4.5*var(--u))] bg-[#CBD5E1]'
                      }`}
                    />
                  ))}
                </div>
              </>
            </SkeletonSection>
          </section>

          {/* 3. Aksi Cepat — Judul & 4 Ilustrasi Ikut Skeleton saat Loading/Refreshing Data */}
          <section>
            <div className="flex items-center justify-between mb-[calc(12*var(--u))]">
              {showSkeleton ? (
                <SkeletonTitle width="92px" size="sm" />
              ) : (
                <h2
                  onPointerDown={() => {
                    longPressTimerRef.current = window.setTimeout(() => {
                      openCustomizeSheet();
                    }, 550);
                  }}
                  onPointerUp={() => {
                    if (longPressTimerRef.current !== null) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onPointerLeave={() => {
                    if (longPressTimerRef.current !== null) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] select-none mykas-skeleton-reveal"
                >
                  {t.beranda.quickActions}
                </h2>
              )}
            </div>

            {showSkeleton ? (
              <div className="grid grid-cols-4 gap-[calc(4*var(--u))]">
                {[1, 2, 3, 4].map((slot) => (
                  <div
                    key={slot}
                    className="flex flex-col items-center justify-start px-[calc(2*var(--u))]"
                  >
                    <div className="w-[calc(62*var(--u))] h-[calc(62*var(--u))] flex items-center justify-center">
                      <div className="mykas-skeleton w-[calc(50*var(--u))] h-[calc(50*var(--u))] rounded-[calc(14*var(--u))]" />
                    </div>
                    <div className="mt-[calc(4*var(--u))] flex flex-col items-center gap-[calc(4*var(--u))] w-full">
                      <div className="mykas-skeleton h-[calc(9.5*var(--u))] w-[74%] rounded-[calc(4*var(--u))]" />
                      <div className="mykas-skeleton h-[calc(9.5*var(--u))] w-[52%] rounded-[calc(4*var(--u))]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-[calc(4*var(--u))] mykas-skeleton-reveal">
                {quickActionIds.map((actionId) => {
                  const meta = getQuickActionMeta(actionId);
                  const FallbackIcon = meta.FallbackIcon;
                  const imgFailed = Boolean(failedQuickActionImages[actionId]);
                  const imageSizeClass =
                    actionId === 'manage_categories'
                      ? 'w-[calc(66*var(--u))] h-[calc(66*var(--u))]'
                      : actionId === 'financial_report'
                        ? 'w-[calc(63*var(--u))] h-[calc(63*var(--u))]'
                        : 'w-full h-full';

                  return (
                    <button
                      key={actionId}
                      type="button"
                      onClick={() => handleQuickActionTap(actionId)}
                      className="group flex flex-col items-center justify-start text-center px-[calc(2*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94]"
                    >
                      <div className="w-[calc(62*var(--u))] h-[calc(62*var(--u))] p-0 flex items-center justify-center overflow-visible">
                        {!imgFailed ? (
                          <img
                            src={meta.imageSrc}
                            alt={meta.label[language]}
                            draggable={false}
                            decoding="sync"
                            onError={() =>
                              setFailedQuickActionImages((prev) => ({
                                ...prev,
                                [actionId]: true
                              }))
                            }
                            className={`${imageSizeClass} object-contain block scale-[1.08] pointer-events-none transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-active:scale-100`}
                          />
                        ) : (
                          <FallbackIcon
                            className="w-[calc(26*var(--u))] h-[calc(26*var(--u))] text-[#730217]"
                            strokeWidth={2}
                          />
                        )}
                      </div>
                      <span className="mt-[calc(2*var(--u))] text-[calc(10.5*var(--u))] font-medium text-[#0F172A] leading-[1.2] line-clamp-2">
                        {meta.label[language]}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 4. Kartu Anggaran Bulan Ini — Bold Solid Maroon, Radius 10px */}
          <SkeletonSection
            isLoading={showSkeleton}
            hasData={hasBudgetData}
            fallback={
              <SkeletonCard className="p-[calc(16*var(--u))] lg:p-5">
                <div className="space-y-[calc(12*var(--u))] lg:space-y-3">
                  <SkeletonTitle width="46%" size="sm" />
                  <div className="mykas-skeleton h-[calc(18*var(--u))] lg:h-[18px] w-full rounded-full" />
                  <div className="grid grid-cols-2 gap-[calc(12*var(--u))] lg:gap-4 pt-[calc(2*var(--u))]">
                    <div className="space-y-[calc(5*var(--u))]">
                      <SkeletonText width="64px" size="xs" />
                      <SkeletonText width="92px" size="sm" />
                    </div>
                    <div className="space-y-[calc(5*var(--u))]">
                      <SkeletonText width="72px" size="xs" />
                      <SkeletonText width="98px" size="sm" />
                    </div>
                  </div>
                </div>
              </SkeletonCard>
            }
          >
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
              className="bg-[#730217] text-white rounded-[calc(10*var(--u))] pt-[calc(14*var(--u))] pl-[calc(16*var(--u))] pr-[calc(94*var(--u))] pb-[calc(14*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] relative overflow-hidden cursor-pointer transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
            >
              <div className="relative z-10">
                <div className="flex items-center gap-[calc(6*var(--u))]">
                  <Target
                    className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] text-white shrink-0"
                    strokeWidth={2.2}
                  />
                  <h2 className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-white leading-none">
                    {language === 'id' ? 'Anggaran Bulan Ini' : 'Monthly Budget'}
                  </h2>
                </div>

                {/* Progress Bar GPU-Only (scaleX) */}
                <div className="relative h-[calc(18*var(--u))] rounded-full bg-white/20 overflow-hidden flex items-center mt-[calc(11*var(--u))]">
                  <div
                    style={{ transform: `scaleX(${budgetPercentage / 100})` }}
                    className="absolute inset-y-0 left-0 w-full rounded-full bg-[#F28C0F] origin-left transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                  />
                  <span className="relative z-10 ml-auto h-full px-[calc(8*var(--u))] rounded-full bg-white text-[#0F172A] text-[calc(10*var(--u))] font-semibold tabular-nums flex items-center justify-center shrink-0">
                    {budgetPercentage}%
                  </span>
                </div>

                {/* Total Anggaran digeser sedikit ke kiri */}
                <div className="flex items-center gap-[calc(4*var(--u))] mt-[calc(11*var(--u))]">
                  <div className="flex items-center gap-[calc(5*var(--u))] min-w-0 flex-1">
                    <span className="w-[calc(7.5*var(--u))] h-[calc(7.5*var(--u))] rounded-full bg-[#F28C0F] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[calc(8.5*var(--u))] font-normal text-white/80 leading-none whitespace-nowrap">
                        {language === 'id' ? 'Sisa Anggaran' : 'Remaining'}
                      </p>
                      <p className="text-[calc(11*var(--u))] font-semibold text-white leading-tight tracking-[-0.015em] whitespace-nowrap mt-[calc(3*var(--u))] tabular-nums">
                        <span className={amountMotionClass}>
                          {displayAmount(remainingBudget)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-[calc(5*var(--u))] pl-[calc(2*var(--u))] min-w-0 flex-1">
                    <span className="w-[calc(7.5*var(--u))] h-[calc(7.5*var(--u))] rounded-full bg-white shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[calc(8.5*var(--u))] font-normal text-white/80 leading-none whitespace-nowrap">
                        {language === 'id' ? 'Total Anggaran' : 'Total Budget'}
                      </p>
                      <p className="text-[calc(11*var(--u))] font-semibold text-white leading-tight tracking-[-0.015em] whitespace-nowrap mt-[calc(3*var(--u))] tabular-nums">
                        <span className={amountMotionClass}>
                          {displayAmount(totalBudget)}
                        </span>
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
                  draggable={false}
                  decoding="sync"
                  onError={() => setBudgetIllustrationError(true)}
                  className="h-[calc(114*var(--u))] w-auto max-w-none absolute -right-[calc(32*var(--u))] top-[calc(50%+3px)] -translate-y-[42%] object-contain block pointer-events-none select-none z-0"
                />
              )}
            </section>
          </SkeletonSection>

          {/* 5. Transaksi Terbaru — Judul & Konten Ikut Skeleton saat Loading/Refreshing Data */}
          <section>
            <div className="flex items-center justify-between mb-[calc(12*var(--u))]">
              {showSkeleton ? (
                <>
                  <SkeletonTitle width="128px" size="sm" />
                  <SkeletonText width="64px" size="xs" />
                </>
              ) : (
                <>
                  <h2 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] mykas-skeleton-reveal">
                    {t.beranda.recentTransactions}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      onNavigateTab?.('riwayat');
                    }}
                    className="text-[calc(11.5*var(--u))] font-medium text-[#730217] transition-opacity duration-[240ms] active:opacity-65 mykas-skeleton-reveal"
                  >
                    {t.beranda.seeAll}
                  </button>
                </>
              )}
            </div>

            <SkeletonSection
              isLoading={showSkeleton}
              hasData={hasTransactionData}
              fallback={<SkeletonList count={3} variant="transaction" />}
            >
              {recentTransactions.length === 0 ? (
                <div className="pt-[calc(6*var(--u))] pb-[calc(12*var(--u))] px-[calc(16*var(--u))] flex flex-col items-center justify-center text-center select-none opacity-80">
                  {!emptyTxIllustrationError && (
                    <img
                      src="/images/mykas/beranda/transaksi-terbaru.png"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      decoding="sync"
                      onError={() => setEmptyTxIllustrationError(true)}
                      className="w-[calc(168*var(--u))] h-[calc(132*var(--u))] p-0 -mb-[calc(14*var(--u))] object-contain block pointer-events-none"
                    />
                  )}
                  <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#64748B]">
                    {language === 'id'
                      ? 'Belum Ada Transaksi'
                      : 'No Transactions Yet'}
                  </p>
                  <p className="mt-[calc(3*var(--u))] text-[calc(11*var(--u))] font-normal text-[#94A3B8] max-w-[calc(230*var(--u))] leading-snug">
                    {language === 'id'
                      ? 'Mulai catat transaksi pertamamu di MyKas.'
                      : 'Start recording your first transaction in MyKas.'}
                  </p>
                </div>
              ) : (
                <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] px-[calc(14*var(--u))] py-[calc(6*var(--u))] space-y-[calc(4*var(--u))]">
                  {recentTransactions.map((tx) => {
                    const {
                      imageSrc,
                      iconBg,
                      iconText,
                      Icon: IconComp
                    } = getCategoryVisual(tx.categoryKey, tx.type);
                    const isIncome = tx.type === 'income';
                    const isTransfer = tx.type === 'transfer';
                    const showCatImage = Boolean(
                      imageSrc &&
                        !failedTxCategoryImages[imageSrc] &&
                        isImagePredecoded(imageSrc)
                    );

                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          onSelectTransaction?.(tx.id);
                        }}
                        className="w-full py-[calc(9*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
                      >
                        <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
                          {showCatImage && imageSrc ? (
                            <span className="w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] p-[calc(4*var(--u))] flex items-center justify-center shrink-0 overflow-hidden">
                              <img
                                src={imageSrc}
                                alt={tx.categoryLabel[language]}
                                draggable={false}
                                decoding="sync"
                                onError={() =>
                                  setFailedTxCategoryImages((prev) => ({
                                    ...prev,
                                    [imageSrc]: true
                                  }))
                                }
                                className="w-full h-full object-contain pointer-events-none select-none"
                              />
                            </span>
                          ) : (
                            <span
                              className={`w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
                            >
                              <IconComp
                                className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                                strokeWidth={2.1}
                              />
                            </span>
                          )}

                          <div className="min-w-0">
                            <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate">
                              {tx.categoryLabel[language]}
                            </p>
                            <p className="text-[calc(10.5*var(--u))] font-normal text-[#64748B] truncate mt-[calc(2*var(--u))]">
                              {formatTxTimeLabel(tx, language)}
                              {tx.note ? ` • ${tx.note}` : ''}
                            </p>
                          </div>
                        </div>

                        <p
                          className={`text-[calc(13.5*var(--u))] font-semibold tracking-[-0.02em] tabular-nums shrink-0 ${
                            isIncome
                              ? 'text-[#059669]'
                              : isTransfer
                                ? 'text-[#730217]'
                                : 'text-[#BF0B2C]'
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
            </SkeletonSection>
          </section>
        </div>
      </div>

      {/* Indikator Floating Pull-to-Refresh Maskot MyKas (Hanya Ikon yang Turun, Tanpa Teks) */}
      <div
        aria-hidden={!isIndicatorVisible}
        style={{
          top: 'calc(52 * var(--u) + var(--sat))',
          opacity: isRefreshing
            ? 1
            : isIndicatorVisible
              ? Math.min(1, pullProgress * 1.2)
              : 0,
          transform: `translate3d(0, ${indicatorOffsetY}px, 0) scale(${
            isRefreshing ? 1 : 0.72 + pullProgress * 0.28
          })`,
          transition: isPulling
            ? 'none'
            : 'opacity 280ms cubic-bezier(0.22, 1, 0.36, 1), transform 400ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="absolute inset-x-0 z-30 flex items-center justify-center pointer-events-none will-change-transform"
      >
        <div className="relative w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-full bg-white shadow-[0_4px_14px_rgba(0,0,0,0.20)] flex items-center justify-center">
          <svg
            viewBox="0 0 36 36"
            className={`absolute inset-0 w-full h-full -rotate-90 ${
              isRefreshing ? 'animate-spin' : ''
            }`}
            aria-hidden="true"
          >
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke="rgba(115,2,23,0.14)"
              strokeWidth="2.2"
            />
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke={isRefreshing ? '#F28C0F' : '#730217'}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={
                isRefreshing ? ringCircumference * 0.32 : ringDashOffset
              }
            />
          </svg>
          <img
            src="/images/mykas/mascot/mascot-head.png"
            alt=""
            draggable={false}
            decoding="sync"
            className={`w-[calc(25*var(--u))] h-[calc(25*var(--u))] object-contain pointer-events-none ${
              isRefreshing ? 'animate-mk-breathe' : ''
            }`}
          />
        </div>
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
