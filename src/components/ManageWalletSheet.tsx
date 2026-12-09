import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Landmark,
  Smartphone,
  Tag,
  TrendingUp,
  Wallet,
  X
} from 'lucide-react';
import BottomSheet from './BottomSheet';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';
import { MyKasWallet, WalletKind } from '../types/finance';

export type WalletCategoryKey =
  | 'daily_needs'
  | 'food'
  | 'transport'
  | 'bills'
  | 'shopping'
  | 'entertainment'
  | 'savings'
  | 'emergency_fund'
  | 'education'
  | 'health'
  | 'business'
  | 'investment'
  | 'other';

export interface WalletEditableData extends MyKasWallet {
  category?: WalletCategoryKey | string | null;
  providerName?: string | null;
}

export interface ManageWalletSheetProps {
  open: boolean;
  onClose: () => void;
  editingWallet: WalletEditableData | null;
  onSave: (params: {
    id?: string;
    name: string;
    kind: WalletKind;
    balance: number;
    category?: WalletCategoryKey | string | null;
    providerName?: string | null;
  }) => Promise<void>;
}

const WALLET_KINDS: ReadonlyArray<{
  key: WalletKind;
  label: { id: string; en: string };
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    key: 'bank',
    label: { id: 'Bank', en: 'Bank' },
    Icon: Landmark
  },
  {
    key: 'ewallet',
    label: { id: 'E-Wallet', en: 'E-Wallet' },
    Icon: Smartphone
  },
  {
    key: 'cash',
    label: { id: 'Tunai', en: 'Cash' },
    Icon: Wallet
  },
  {
    key: 'investment',
    label: { id: 'Investasi', en: 'Investment' },
    Icon: TrendingUp
  }
];

const WALLET_CATEGORY_OPTIONS: ReadonlyArray<{
  key: WalletCategoryKey;
  label: { id: string; en: string };
  desc: { id: string; en: string };
}> = [
  {
    key: 'daily_needs',
    label: { id: 'Kebutuhan Harian', en: 'Daily Needs' },
    desc: { id: 'Pengeluaran sehari-hari', en: 'Everyday expenses' }
  },
  {
    key: 'food',
    label: { id: 'Makanan', en: 'Food' },
    desc: {
      id: 'Makan dan kebutuhan konsumsi',
      en: 'Meals and daily consumption'
    }
  },
  {
    key: 'transport',
    label: { id: 'Transportasi', en: 'Transport' },
    desc: {
      id: 'BBM, parkir, dan transportasi',
      en: 'Fuel, parking, and commuting'
    }
  },
  {
    key: 'bills',
    label: { id: 'Tagihan', en: 'Bills' },
    desc: {
      id: 'Listrik, internet, air, dan cicilan',
      en: 'Utilities, internet, and installments'
    }
  },
  {
    key: 'shopping',
    label: { id: 'Belanja', en: 'Shopping' },
    desc: {
      id: 'Kebutuhan pribadi dan rumah tangga',
      en: 'Personal and household shopping'
    }
  },
  {
    key: 'entertainment',
    label: { id: 'Hiburan', en: 'Entertainment' },
    desc: {
      id: 'Rekreasi dan langganan hiburan',
      en: 'Leisure and entertainment subscriptions'
    }
  },
  {
    key: 'savings',
    label: { id: 'Tabungan', en: 'Savings' },
    desc: {
      id: 'Penyimpanan dana jangka panjang',
      en: 'Long-term savings allocation'
    }
  },
  {
    key: 'emergency_fund',
    label: { id: 'Dana Darurat', en: 'Emergency Fund' },
    desc: {
      id: 'Dana untuk kebutuhan tidak terduga',
      en: 'Reserve for unexpected needs'
    }
  },
  {
    key: 'education',
    label: { id: 'Pendidikan', en: 'Education' },
    desc: {
      id: 'Biaya sekolah dan pengembangan diri',
      en: 'Tuition and self-development'
    }
  },
  {
    key: 'health',
    label: { id: 'Kesehatan', en: 'Health' },
    desc: {
      id: 'Kebutuhan medis dan kesehatan',
      en: 'Medical and wellness expenses'
    }
  },
  {
    key: 'business',
    label: { id: 'Usaha / Bisnis', en: 'Business' },
    desc: {
      id: 'Dana operasional usaha',
      en: 'Business operational funds'
    }
  },
  {
    key: 'investment',
    label: { id: 'Investasi', en: 'Investment' },
    desc: {
      id: 'Dana untuk instrumen investasi',
      en: 'Funds for investment instruments'
    }
  },
  {
    key: 'other',
    label: { id: 'Lainnya', en: 'Other' },
    desc: {
      id: 'Kebutuhan di luar kategori tersedia',
      en: 'Other custom allocation'
    }
  }
];

function formatNumberID(num: number): string {
  if (!num) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
}

