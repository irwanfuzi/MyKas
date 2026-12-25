import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  FileText,
  Film,
  Fuel,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Landmark,
  MoreHorizontal,
  Plane,
  Receipt,
  Repeat,
  ScanLine,
  Search,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Target,
  TrendingUp,
  Utensils,
  Wallet,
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
  CustomCategoryItem,
  MYKAS_CUSTOM_CATEGORY_PNG_ASSETS,
  getCustomColorStyle,
  getCustomLegacyIconComponent,
  resolveCustomCategoryImageSrc
} from '../kategori/KelolaKategoriPage';
import { RoutineFrequency, RoutineItem } from '../rutin/PosRutinPage';
import {
  MonthlyBudgetPlan,
  MyKasTransaction,
  MyKasWallet,
  NewTransactionInput,
  TransactionKind
} from '../../types/finance';

export type TransactionTypeKey = TransactionKind;

type RoutineChoiceValue = string | 'non_routine' | null;

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

export interface CategoryOption {
  key: string;
  type: 'expense' | 'income';
  label: Record<AppLanguage, string>;
  imageSrc: string;
  iconBg: string;
  iconText: string;
  isCustom?: boolean;
  Icon: IconCompType;
}

export interface CatatPageProps {
  initialType?: TransactionTypeKey;
  wallets: MyKasWallet[];
  transactions?: MyKasTransaction[];
  routineItems?: RoutineItem[];
  monthlyBudget?: MonthlyBudgetPlan | null;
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

const NON_ROUTINE_CHOICE = 'non_routine' as const;
const CASH_WALLET_LOGO_SRC = '/images/mykas/wallets/wallet-tunai.png';
const CANCEL_CONFIRM_ILLUSTRATION_SRC =
  '/images/mykas/transaksi/konfirmasi-batal-transaksi.png';
const EXPENSE_ICON_DIR = '/images/mykas/transaksi/pengeluaran/';
const INCOME_ICON_DIR = '/images/mykas/transaksi/pemasukan/';
const SHEET_LIST_CLS =
  'rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60';

const ROUTINE_FREQ_MULTIPLIER: Record<RoutineFrequency, number> = {
  daily: 30,
  weekly: 4,
  biweekly: 2,
  monthly: 1
};

const ROUTINE_FREQ_LABELS: Record<
  RoutineFrequency,
  Record<AppLanguage, string>
> = {
  daily: { id: 'Harian', en: 'Daily' },
  weekly: { id: 'Mingguan', en: 'Weekly' },
  biweekly: { id: '2 Mingguan', en: 'Biweekly' },
  monthly: { id: 'Bulanan', en: 'Monthly' }
};

const WALLET_VISUAL_MAP: Record<
  MyKasWallet['kind'],
  { bg: string; text: string; Icon: IconCompType }
> = {
  bank: { bg: 'bg-[#FEF3E2]', text: 'text-[#C26A0A]', Icon: Landmark },
  ewallet: { bg: 'bg-[#E6F4FE]', text: 'text-[#0284C7]', Icon: Smartphone },
  investment: { bg: 'bg-[#E8F8F0]', text: 'text-[#059669]', Icon: TrendingUp },
  cash: { bg: 'bg-[#FAFAFA]', text: 'text-[#475569]', Icon: Wallet },
  other: { bg: 'bg-[#FAFAFA]', text: 'text-[#475569]', Icon: Wallet }
};

const WALLET_LOGO_MATCHERS: ReadonlyArray<[string[], string]> = [
  [['bca syariah', 'bcasyariah'], 'bank-bca-syariah.svg'],
  [['bjb syariah', 'bjbsyariah'], 'bank-bjb-syariah.svg'],
  [['allo bank', 'allobank', 'allo'], 'allo-bank.svg'],
  [['nanobank', 'nano bank'], 'nanobank-syariah.svg'],
  [['bank jakarta', 'bank dki', 'dki'], 'bank-jakarta.svg'],
  [['shopee pay', 'shopeepay', 'spay'], 'shopee-pay.svg'],
  [['link aja', 'linkaja'], 'link-aja.svg'],
  [['bank saqu', 'saqu'], 'bank-saqu.svg'],
  [['neobank', 'neo bank', 'neo', 'bnc'], 'neobank.svg'],
  [['seabank', 'sea bank'], 'seabank.svg'],
  [['maybank'], 'bank-maybank.svg'],
  [['muamalat'], 'bank-muamalat.svg'],
  [['danamon'], 'bank-danamon.svg'],
  [['citibank', 'citi'], 'bank-citibank.svg'],
  [['mandiri', 'livin'], 'bank-mandiri.svg'],
  [['permata'], 'bank-permata.svg'],
  [['cimb', 'niaga', 'octo'], 'bank-cimb.svg'],
  [['ocbc', 'nisp'], 'bank-ocbc.svg'],
  [['panin'], 'bank-panin.svg'],
  [['mega'], 'bank-mega.svg'],
  [['uob', 'tmrw'], 'bank-uob.svg'],
  [['bca'], 'bank-bca.svg'],
  [['bjb'], 'bank-bjb.svg'],
  [['bni', 'wondr'], 'bank-bni.svg'],
  [['bri', 'brimo'], 'bank-bri.svg'],
  [['bsi', 'byond'], 'bank-bsi.svg'],
  [['btn'], 'bank-btn.svg'],
  [['blu'], 'blu.svg'],
  [['dana'], 'dana.svg'],
  [['doku'], 'doku.svg'],
  [['gopay', 'go-pay', 'go pay'], 'gopay.svg'],
  [['jago'], 'jago.svg'],
  [['jenius'], 'jenius.svg'],
  [['krom'], 'krom.svg'],
  [['ovo'], 'ovo.svg']
];

const SYSTEM_CATEGORY_SPECS: ReadonlyArray<
  [string, 'expense' | 'income', string, string, string, string, string, IconCompType]
> = [
  ['food_drink', 'expense', 'Konsumsi', 'Food', 'konsumsi.png', 'bg-[#059669]/10', 'text-[#059669]', Utensils],
  ['household', 'expense', 'Rumah Tangga', 'Household', 'rumah-tangga.png', 'bg-[#0284C7]/10', 'text-[#0284C7]', ShoppingCart],
  ['shopping', 'expense', 'Belanja', 'Shopping', 'belanja.png', 'bg-[#BF0B2C]/10', 'text-[#BF0B2C]', ShoppingBag],
  ['transport', 'expense', 'Transportasi', 'Transport', 'transportasi.png', 'bg-[#730217]/10', 'text-[#730217]', Fuel],
  ['bills', 'expense', 'Tagihan', 'Bills', 'tagihan.png', 'bg-[#F28C0F]/15', 'text-[#D97706]', Receipt],
  ['housing', 'expense', 'Hunian', 'Housing', 'hunian.png', 'bg-[#730217]/10', 'text-[#730217]', Home],
  ['health', 'expense', 'Kesehatan', 'Healthcare', 'kesehatan.png', 'bg-[#059669]/10', 'text-[#059669]', HeartPulse],
  ['entertainment', 'expense', 'Hiburan', 'Entertainment', 'hiburan.png', 'bg-[#9333EA]/10', 'text-[#9333EA]', Film],
  ['travel', 'expense', 'Travel', 'Travel', 'travel.png', 'bg-[#0284C7]/10', 'text-[#0284C7]', Plane],
  ['education', 'expense', 'Pendidikan', 'Education', 'pendidikan.png', 'bg-[#F28C0F]/15', 'text-[#D97706]', GraduationCap],
  ['social', 'expense', 'Sosial', 'Social', 'sosial.png', 'bg-[#BF0B2C]/10', 'text-[#BF0B2C]', Heart],
  ['other_expense', 'expense', 'Lainnya', 'Others', 'lainnya.png', 'bg-[#64748B]/10', 'text-[#64748B]', MoreHorizontal],
  ['salary', 'income', 'Gaji', 'Salary', 'gaji.png', 'bg-[#059669]/10', 'text-[#059669]', CreditCard],
  ['bonus', 'income', 'Bonus', 'Bonus', 'bonus.png', 'bg-[#F28C0F]/15', 'text-[#D97706]', Sparkles],
  ['business', 'income', 'Usaha', 'Business', 'usaha.png', 'bg-[#730217]/10', 'text-[#730217]', Briefcase],
  ['investment_return', 'income', 'Investasi', 'Investment', 'investasi.png', 'bg-[#059669]/10', 'text-[#059669]', TrendingUp],
  ['gift', 'income', 'Hadiah', 'Gift', 'hadiah.png', 'bg-[#BF0B2C]/10', 'text-[#BF0B2C]', Gift],
  ['other_income', 'income', 'Lainnya', 'Others', 'lainnya.png', 'bg-[#64748B]/10', 'text-[#64748B]', MoreHorizontal]
];

export const SYSTEM_CATEGORIES: ReadonlyArray<CategoryOption> =
  SYSTEM_CATEGORY_SPECS.map(([key, type, id, en, file, iconBg, iconText, Icon]) => ({
    key,
    type,
    label: { id, en },
    imageSrc: `${type === 'income' ? INCOME_ICON_DIR : EXPENSE_ICON_DIR}${file}`,
    iconBg,
    iconText,
    Icon
  }));

const QUICK_NOMINALS: ReadonlyArray<{ label: string; val: number }> = [
  { label: '+10rb', val: 10000 },
  { label: '+50rb', val: 50000 },
  { label: '+100rb', val: 100000 },
  { label: '+500rb', val: 500000 }
];

const UPPERCASE_ACRONYMS = new Set([
  'BCA', 'BNI', 'BRI', 'BSI', 'BTN', 'BJB', 'BNC', 'CIMB', 'OCBC', 'UOB', 'DKI',
  'OVO', 'QRIS', 'ATM', 'VA', 'PLN', 'PDAM', 'BPJS', 'KAI', 'KRL', 'MRT', 'LRT',
  'SPBU', 'BBM', 'STNK', 'SIM', 'PBB', 'PPN', 'PPH', 'NPWP', 'THR', 'DP', 'COD',
  'KPR', 'CC', 'KTA', 'TV', 'AC', 'HP', 'PC', 'USB', 'VIP', 'UMKM', 'RT', 'RW',
  'RS', 'RSUD', 'IGD', 'UGD', 'MCU', 'KTP', 'KK', 'SPP', 'UKT', 'PT', 'CV', 'IPO',
  'RDN', 'SBN', 'ORI', 'SBR', 'USD', 'IDR', 'SGD', 'JNE', 'JNT', 'TIKI', 'KFC',
  'PHD', 'XXI', 'CGV', 'DIY', 'BSD', 'PIK', 'SCBD', 'GBK', 'WA', 'IG', 'FB', 'YT',
  'AHASS', 'BUMN', 'CPNS', 'PNS', 'ASN', 'PPPK', 'BPS'
]);

function formatNoteSmartCase(raw: string): string {
  if (!raw) return '';
  return raw.replace(/[A-Za-zÀ-ÖØ-öø-ÿ0-9]+/g, (word) => {
    const upper = word.toUpperCase();
    if (UPPERCASE_ACRONYMS.has(upper)) return upper;
    if (word.length >= 2 && word === upper && /[A-Z]/.test(word)) return word;
    return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
  });
}

const formatNumberID = (num: number): string =>
  num ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num) : '';
