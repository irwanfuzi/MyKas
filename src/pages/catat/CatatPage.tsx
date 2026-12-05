import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  Calendar,
  Check,
  ChevronRight,
  Fuel,
  HeartPulse,
  Home,
  Landmark,
  Receipt,
  Search,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Utensils,
  Wallet,
  X
} from 'lucide-react';
import { useAppLanguage } from '../../lib/language';
import { triggerHaptic } from '../../lib/context';
import { MyKasTransaction, MyKasWallet } from '../../types/finance';

export type CatatTxType = 'expense' | 'income' | 'transfer';

export interface CatatCategoryOption {
  key: string;
  type: 'expense' | 'income';
  label: { id: string; en: string };
}

export interface CatatSubmitPayload {
  type: CatatTxType;
  amount: number;
  walletId: string;
  targetWalletId?: string;
  categoryKey: string;
  categoryLabel: { id: string; en: string };
  dateISO: string;
  note: string;
}

export interface CatatPageProps {
  wallets: MyKasWallet[];
  initialType?: CatatTxType;
  onBack?: () => void;
  onSubmitTransaction?: (payload: CatatSubmitPayload) => Promise<void> | void;
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const DEFAULT_CATEGORIES: CatatCategoryOption[] = [
  { key: 'food_drink', type: 'expense', label: { id: 'Makan & Minum', en: 'Food & Drink' } },
  { key: 'transport', type: 'expense', label: { id: 'Transportasi', en: 'Transport' } },
  { key: 'shopping', type: 'expense', label: { id: 'Belanja', en: 'Shopping' } },
  { key: 'bills', type: 'expense', label: { id: 'Tagihan & Utilitas', en: 'Bills & Utilities' } },
  { key: 'health', type: 'expense', label: { id: 'Kesehatan', en: 'Health' } },
  { key: 'other_expense', type: 'expense', label: { id: 'Lainnya', en: 'Others' } },
  { key: 'salary', type: 'income', label: { id: 'Gaji', en: 'Salary' } },
  { key: 'bonus', type: 'income', label: { id: 'Bonus & Komisi', en: 'Bonus & Commission' } },
  { key: 'other_income', type: 'income', label: { id: 'Pemasukan Lainnya', en: 'Other Income' } }
];

function getTodayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatNumberID(num: number): string {
  if (!num) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
}

function formatIDRCompact(amount: number): string {
  return (
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount)
  );
}

function getCategoryIcon(categoryKey: string) {
  switch (categoryKey) {
    case 'food_drink':
      return Utensils;
    case 'shopping':
      return ShoppingCart;
    case 'transport':
      return Fuel;
    case 'bills':
      return Home;
    case 'health':
      return HeartPulse;
    case 'salary':
      return ArrowDown;
    case 'bonus':
      return Sparkles;
    default:
      return Receipt;
  }
}

function getWalletIcon(kind: MyKasWallet['kind']) {
  switch (kind) {
    case 'bank':
      return Landmark;
    case 'ewallet':
      return Smartphone;
    default:
      return Wallet;
  }
}