export const ManageWalletSheet: React.FC<ManageWalletSheetProps> = ({
  open,
  onClose,
  editingWallet,
  onSave
}) => {
  const { language, t } = useAppLanguage();

  const [name, setName] = useState('');
  const [kind, setKind] = useState<WalletKind>('bank');
  const [providerName, setProviderName] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [balance, setBalance] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setCategorySheetOpen(false);
      return;
    }
    if (editingWallet) {
      setName(editingWallet.name);
      setKind(editingWallet.kind);
      setProviderName(editingWallet.providerName || '');
      setCategory(editingWallet.category || null);
      setBalance(editingWallet.balance);
    } else {
      setName('');
      setKind('bank');
      setProviderName('');
      setCategory(null);
      setBalance(0);
    }
  }, [open, editingWallet]);

  const selectedCategoryMeta = useMemo(() => {
    if (!category) return null;
    return (
      WALLET_CATEGORY_OPTIONS.find(
        (item) =>
          item.key === category ||
          item.label.id.toLowerCase() === category.toLowerCase() ||
          item.label.en.toLowerCase() === category.toLowerCase()
      ) || null
    );
  }, [category]);

  const isNameValid = name.trim().length >= 2;
  const canSubmit = isNameValid && !saving;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      triggerHaptic([24, 34, 24]);
      return;
    }

    const trimmedProvider = providerName.trim();

    setSaving(true);
    try {
      await onSave({
        id: editingWallet?.id,
        name: name.trim(),
        kind,
        balance,
        category: category || null,
        providerName: kind === 'cash' ? null : trimmedProvider || null
      });
      triggerHaptic([12, 25, 12]);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={
          editingWallet
            ? language === 'id'
              ? 'Ubah Rincian Wallet'
              : 'Edit Wallet Details'
            : language === 'id'
              ? 'Tambah Wallet Baru'
              : 'Add New Wallet'
        }
        subtitle={
          editingWallet
            ? language === 'id'
              ? 'Sesuaikan nama, jenis, kategori, atau saldo saat ini'
              : 'Adjust wallet name, type, category, or current balance'
            : language === 'id'
              ? 'Buat rekening, e-wallet, atau kantong tabungan baru'
              : 'Create a new bank account, e-wallet, or savings pocket'
        }
      >
        <form
          onSubmit={handleSubmit}
          onContextMenu={(e) => e.preventDefault()}
          className="space-y-[calc(12*var(--u))] select-none"
        >
          {/* Nama Wallet */}
          <div className="space-y-[calc(5*var(--u))]">
            <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              {language === 'id' ? 'Nama Wallet' : 'Wallet Name'}
            </label>
            <div className="px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white flex items-center transition-colors duration-[240ms]">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  language === 'id'
                    ? 'Contoh: BCA Tabungan, GoPay, Dompet Tunai'
                    : 'e.g. BCA Savings, GoPay, Cash Wallet'
                }
                className="w-full bg-transparent text-[calc(13.5*var(--u))] font-medium text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
              />
            </div>
          </div>

          {/* Jenis Wallet */}
          <div className="space-y-[calc(5*var(--u))]">
            <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              {language === 'id' ? 'Jenis Wallet' : 'Wallet Type'}
            </label>
            <div className="grid grid-cols-4 gap-[calc(6*var(--u))]">
              {WALLET_KINDS.map((item) => {
                const IconComp = item.Icon;
                const active = kind === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setKind(item.key);
                      if (item.key === 'cash') {
                        setProviderName('');
                      }
                    }}
                    className={`py-[calc(10*var(--u))] px-[calc(6*var(--u))] rounded-[calc(8*var(--u))] flex flex-col items-center gap-[calc(5*var(--u))] transition-[transform,background-color,color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
                      active
                        ? 'bg-[#730217]/10 text-[#730217]'
                        : 'bg-[#FAFAFA] text-[#64748B]'
                    }`}
                  >
                    <IconComp className="w-[calc(17.5*var(--u))] h-[calc(17.5*var(--u))]" />
                    <span className="text-[calc(10.5*var(--u))] font-semibold">
                      {item.label[language]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Nama Bank / Nama Penyedia (Dinamis, tidak tampil untuk Tunai) */}
          {kind !== 'cash' && (
            <div className="space-y-[calc(5*var(--u))]">
              <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                {kind === 'bank'
                  ? language === 'id'
                    ? 'Nama Bank (Opsional)'
                    : 'Bank Name (Optional)'
                  : language === 'id'
                    ? 'Nama Penyedia (Opsional)'
                    : 'Provider Name (Optional)'}
              </label>
              <div className="px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white flex items-center transition-colors duration-[240ms]">
                <input
                  type="text"
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  placeholder={
                    kind === 'bank'
                      ? language === 'id'
                        ? 'Contoh: BCA, Mandiri, BRI, BNI'
                        : 'e.g. BCA, Mandiri, BRI, BNI'
                      : kind === 'ewallet'
                        ? language === 'id'
                          ? 'Contoh: GoPay, OVO, DANA, ShopeePay'
                          : 'e.g. GoPay, OVO, DANA, ShopeePay'
                        : language === 'id'
                          ? 'Contoh: Bibit, Bareksa, Stockbit'
                          : 'e.g. Bibit, Bareksa, Stockbit'
                  }
                  className="w-full bg-transparent text-[calc(13.5*var(--u))] font-medium text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
                />
              </div>
            </div>
          )}

          {/* Kategori Wallet (Opsional) */}
          <div className="space-y-[calc(5*var(--u))]">
            <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              {language === 'id'
                ? 'Kategori Wallet (Opsional)'
                : 'Wallet Category (Optional)'}
            </label>
            <div className="flex items-center gap-[calc(6*var(--u))]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setCategorySheetOpen(true);
                }}
                className="flex-1 h-[calc(44*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] flex items-center justify-between gap-[calc(8*var(--u))] text-left transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
              >
                <div className="flex items-center gap-[calc(8*var(--u))] min-w-0">
                  <Tag
                    className={`w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] shrink-0 ${
                      category ? 'text-[#730217]' : 'text-[#94A3B8]'
                    }`}
                    strokeWidth={2}
                  />
                  <span
                    className={`text-[calc(13.5*var(--u))] truncate ${
                      category
                        ? 'font-medium text-[#0F172A]'
                        : 'font-normal text-[#94A3B8]'
                    }`}
                  >
                    {selectedCategoryMeta
                      ? selectedCategoryMeta.label[language]
                      : category ||
                        (language === 'id'
                          ? 'Pilih kategori alokasi dana'
                          : 'Select fund allocation category')}
                  </span>
                </div>

                <ChevronRight
                  className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0"
                  strokeWidth={2}
                />
              </button>

              {category && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setCategory(null);
                  }}
                  aria-label={
                    language === 'id' ? 'Hapus kategori' : 'Clear category'
                  }
                  className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#64748B] active:bg-[#E2E8F0]/60 flex items-center justify-center shrink-0 transition-transform duration-[240ms] active:scale-90"
                >
                  <X className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]" />
                </button>
              )}
            </div>
          </div>

          {/* Saldo Awal / Saldo Saat Ini */}
          <div className="space-y-[calc(5*var(--u))]">
            <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              {editingWallet
                ? language === 'id'
                  ? 'Saldo Saat Ini'
                  : 'Current Balance'
                : language === 'id'
                  ? 'Saldo Awal'
                  : 'Initial Balance'}
            </label>
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(48*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
              <span className="text-[calc(16*var(--u))] font-semibold text-[#64748B]">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={formatNumberID(balance)}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  const num = digits ? Number(digits) : 0;
                  if (num <= 999_999_999_999) {
                    setBalance(num);
                  }
                }}
                placeholder="0"
                className="w-full bg-transparent text-[calc(20*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] placeholder:text-[#94A3B8] tabular-nums outline-none focus:outline-none select-text"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className={`w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13.5*var(--u))] font-semibold transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              canSubmit
                ? 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.98]'
                : 'bg-[#CBD5E1] text-white cursor-not-allowed'
            }`}
          >
            {saving ? t.common.loading : t.common.save}
          </button>
        </form>
      </BottomSheet>

      {/* Bottom Sheet Pemilih 13 Kategori Wallet */}
      <BottomSheet
        open={categorySheetOpen}
        onClose={() => setCategorySheetOpen(false)}
        title={language === 'id' ? 'Kategori Wallet' : 'Wallet Category'}
        subtitle={
          language === 'id'
            ? 'Opsional — pilih 1 kategori alokasi dana'
            : 'Optional — choose 1 fund allocation category'
        }
      >
        <div className="max-h-[56dvh] overflow-y-auto no-scrollbar space-y-[calc(6*var(--u))] pb-[calc(4*var(--u))]">
          {WALLET_CATEGORY_OPTIONS.map((opt) => {
            const isSelected =
              category === opt.key ||
              (typeof category === 'string' &&
                (category.toLowerCase() === opt.label.id.toLowerCase() ||
                  category.toLowerCase() === opt.label.en.toLowerCase()));

            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setCategory(isSelected ? null : opt.key);
                  setCategorySheetOpen(false);
                }}
                className={`w-full px-[calc(13*var(--u))] py-[calc(10.5*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[220ms] active:scale-[0.99] ${
                  isSelected ? 'bg-[#730217]/[0.07]' : 'bg-[#FAFAFA]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[calc(13.5*var(--u))] font-semibold truncate ${
                      isSelected ? 'text-[#730217]' : 'text-[#0F172A]'
                    }`}
                  >
                    {opt.label[language]}
                  </p>
                  <p className="text-[calc(11*var(--u))] text-[#64748B] truncate mt-[calc(1.5*var(--u))]">
                    {opt.desc[language]}
                  </p>
                </div>

                {isSelected && (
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
      </BottomSheet>
    </>
  );
};

export default ManageWalletSheet;