const formatIDR = (num: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.max(0, Math.round(num)))}`;

function getRelativeDateISO(offsetDays = 0): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatReadableDate(iso: string, lang: AppLanguage): string {
  if (iso === getRelativeDateISO(0)) return lang === 'id' ? 'Hari Ini' : 'Today';
  if (iso === getRelativeDateISO(-1)) return lang === 'id' ? 'Kemarin' : 'Yesterday';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(
    lang === 'id' ? 'id-ID' : 'en-US',
    { day: 'numeric', month: 'short', year: 'numeric' }
  );
}

function resolveWalletLogoSrc(
  walletName: string,
  kind?: MyKasWallet['kind']
): string | null {
  const norm = walletName
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (kind === 'cash' || norm.includes('tunai') || norm.includes('cash')) {
    return CASH_WALLET_LOGO_SRC;
  }
  if (!norm) return null;
  const hit = WALLET_LOGO_MATCHERS.find(([kws]) => kws.some((kw) => norm.includes(kw)));
  return hit ? `/images/mykas/wallets/${hit[1]}` : null;
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.split(new RegExp(`(${escaped})`, 'gi')).map((part, idx) =>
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

const SelectedCheckBadge: React.FC = () => (
  <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-[#730217] text-white flex items-center justify-center shrink-0">
    <Check
      className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
      strokeWidth={2.6}
    />
  </span>
);

const ClearFieldButton: React.FC<{ label: string; onClick: () => void }> = ({
  label,
  onClick
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
  >
    <X
      className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]"
      strokeWidth={2.4}
    />
  </button>
);

export const CatatPage: React.FC<CatatPageProps> = ({
  initialType = 'expense',
  wallets,
  transactions,
  routineItems: controlledRoutineItems,
  monthlyBudget = null,
  customCategories: controlledCustomCategories,
  hiddenCategoryKeys: controlledHiddenKeys,
  prefillReceipt = null,
  onClearPrefillReceipt,
  onOpenScanReceipt,
  onSubmitTransaction,
  onDoneNavigate
}) => {
  const { language, t } = useAppLanguage();
  const isID = language === 'id';

  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [wallets]
  );
  const primaryWalletId = sortedWallets[0]?.id ?? null;

  const routineItems = useMemo(
    () =>
      controlledRoutineItems ??
      readContextPreference<RoutineItem[]>('mykas_routine_items_v1', []),
    [controlledRoutineItems]
  );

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
  const [selectedRoutineChoice, setSelectedRoutineChoice] =
    useState<RoutineChoiceValue>(null);
  const [excludeFromBudget, setExcludeFromBudget] = useState<boolean>(false);
  const [selectedWalletId, setSelectedWalletId] = useState<string>(() =>
    readContextPreference<string>('catat_last_wallet', 'wallet-bca')
  );
  const [toWalletId, setToWalletId] = useState<string>('wallet-gopay');
  const [dateISO, setDateISO] = useState<string>(() =>
    prefillReceipt ? prefillReceipt.dateISO : getRelativeDateISO(0)
  );
  const [note, setNote] = useState<string>(() =>
    prefillReceipt
      ? formatNoteSmartCase(
          (prefillReceipt.merchantName || prefillReceipt.note || '').trim()
        )
      : ''
  );

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [isFieldFocused, setIsFieldFocused] = useState(false);
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});
  const [brokenCategoryIcons, setBrokenCategoryIcons] = useState<
    Record<string, boolean>
  >({});
  const [cancelIllustrationBroken, setCancelIllustrationBroken] = useState(false);
  const [, setAssetDecodeTick] = useState(0);

  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [categoryQuery, setCategoryQuery] = useState('');
  const [routineSheetOpen, setRoutineSheetOpen] = useState(false);
  const [walletSheetMode, setWalletSheetMode] = useState<
    'source' | 'target' | null
  >(null);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [cancelConfirmSheetOpen, setCancelConfirmSheetOpen] = useState(false);
  const [savedRecord, setSavedRecord] = useState<NewTransactionInput | null>(
    null
  );

  const formRef = useRef<HTMLFormElement | null>(null);
  const categorySearchInputRef = useRef<HTMLInputElement | null>(null);

  const allCategoriesForType = useMemo<CategoryOption[]>(() => {
    const targetType = txType === 'income' ? 'income' : 'expense';
    const mappedCustom: CategoryOption[] = customCategories
      .filter((c) => c.type === targetType)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((c) => {
        const colorStyle = getCustomColorStyle(c.colorKey);
        return {
          key: c.key,
          type: c.type,
          label: { id: c.name, en: c.name },
          imageSrc: resolveCustomCategoryImageSrc(c.iconKey),
          iconBg: colorStyle.bgClass,
          iconText: colorStyle.textClass,
          isCustom: true,
          Icon: getCustomLegacyIconComponent(c.iconKey)
        };
      });
    return [
      ...mappedCustom,
      ...SYSTEM_CATEGORIES.filter((c) => c.type === targetType)
    ];
  }, [customCategories, txType]);

  const availableCategories = useMemo<CategoryOption[]>(() => {
    const visible = allCategoriesForType.filter((c) => !hiddenKeySet.has(c.key));
    return visible.length > 0 ? visible : allCategoriesForType;
  }, [allCategoriesForType, hiddenKeySet]);

  useEffect(() => {
    if (
      txType !== 'transfer' &&
      availableCategories.length > 0 &&
      !availableCategories.some((c) => c.key === selectedCategoryKey)
    ) {
      setSelectedCategoryKey(availableCategories[0].key);
      setSelectedRoutineChoice(null);
      setExcludeFromBudget(false);
    }
  }, [availableCategories, selectedCategoryKey, txType]);

  const activeCategory = useMemo(
    () =>
      availableCategories.find((c) => c.key === selectedCategoryKey) ||
      availableCategories[0],
    [availableCategories, selectedCategoryKey]
  );

  // Kumpulan kategori yang termasuk dalam alokasi Budget (dari Pos Rutin + Budget Kategori)
  const budgetedCategoryKeySet = useMemo(() => {
    const keys = new Set<string>();
    routineItems.forEach((item) => {
      const est =
        Math.max(0, Math.round(item.amountPerCycle || 0)) *
        (ROUTINE_FREQ_MULTIPLIER[item.frequency] || 1);
      if (est > 0) keys.add(item.categoryKey);
    });
    (monthlyBudget?.categories || []).forEach((cat) => {
      if (cat.limit > 0) keys.add(cat.categoryKey);
    });
    return keys;
  }, [monthlyBudget?.categories, routineItems]);

  // Pos Rutin kontekstual yang cocok dengan kategori pengeluaran saat ini
  const matchingRoutineItems = useMemo(() => {
    if (txType !== 'expense' || !activeCategory) return [];
    return routineItems.filter(
      (item) => item.categoryKey === activeCategory.key
    );
  }, [activeCategory, routineItems, txType]);

  // Progres terpakai real-time bulan berjalan dari transaksi utama (Single Source of Truth)
  const spentByRoutineId = useMemo(() => {
    const map = new Map<string, number>();
    if (!transactions) return map;
    const activePeriodKey = dateISO.slice(0, 7);
    transactions.forEach((tx) => {
      if (
        tx.type === 'expense' &&
        tx.routineId &&
        tx.periodKey === activePeriodKey
      ) {
        map.set(tx.routineId, (map.get(tx.routineId) || 0) + tx.amount);
      }
    });
    return map;
  }, [dateISO, transactions]);

  const selectedRoutineItem = useMemo(() => {
    if (
      !selectedRoutineChoice ||
      selectedRoutineChoice === NON_ROUTINE_CHOICE
    ) {
      return null;
    }
    return (
      matchingRoutineItems.find((item) => item.id === selectedRoutineChoice) ||
      null
    );
  }, [matchingRoutineItems, selectedRoutineChoice]);

  // Menentukan apakah kategori saat ini dicakup oleh Budget bulanan
  const hasGlobalBudgetOnly =
    budgetedCategoryKeySet.size === 0 &&
    Boolean(monthlyBudget && monthlyBudget.totalLimit > 0);
  const isCategoryInBudget =
    txType === 'expense' &&
    Boolean(activeCategory) &&
    (budgetedCategoryKeySet.has(activeCategory.key) || hasGlobalBudgetOnly);

  // Transaksi yang terhubung ke Pos Rutin otomatis & terkunci masuk anggaran
  const isBudgetToggleLocked = Boolean(selectedRoutineItem);
  const isIncludedInBudget = isBudgetToggleLocked || !excludeFromBudget;

  // Smart Auto-Select: otomatis pilih jika hanya ada 1 Pos Rutin, tetap hormati pilihan "Bukan Pos Rutin"
  useEffect(() => {
    if (txType !== 'expense' || matchingRoutineItems.length === 0) {
      if (selectedRoutineChoice !== null) {
        setSelectedRoutineChoice(null);
      }
      return;
    }

    if (
      selectedRoutineChoice !== null &&
      selectedRoutineChoice !== NON_ROUTINE_CHOICE &&
      !matchingRoutineItems.some((item) => item.id === selectedRoutineChoice)
    ) {
      setSelectedRoutineChoice(
        matchingRoutineItems.length === 1 ? matchingRoutineItems[0].id : null
      );
      return;
    }

    if (selectedRoutineChoice === null && matchingRoutineItems.length === 1) {
      setSelectedRoutineChoice(matchingRoutineItems[0].id);
    }
  }, [matchingRoutineItems, selectedRoutineChoice, txType]);

  // Saat memilih Pos Rutin, pastikan penanda excludeFromBudget kembali false
  useEffect(() => {
    if (selectedRoutineItem && excludeFromBudget) {
      setExcludeFromBudget(false);
    }
  }, [excludeFromBudget, selectedRoutineItem]);

  // Pre-decode logo wallet, 18 kategori utama, 22 ikon PNG kategori kustom & ilustrasi batal
  useEffect(() => {
    let active = true;
    const assets = new Set<string>([
      CASH_WALLET_LOGO_SRC,
      ...MYKAS_TRANSACTION_CATEGORY_ASSETS,
      ...MYKAS_CUSTOM_CATEGORY_PNG_ASSETS
    ]);
    sortedWallets.forEach((w) => {
      const src = resolveWalletLogoSrc(w.name, w.kind);
      if (src) assets.add(src);
    });
    assets.forEach((src) => {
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

  useEffect(() => {
    if (!prefillReceipt) return;
    setSavedRecord(null);
    setSubmitError('');
    setTxType('expense');
    setAmountValue(Math.max(0, Math.round(prefillReceipt.amount)));
    setSelectedCategoryKey(prefillReceipt.categoryKey || 'shopping');
    setSelectedRoutineChoice(null);
    setExcludeFromBudget(false);
    setDateISO(prefillReceipt.dateISO || getRelativeDateISO(0));
    setNote(
      formatNoteSmartCase(
        (prefillReceipt.merchantName || prefillReceipt.note || '').trim()
      )
    );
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
    setSelectedRoutineChoice(null);
    setExcludeFromBudget(false);
    setNote('');
    setSubmitError('');
    onClearPrefillReceipt?.();
  }, [onClearPrefillReceipt]);

  const handleConfirmDiscard = useCallback(() => {
    triggerHaptic(12);
    setCancelConfirmSheetOpen(false);
    setAmountValue(0);
    setSelectedRoutineChoice(null);
    setExcludeFromBudget(false);
    setNote('');
    setDateISO(getRelativeDateISO(0));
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
    routineSheetOpen ||
    walletSheetMode !== null ||
    dateSheetOpen ||
    cancelConfirmSheetOpen;

  // Prioritas 1 Global Back Handler (LIFO bertahap)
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
    setSelectedRoutineChoice(null);
    setExcludeFromBudget(false);
    if (initialType === 'income') setSelectedCategoryKey('salary');
    else if (initialType === 'expense') setSelectedCategoryKey('food_drink');
  }, [initialType, prefillReceipt]);

  const handleSelectType = (nextType: TransactionTypeKey) => {
    if (nextType === txType) return;
    triggerHaptic(10);
    setSubmitError('');
    setTxType(nextType);
    setSelectedRoutineChoice(null);
    setExcludeFromBudget(false);
    if (nextType !== 'expense' && prefillReceipt) onClearPrefillReceipt?.();
    if (nextType === 'income') setSelectedCategoryKey('salary');
    else if (nextType === 'expense') setSelectedCategoryKey('food_drink');
  };

  const handleAmountChange = (raw: string) => {
    setSubmitError('');
    const digits = raw.replace(/\D/g, '');
    const numeric = digits ? Number(digits) : 0;
    if (numeric <= 999_999_999_999) setAmountValue(numeric);
  };

  const addQuickNominal = (delta: number) => {
    triggerHaptic(8);
    setSubmitError('');
    setAmountValue((prev) => Math.min(999_999_999_999, prev + delta));
  };

  const filteredCategories = useMemo(() => {
    const q = categoryQuery.trim().toLowerCase();
    return q
      ? availableCategories.filter((c) =>
          c.label[language].toLowerCase().includes(q)
        )
      : availableCategories;
  }, [availableCategories, categoryQuery, language]);

  const sourceWallet = useMemo(
    () => sortedWallets.find((w) => w.id === selectedWalletId) || sortedWallets[0],
    [sortedWallets, selectedWalletId]
  );

  const targetWallet = useMemo(
    () =>
      sortedWallets.find((w) => w.id === toWalletId && w.id !== sourceWallet?.id) ||
      sortedWallets.find((w) => w.id !== sourceWallet?.id) ||
      sortedWallets[0],
    [sortedWallets, toWalletId, sourceWallet?.id]
  );

  const requiresRoutineDecision =
    txType === 'expense' && matchingRoutineItems.length > 0;
  const isRoutineUnselected =
    requiresRoutineDecision && selectedRoutineChoice === null;

  const isInsufficientBalance =
    Boolean(sourceWallet) &&
    (txType === 'expense' || txType === 'transfer') &&
    amountValue > sourceWallet.balance;
  const canSubmit =
    Boolean(sourceWallet) &&
    amountValue > 0 &&
    !isInsufficientBalance &&
    !isRoutineUnselected &&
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

    const shouldExcludeFromBudget =
      isCategoryInBudget && !selectedRoutineItem && excludeFromBudget;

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
      routineId: selectedRoutineItem?.id,
      excludeFromBudget: shouldExcludeFromBudget ? true : undefined,
      dateISO,
      note: formatNoteSmartCase(note).trim()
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
      setSubmitError(
        (err as { message?: string })?.message ||
          (isID
            ? 'Gagal menyimpan transaksi. Periksa koneksi Anda.'
            : 'Failed to save transaction. Check your connection.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderCategoryIcon = (
    cat: CategoryOption,
    sizeClass = 'w-[calc(44*var(--u))] h-[calc(44*var(--u))]',
    bgClass = 'bg-[#FAFAFA]'
  ) => {
    const showImage =
      Boolean(cat.imageSrc) && !brokenCategoryIcons[cat.key];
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
              setBrokenCategoryIcons((prev) => ({ ...prev, [cat.key]: true }))
            }
            className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
          />
        </span>
      );
    }
    const IconComp = cat.Icon;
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
    logoBgClass = 'bg-[#FAFAFA]'
  ) => {
    const logoSrc = resolveWalletLogoSrc(wallet.name, wallet.kind);
    const showLogo = Boolean(
      logoSrc && !brokenLogos[wallet.id] && isImagePredecoded(logoSrc)
    );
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
              setBrokenLogos((prev) => ({ ...prev, [wallet.id]: true }))
            }
            className="w-full h-full object-contain pointer-events-none select-none"
          />
        </span>
      );
    }
    const { bg, text, Icon: IconComp } =
      WALLET_VISUAL_MAP[wallet.kind] || WALLET_VISUAL_MAP.cash;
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

  const renderPickerRow = (
    icon: React.ReactNode,
    label: string,
    content: React.ReactNode,
    onPress: () => void
  ) => (
    <button
      type="button"
      onClick={() => {
        if (isFieldFocused) blurActiveField();
        triggerHaptic(10);
        onPress();
      }}
      className="w-full py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
    >
      <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
        {icon}
        <div className="min-w-0">
          <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
            {label}
          </p>
          {content}
        </div>
      </div>
      <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
    </button>
  );

  if (savedRecord) {
    const savedRoutineName = savedRecord.routineId
      ? routineItems.find((item) => item.id === savedRecord.routineId)?.name
      : undefined;

    const summaryRows: Array<{ label: string; value: string; cls?: string }> = [
      { label: t.catat.category, value: savedRecord.categoryLabel[language] },
      ...(savedRoutineName
        ? [
            {
              label: isID ? 'Pos Rutin' : 'Routine Item',
              value: savedRoutineName
            }
          ]
        : []),
      ...(savedRecord.type === 'expense' && savedRecord.excludeFromBudget
        ? [
            {
              label: isID ? 'Anggaran' : 'Budget',
              value: isID ? 'Di luar anggaran' : 'Excluded from budget',
              cls: 'text-[#64748B]'
            }
          ]
        : []),
      {
        label: t.catat.wallet,
        value:
          savedRecord.type === 'transfer'
            ? `${savedRecord.walletName} → ${savedRecord.toWalletName}`
            : savedRecord.walletName
      },
      {
        label: t.catat.date,
        value: formatReadableDate(savedRecord.dateISO, language),
        cls: 'tabular-nums'
      },
      ...(savedRecord.note
        ? [
            {
              label: t.catat.note,
              value: savedRecord.note,
              cls: 'truncate max-w-[60%]'
            }
          ]
        : [])
    ];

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
            {summaryRows.map(({ label, value, cls }) => (
              <div key={label} className="flex justify-between gap-[calc(12*var(--u))]">
                <span className="text-[#64748B]">{label}</span>
                <span className={`font-semibold text-[#0F172A] ${cls || ''}`}>
                  {value}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-[calc(8*var(--u))] pt-[calc(4*var(--u))]">
            <button
              type="button"
              onClick={resetForNextEntry}
              className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
            >
              {isID ? 'Catat Transaksi Lagi' : 'Record Another'}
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
                {isID ? 'Kembali ke Beranda' : 'Back to Home'}
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  const datePresets = [
    { iso: getRelativeDateISO(0), label: isID ? 'Hari Ini' : 'Today' },
    { iso: getRelativeDateISO(-1), label: isID ? 'Kemarin' : 'Yesterday' },
    { iso: getRelativeDateISO(-2), label: isID ? '2 Hari Lalu' : '2 Days Ago' },
    { iso: getRelativeDateISO(-3), label: isID ? '3 Hari Lalu' : '3 Days Ago' },
    { iso: getRelativeDateISO(-7), label: isID ? '1 Minggu Lalu' : '1 Week Ago' }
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
                  (isID ? 'Struk Belanja' : 'Shopping Receipt')}
              </p>
              <p className="text-[calc(11*var(--u))] text-[#64748B] truncate mt-[calc(2*var(--u))]">
                {isID ? 'Periksa sebelum disimpan' : 'Review before saving'}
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
                {isID ? 'Ulang' : 'Rescan'}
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
                  isID ? 'Hapus lampiran struk' : 'Remove receipt attachment'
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
        ).map(({ key, label, activeBg, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => handleSelectType(key)}
            className={`h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-center gap-[calc(5*var(--u))] text-[calc(12*var(--u))] font-semibold transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
              txType === key ? activeBg : 'text-[#64748B] hover:bg-[#FAFAFA]'
            }`}
          >
            <Icon className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
            <span>{label}</span>
          </button>
        ))}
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
              <span>{isID ? 'Scan Struk' : 'Scan Receipt'}</span>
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
            <ClearFieldButton
              label={isID ? 'Batalkan nominal' : 'Clear amount'}
              onClick={() => {
                triggerHaptic(8);
                setAmountValue(0);
              }}
            />
          )}
        </div>

        <div className="flex items-center gap-[calc(6*var(--u))] pt-[calc(2*var(--u))]">
          {QUICK_NOMINALS.map((chip) => (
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

      {/* 3. Detail Kategori, Pos Rutin, Masuk Anggaran, Wallet & Tanggal */}
      <section className="bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(4*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] divide-y divide-[#F1F5F9]">
        {txType !== 'transfer' &&
          activeCategory &&
          renderPickerRow(
            renderCategoryIcon(activeCategory),
            t.catat.category,
            <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
              <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                {activeCategory.label[language]}
              </p>
              {activeCategory.isCustom && (
                <span className="px-[calc(6*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#F1F5F9] text-[#475569] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                  {isID ? 'Kustom' : 'Custom'}
                </span>
              )}
            </div>,
            () => {
              setCategoryQuery('');
              setCategorySheetOpen(true);
            }
          )}

        {/* Baris Picker Pos Rutin — Container Netral (#FAFAFA) + Smart Auto-Select */}
        {requiresRoutineDecision &&
          renderPickerRow(
            <span
              className={`w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] flex items-center justify-center shrink-0 transition-colors duration-200 ${
                selectedRoutineItem
                  ? 'text-[#730217]'
                  : selectedRoutineChoice === NON_ROUTINE_CHOICE
                    ? 'text-[#64748B]'
                    : 'text-[#475569]'
              }`}
            >
              <Repeat
                className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                strokeWidth={2.1}
              />
            </span>,
            isID ? 'Pos Rutin' : 'Routine Item',
            selectedRoutineItem ? (
              <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                  {selectedRoutineItem.name}
                </p>
                <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#F1F5F9] text-[#475569] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                  {ROUTINE_FREQ_LABELS[selectedRoutineItem.frequency][language]}
                </span>
              </div>
            ) : selectedRoutineChoice === NON_ROUTINE_CHOICE ? (
              <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#475569] truncate">
                {isID ? 'Bukan Pos Rutin' : 'Non-Routine'}
              </p>
            ) : (
              <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#BF0B2C] truncate">
                {isID ? 'Pilih Pos Rutin' : 'Select Routine Item'}
              </p>
            ),
            () => setRoutineSheetOpen(true)
          )}

        {/* Sakelar Masuk Anggaran — Khusus Kategori Ber-Budget (Otomatis Terkunci saat Pos Rutin Dipilih) */}
        {isCategoryInBudget && (
          <div className="py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]">
            <div className="flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1">
              <span
                className={`w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] flex items-center justify-center shrink-0 transition-colors duration-200 ${
                  isIncludedInBudget ? 'text-[#730217]' : 'text-[#64748B]'
                }`}
              >
                <Target
                  className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                  strokeWidth={2.1}
                />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] leading-snug truncate">
                  {isID ? 'Masuk Anggaran' : 'Include in Budget'}
                </p>
                <p className="text-[calc(11*var(--u))] font-normal text-[#64748B] leading-snug truncate mt-[calc(1.5*var(--u))]">
                  {isBudgetToggleLocked
                    ? isID
                      ? 'Otomatis aktif dari Pos Rutin'
                      : 'Auto-included via Routine Item'
                    : isIncludedInBudget
                      ? isID
                        ? 'Memotong sisa anggaran bulan ini'
                        : 'Deducts from monthly budget'
                      : isID
                        ? 'Di luar anggaran, tetap masuk arus kas'
                        : 'Excluded from budget, stays in cash flow'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isIncludedInBudget}
              aria-label={isID ? 'Masuk Anggaran' : 'Include in Budget'}
              disabled={isBudgetToggleLocked}
              onClick={() => {
                if (isBudgetToggleLocked) return;
                if (isFieldFocused) blurActiveField();
                triggerHaptic(8);
                setExcludeFromBudget((prev) => !prev);
              }}
              className={`relative w-[calc(44*var(--u))] h-[calc(24*var(--u))] rounded-full p-[calc(2*var(--u))] shrink-0 transition-colors duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isIncludedInBudget ? 'bg-[#730217]' : 'bg-[#CBD5E1]'
              } ${isBudgetToggleLocked ? 'opacity-65 cursor-not-allowed' : 'active:scale-95'}`}
            >
              <span
                className={`block w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.18)] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                  isIncludedInBudget
                    ? 'translate-x-[calc(20*var(--u))]'
                    : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        )}

        {renderPickerRow(
          sourceWallet ? (
            renderWalletIcon(sourceWallet)
          ) : (
            <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#475569] flex items-center justify-center shrink-0">
              <Wallet className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
            </span>
          ),
          txType === 'transfer'
            ? isID
              ? 'Dari Wallet'
              : 'From Wallet'
            : t.catat.wallet,
          <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
            <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate tabular-nums">
              {sourceWallet ? (
                <>
                  <span>{sourceWallet.name} • </span>
                  <span className={isInsufficientBalance ? 'text-[#BF0B2C]' : ''}>
                    {formatIDR(sourceWallet.balance)}
                  </span>
                </>
              ) : (
                '-'
              )}
            </p>
            {sourceWallet && sourceWallet.id === primaryWalletId && (
              <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#F1F5F9] text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                {isID ? 'Utama' : 'Primary'}
              </span>
            )}
          </div>,
          () => setWalletSheetMode('source')
        )}

        {txType === 'transfer' &&
          targetWallet &&
          renderPickerRow(
            renderWalletIcon(targetWallet),
            isID ? 'Ke Wallet' : 'To Wallet',
            <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
              <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate tabular-nums">
                {targetWallet.name} • {formatIDR(targetWallet.balance)}
              </p>
              {targetWallet.id === primaryWalletId && (
                <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#F1F5F9] text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                  {isID ? 'Utama' : 'Primary'}
                </span>
              )}
            </div>,
            () => setWalletSheetMode('target')
          )}

        {renderPickerRow(
          <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#475569] flex items-center justify-center shrink-0">
            <Calendar className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
          </span>,
          t.catat.date,
          <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate tabular-nums">
            {formatReadableDate(dateISO, language)}
          </p>,
          () => setDateSheetOpen(true)
        )}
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
            autoCapitalize="words"
            value={note}
            onChange={(e) => setNote(formatNoteSmartCase(e.target.value))}
            placeholder={t.catat.notePlaceholder}
            className="w-full bg-transparent outline-none focus:outline-none text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] select-text"
          />
          {note.length > 0 && (
            <ClearFieldButton
              label={isID ? 'Hapus catatan' : 'Clear note'}
              onClick={() => {
                triggerHaptic(8);
                setNote('');
              }}
            />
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
              {isID ? 'Saldo Wallet Tidak Cukup' : 'Insufficient Wallet Balance'}
            </p>
            <p className="text-[calc(12*var(--u))] text-[#475569] leading-[1.45] mt-[calc(3*var(--u))]">
              {isID ? (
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
                <ClearFieldButton
                  label={isID ? 'Hapus pencarian' : 'Clear search'}
                  onClick={clearCategorySearch}
                />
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
            <div className={SHEET_LIST_CLS}>
              {filteredCategories.map((cat) => {
                const selected = cat.key === activeCategory?.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      if (cat.key !== selectedCategoryKey) {
                        setSelectedCategoryKey(cat.key);
                        setSelectedRoutineChoice(null);
                        setExcludeFromBudget(false);
                      }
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
                          {renderHighlightedText(cat.label[language], categoryQuery)}
                        </span>
                        {cat.isCustom && (
                          <span className="px-[calc(6*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-white text-[#475569] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                            {isID ? 'Kustom' : 'Custom'}
                          </span>
                        )}
                      </div>
                    </div>
                    {selected && <SelectedCheckBadge />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Bottom Sheet Pemilih Pos Rutin (Hybrid: Auto-Select 1 Pos + Wajib Opsi) */}
      <BottomSheet
        open={routineSheetOpen}
        onClose={() => setRoutineSheetOpen(false)}
        title={isID ? 'Pilih Pos Rutin' : 'Select Routine Item'}
        subtitle={activeCategory ? activeCategory.label[language] : undefined}
      >
        <div className="space-y-[calc(10*var(--u))] pb-[calc(4*var(--u))]">
          <div className={SHEET_LIST_CLS}>
            {matchingRoutineItems.map((item) => {
              const selected = selectedRoutineChoice === item.id;
              const estMonthly =
                Math.max(0, Math.round(item.amountPerCycle)) *
                ROUTINE_FREQ_MULTIPLIER[item.frequency];
              const liveSpent = transactions
                ? spentByRoutineId.get(item.id) || 0
                : Math.max(0, item.spentThisMonth);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setSelectedRoutineChoice(item.id);
                    setExcludeFromBudget(false);
                    setRoutineSheetOpen(false);
                  }}
                  className={`w-full px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:opacity-80 ${
                    selected ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                      <p
                        className={`text-[calc(13.5*var(--u))] font-semibold leading-snug truncate ${
                          selected ? 'text-[#730217]' : 'text-[#0F172A]'
                        }`}
                      >
                        {item.name}
                      </p>
                      <span
                        className={`px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0 ${
                          selected
                            ? 'bg-white text-[#730217]'
                            : 'bg-white text-[#475569]'
                        }`}
                      >
                        {ROUTINE_FREQ_LABELS[item.frequency][language]}
                      </span>
                    </div>
                    <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] truncate tabular-nums mt-[calc(2*var(--u))]">
                      {transactions
                        ? `${formatIDR(liveSpent)} / ${formatIDR(estMonthly)}`
                        : `${isID ? 'Estimasi' : 'Est.'} ${formatIDR(estMonthly)}/${isID ? 'bln' : 'mo'}`}
                    </p>
                  </div>
                  {selected && <SelectedCheckBadge />}
                </button>
              );
            })}
          </div>

          <div className={SHEET_LIST_CLS}>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setSelectedRoutineChoice(NON_ROUTINE_CHOICE);
                setRoutineSheetOpen(false);
              }}
              className={`w-full px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:opacity-80 ${
                selectedRoutineChoice === NON_ROUTINE_CHOICE
                  ? 'bg-[#F1F5F9]'
                  : 'bg-[#FAFAFA]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p
                  className={`text-[calc(13.5*var(--u))] font-semibold leading-snug ${
                    selectedRoutineChoice === NON_ROUTINE_CHOICE
                      ? 'text-[#730217]'
                      : 'text-[#0F172A]'
                  }`}
                >
                  {isID ? 'Bukan Pos Rutin' : 'Non-Routine'}
                </p>
                <p className="text-[calc(11.5*var(--u))] font-normal text-[#64748B] mt-[calc(2*var(--u))]">
                  {isID
                    ? 'Pengeluaran insidental, tidak masuk progres pos rutin.'
                    : 'One-off expense, not linked to routine progress.'}
                </p>
              </div>
              {selectedRoutineChoice === NON_ROUTINE_CHOICE && (
                <SelectedCheckBadge />
              )}
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Bottom Sheet Pemilih Wallet */}
      <BottomSheet
        open={walletSheetMode !== null}
        onClose={() => setWalletSheetMode(null)}
        title={t.catat.selectWallet}
      >
        <div className="max-h-[56dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]">
          <div className={SHEET_LIST_CLS}>
            {sortedWallets.map((w) => {
              const isTarget = walletSheetMode === 'target';
              const disabled = isTarget && w.id === sourceWallet?.id;
              const selected = isTarget
                ? w.id === targetWallet?.id
                : w.id === sourceWallet?.id;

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
                        const alt = sortedWallets.find((item) => item.id !== w.id);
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
                            selected && !disabled ? 'text-[#730217]' : 'text-[#0F172A]'
                          }`}
                        >
                          {w.name}
                        </p>
                        {w.id === primaryWalletId && (
                          <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-white text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                            {isID ? 'Utama' : 'Primary'}
                          </span>
                        )}
                      </div>
                      <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] truncate tabular-nums mt-[calc(1*var(--u))]">
                        {formatIDR(w.balance)}
                      </p>
                    </div>
                  </div>
                  {selected && !disabled && <SelectedCheckBadge />}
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
          <div className={SHEET_LIST_CLS}>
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
                    {active && <SelectedCheckBadge />}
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
        title={isID ? 'Konfirmasi' : 'Confirmation'}
        ariaLabel={isID ? 'Batalkan Pencatatan?' : 'Discard Recording?'}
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
              <div className="w-[calc(72*var(--u))] h-[calc(72*var(--u))] rounded-full bg-[#FAFAFA] text-[#730217] flex items-center justify-center">
                <AlertTriangle
                  className="w-[calc(34*var(--u))] h-[calc(34*var(--u))]"
                  strokeWidth={2}
                />
              </div>
            )}
          </div>

          <div className="space-y-[calc(6*var(--u))] px-[calc(8*var(--u))]">
            <h2 className="text-[calc(19*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] leading-tight">
              {isID ? 'Batalkan Pencatatan?' : 'Discard Recording?'}
            </h2>
            <p className="text-[calc(13*var(--u))] text-[#475569] leading-[1.45] max-w-[calc(300*var(--u))] mx-auto">
              {isID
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
              {isID ? 'Lanjutkan Mengisi' : 'Keep Editing'}
            </button>

            <button
              type="button"
              onClick={handleConfirmDiscard}
              className="h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
            >
              {isID ? 'Batalkan' : 'Discard'}
            </button>
          </div>
        </div>
      </BottomSheet>
    </form>
  );
};

export default CatatPage;