function highlightMatch(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-[#F28C0F]/25 text-[#0F172A] rounded-[2px] px-[1px]">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export const CatatPage: React.FC<CatatPageProps> = ({
  wallets,
  initialType = 'expense',
  onBack,
  onSubmitTransaction,
  onOverlayOpenChange
}) => {
  const { language } = useAppLanguage();

  const [txType, setTxType] = useState<CatatTxType>(initialType);
  const [rawAmount, setRawAmount] = useState<string>('');
  const [selectedWalletId, setSelectedWalletId] = useState<string>(
    wallets[0]?.id || ''
  );
  const [targetWalletId, setTargetWalletId] = useState<string>(
    wallets[1]?.id || ''
  );
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<string>(
    initialType === 'income' ? 'salary' : 'food_drink'
  );
  const [dateISO, setDateISO] = useState<string>(getTodayISO);
  const [note, setNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  // Bottom Sheet State (Fixed Height + Suggestion Search + Drag-to-Dismiss)
  const [activeSheet, setActiveSheet] = useState<
    null | 'wallet' | 'target_wallet' | 'category'
  >(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dragY, setDragY] = useState(0);
  const dragStartYRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!selectedWalletId && wallets[0]?.id) {
      setSelectedWalletId(wallets[0].id);
    }
    if (!targetWalletId && wallets[1]?.id) {
      setTargetWalletId(wallets[1].id);
    }
  }, [wallets, selectedWalletId, targetWalletId]);

  const numericAmount = useMemo(() => {
    const digits = rawAmount.replace(/\D/g, '');
    return digits ? Number(digits) : 0;
  }, [rawAmount]);

  const selectedWallet = useMemo(
    () => wallets.find((w) => w.id === selectedWalletId) || wallets[0],
    [wallets, selectedWalletId]
  );

  const targetWallet = useMemo(
    () => wallets.find((w) => w.id === targetWalletId),
    [wallets, targetWalletId]
  );

  const availableCategories = useMemo(
    () =>
      DEFAULT_CATEGORIES.filter((c) =>
        txType === 'income' ? c.type === 'income' : c.type === 'expense'
      ),
    [txType]
  );

  const selectedCategory = useMemo(
    () =>
      availableCategories.find((c) => c.key === selectedCategoryKey) ||
      availableCategories[0],
    [availableCategories, selectedCategoryKey]
  );

  const openSheet = (type: 'wallet' | 'target_wallet' | 'category') => {
    triggerHaptic(10);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setSearchQuery('');
    setDragY(0);
    setActiveSheet(type);
    requestAnimationFrame(() => setSheetVisible(true));
    onOverlayOpenChange?.(`catat-sheet-${type}`, true, closeSheet);
  };

  const closeSheet = () => {
    setSheetVisible(false);
    setDragY(0);
    if (activeSheet) {
      onOverlayOpenChange?.(`catat-sheet-${activeSheet}`, false, closeSheet);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setActiveSheet(null);
    }, 440);
  };

  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    if (delta > 0) {
      setDragY(delta);
    }
  };

  const handleSheetPointerUp = () => {
    if (dragStartYRef.current === null) return;
    dragStartYRef.current = null;
    if (dragY > 90) {
      triggerHaptic(8);
      closeSheet();
    } else {
      setDragY(0);
    }
  };

  const handleSwitchType = (nextType: CatatTxType) => {
    triggerHaptic(10);
    setTxType(nextType);
    if (nextType === 'income') {
      setSelectedCategoryKey('salary');
    } else if (nextType === 'expense') {
      setSelectedCategoryKey('food_drink');
    }
  };

  const handleAmountChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 12);
    setRawAmount(digits ? formatNumberID(Number(digits)) : '');
  };

  const validationError = useMemo(() => {
    if (numericAmount <= 0) {
      return language === 'id'
        ? 'Masukkan nominal lebih dari Rp 0'
        : 'Enter an amount greater than Rp 0';
    }
    if (!selectedWallet) {
      return language === 'id'
        ? 'Pilih dompet terlebih dahulu'
        : 'Please select a wallet';
    }
    if (txType === 'transfer') {
      if (!targetWallet) {
        return language === 'id'
          ? 'Pilih dompet tujuan'
          : 'Please select a destination wallet';
      }
      if (targetWallet.id === selectedWallet.id) {
        return language === 'id'
          ? 'Dompet asal dan tujuan tidak boleh sama'
          : 'Source and destination wallet must differ';
      }
    }
    return null;
  }, [numericAmount, selectedWallet, targetWallet, txType, language]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validationError || isSubmitting || !selectedWallet) return;

    triggerHaptic(14);
    setIsSubmitting(true);

    try {
      await onSubmitTransaction?.({
        type: txType,
        amount: numericAmount,
        walletId: selectedWallet.id,
        targetWalletId: txType === 'transfer' ? targetWallet?.id : undefined,
        categoryKey:
          txType === 'transfer'
            ? 'transfer'
            : selectedCategory?.key || 'other_expense',
        categoryLabel:
          txType === 'transfer'
            ? { id: 'Transfer Dompet', en: 'Wallet Transfer' }
            : selectedCategory?.label || { id: 'Lainnya', en: 'Others' },
        dateISO,
        note: note.trim()
      });

      setShowSuccess(true);
      setRawAmount('');
      setNote('');
      window.setTimeout(() => {
        setShowSuccess(false);
        onBack?.();
      }, 650);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredWallets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return wallets.filter((w) => {
      if (activeSheet === 'target_wallet' && w.id === selectedWalletId) {
        return false;
      }
      if (!q) return true;
      return w.name.toLowerCase().includes(q);
    });
  }, [wallets, searchQuery, activeSheet, selectedWalletId]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableCategories.filter((c) => {
      if (!q) return true;
      return (
        c.label.id.toLowerCase().includes(q) ||
        c.label.en.toLowerCase().includes(q)
      );
    });
  }, [availableCategories, searchQuery]);

  const CategoryIconComp = selectedCategory
    ? getCategoryIcon(selectedCategory.key)
    : Receipt;
  const SelectedWalletIcon = selectedWallet
    ? getWalletIcon(selectedWallet.kind)
    : Wallet;
  const TargetWalletIcon = targetWallet
    ? getWalletIcon(targetWallet.kind)
    : Wallet;

  return (
    <div className="min-h-screen bg-[#F2F2F2] pb-[calc(28*var(--u))]">
      {/* App Header Solid Primary Maroon (#730217) */}
      <header
        style={{ paddingTop: 'calc(12 * var(--u) + var(--sat))' }}
        className="bg-[#730217] text-white px-[calc(16*var(--u))] pb-[calc(16*var(--u))] sticky top-0 z-20"
      >
        <div className="flex items-center gap-[calc(10*var(--u))]">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onBack();
              }}
              aria-label={language === 'id' ? 'Kembali' : 'Back'}
              className="w-[calc(32*var(--u))] h-[calc(32*var(--u))] -ml-[calc(6*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-center text-white transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
            >
              <ArrowLeft
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                strokeWidth={2.2}
              />
            </button>
          )}
          <h1 className="text-[calc(16*var(--u))] font-semibold tracking-[-0.015em] leading-none">
            {language === 'id' ? 'Catat Transaksi' : 'Record Transaction'}
          </h1>
        </div>

        {/* Segmented Control Jenis Transaksi */}
        <div className="mt-[calc(14*var(--u))] bg-white/12 p-[calc(3*var(--u))] rounded-[calc(8*var(--u))] grid grid-cols-3 gap-[calc(3*var(--u))]">
          {(
            [
              { key: 'expense', id: 'Pengeluaran', en: 'Expense' },
              { key: 'income', id: 'Pemasukan', en: 'Income' },
              { key: 'transfer', id: 'Transfer', en: 'Transfer' }
            ] as const
          ).map((tab) => {
            const active = txType === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSwitchType(tab.key)}
                className={`py-[calc(7*var(--u))] rounded-[calc(6*var(--u))] text-[calc(11.5*var(--u))] font-semibold transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
                  active
                    ? 'bg-white text-[#730217]'
                    : 'bg-transparent text-white/85'
                }`}
              >
                {tab[language]}
              </button>
            );
          })}
        </div>
      </header>

      <form
        onSubmit={handleSubmit}
        className="px-[calc(16*var(--u))] mt-[calc(14*var(--u))] space-y-[calc(12*var(--u))]"
      >
        {/* Kartu Nominal */}
        <section className="bg-white rounded-[calc(10*var(--u))] border border-[#E5E7EB] px-[calc(14*var(--u))] py-[calc(12*var(--u))]">
          <label
            htmlFor="catat-nominal-input"
            className="block text-[calc(11*var(--u))] font-medium text-[#64748B]"
          >
            {language === 'id' ? 'Nominal' : 'Amount'}
          </label>
          <div className="mt-[calc(6*var(--u))] flex items-baseline gap-[calc(6*var(--u))] pb-[calc(6*var(--u))] border-b border-[#E5E7EB] focus-within:border-[#730217] transition-colors duration-[240ms]">
            <span className="text-[calc(18*var(--u))] font-semibold text-[#64748B] shrink-0">
              Rp
            </span>
            <input
              id="catat-nominal-input"
              type="text"
              inputMode="numeric"
              placeholder="0"
              value={rawAmount}
              onChange={(e) => handleAmountChange(e.target.value)}
              className="w-full bg-transparent text-[calc(26*var(--u))] font-bold tracking-[-0.025em] text-[#0F172A] placeholder:text-[#CBD5E1]"
            />
          </div>

          {/* Preset Nominal Cepat */}
          <div className="mt-[calc(10*var(--u))] flex items-center gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar">
            {[25000, 50000, 100000, 250000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setRawAmount(formatNumberID(preset));
                }}
                className="px-[calc(9*var(--u))] py-[calc(4.5*var(--u))] rounded-[calc(6*var(--u))] bg-[#F2F2F2] text-[#334155] text-[calc(11*var(--u))] font-medium shrink-0 transition-transform duration-[240ms] active:scale-95"
              >
                {formatIDRCompact(preset)}
              </button>
            ))}
          </div>
        </section>

        {/* Kartu Detail Dompet & Kategori */}
        <section className="bg-white rounded-[calc(10*var(--u))] border border-[#E5E7EB] divide-y divide-[#F1F5F9]">
          {/* Dompet Asal */}
          <button
            type="button"
            onClick={() => openSheet('wallet')}
            className="w-full px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[240ms] active:scale-[0.99]"
          >
            <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
              <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217]/10 text-[#730217] flex items-center justify-center shrink-0">
                <SelectedWalletIcon
                  className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                  strokeWidth={2}
                />
              </span>
              <div className="min-w-0">
                <p className="text-[calc(10.5*var(--u))] font-medium text-[#64748B] leading-none">
                  {txType === 'transfer'
                    ? language === 'id'
                      ? 'Dari Dompet'
                      : 'From Wallet'
                    : language === 'id'
                      ? 'Dompet'
                      : 'Wallet'}
                </p>
                <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] truncate mt-[calc(3*var(--u))]">
                  {selectedWallet
                    ? `${selectedWallet.name} • ${formatIDRCompact(selectedWallet.balance)}`
                    : language === 'id'
                      ? 'Pilih Dompet'
                      : 'Select Wallet'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
          </button>

          {/* Dompet Tujuan (Khusus Transfer) atau Kategori */}
          {txType === 'transfer' ? (
            <button
              type="button"
              onClick={() => openSheet('target_wallet')}
              className="w-full px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[240ms] active:scale-[0.99]"
            >
              <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-[#F28C0F]/15 text-[#D97706] flex items-center justify-center shrink-0">
                  <TargetWalletIcon
                    className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                    strokeWidth={2}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[calc(10.5*var(--u))] font-medium text-[#64748B] leading-none">
                    {language === 'id' ? 'Ke Dompet' : 'To Wallet'}
                  </p>
                  <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] truncate mt-[calc(3*var(--u))]">
                    {targetWallet
                      ? `${targetWallet.name} • ${formatIDRCompact(targetWallet.balance)}`
                      : language === 'id'
                        ? 'Pilih Dompet Tujuan'
                        : 'Select Destination'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openSheet('category')}
              className="w-full px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[240ms] active:scale-[0.99]"
            >
              <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                <span
                  className={`w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-center shrink-0 ${
                    txType === 'income'
                      ? 'bg-[#059669]/10 text-[#059669]'
                      : 'bg-[#BF0B2C]/10 text-[#BF0B2C]'
                  }`}
                >
                  <CategoryIconComp
                    className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                    strokeWidth={2}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[calc(10.5*var(--u))] font-medium text-[#64748B] leading-none">
                    {language === 'id' ? 'Kategori' : 'Category'}
                  </p>
                  <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] truncate mt-[calc(3*var(--u))]">
                    {selectedCategory?.label[language]}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0" />
            </button>
          )}

          {/* Tanggal */}
          <div className="px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
            <div className="flex items-center gap-[calc(10*var(--u))] min-w-0 flex-1">
              <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] text-[#475569] flex items-center justify-center shrink-0">
                <Calendar
                  className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
                  strokeWidth={2}
                />
              </span>
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="catat-date-input"
                  className="block text-[calc(10.5*var(--u))] font-medium text-[#64748B] leading-none"
                >
                  {language === 'id' ? 'Tanggal' : 'Date'}
                </label>
                <input
                  id="catat-date-input"
                  type="date"
                  value={dateISO}
                  onChange={(e) => setDateISO(e.target.value)}
                  className="w-full bg-transparent text-[calc(13*var(--u))] font-semibold text-[#0F172A] mt-[calc(3*var(--u))]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Kartu Catatan */}
        <section className="bg-white rounded-[calc(10*var(--u))] border border-[#E5E7EB] px-[calc(14*var(--u))] py-[calc(11*var(--u))]">
          <label
            htmlFor="catat-note-input"
            className="block text-[calc(11*var(--u))] font-medium text-[#64748B]"
          >
            {language === 'id' ? 'Catatan (Opsional)' : 'Note (Optional)'}
          </label>
          <input
            id="catat-note-input"
            type="text"
            maxLength={80}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              language === 'id'
                ? 'Contoh: Makan siang bersama tim'
                : 'Example: Team lunch'
            }
            className="w-full mt-[calc(6*var(--u))] px-[calc(10*var(--u))] py-[calc(9*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] border border-transparent focus:border-[#730217] focus:bg-white text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] transition-colors duration-[240ms]"
          />
        </section>

        {/* Tombol Simpan Solid Primary Maroon */}
        <div className="pt-[calc(4*var(--u))]">
          <button
            type="submit"
            disabled={Boolean(validationError) || isSubmitting}
            className={`w-full py-[calc(12.5*var(--u))] rounded-[calc(10*var(--u))] text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              showSuccess
                ? 'bg-[#059669] text-white'
                : validationError || isSubmitting
                  ? 'bg-[#CBD5E1] text-white cursor-not-allowed'
                  : 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.98]'
            }`}
          >
            {showSuccess ? (
              <>
                <Check
                  className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]"
                  strokeWidth={2.6}
                />
                <span>
                  {language === 'id' ? 'Tersimpan!' : 'Saved!'}
                </span>
              </>
            ) : (
              <span>
                {isSubmitting
                  ? language === 'id'
                    ? 'Menyimpan...'
                    : 'Saving...'
                  : language === 'id'
                    ? 'Simpan Transaksi'
                    : 'Save Transaction'}
              </span>
            )}
          </button>
        </div>
      </form>

      {/* Bottom Sheet Native (Fixed Height + Suggestion Search + Drag-to-Dismiss) */}
      {activeSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div
            onClick={closeSheet}
            className={`absolute inset-0 bg-black/40 transition-opacity duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              sheetVisible ? 'opacity-100' : 'opacity-0'
            }`}
          />

          <div
            style={{
              transform: sheetVisible
                ? `translate3d(0, ${dragY}px, 0)`
                : 'translate3d(0, 100%, 0)',
              transition:
                dragY > 0
                  ? 'none'
                  : 'transform 400ms cubic-bezier(0.22, 1, 0.36, 1)'
            }}
            className="relative w-full max-w-[680px] h-[72vh] bg-white rounded-t-[calc(16*var(--u))] flex flex-col overflow-hidden"
          >
            {/* Area Handle Drag-to-Dismiss */}
            <div
              onPointerDown={handleSheetPointerDown}
              onPointerMove={handleSheetPointerMove}
              onPointerUp={handleSheetPointerUp}
              onPointerCancel={handleSheetPointerUp}
              className="pt-[calc(10*var(--u))] pb-[calc(8*var(--u))] px-[calc(16*var(--u))] touch-none select-none cursor-grab"
            >
              <div className="w-[calc(36*var(--u))] h-[calc(4*var(--u))] rounded-full bg-[#CBD5E1] mx-auto mb-[calc(10*var(--u))]" />
              <div className="flex items-center justify-between">
                <h2 className="text-[calc(15*var(--u))] font-semibold text-[#0F172A]">
                  {activeSheet === 'category'
                    ? language === 'id'
                      ? 'Pilih Kategori'
                      : 'Select Category'
                    : activeSheet === 'target_wallet'
                      ? language === 'id'
                        ? 'Pilih Dompet Tujuan'
                        : 'Select Destination Wallet'
                      : language === 'id'
                        ? 'Pilih Dompet'
                        : 'Select Wallet'}
                </h2>
                <button
                  type="button"
                  onClick={closeSheet}
                  aria-label={language === 'id' ? 'Tutup' : 'Close'}
                  className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] text-[#475569] flex items-center justify-center active:scale-90 transition-transform"
                >
                  <X className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]" />
                </button>
              </div>
            </div>

            {/* Kolom Suggestion Search (Dikecualikan dari drag-to-dismiss) */}
            <div className="px-[calc(16*var(--u))] pb-[calc(10*var(--u))]">
              <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(11*var(--u))] py-[calc(8.5*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
                <Search className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#64748B] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    language === 'id' ? 'Cari...' : 'Search...'
                  }
                  className="w-full bg-transparent text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-[#94A3B8] active:scale-90"
                  >
                    <X className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
                  </button>
                )}
              </div>
              <p className="text-[calc(10.5*var(--u))] text-[#64748B] mt-[calc(6*var(--u))]">
                {activeSheet === 'category'
                  ? language === 'id'
                    ? `${filteredCategories.length} kategori ditemukan`
                    : `${filteredCategories.length} categories found`
                  : language === 'id'
                    ? `${filteredWallets.length} dompet ditemukan`
                    : `${filteredWallets.length} wallets found`}
              </p>
            </div>

            {/* Daftar Scroll Fleksibel (Fixed Height) */}
            <div className="flex-1 overflow-y-auto px-[calc(16*var(--u))] pb-[calc(20*var(--u))] space-y-[calc(6*var(--u))]">
              {activeSheet === 'category' ? (
                filteredCategories.length === 0 ? (
                  <p className="text-center text-[calc(12.5*var(--u))] text-[#94A3B8] py-[calc(32*var(--u))]">
                    {language === 'id'
                      ? 'Kategori tidak ditemukan.'
                      : 'No category found.'}
                  </p>
                ) : (
                  filteredCategories.map((cat) => {
                    const IconComp = getCategoryIcon(cat.key);
                    const isSelected = cat.key === selectedCategoryKey;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          setSelectedCategoryKey(cat.key);
                          closeSheet();
                        }}
                        className={`w-full px-[calc(12*var(--u))] py-[calc(10*var(--u))] rounded-[calc(8*var(--u))] border flex items-center justify-between transition-transform duration-[240ms] active:scale-[0.98] ${
                          isSelected
                            ? 'bg-[#730217]/[0.06] border-[#730217]'
                            : 'bg-white border-[#E5E7EB]'
                        }`}
                      >
                        <div className="flex items-center gap-[calc(10*var(--u))]">
                          <span className="w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] text-[#730217] flex items-center justify-center">
                            <IconComp className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]" />
                          </span>
                          <span className="text-[calc(13*var(--u))] font-semibold text-[#0F172A]">
                            {highlightMatch(cat.label[language], searchQuery)}
                          </span>
                        </div>
                        {isSelected && (
                          <Check className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#730217]" />
                        )}
                      </button>
                    );
                  })
                )
              ) : filteredWallets.length === 0 ? (
                <p className="text-center text-[calc(12.5*var(--u))] text-[#94A3B8] py-[calc(32*var(--u))]">
                  {language === 'id'
                    ? 'Dompet tidak ditemukan.'
                    : 'No wallet found.'}
                </p>
              ) : (
                filteredWallets.map((w) => {
                  const WIcon = getWalletIcon(w.kind);
                  const isSelected =
                    activeSheet === 'target_wallet'
                      ? w.id === targetWalletId
                      : w.id === selectedWalletId;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        if (activeSheet === 'target_wallet') {
                          setTargetWalletId(w.id);
                        } else {
                          setSelectedWalletId(w.id);
                        }
                        closeSheet();
                      }}
                      className={`w-full px-[calc(12*var(--u))] py-[calc(10*var(--u))] rounded-[calc(8*var(--u))] border flex items-center justify-between transition-transform duration-[240ms] active:scale-[0.98] ${
                        isSelected
                          ? 'bg-[#730217]/[0.06] border-[#730217]'
                          : 'bg-white border-[#E5E7EB]'
                      }`}
                    >
                      <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                        <span className="w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] text-[#730217] flex items-center justify-center shrink-0">
                          <WIcon className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]" />
                        </span>
                        <div className="text-left min-w-0">
                          <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] truncate">
                            {highlightMatch(w.name, searchQuery)}
                          </p>
                          <p className="text-[calc(11*var(--u))] text-[#64748B]">
                            {formatIDRCompact(w.balance)}
                          </p>
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#730217] shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CatatPage;
