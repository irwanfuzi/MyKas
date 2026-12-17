import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Briefcase,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  Coffee,
  CreditCard,
  Dumbbell,
  FileText,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Landmark,
  MoreHorizontal,
  Music,
  PawPrint,
  Plane,
  Receipt,
  ScanLine,
  Search,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wrench,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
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
import { ScannedReceiptResult } from '../../lib/receiptScanner';
import {
  CustomCategoryColorKey,
  CustomCategoryIconKey,
  CustomCategoryItem
} from '../kategori/KelolaKategoriPage';
import {
  MyKasWallet,
  NewTransactionInput,
  TransactionKind
} from '../../types/finance';

export type TransactionTypeKey = TransactionKind;

export interface CategoryOption {
  key: string;
  type: 'expense' | 'income';
  label: Record<AppLanguage, string>;
  imageSrc: string;
  iconBg: string;
  iconText: string;
  isCustom?: boolean;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export interface CatatPageProps {
  initialType?: TransactionTypeKey;
  wallets: MyKasWallet[];
  customCategories?: CustomCategoryItem[];
  hiddenCategoryKeys?: string[];
  prefillReceipt?: ScannedReceiptResult | null;
  onClearPrefillReceipt?: () => void;
  onOpenScanReceipt?: () => void;
  onSubmitTransaction: (input: NewTransactionInput) => Promise<void>;
  onDoneNavigate?: () => void;
  /** @deprecated Ditangani otomatis oleh Global Back Handler (src/lib/back.ts) */
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const CASH_WALLET_LOGO_SRC = '/images/mykas/wallets/wallet-tunai.png';
const CANCEL_CONFIRM_ILLUSTRATION_SRC =
  '/images/mykas/transaksi/konfirmasi-batal-transaksi.png';

const CUSTOM_ICON_MAP: Record<
  CustomCategoryIconKey,
  React.ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  tag: Tag,
  coffee: Coffee,
  car: Car,
  dumbbell: Dumbbell,
  gamepad: Gamepad2,
  music: Music,
  paw: PawPrint,
  wrench: Wrench,
  shield: Shield,
  wallet: Wallet,
  briefcase: Briefcase,
  gift: Gift,
  heart: Heart,
  home: Home,
  sparkles: Sparkles,
  shopping_bag: ShoppingBag
};

const CUSTOM_COLOR_MAP: Record<
  CustomCategoryColorKey,
  { iconBg: string; iconText: string }
> = {
  maroon: { iconBg: 'bg-[#730217]/[0.10]', iconText: 'text-[#730217]' },
  crimson: { iconBg: 'bg-[#BF0B2C]/[0.10]', iconText: 'text-[#BF0B2C]' },
  amber: { iconBg: 'bg-[#F28C0F]/[0.15]', iconText: 'text-[#B45309]' },
  emerald: { iconBg: 'bg-[#059669]/[0.11]', iconText: 'text-[#059669]' },
  sky: { iconBg: 'bg-[#0284C7]/[0.11]', iconText: 'text-[#0284C7]' },
  violet: { iconBg: 'bg-[#7C3AED]/[0.11]', iconText: 'text-[#7C3AED]' },
  slate: { iconBg: 'bg-[#64748B]/[0.12]', iconText: 'text-[#475569]' }
};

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

export const SYSTEM_CATEGORIES: ReadonlyArray<CategoryOption> = [
  // Pengeluaran (12 Kategori)
  {
    key: 'food_drink',
    type: 'expense',
    label: { id: 'Konsumsi', en: 'Food' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/konsumsi.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: Utensils
  },
  {
    key: 'household',
    type: 'expense',
    label: { id: 'Rumah Tangga', en: 'Household' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/rumah-tangga.png',
    iconBg: 'bg-[#0284C7]/10',
    iconText: 'text-[#0284C7]',
    Icon: ShoppingCart
  },
  {
    key: 'shopping',
    type: 'expense',
    label: { id: 'Belanja', en: 'Shopping' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/belanja.png',
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: ShoppingBag
  },
  {
    key: 'transport',
    type: 'expense',
    label: { id: 'Transportasi', en: 'Transport' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/transportasi.png',
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Fuel
  },
  {
    key: 'bills',
    type: 'expense',
    label: { id: 'Tagihan', en: 'Bills' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/tagihan.png',
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: Receipt
  },
  {
    key: 'housing',
    type: 'expense',
    label: { id: 'Hunian', en: 'Housing' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/hunian.png',
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Home
  },
  {
    key: 'health',
    type: 'expense',
    label: { id: 'Kesehatan', en: 'Healthcare' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/kesehatan.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: HeartPulse
  },
  {
    key: 'entertainment',
    type: 'expense',
    label: { id: 'Hiburan', en: 'Entertainment' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/hiburan.png',
    iconBg: 'bg-[#9333EA]/10',
    iconText: 'text-[#9333EA]',
    Icon: Film
  },
  {
    key: 'travel',
    type: 'expense',
    label: { id: 'Travel', en: 'Travel' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/travel.png',
    iconBg: 'bg-[#0284C7]/10',
    iconText: 'text-[#0284C7]',
    Icon: Plane
  },
  {
    key: 'education',
    type: 'expense',
    label: { id: 'Pendidikan', en: 'Education' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/pendidikan.png',
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: GraduationCap
  },
  {
    key: 'social',
    type: 'expense',
    label: { id: 'Sosial', en: 'Social' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/sosial.png',
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: Heart
  },
  {
    key: 'other_expense',
    type: 'expense',
    label: { id: 'Lainnya', en: 'Others' },
    imageSrc: '/images/mykas/transaksi/pengeluaran/lainnya.png',
    iconBg: 'bg-[#64748B]/10',
    iconText: 'text-[#64748B]',
    Icon: MoreHorizontal
  },

  // Pemasukan (6 Kategori)
  {
    key: 'salary',
    type: 'income',
    label: { id: 'Gaji', en: 'Salary' },
    imageSrc: '/images/mykas/transaksi/pemasukan/gaji.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: CreditCard
  },
  {
    key: 'bonus',
    type: 'income',
    label: { id: 'Bonus', en: 'Bonus' },
    imageSrc: '/images/mykas/transaksi/pemasukan/bonus.png',
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: Sparkles
  },
  {
    key: 'business',
    type: 'income',
    label: { id: 'Usaha', en: 'Business' },
    imageSrc: '/images/mykas/transaksi/pemasukan/usaha.png',
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Briefcase
  },
  {
    key: 'investment_return',
    type: 'income',
    label: { id: 'Investasi', en: 'Investment' },
    imageSrc: '/images/mykas/transaksi/pemasukan/investasi.png',
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: TrendingUp
  },
  {
    key: 'gift',
    type: 'income',
    label: { id: 'Hadiah', en: 'Gift' },
    imageSrc: '/images/mykas/transaksi/pemasukan/hadiah.png',
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: Gift
  },
  {
    key: 'other_income',
    type: 'income',
    label: { id: 'Lainnya', en: 'Others' },
    imageSrc: '/images/mykas/transaksi/pemasukan/lainnya.png',
    iconBg: 'bg-[#64748B]/10',
    iconText: 'text-[#64748B]',
    Icon: MoreHorizontal
  }
] as const;

function resolveWalletLogoSrc(
  walletName: string,
  kind?: MyKasWallet['kind']
): string | null {
  const normalized = walletName
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    kind === 'cash' ||
    normalized.includes('tunai') ||
    normalized.includes('cash')
  ) {
    return CASH_WALLET_LOGO_SRC;
  }

  if (!normalized) return null;

  for (const matcher of WALLET_LOGO_MATCHERS) {
    if (matcher.keywords.some((kw) => normalized.includes(kw))) {
      return `/images/mykas/wallets/${matcher.file}`;
    }
  }

  return null;
}

function formatNumberID(num: number): string {
  if (!num) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
}

function formatIDR(num: number): string {
  return (
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num)
  );
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getRelativeDateISO(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadableDate(iso: string, lang: AppLanguage): string {
  if (iso === getTodayISO()) {
    return lang === 'id' ? 'Hari Ini' : 'Today';
  }
  if (iso === getRelativeDateISO(-1)) {
    return lang === 'id' ? 'Kemarin' : 'Yesterday';
  }
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === trimmed.toLowerCase() ? (
      <mark
        key={idx}
        className="bg-[#F28C0F]/25 text-[#0F172A] rounded-[calc(4*var(--u))] px-[calc(2*var(--u))] font-semibold"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function getWalletVisual(kind: MyKasWallet['kind']) {
  switch (kind) {
    case 'bank':
      return {
        bg: 'bg-[#FEF3E2]',
        text: 'text-[#C26A0A]',
        Icon: Landmark
      };
    case 'ewallet':
      return {
        bg: 'bg-[#E6F4FE]',
        text: 'text-[#0284C7]',
        Icon: Smartphone
      };
    case 'investment':
      return {
        bg: 'bg-[#E8F8F0]',
        text: 'text-[#059669]',
        Icon: TrendingUp
      };
    case 'cash':
    default:
      return {
        bg: 'bg-[#FCECEF]',
        text: 'text-[#730217]',
        Icon: Wallet
      };
  }
}

export const CatatPage: React.FC<CatatPageProps> = ({
  initialType = 'expense',
  wallets,
  customCategories: controlledCustomCategories,
  hiddenCategoryKeys: controlledHiddenKeys,
  prefillReceipt = null,
  onClearPrefillReceipt,
  onOpenScanReceipt,
  onSubmitTransaction,
  onDoneNavigate
}) => {
  const { language, t } = useAppLanguage();

  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [wallets]
  );

  const primaryWalletId = sortedWallets[0]?.id ?? null;

  const customCategories = useMemo(
    () =>
      controlledCustomCategories ??
      readContextPreference<CustomCategoryItem[]>(
        'mykas_custom_categories_v1',
        []
      ),
    [controlledCustomCategories]
  );

  const hiddenKeySet = useMemo(
    () =>
      new Set(
        controlledHiddenKeys ??
          readContextPreference<string[]>('mykas_hidden_category_keys_v1', [])
      ),
    [controlledHiddenKeys]
  );

  const [txType, setTxType] = useState<TransactionTypeKey>(() =>
    prefillReceipt ? 'expense' : initialType
  );
  const [amountValue, setAmountValue] = useState<number>(() =>
    prefillReceipt ? prefillReceipt.amount : 0
  );
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<string>(() =>
    prefillReceipt
      ? prefillReceipt.categoryKey
      : readContextPreference<string>('catat_last_category', 'food_drink')
  );
  const [selectedWalletId, setSelectedWalletId] = useState<string>(() =>
    readContextPreference<string>('catat_last_wallet', 'wallet-bca')
  );
  const [toWalletId, setToWalletId] = useState<string>('wallet-gopay');
  const [dateISO, setDateISO] = useState<string>(() =>
    prefillReceipt ? prefillReceipt.dateISO : getTodayISO()
  );
  const [note, setNote] = useState<string>(() =>
    prefillReceipt
      ? (prefillReceipt.merchantName || prefillReceipt.note || '').trim()
      : ''
  );

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [isFieldFocused, setIsFieldFocused] = useState(false);

  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});
  const [brokenCategoryIcons, setBrokenCategoryIcons] = useState<
    Record<string, boolean>
  >({});
  const [cancelIllustrationBroken, setCancelIllustrationBroken] =
    useState(false);
  const [, setAssetDecodeTick] = useState(0);

  // Bottom Sheets state (back handling otomatis via BottomSheet -> useBackAction)
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [categoryQuery, setCategoryQuery] = useState('');
  const [walletSheetMode, setWalletSheetMode] = useState<
    'source' | 'target' | null
  >(null);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [cancelConfirmSheetOpen, setCancelConfirmSheetOpen] = useState(false);

  // State transisi sukses
  const [savedRecord, setSavedRecord] = useState<NewTransactionInput | null>(
    null
  );

  const formRef = useRef<HTMLFormElement | null>(null);
  const categorySearchInputRef = useRef<HTMLInputElement | null>(null);

  // Gabungkan kategori kustom + kategori bawaan sesuai jenis transaksi & filter yang disembunyikan
  const allCategoriesForType = useMemo<CategoryOption[]>(() => {
    const targetType = txType === 'income' ? 'income' : 'expense';
    const mappedCustom: CategoryOption[] = customCategories
      .filter((c) => c.type === targetType)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((c) => {
        const colorStyle =
          CUSTOM_COLOR_MAP[c.colorKey] || CUSTOM_COLOR_MAP.maroon;
        const IconComp = CUSTOM_ICON_MAP[c.iconKey] || Tag;
        return {
          key: c.key,
          type: c.type,
          label: { id: c.name, en: c.name },
          imageSrc: '',
          iconBg: colorStyle.iconBg,
          iconText: colorStyle.iconText,
          isCustom: true,
          Icon: IconComp
        };
      });

    const systemList = SYSTEM_CATEGORIES.filter((c) => c.type === targetType);
    return [...mappedCustom, ...systemList];
  }, [customCategories, txType]);

  const availableCategories = useMemo<CategoryOption[]>(() => {
    const visible = allCategoriesForType.filter(
      (c) => !hiddenKeySet.has(c.key)
    );
    return visible.length > 0 ? visible : allCategoriesForType;
  }, [allCategoriesForType, hiddenKeySet]);

  // Pastikan kategori terpilih selalu valid (tidak tersembunyi / terhapus)
  useEffect(() => {
    if (txType === 'transfer' || availableCategories.length === 0) return;
    if (!availableCategories.some((c) => c.key === selectedCategoryKey)) {
      setSelectedCategoryKey(availableCategories[0].key);
    }
  }, [availableCategories, selectedCategoryKey, txType]);

  // Pre-decode logo wallet (termasuk ikon dompet tunai) & seluruh ikon kategori/ilustrasi transaksi
  useEffect(() => {
    let active = true;
    const walletAssets = new Set<string>([CASH_WALLET_LOGO_SRC]);
    sortedWallets.forEach((w) => {
      const src = resolveWalletLogoSrc(w.name, w.kind);
      if (src) walletAssets.add(src);
    });

    walletAssets.forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src).then(() => {
          if (active) setAssetDecodeTick((n) => n + 1);
        });
      }
    });

    MYKAS_TRANSACTION_CATEGORY_ASSETS.forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src).then(() => {
          if (active) setAssetDecodeTick((n) => n + 1);
        });
      }
    });
    return () => {
      active = false;
    };
  }, [sortedWallets]);

  // Terapkan hasil Scan Struk otomatis (catatan memprioritaskan nama merchant/tempat transaksi)
  useEffect(() => {
    if (!prefillReceipt) return;
    setSavedRecord(null);
    setSubmitError('');
    setTxType('expense');
    setAmountValue(Math.max(0, Math.round(prefillReceipt.amount)));
    setSelectedCategoryKey(prefillReceipt.categoryKey || 'shopping');
    setDateISO(prefillReceipt.dateISO || getTodayISO());
    setNote((prefillReceipt.merchantName || prefillReceipt.note || '').trim());
  }, [prefillReceipt]);

  const blurActiveField = useCallback(() => {
    triggerHaptic(8);
    categorySearchInputRef.current?.blur();
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
    setIsFieldFocused(false);
  }, []);

  const resetForNextEntry = useCallback(() => {
    triggerHaptic(10);
    setSavedRecord(null);
    setAmountValue(0);
    setNote('');
    setSubmitError('');
    onClearPrefillReceipt?.();
  }, [onClearPrefillReceipt]);

  const handleConfirmDiscard = useCallback(() => {
    triggerHaptic(12);
    setCancelConfirmSheetOpen(false);
    setAmountValue(0);
    setNote('');
    setDateISO(getTodayISO());
    setSubmitError('');
    onClearPrefillReceipt?.();
    onDoneNavigate?.();
  }, [onClearPrefillReceipt, onDoneNavigate]);

  const clearCategorySearch = useCallback(() => {
    triggerHaptic(8);
    setCategoryQuery('');
  }, []);

  const hasUnsavedChanges =
    amountValue > 0 || note.trim().length > 0 || Boolean(prefillReceipt);

  const isAnySheetOpen =
    categorySheetOpen ||
    walletSheetMode !== null ||
    dateSheetOpen ||
    cancelConfirmSheetOpen;

  // Prioritas 1 Back Handler (LIFO bertahap)
  useBackAction(
    isFieldFocused && !isAnySheetOpen && savedRecord === null,
    blurActiveField
  );

  useBackAction(
    categorySheetOpen && categoryQuery.trim().length > 0,
    clearCategorySearch
  );

  useBackAction(savedRecord !== null && !isAnySheetOpen, resetForNextEntry);

  useBackAction(
    hasUnsavedChanges &&
      !isAnySheetOpen &&
      savedRecord === null &&
      !isFieldFocused,
    () => {
      triggerHaptic(10);
      setCancelConfirmSheetOpen(true);
    }
  );

  useEffect(() => {
    if (prefillReceipt) return;
    setTxType(initialType);
    if (initialType === 'income') {
      setSelectedCategoryKey('salary');
    } else if (initialType === 'expense') {
      setSelectedCategoryKey('food_drink');
    }
  }, [initialType, prefillReceipt]);

  const handleSelectType = (nextType: TransactionTypeKey) => {
    if (nextType === txType) return;
    triggerHaptic(10);
    setSubmitError('');
    setTxType(nextType);
    if (nextType !== 'expense' && prefillReceipt) {
      onClearPrefillReceipt?.();
    }
    if (nextType === 'income') {
      setSelectedCategoryKey('salary');
    } else if (nextType === 'expense') {
      setSelectedCategoryKey('food_drink');
    }
  };

  const handleAmountChange = (raw: string) => {
    setSubmitError('');
    const digitsOnly = raw.replace(/\D/g, '');
    const numeric = digitsOnly ? Number(digitsOnly) : 0;
    if (numeric <= 999_999_999_999) {
      setAmountValue(numeric);
    }
  };

  const addQuickNominal = (delta: number) => {
    triggerHaptic(8);
    setSubmitError('');
    setAmountValue((prev) => Math.min(999_999_999_999, prev + delta));
  };

  const filteredCategories = useMemo(() => {
    const q = categoryQuery.trim().toLowerCase();
    if (!q) return availableCategories;
    return availableCategories.filter((c) =>
      c.label[language].toLowerCase().includes(q)
    );
  }, [availableCategories, categoryQuery, language]);

  const activeCategory = useMemo(() => {
    return (
      availableCategories.find((c) => c.key === selectedCategoryKey) ||
      availableCategories[0]
    );
  }, [availableCategories, selectedCategoryKey]);

  const sourceWallet = useMemo(() => {
    return (
      sortedWallets.find((w) => w.id === selectedWalletId) || sortedWallets[0]
    );
  }, [sortedWallets, selectedWalletId]);

  const targetWallet = useMemo(() => {
    return (
      sortedWallets.find(
        (w) => w.id === toWalletId && w.id !== sourceWallet?.id
      ) ||
      sortedWallets.find((w) => w.id !== sourceWallet?.id) ||
      sortedWallets[0]
    );
  }, [sortedWallets, toWalletId, sourceWallet?.id]);

  // Validasi real-time
  const isAmountValid = amountValue > 0;
  const isInsufficientBalance =
    Boolean(sourceWallet) &&
    (txType === 'expense' || txType === 'transfer') &&
    amountValue > sourceWallet.balance;
  const canSubmit =
    Boolean(sourceWallet) &&
    isAmountValid &&
    !isInsufficientBalance &&
    !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !sourceWallet) {
      triggerHaptic([25, 35, 25]);
      return;
    }

    if (isFieldFocused) blurActiveField();
    triggerHaptic(12);
    setSubmitting(true);
    setSubmitError('');

    const payload: NewTransactionInput = {
      type: txType,
      amount: amountValue,
      categoryKey: txType === 'transfer' ? 'transfer' : activeCategory.key,
      categoryLabel:
        txType === 'transfer'
          ? { id: 'Transfer Antar Wallet', en: 'Wallet Transfer' }
          : activeCategory.label,
      walletId: sourceWallet.id,
      walletName: sourceWallet.name,
      toWalletId: txType === 'transfer' ? targetWallet?.id : undefined,
      toWalletName: txType === 'transfer' ? targetWallet?.name : undefined,
      dateISO,
      note: note.trim()
    };

    try {
      await onSubmitTransaction(payload);
      triggerHaptic([12, 30, 16]);
      writeContextPreference('catat_last_category', activeCategory.key);
      writeContextPreference('catat_last_wallet', sourceWallet.id);
      onClearPrefillReceipt?.();
      setSavedRecord(payload);
    } catch (err: unknown) {
      triggerHaptic([30, 40, 30]);
      const eObj = err as { message?: string };
      setSubmitError(
        eObj?.message ||
          (language === 'id'
            ? 'Gagal menyimpan transaksi. Periksa koneksi Anda.'
            : 'Failed to save transaction. Check your connection.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderCategoryIcon = (
    cat: CategoryOption,
    sizeClass: string = 'w-[calc(44*var(--u))] h-[calc(44*var(--u))]',
    bgClass: string = 'bg-[#FAFAFA]'
  ) => {
    const showImage =
      Boolean(cat.imageSrc) &&
      !brokenCategoryIcons[cat.key] &&
      isImagePredecoded(cat.imageSrc);
    const IconComp = cat.Icon;

    if (showImage) {
      return (
        <span
          className={`${sizeClass} rounded-[calc(8*var(--u))] ${bgClass} p-0 flex items-center justify-center shrink-0 overflow-hidden`}
        >
          <img
            src={cat.imageSrc}
            alt={cat.label[language]}
            draggable={false}
            decoding="sync"
            onError={() =>
              setBrokenCategoryIcons((prev) => ({
                ...prev,
                [cat.key]: true
              }))
            }
            className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
          />
        </span>
      );
    }

    return (
      <span
        className={`${sizeClass} rounded-[calc(8*var(--u))] ${cat.iconBg} ${cat.iconText} flex items-center justify-center shrink-0`}
      >
        <IconComp className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]" />
      </span>
    );
  };

  const renderWalletIcon = (
    wallet: MyKasWallet,
    logoBgClass: string = 'bg-[#FAFAFA]'
  ) => {
    const logoSrc = resolveWalletLogoSrc(wallet.name, wallet.kind);
    const showLogo = Boolean(
      logoSrc && !brokenLogos[wallet.id] && isImagePredecoded(logoSrc)
    );
    const { bg, text, Icon: IconComp } = getWalletVisual(wallet.kind);

    if (showLogo && logoSrc) {
      return (
        <span
          className={`w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] ${logoBgClass} p-[calc(4*var(--u))] flex items-center justify-center shrink-0 overflow-hidden`}
        >
          <img
            src={logoSrc}
            alt={wallet.name}
            draggable={false}
            decoding="sync"
            onError={() =>
              setBrokenLogos((prev) => ({
                ...prev,
                [wallet.id]: true
              }))
            }
            className="w-full h-full object-contain pointer-events-none select-none"
          />
        </span>
      );
    }

    return (
      <span
        className={`w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] ${bg} ${text} flex items-center justify-center shrink-0`}
      >
        <IconComp
          className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
          strokeWidth={2}
        />
      </span>
    );
  };

  if (savedRecord) {
    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="animate-mk-enter py-[calc(12*var(--u))] select-none"
      >
        <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(22*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-center space-y-[calc(16*var(--u))]">
          <div className="w-[calc(60*var(--u))] h-[calc(60*var(--u))] rounded-full bg-[#059669]/12 text-[#059669] flex items-center justify-center mx-auto">
            <CheckCircle2
              className="w-[calc(32*var(--u))] h-[calc(32*var(--u))]"
              strokeWidth={2.2}
            />
          </div>

          <div>
            <h2 className="text-[calc(18*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
              {t.catat.savedSuccess}
            </h2>
            <p className="text-[calc(25*var(--u))] font-bold text-[#730217] tracking-[-0.025em] mt-[calc(6*var(--u))] tabular-nums">
              {formatIDR(savedRecord.amount)}
            </p>
          </div>

          <div className="rounded-[calc(8*var(--u))] bg-[#FAFAFA] p-[calc(13*var(--u))] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))] text-left">
            <div className="flex justify-between gap-[calc(12*var(--u))]">
              <span className="text-[#64748B]">{t.catat.category}</span>
              <span className="font-semibold text-[#0F172A]">
                {savedRecord.categoryLabel[language]}
              </span>
            </div>
            <div className="flex justify-between gap-[calc(12*var(--u))]">
              <span className="text-[#64748B]">{t.catat.wallet}</span>
              <span className="font-semibold text-[#0F172A]">
                {savedRecord.type === 'transfer'
                  ? `${savedRecord.walletName} → ${savedRecord.toWalletName}`
                  : savedRecord.walletName}
              </span>
            </div>
            <div className="flex justify-between gap-[calc(12*var(--u))]">
              <span className="text-[#64748B]">{t.catat.date}</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {formatReadableDate(savedRecord.dateISO, language)}
              </span>
            </div>
            {savedRecord.note && (
              <div className="flex justify-between gap-[calc(12*var(--u))]">
                <span className="text-[#64748B]">{t.catat.note}</span>
                <span className="font-semibold text-[#0F172A] truncate max-w-[60%]">
                  {savedRecord.note}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-[calc(8*var(--u))] pt-[calc(4*var(--u))]">
            <button
              type="button"
              onClick={resetForNextEntry}
              className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
            >
              {language === 'id' ? 'Catat Transaksi Lagi' : 'Record Another'}
            </button>
            {onDoneNavigate && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onClearPrefillReceipt?.();
                  onDoneNavigate();
                }}
                className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
              >
                {language === 'id' ? 'Kembali ke Beranda' : 'Back to Home'}
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  const datePresets = [
    { iso: getTodayISO(), label: language === 'id' ? 'Hari Ini' : 'Today' },
    {
      iso: getRelativeDateISO(-1),
      label: language === 'id' ? 'Kemarin' : 'Yesterday'
    },
    {
      iso: getRelativeDateISO(-2),
      label: language === 'id' ? '2 Hari Lalu' : '2 Days Ago'
    },
    {
      iso: getRelativeDateISO(-3),
      label: language === 'id' ? '3 Hari Lalu' : '3 Days Ago'
    },
    {
      iso: getRelativeDateISO(-7),
      label: language === 'id' ? '1 Minggu Lalu' : '1 Week Ago'
    }
  ];

  const showCancelIllustration =
    !cancelIllustrationBroken &&
    isImagePredecoded(CANCEL_CONFIRM_ILLUSTRATION_SRC);

  return (
    <form
      ref={formRef}
      onFocusCapture={() => setIsFieldFocused(true)}
      onBlurCapture={(e) => {
        const nextTarget = e.relatedTarget as Node | null;
        if (!nextTarget || !formRef.current?.contains(nextTarget)) {
          setIsFieldFocused(false);
        }
      }}
      onSubmit={handleSubmit}
      onContextMenu={(e) => e.preventDefault()}
      className="space-y-[calc(14*var(--u))] select-none"
    >
      {/* Kartu Lampiran Hasil Scan Struk */}
      {prefillReceipt && (
        <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(12*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center justify-between gap-[calc(10*var(--u))]">
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0 flex-1">
            <img
              src={prefillReceipt.previewDataUrl}
              alt={prefillReceipt.merchantName || 'Struk'}
              draggable={false}
              decoding="sync"
              className="w-[calc(40*var(--u))] h-[calc(48*var(--u))] rounded-[calc(6*var(--u))] object-cover bg-[#FAFAFA] shrink-0 pointer-events-none select-none"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] truncate">
                {prefillReceipt.merchantName ||
                  (language === 'id' ? 'Struk Belanja' : 'Shopping Receipt')}
              </p>
              <p className="text-[calc(11*var(--u))] text-[#64748B] truncate mt-[calc(2*var(--u))]">
                {language === 'id'
                  ? 'Periksa sebelum disimpan'
                  : 'Review before saving'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
            {onOpenScanReceipt && (
              <button
                type="button"
                onClick={() => {
                  if (isFieldFocused) blurActiveField();
                  triggerHaptic(10);
                  onOpenScanReceipt();
                }}
                className="px-[calc(8.5*var(--u))] h-[calc(30*var(--u))] rounded-[calc(6*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(11*var(--u))] font-semibold transition-transform duration-[240ms] active:scale-95"
              >
                {language === 'id' ? 'Ulang' : 'Rescan'}
              </button>
            )}
            {onClearPrefillReceipt && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onClearPrefillReceipt();
                }}
                aria-label={
                  language === 'id'
                    ? 'Hapus lampiran struk'
                    : 'Remove receipt attachment'
                }
                className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(6*var(--u))] bg-[#FAFAFA] active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center transition-transform duration-[240ms] active:scale-90"
              >
                <X
                  className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]"
                  strokeWidth={2.4}
                />
              </button>
            )}
          </div>
        </section>
      )}

      {/* 1. Segmented Control Jenis Transaksi */}
      <div className="bg-white p-[calc(4*var(--u))] rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] grid grid-cols-3 gap-[calc(4*var(--u))]">
        {(
          [
            {
              key: 'expense',
              label: t.common.expense,
              activeBg: 'bg-[#BF0B2C] text-white',
              Icon: ArrowUpRight
            },
            {
              key: 'income',
              label: t.common.income,
              activeBg: 'bg-[#059669] text-white',
              Icon: ArrowDownLeft
            },
            {
              key: 'transfer',
              label: t.common.transfer,
              activeBg: 'bg-[#730217] text-white',
              Icon: ArrowLeftRight
            }
          ] as const
        ).map(({ key, label, activeBg, Icon }) => {
          const active = txType === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleSelectType(key)}
              className={`h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-center gap-[calc(5*var(--u))] text-[calc(12*var(--u))] font-semibold transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
                active ? activeBg : 'text-[#64748B] hover:bg-[#FAFAFA]'
              }`}
            >
              <Icon className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* 2. Kartu Input Nominal Utama */}
      <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(15*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] space-y-[calc(10*var(--u))]">
        <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
          <label
            htmlFor="mk-amount-input"
            className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]"
          >
            {t.catat.amount}
          </label>

          {txType === 'expense' && onOpenScanReceipt && (
            <button
              type="button"
              onClick={() => {
                if (isFieldFocused) blurActiveField();
                triggerHaptic(10);
                onOpenScanReceipt();
              }}
              className="inline-flex items-center gap-[calc(5*var(--u))] px-[calc(9*var(--u))] py-[calc(4*var(--u))] rounded-[calc(6*var(--u))] bg-[#730217]/[0.08] text-[#730217] text-[calc(11*var(--u))] font-semibold transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
            >
              <ScanLine
                className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]"
                strokeWidth={2.2}
              />
              <span>{language === 'id' ? 'Scan Struk' : 'Scan Receipt'}</span>
            </button>
          )}
        </div>

        <div
          className={`flex items-center gap-[calc(8*var(--u))] px-[calc(13*var(--u))] h-[calc(54*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border transition-colors duration-[240ms] ${
            isInsufficientBalance
              ? 'border-[#BF0B2C] bg-white'
              : 'border-transparent focus-within:border-[#730217] focus-within:bg-white'
          }`}
        >
          <span className="text-[calc(19*var(--u))] font-semibold text-[#64748B] shrink-0">
            Rp
          </span>
          <input
            id="mk-amount-input"
            type="text"
            inputMode="numeric"
            value={formatNumberID(amountValue)}
            onChange={(e) => handleAmountChange(e.target.value)}
            placeholder="0"
            className="w-full bg-transparent outline-none focus:outline-none text-[calc(25*var(--u))] font-bold text-[#0F172A] placeholder:text-[#CBD5E1] tracking-[-0.025em] tabular-nums select-text"
          />
          {amountValue > 0 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setAmountValue(0);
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

        <div className="flex items-center gap-[calc(6*var(--u))] pt-[calc(2*var(--u))]">
          {[
            { label: '+10rb', val: 10000 },
            { label: '+50rb', val: 50000 },
            { label: '+100rb', val: 100000 },
            { label: '+500rb', val: 500000 }
          ].map((chip) => (
            <button
              key={chip.val}
              type="button"
              onClick={() => addQuickNominal(chip.val)}
              className="flex-1 py-[calc(7*var(--u))] rounded-[calc(6*var(--u))] bg-[#FAFAFA] text-[#0F172A] text-[calc(11.5*var(--u))] font-semibold tabular-nums transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </section>

      {/* 3. Detail Kategori, Wallet & Tanggal */}
      <section className="bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(4*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] divide-y divide-[#F1F5F9]">
        {txType !== 'transfer' && activeCategory && (
          <button
            type="button"
            onClick={() => {
              if (isFieldFocused) blurActiveField();
              triggerHaptic(10);
              setCategoryQuery('');
              setCategorySheetOpen(true);
            }}
            className="w-full py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
          >
            <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
              {renderCategoryIcon(activeCategory)}
              <div className="min-w-0">
                <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
                  {t.catat.category}
                </p>
                <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                  <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                    {activeCategory.label[language]}
                  </p>
                  {activeCategory.isCustom && (
                    <span className="px-[calc(6*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#FCECEF] text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                      {language === 'id' ? 'Kustom' : 'Custom'}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (isFieldFocused) blurActiveField();
            triggerHaptic(10);
            setWalletSheetMode('source');
          }}
          className="w-full py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
        >
          <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
            {sourceWallet ? (
              renderWalletIcon(sourceWallet)
            ) : (
              <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#FCECEF] text-[#730217] flex items-center justify-center shrink-0">
                <Wallet className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
              </span>
            )}
            <div className="min-w-0">
              <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
                {txType === 'transfer'
                  ? language === 'id'
                    ? 'Dari Wallet'
                    : 'From Wallet'
                  : t.catat.wallet}
              </p>
              <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate tabular-nums">
                  {sourceWallet ? (
                    <>
                      <span>{sourceWallet.name} • </span>
                      <span
                        className={
                          isInsufficientBalance ? 'text-[#BF0B2C]' : ''
                        }
                      >
                        {formatIDR(sourceWallet.balance)}
                      </span>
                    </>
                  ) : (
                    '-'
                  )}
                </p>
                {sourceWallet && sourceWallet.id === primaryWalletId && (
                  <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#FCECEF] text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                    {language === 'id' ? 'Utama' : 'Primary'}
                  </span>
                )}
              </div>
            </div>
          </div>
          <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
        </button>

        {txType === 'transfer' && targetWallet && (
          <button
            type="button"
            onClick={() => {
              if (isFieldFocused) blurActiveField();
              triggerHaptic(10);
              setWalletSheetMode('target');
            }}
            className="w-full py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
          >
            <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
              {renderWalletIcon(targetWallet)}
              <div className="min-w-0">
                <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
                  {language === 'id' ? 'Ke Wallet' : 'To Wallet'}
                </p>
                <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                  <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate tabular-nums">
                    {targetWallet.name} • {formatIDR(targetWallet.balance)}
                  </p>
                  {targetWallet.id === primaryWalletId && (
                    <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#FCECEF] text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                      {language === 'id' ? 'Utama' : 'Primary'}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (isFieldFocused) blurActiveField();
            triggerHaptic(10);
            setDateSheetOpen(true);
          }}
          className="w-full py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
        >
          <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
            <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#475569] flex items-center justify-center shrink-0">
              <Calendar className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
            </span>
            <div className="min-w-0">
              <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
                {t.catat.date}
              </p>
              <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate tabular-nums">
                {formatReadableDate(dateISO, language)}
              </p>
            </div>
          </div>
          <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
        </button>
      </section>

      {/* 4. Catatan Opsional */}
      <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(14*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] space-y-[calc(8*var(--u))]">
        <label
          htmlFor="mk-note-input"
          className="flex items-center gap-[calc(6*var(--u))] text-[calc(11.5*var(--u))] font-medium text-[#64748B]"
        >
          <FileText className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" />
          <span>{t.catat.note}</span>
        </label>
        <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
          <input
            id="mk-note-input"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.catat.notePlaceholder}
            className="w-full bg-transparent outline-none focus:outline-none text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] select-text"
          />
          {note.length > 0 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setNote('');
              }}
              aria-label={language === 'id' ? 'Hapus catatan' : 'Clear note'}
              className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
            >
              <X
                className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]"
                strokeWidth={2.4}
              />
            </button>
          )}
        </div>
      </section>

      {/* Kartu Peringatan Saldo Wallet Tidak Cukup */}
      {isInsufficientBalance && sourceWallet && (
        <section
          role="alert"
          className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-start gap-[calc(12*var(--u))]"
        >
          <AlertTriangle
            className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] text-[#BF0B2C] shrink-0 mt-[calc(2*var(--u))]"
            strokeWidth={2}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[calc(13.5*var(--u))] font-bold tracking-[-0.01em] text-[#BF0B2C] leading-snug">
              {language === 'id'
                ? 'Saldo Wallet Tidak Cukup'
                : 'Insufficient Wallet Balance'}
            </p>
            <p className="text-[calc(12*var(--u))] text-[#475569] leading-[1.45] mt-[calc(3*var(--u))]">
              {language === 'id' ? (
                <>
                  Saldo di Wallet {sourceWallet.name} sebesar{' '}
                  <strong className="font-bold text-[#730217] tabular-nums">
                    {formatIDR(sourceWallet.balance)}
                  </strong>
                  , tidak cukup untuk transaksi sebesar{' '}
                  <strong className="font-bold text-[#730217] tabular-nums">
                    {formatIDR(amountValue)}
                  </strong>
                  .
                </>
              ) : (
                <>
                  Your {sourceWallet.name} wallet balance of{' '}
                  <strong className="font-bold text-[#730217] tabular-nums">
                    {formatIDR(sourceWallet.balance)}
                  </strong>{' '}
                  is not enough for a transaction of{' '}
                  <strong className="font-bold text-[#730217] tabular-nums">
                    {formatIDR(amountValue)}
                  </strong>
                  .
                </>
              )}
            </p>
          </div>
        </section>
      )}

      {submitError && (
        <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 text-[#BF0B2C] flex items-center gap-[calc(8*var(--u))] text-[calc(12*var(--u))] font-medium">
          <AlertCircle className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* 5. Tombol Aksi Utama */}
      <button
        type="submit"
        disabled={!canSubmit}
        className={`w-full h-[calc(48*var(--u))] rounded-[calc(8*var(--u))] text-[calc(14*var(--u))] font-semibold transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          canSubmit
            ? 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.98]'
            : 'bg-[#CBD5E1] text-white cursor-not-allowed'
        }`}
      >
        {submitting ? t.common.loading : t.catat.saveTransaction}
      </button>

      {/* Bottom Sheet Pemilih Kategori */}
      <BottomSheet
        open={categorySheetOpen}
        onClose={() => setCategorySheetOpen(false)}
        title={t.catat.selectCategory}
        fixedHeight
        heightValue="74dvh"
        headerExtra={
          <div className="space-y-[calc(8*var(--u))]">
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
              <Search className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] text-[#64748B] shrink-0" />
              <input
                ref={categorySearchInputRef}
                type="text"
                value={categoryQuery}
                onChange={(e) => setCategoryQuery(e.target.value)}
                placeholder={t.common.search}
                className="w-full bg-transparent outline-none focus:outline-none text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] select-text"
              />
              {categoryQuery.length > 0 && (
                <button
                  type="button"
                  onClick={clearCategorySearch}
                  aria-label={
                    language === 'id' ? 'Hapus pencarian' : 'Clear search'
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
            <p className="text-[calc(11*var(--u))] font-medium text-[#64748B] tabular-nums">
              {t.common.suggestionsCount.replace(
                '{count}',
                String(filteredCategories.length)
              )}
            </p>
          </div>
        }
      >
        {filteredCategories.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-[calc(32*var(--u))]">
            <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
              {t.common.noResults}
            </p>
            <p className="text-[calc(12*var(--u))] text-[#64748B] mt-[calc(4*var(--u))]">
              {categoryQuery}
            </p>
          </div>
        ) : (
          <div className="pb-[calc(4*var(--u))]">
            <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
              {filteredCategories.map((cat) => {
                const selected = cat.key === activeCategory?.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setSelectedCategoryKey(cat.key);
                      setCategorySheetOpen(false);
                    }}
                    className={`w-full px-[calc(13*var(--u))] py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:opacity-80 ${
                      selected ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                      {renderCategoryIcon(
                        cat,
                        'w-[calc(42*var(--u))] h-[calc(42*var(--u))]',
                        'bg-white'
                      )}
                      <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                        <span
                          className={`text-[calc(13.5*var(--u))] font-semibold leading-snug truncate ${
                            selected ? 'text-[#730217]' : 'text-[#0F172A]'
                          }`}
                        >
                          {renderHighlightedText(
                            cat.label[language],
                            categoryQuery
                          )}
                        </span>
                        {cat.isCustom && (
                          <span className="px-[calc(6*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-white text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                            {language === 'id' ? 'Kustom' : 'Custom'}
                          </span>
                        )}
                      </div>
                    </div>
                    {selected && (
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
        )}
      </BottomSheet>

      {/* Bottom Sheet Pemilih Wallet */}
      <BottomSheet
        open={walletSheetMode !== null}
        onClose={() => setWalletSheetMode(null)}
        title={t.catat.selectWallet}
      >
        <div className="max-h-[56dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
            {sortedWallets.map((w) => {
              const isTarget = walletSheetMode === 'target';
              const disabled = isTarget && w.id === sourceWallet?.id;
              const selected = isTarget
                ? w.id === targetWallet?.id
                : w.id === sourceWallet?.id;
              const isPrimary = w.id === primaryWalletId;

              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    triggerHaptic(10);
                    if (isTarget) {
                      setToWalletId(w.id);
                    } else {
                      setSelectedWalletId(w.id);
                      if (w.id === toWalletId) {
                        const alt = sortedWallets.find(
                          (item) => item.id !== w.id
                        );
                        if (alt) setToWalletId(alt.id);
                      }
                    }
                    setWalletSheetMode(null);
                  }}
                  className={`w-full px-[calc(13*var(--u))] py-[calc(10.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    disabled
                      ? 'opacity-45 bg-[#FAFAFA] cursor-not-allowed'
                      : selected
                        ? 'bg-[#F1F5F9] active:opacity-80'
                        : 'bg-[#FAFAFA] active:opacity-80'
                  }`}
                >
                  <div className="flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1">
                    {renderWalletIcon(w, 'bg-white')}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                        <p
                          className={`text-[calc(13.5*var(--u))] font-semibold leading-snug truncate ${
                            selected && !disabled
                              ? 'text-[#730217]'
                              : 'text-[#0F172A]'
                          }`}
                        >
                          {w.name}
                        </p>
                        {isPrimary && (
                          <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-white text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                            {language === 'id' ? 'Utama' : 'Primary'}
                          </span>
                        )}
                      </div>
                      <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] truncate tabular-nums mt-[calc(1*var(--u))]">
                        {formatIDR(w.balance)}
                      </p>
                    </div>
                  </div>

                  {selected && !disabled && (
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

      {/* Bottom Sheet Pemilih Tanggal */}
      <BottomSheet
        open={dateSheetOpen}
        onClose={() => setDateSheetOpen(false)}
        title={t.catat.date}
      >
        <div className="pb-[calc(4*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
            {datePresets.map((item) => {
              const active = dateISO === item.iso;
              return (
                <button
                  key={item.iso}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setDateISO(item.iso);
                    setDateSheetOpen(false);
                  }}
                  className={`w-full px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:opacity-80 ${
                    active
                      ? 'bg-[#F1F5F9] text-[#730217] font-semibold'
                      : 'bg-[#FAFAFA] text-[#0F172A] font-medium'
                  }`}
                >
                  <span className="text-[calc(13.5*var(--u))] leading-snug">
                    {item.label}
                  </span>
                  <div className="flex items-center gap-[calc(8*var(--u))] shrink-0">
                    <span className="text-[calc(11.5*var(--u))] text-[#64748B] tabular-nums">
                      {item.iso}
                    </span>
                    {active && (
                      <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-[#730217] text-white flex items-center justify-center shrink-0">
                        <Check
                          className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
                          strokeWidth={2.6}
                        />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </BottomSheet>

      {/* Bottom Sheet Konfirmasi Batalkan Pencatatan */}
      <BottomSheet
        open={cancelConfirmSheetOpen}
        onClose={() => setCancelConfirmSheetOpen(false)}
        title={language === 'id' ? 'Konfirmasi' : 'Confirmation'}
        ariaLabel={
          language === 'id' ? 'Batalkan Pencatatan?' : 'Discard Recording?'
        }
      >
        <div className="pt-[calc(2*var(--u))] pb-[calc(4*var(--u))] text-center space-y-[calc(14*var(--u))]">
          <div className="flex justify-center">
            {showCancelIllustration ? (
              <img
                src={CANCEL_CONFIRM_ILLUSTRATION_SRC}
                alt=""
                aria-hidden="true"
                draggable={false}
                decoding="sync"
                onError={() => setCancelIllustrationBroken(true)}
                className="w-[calc(184*var(--u))] h-[calc(148*var(--u))] object-contain pointer-events-none select-none"
              />
            ) : (
              <div className="w-[calc(72*var(--u))] h-[calc(72*var(--u))] rounded-full bg-[#FCECEF] text-[#730217] flex items-center justify-center">
                <AlertTriangle
                  className="w-[calc(34*var(--u))] h-[calc(34*var(--u))]"
                  strokeWidth={2}
                />
              </div>
            )}
          </div>

          <div className="space-y-[calc(6*var(--u))] px-[calc(8*var(--u))]">
            <h2 className="text-[calc(19*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] leading-tight">
              {language === 'id'
                ? 'Batalkan Pencatatan?'
                : 'Discard Recording?'}
            </h2>
            <p className="text-[calc(13*var(--u))] text-[#475569] leading-[1.45] max-w-[calc(300*var(--u))] mx-auto">
              {language === 'id'
                ? 'Transaksi yang sudah diisi tidak akan disimpan dan semua perubahan akan dihapus.'
                : 'The entered transaction will not be saved and all changes will be discarded.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-[calc(10*var(--u))] pt-[calc(4*var(--u))]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setCancelConfirmSheetOpen(false);
              }}
              className="h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
            >
              {language === 'id' ? 'Lanjutkan Mengisi' : 'Keep Editing'}
            </button>

            <button
              type="button"
              onClick={handleConfirmDiscard}
              className="h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
            >
              {language === 'id' ? 'Batalkan' : 'Discard'}
            </button>
          </div>
        </div>
      </BottomSheet>
    </form>
  );
};

export default CatatPage;
