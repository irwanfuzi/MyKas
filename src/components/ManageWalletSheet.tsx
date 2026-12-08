import React, { useEffect, useState } from 'react';
import {
  Landmark,
  Smartphone,
  TrendingUp,
  Wallet
} from 'lucide-react';
import BottomSheet from './BottomSheet';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';
import { MyKasWallet, WalletKind } from '../types/finance';

export interface ManageWalletSheetProps {
  open: boolean;
  onClose: () => void;
  editingWallet: MyKasWallet | null;
  onSave: (params: {
    id?: string;
    name: string;
    kind: WalletKind;
    balance: number;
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
  const [balance, setBalance] = useState<number>(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingWallet) {
      setName(editingWallet.name);
      setKind(editingWallet.kind);
      setBalance(editingWallet.balance);
    } else {
      setName('');
      setKind('bank');
      setBalance(0);
    }
  }, [open, editingWallet]);

  const isNameValid = name.trim().length >= 2;
  const canSubmit = isNameValid && !saving;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      triggerHaptic([24, 34, 24]);
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: editingWallet?.id,
        name: name.trim(),
        kind,
        balance
      });
      triggerHaptic([12, 25, 12]);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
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
            ? 'Sesuaikan nama, jenis, atau saldo saat ini'
            : 'Adjust wallet name, type, or current balance'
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
                  ? 'Contoh: Mandiri, OVO, DANA, Bibit'
                  : 'e.g. Mandiri, OVO, DANA, Savings'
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
  );
};

export default ManageWalletSheet;
