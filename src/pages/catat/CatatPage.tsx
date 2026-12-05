import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  FileText,
  Fuel,
  HeartPulse,
  Home,
  Landmark,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Utensils,
  Wallet
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { AppLanguage, useAppLanguage } from '../../lib/language';
import {
  readContextPreference,
  triggerHaptic,
  writeContextPreference
} from '../../lib/context';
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
  iconBg: string;
  iconText: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export interface CatatPageProps {
  initialType?: TransactionTypeKey;
  wallets: MyKasWallet[];
  onSubmitTransaction: (input: NewTransactionInput) => Promise<void>;
  onDoneNavigate?: () => void;
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

export const SYSTEM_CATEGORIES: ReadonlyArray<CategoryOption> = [
  {
    key: 'food_drink',
    type: 'expense',
    label: { id: 'Makanan & Minuman', en: 'Food & Beverages' },
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: Utensils
  },
  {
    key: 'transport',
    type: 'expense',
    label: { id: 'Transportasi & BBM', en: 'Transport & Fuel' },
    iconBg: 'bg-[#730217]/10',
    iconText: 'text-[#730217]',
    Icon: Fuel
  },
  {
    key: 'shopping',
    type: 'expense',
    label: { id: 'Belanja Harian', en: 'Daily Shopping' },
    iconBg: 'bg-[#BF0B2C]/10',
    iconText: 'text-[#BF0B2C]',
    Icon: ShoppingBag
  },
  {
    key: 'bills',
    type: 'expense',
    label: { id: 'Tagihan & Listrik', en: 'Bills & Utilities' },
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: Home
  },
  {
    key: 'health',
    type: 'expense',
    label: { id: 'Kesehatan', en: 'Healthcare' },
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: HeartPulse
  },
  {
    key: 'salary',
    type: 'income',
    label: { id: 'Gaji & Tunjangan', en: 'Salary & Allowance' },
    iconBg: 'bg-[#059669]/10',
    iconText: 'text-[#059669]',
    Icon: CreditCard
  },
  {
    key: 'bonus',
    type: 'income',
    label: { id: 'Bonus & Freelance', en: 'Bonus & Freelance' },
    iconBg: 'bg-[#F28C0F]/15',
    iconText: 'text-[#D97706]',
    Icon: Sparkles
  }
] as const;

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

function getWalletIcon(kind: MyKasWallet['kind']) {
  if (kind === 'bank') return Landmark;
  if (kind === 'ewallet') return Smartphone;
  return Wallet;
}

export const CatatPage: React.FC<CatatPageProps> = ({
  initialType = 'expense',
  wallets,
  onSubmitTransaction,
  onDoneNavigate,
  onOverlayOpenChange
}) => {
  const { language, t } = useAppLanguage();

  const [txType, setTxType] = useState<TransactionTypeKey>(initialType);
  const [amountValue, setAmountValue] = useState<number>(0);
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<string>(() =>
    readContextPreference<string>('catat_last_category', 'food_drink')
  );
  const [selectedWalletId, setSelectedWalletId] = useState<string>(() =>
    readContextPreference<string>('catat_last_wallet', 'wallet-bca')
  );
  const [toWalletId, setToWalletId] = useState<string>('wallet-gopay');
  const [dateISO, setDateISO] = useState<string>(() => getTodayISO());
  const [note, setNote] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Bottom Sheets state
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [categoryQuery, setCategoryQuery] = useState('');
  const [walletSheetMode, setWalletSheetMode] = useState<
    'source' | 'target' | null
  >(null);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);

  // State transisi sukses
  const [savedRecord, setSavedRecord] = useState<NewTransactionInput | null>(
    null
  );

  useEffect(() => {
    setTxType(initialType);
    if (initialType === 'income') {
      setSelectedCategoryKey('salary');
    } else if (initialType === 'expense') {
      setSelectedCategoryKey('food_drink');
    }
  }, [initialType]);

  const openOverlay = (id: string, opener: () => void, closer: () => void) => {
    triggerHaptic(10);
    opener();
    onOverlayOpenChange?.(id, true, closer);
  };

  const closeOverlay = (id: string, closer: () => void) => {
    closer();
    onOverlayOpenChange?.(id, false, closer);
  };

  const handleSelectType = (nextType: TransactionTypeKey) => {
    if (nextType === txType) return;
    triggerHaptic(10);
    setSubmitError('');
    setTxType(nextType);
    if (nextType === 'income') {
      const currentCat = SYSTEM_CATEGORIES.find(
        (c) => c.key === selectedCategoryKey
      );
      if (!currentCat || currentCat.type !== 'income') {
        setSelectedCategoryKey('salary');
      }
    } else if (nextType === 'expense') {
      const currentCat = SYSTEM_CATEGORIES.find(
        (c) => c.key === selectedCategoryKey
      );
      if (!currentCat || currentCat.type !== 'expense') {
        setSelectedCategoryKey('food_drink');
      }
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

  const availableCategories = useMemo(() => {
    const targetType = txType === 'income' ? 'income' : 'expense';
    return SYSTEM_CATEGORIES.filter((c) => c.type === targetType);
  }, [txType]);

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
    return wallets.find((w) => w.id === selectedWalletId) || wallets[0];
  }, [wallets, selectedWalletId]);

  const targetWallet = useMemo(() => {
    return (
      wallets.find((w) => w.id === toWalletId && w.id !== sourceWallet?.id) ||
      wallets.find((w) => w.id !== sourceWallet?.id) ||
      wallets[0]
    );
  }, [wallets, toWalletId, sourceWallet?.id]);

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

  const resetForNextEntry = () => {
    triggerHaptic(10);
    setSavedRecord(null);
    setAmountValue(0);
    setNote('');
    setSubmitError('');
  };

  if (savedRecord) {
    return (
      <div className="animate-mk-enter py-[calc(12*var(--u))]">
        <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(22*var(--u))] border border-[#E5E7EB] text-center space-y-[calc(16*var(--u))]">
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
            <p className="text-[calc(25*var(--u))] font-bold text-[#730217] tracking-[-0.025em] mt-[calc(6*var(--u))]">
              {formatIDR(savedRecord.amount)}
            </p>
          </div>

          <div className="rounded-[calc(8*var(--u))] bg-[#F2F2F2] p-[calc(13*var(--u))] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))] text-left">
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
              <span className="font-semibold text-[#0F172A]">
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
                  onDoneNavigate();
                }}
                className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] text-[#0F172A] text-[calc(13*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
              >
                {language === 'id' ? 'Kembali ke Beranda' : 'Back to Home'}
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  const ActiveCatIcon = activeCategory.Icon;
  const SourceWalletIcon = sourceWallet
    ? getWalletIcon(sourceWallet.kind)
    : Wallet;
  const TargetWalletIcon = targetWallet
    ? getWalletIcon(targetWallet.kind)
    : Wallet;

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

  return (
    <form onSubmit={handleSubmit} className="space-y-[calc(12*var(--u))]">
      {/* 1. Segmented Control Jenis Transaksi */}
      <div className="bg-white p-[calc(4*var(--u))] rounded-[calc(10*var(--u))] border border-[#E5E7EB] grid grid-cols-3 gap-[calc(4*var(--u))]">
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
                active ? activeBg : 'text-[#64748B] hover:bg-[#F2F2F2]'
              }`}
            >
              <Icon className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* 2. Kartu Input Nominal Utama */}
      <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(15*var(--u))] border border-[#E5E7EB] space-y-[calc(10*var(--u))]">
        <label
          htmlFor="mk-amount-input"
          className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]"
        >
          {t.catat.amount}
        </label>

        <div
          className={`flex items-center gap-[calc(8*var(--u))] px-[calc(13*var(--u))] h-[calc(54*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] border transition-colors duration-[240ms] ${
            isInsufficientBalance
              ? 'border-[#BF0B2C]'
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
            className="w-full bg-transparent text-[calc(25*var(--u))] font-bold text-[#0F172A] placeholder:text-[#CBD5E1] tracking-[-0.025em]"
          />
          {amountValue > 0 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(6);
                setAmountValue(0);
              }}
              className="px-[calc(8*var(--u))] py-[calc(4*var(--u))] rounded-[calc(6*var(--u))] bg-white border border-[#E5E7EB] text-[#64748B] text-[calc(11*var(--u))] font-medium shrink-0 transition-transform duration-[240ms] active:scale-95"
            >
              Reset
            </button>
          )}
        </div>

        {isInsufficientBalance && sourceWallet && (
          <p className="text-[calc(11.5*var(--u))] font-medium text-[#BF0B2C]">
            {language === 'id'
              ? `Saldo ${sourceWallet.name} tidak mencukupi (tersedia ${formatIDR(sourceWallet.balance)})`
              : `Insufficient ${sourceWallet.name} balance (available ${formatIDR(sourceWallet.balance)})`}
          </p>
        )}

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
              className="flex-1 py-[calc(7*var(--u))] rounded-[calc(6*var(--u))] bg-[#F2F2F2] text-[#0F172A] text-[calc(11.5*var(--u))] font-semibold transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </section>

      {/* 3. Detail Kategori, Wallet & Tanggal */}
      <section className="bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(4*var(--u))] border border-[#E5E7EB] divide-y divide-[#F1F5F9]">
        {txType !== 'transfer' && (
          <button
            type="button"
            onClick={() =>
              openOverlay(
                'catat-category-sheet',
                () => {
                  setCategoryQuery('');
                  setCategorySheetOpen(true);
                },
                () => setCategorySheetOpen(false)
              )
            }
            className="w-full py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
          >
            <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
              <span
                className={`w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] ${activeCategory.iconBg} ${activeCategory.iconText} flex items-center justify-center shrink-0`}
              >
                <ActiveCatIcon className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
              </span>
              <div className="min-w-0">
                <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
                  {t.catat.category}
                </p>
                <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                  {activeCategory.label[language]}
                </p>
              </div>
            </div>
            <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            openOverlay(
              'catat-wallet-sheet',
              () => setWalletSheetMode('source'),
              () => setWalletSheetMode(null)
            )
          }
          className="w-full py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
        >
          <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
            <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217]/10 text-[#730217] flex items-center justify-center shrink-0">
              <SourceWalletIcon className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
            </span>
            <div className="min-w-0">
              <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
                {txType === 'transfer'
                  ? language === 'id'
                    ? 'Dari Wallet'
                    : 'From Wallet'
                  : t.catat.wallet}
              </p>
              <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                {sourceWallet
                  ? `${sourceWallet.name} • ${formatIDR(sourceWallet.balance)}`
                  : '-'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
        </button>

        {txType === 'transfer' && targetWallet && (
          <button
            type="button"
            onClick={() =>
              openOverlay(
                'catat-target-wallet-sheet',
                () => setWalletSheetMode('target'),
                () => setWalletSheetMode(null)
              )
            }
            className="w-full py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
          >
            <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
              <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#F28C0F]/15 text-[#D97706] flex items-center justify-center shrink-0">
                <TargetWalletIcon className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
              </span>
              <div className="min-w-0">
                <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
                  {language === 'id' ? 'Ke Wallet Tujuan' : 'To Target Wallet'}
                </p>
                <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                  {targetWallet.name} • {formatIDR(targetWallet.balance)}
                </p>
              </div>
            </div>
            <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            openOverlay(
              'catat-date-sheet',
              () => setDateSheetOpen(true),
              () => setDateSheetOpen(false)
            )
          }
          className="w-full py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
        >
          <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
            <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] text-[#475569] flex items-center justify-center shrink-0">
              <Calendar className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
            </span>
            <div className="min-w-0">
              <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
                {t.catat.date}
              </p>
              <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                {formatReadableDate(dateISO, language)}
              </p>
            </div>
          </div>
          <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
        </button>
      </section>

      {/* 4. Catatan Opsional */}
      <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(14*var(--u))] border border-[#E5E7EB] space-y-[calc(8*var(--u))]">
        <label
          htmlFor="mk-note-input"
          className="flex items-center gap-[calc(6*var(--u))] text-[calc(11.5*var(--u))] font-medium text-[#64748B]"
        >
          <FileText className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" />
          <span>{t.catat.note}</span>
        </label>
        <div className="px-[calc(12*var(--u))] py-[calc(9.5*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
          <input
            id="mk-note-input"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.catat.notePlaceholder}
            className="w-full bg-transparent text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
          />
        </div>
      </section>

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
        className={`w-full h-[calc(48*var(--u))] rounded-[calc(10*var(--u))] text-[calc(14*var(--u))] font-semibold transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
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
        onClose={() =>
          closeOverlay('catat-category-sheet', () =>
            setCategorySheetOpen(false)
          )
        }
        title={t.catat.selectCategory}
        fixedHeight
        heightValue="74dvh"
        headerExtra={
          <div className="space-y-[calc(8*var(--u))]">
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
              <Search className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] text-[#64748B] shrink-0" />
              <input
                type="text"
                value={categoryQuery}
                onChange={(e) => setCategoryQuery(e.target.value)}
                placeholder={t.common.search}
                className="w-full bg-transparent text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
              />
            </div>
            <p className="text-[calc(11*var(--u))] font-medium text-[#64748B]">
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
          <div className="space-y-[calc(8*var(--u))]">
            {filteredCategories.map((cat) => {
              const IconComp = cat.Icon;
              const selected = cat.key === activeCategory.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setSelectedCategoryKey(cat.key);
                    closeOverlay('catat-category-sheet', () =>
                      setCategorySheetOpen(false)
                    );
                  }}
                  className={`w-full p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] border flex items-center justify-between transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] ${
                    selected
                      ? 'border-[#730217] bg-[#730217]/[0.05]'
                      : 'border-[#E5E7EB] bg-white'
                  }`}
                >
                  <div className="flex items-center gap-[calc(11*var(--u))]">
                    <span
                      className={`w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] ${cat.iconBg} ${cat.iconText} flex items-center justify-center`}
                    >
                      <IconComp className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                    </span>
                    <span className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                      {renderHighlightedText(
                        cat.label[language],
                        categoryQuery
                      )}
                    </span>
                  </div>
                  {selected && (
                    <Check className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#730217]" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* Bottom Sheet Pemilih Wallet */}
      <BottomSheet
        open={walletSheetMode !== null}
        onClose={() =>
          closeOverlay(
            walletSheetMode === 'target'
              ? 'catat-target-wallet-sheet'
              : 'catat-wallet-sheet',
            () => setWalletSheetMode(null)
          )
        }
        title={t.catat.selectWallet}
      >
        <div className="space-y-[calc(8*var(--u))]">
          {wallets.map((w) => {
            const IconComp = getWalletIcon(w.kind);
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
                      const alt = wallets.find((item) => item.id !== w.id);
                      if (alt) setToWalletId(alt.id);
                    }
                  }
                  closeOverlay(
                    isTarget
                      ? 'catat-target-wallet-sheet'
                      : 'catat-wallet-sheet',
                    () => setWalletSheetMode(null)
                  );
                }}
                className={`w-full p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] border flex items-center justify-between transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] ${
                  disabled
                    ? 'opacity-45 border-[#E5E7EB] bg-[#F2F2F2] cursor-not-allowed'
                    : selected
                      ? 'border-[#730217] bg-[#730217]/[0.05]'
                      : 'border-[#E5E7EB] bg-white'
                }`}
              >
                <div className="flex items-center gap-[calc(11*var(--u))]">
                  <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217]/10 text-[#730217] flex items-center justify-center">
                    <IconComp className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                  </span>
                  <div className="text-left">
                    <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                      {w.name}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] text-[#64748B]">
                      {formatIDR(w.balance)}
                    </p>
                  </div>
                </div>

                {selected && !disabled && (
                  <Check className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#730217]" />
                )}
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {/* Bottom Sheet Pemilih Tanggal */}
      <BottomSheet
        open={dateSheetOpen}
        onClose={() =>
          closeOverlay('catat-date-sheet', () => setDateSheetOpen(false))
        }
        title={t.catat.date}
      >
        <div className="space-y-[calc(8*var(--u))]">
          {datePresets.map((item) => {
            const active = dateISO === item.iso;
            return (
              <button
                key={item.iso}
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setDateISO(item.iso);
                  closeOverlay('catat-date-sheet', () =>
                    setDateSheetOpen(false)
                  );
                }}
                className={`w-full px-[calc(13*var(--u))] py-[calc(12*var(--u))] rounded-[calc(8*var(--u))] border flex items-center justify-between transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] ${
                  active
                    ? 'border-[#730217] bg-[#730217]/[0.05] text-[#730217] font-semibold'
                    : 'border-[#E5E7EB] bg-white text-[#0F172A]'
                }`}
              >
                <span className="text-[calc(13.5*var(--u))]">{item.label}</span>
                <span className="text-[calc(11.5*var(--u))] text-[#64748B]">
                  {item.iso}
                </span>
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </form>
  );
};

export default CatatPage;
