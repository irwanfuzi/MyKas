import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  CreditCard,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet
} from 'lucide-react';
import BottomSheet from './BottomSheet';
import { AppLanguage, useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';

export type QuickActionId =
  | 'record_expense'
  | 'record_income'
  | 'transfer_wallet'
  | 'scan_receipt'
  | 'budget_target'
  | 'pay_bills'
  | 'manage_wallets'
  | 'analytics_report';

export interface QuickActionDefinition {
  id: QuickActionId;
  label: Record<AppLanguage, string>;
  description: Record<AppLanguage, string>;
  accentBg: string;
  accentText: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const ALL_QUICK_ACTIONS: ReadonlyArray<QuickActionDefinition> = [
  {
    id: 'record_expense',
    label: { id: 'Catat Keluar', en: 'Add Expense' },
    description: {
      id: 'Catat pengeluaran harian dengan cepat',
      en: 'Record daily expenses quickly'
    },
    accentBg: 'bg-[#E11D48]/10',
    accentText: 'text-[#E11D48]',
    Icon: TrendingDown
  },
  {
    id: 'record_income',
    label: { id: 'Catat Masuk', en: 'Add Income' },
    description: {
      id: 'Catat gaji, bonus, atau pemasukan baru',
      en: 'Record salary, bonus, or new income'
    },
    accentBg: 'bg-[#059669]/10',
    accentText: 'text-[#059669]',
    Icon: TrendingUp
  },
  {
    id: 'transfer_wallet',
    label: { id: 'Transfer', en: 'Transfer' },
    description: {
      id: 'Pindah saldo antar dompet atau rekening',
      en: 'Move balance between wallets or accounts'
    },
    accentBg: 'bg-[#276BF2]/10',
    accentText: 'text-[#276BF2]',
    Icon: ArrowLeftRight
  },
  {
    id: 'manage_wallets',
    label: { id: 'Dompet Saya', en: 'My Wallets' },
    description: {
      id: 'Cek dan kelola rincian saldo tiap akun',
      en: 'View and manage each account balance'
    },
    accentBg: 'bg-[#F29F05]/12',
    accentText: 'text-[#F29F05]',
    Icon: Wallet
  },
  {
    id: 'budget_target',
    label: { id: 'Target Hemat', en: 'Saving Goal' },
    description: {
      id: 'Pantau batas anggaran & target tabungan',
      en: 'Monitor spending limits & saving goals'
    },
    accentBg: 'bg-[#5288F2]/12',
    accentText: 'text-[#276BF2]',
    Icon: Target
  },
  {
    id: 'pay_bills',
    label: { id: 'Tagihan Rutin', en: 'Routine Bills' },
    description: {
      id: 'Catat pembayaran listrik, internet & kos',
      en: 'Record electricity, internet & rent bills'
    },
    accentBg: 'bg-[#F2BC57]/20',
    accentText: 'text-[#B45309]',
    Icon: Receipt
  },
  {
    id: 'scan_receipt',
    label: { id: 'Struk Cepat', en: 'Quick Receipt' },
    description: {
      id: 'Input transaksi belanja dari rincian struk',
      en: 'Log shopping items from receipt details'
    },
    accentBg: 'bg-[#276BF2]/10',
    accentText: 'text-[#276BF2]',
    Icon: CreditCard
  },
  {
    id: 'analytics_report',
    label: { id: 'Ringkasan Kas', en: 'Cash Summary' },
    description: {
      id: 'Lihat rasio tabungan & arus kas bulan ini',
      en: 'View monthly savings ratio & cash flow'
    },
    accentBg: 'bg-[#F29F05]/12',
    accentText: 'text-[#F29F05]',
    Icon: Sparkles
  }
] as const;

export const DEFAULT_QUICK_ACTION_IDS: QuickActionId[] = [
  'record_expense',
  'record_income',
  'transfer_wallet',
  'manage_wallets'
];

const MAX_ACTIVE_ACTIONS = 4;

export interface CustomizeQuickActionsSheetProps {
  open: boolean;
  onClose: () => void;
  activeIds: QuickActionId[];
  onSave: (nextIds: QuickActionId[]) => void;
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
        className="bg-[#F2BC57]/45 text-[#0F172A] rounded-[calc(4*var(--u))] px-[calc(2*var(--u))] font-semibold"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const CustomizeQuickActionsSheet: React.FC<
  CustomizeQuickActionsSheetProps
> = ({ open, onClose, activeIds, onSave }) => {
  const { language, t } = useAppLanguage();
  const [draftIds, setDraftIds] = useState<QuickActionId[]>(activeIds);
  const [searchQuery, setSearchQuery] = useState('');

  // Sinkronkan draft setiap kali sheet dibuka
  React.useEffect(() => {
    if (open) {
      setDraftIds(activeIds);
      setSearchQuery('');
    }
  }, [open, activeIds]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredActions = useMemo(() => {
    if (!normalizedQuery) return ALL_QUICK_ACTIONS;
    return ALL_QUICK_ACTIONS.filter((item) => {
      const title = item.label[language].toLowerCase();
      const desc = item.description[language].toLowerCase();
      return title.includes(normalizedQuery) || desc.includes(normalizedQuery);
    });
  }, [language, normalizedQuery]);

  const toggleAction = (id: QuickActionId) => {
    const exists = draftIds.includes(id);
    if (exists) {
      // Minimal 1 aksi cepat harus tetap aktif
      if (draftIds.length <= 1) {
        triggerHaptic([20, 30, 20]);
        return;
      }
      triggerHaptic(10);
      setDraftIds((prev) => prev.filter((item) => item !== id));
    } else {
      if (draftIds.length >= MAX_ACTIVE_ACTIONS) {
        triggerHaptic([20, 30, 20]);
        return;
      }
      triggerHaptic(12);
      setDraftIds((prev) => [...prev, id]);
    }
  };

  const moveOrder = (id: QuickActionId, direction: -1 | 1) => {
    const currentIndex = draftIds.indexOf(id);
    if (currentIndex === -1) return;
    const targetIndex = currentIndex + direction;
    if (targetIndex < 0 || targetIndex >= draftIds.length) return;

    triggerHaptic(8);
    const updated = [...draftIds];
    const [removed] = updated.splice(currentIndex, 1);
    updated.splice(targetIndex, 0, removed);
    setDraftIds(updated);
  };

  const handleConfirmSave = () => {
    triggerHaptic([10, 25, 10]);
    onSave(draftIds);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={
        language === 'id' ? 'Atur Aksi Cepat Beranda' : 'Customize Quick Actions'
      }
      subtitle={
        language === 'id'
          ? `Pilih maksimal ${MAX_ACTIVE_ACTIONS} pintasan utama (${draftIds.length}/${MAX_ACTIVE_ACTIONS} terpilih)`
          : `Choose up to ${MAX_ACTIVE_ACTIONS} primary shortcuts (${draftIds.length}/${MAX_ACTIVE_ACTIONS} selected)`
      }
      fixedHeight
      heightValue="82dvh"
      headerExtra={
        <div className="space-y-[calc(8*var(--u))]">
          <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(12*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2] transition-colors">
            <Search className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#64748B] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                language === 'id'
                  ? 'Cari pintasan aksi cepat...'
                  : 'Search quick action shortcuts...'
              }
              className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>
          <div className="flex items-center justify-between text-[calc(11.5*var(--u))] text-[#64748B]">
            <span>
              {t.common.suggestionsCount.replace(
                '{count}',
                String(filteredActions.length)
              )}
            </span>
            <span className="font-semibold text-[#276BF2]">
              {draftIds.length}/{MAX_ACTIVE_ACTIONS}{' '}
              {language === 'id' ? 'Aktif' : 'Active'}
            </span>
          </div>
        </div>
      }
      footer={
        <div className="flex items-center gap-[calc(10*var(--u))]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setDraftIds(DEFAULT_QUICK_ACTION_IDS);
            }}
            className="px-[calc(14*var(--u))] h-[calc(44*var(--u))] rounded-[calc(12*var(--u))] bg-[#F2F2F2] text-[#0F172A] text-[calc(13*var(--u))] font-semibold transition-transform active:scale-95"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={handleConfirmSave}
            className="flex-1 h-[calc(44*var(--u))] rounded-[calc(12*var(--u))] bg-[#276BF2] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
          >
            {t.common.save}
          </button>
        </div>
      }
    >
      {filteredActions.length === 0 ? (
        <div className="h-full flex flex-col items-center justify-center text-center py-[calc(36*var(--u))]">
          <p className="text-[calc(14*var(--u))] font-semibold text-[#0F172A]">
            {t.common.noResults}
          </p>
          <p className="text-[calc(12.5*var(--u))] text-[#64748B] mt-[calc(4*var(--u))]">
            {searchQuery}
          </p>
        </div>
      ) : (
        <div className="space-y-[calc(10*var(--u))]">
          {filteredActions.map((item) => {
            const activeIndex = draftIds.indexOf(item.id);
            const isSelected = activeIndex !== -1;
            const isLimitReached =
              !isSelected && draftIds.length >= MAX_ACTIVE_ACTIONS;
            const IconComponent = item.Icon;

            return (
              <div
                key={item.id}
                className={`p-[calc(12*var(--u))] rounded-[calc(16*var(--u))] border transition-colors ${
                  isSelected
                    ? 'border-[#276BF2] bg-[#276BF2]/[0.04]'
                    : isLimitReached
                      ? 'border-[#E2E8F0] bg-[#F8FAFC] opacity-60'
                      : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
                  <button
                    type="button"
                    onClick={() => toggleAction(item.id)}
                    className="flex-1 flex items-center gap-[calc(12*var(--u))] text-left min-w-0"
                  >
                    <div
                      className={`w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-[calc(12*var(--u))] ${item.accentBg} ${item.accentText} flex items-center justify-center shrink-0`}
                    >
                      <IconComponent
                        className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                        strokeWidth={2.1}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-[calc(6*var(--u))]">
                        <p className="text-[calc(14*var(--u))] font-semibold text-[#0F172A] truncate">
                          {renderHighlightedText(
                            item.label[language],
                            searchQuery
                          )}
                        </p>
                        {isSelected && (
                          <span className="px-[calc(6*var(--u))] py-[calc(1*var(--u))] rounded-full bg-[#276BF2] text-white text-[calc(10*var(--u))] font-bold shrink-0">
                            #{activeIndex + 1}
                          </span>
                        )}
                      </div>
                      <p className="text-[calc(12*var(--u))] text-[#64748B] truncate mt-[calc(2*var(--u))]">
                        {renderHighlightedText(
                          item.description[language],
                          searchQuery
                        )}
                      </p>
                    </div>
                  </button>

                  {/* Kontrol Urutan + Checkbox */}
                  <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
                    {isSelected && draftIds.length > 1 && (
                      <div className="flex items-center gap-[calc(4*var(--u))]">
                        <button
                          type="button"
                          disabled={activeIndex === 0}
                          onClick={() => moveOrder(item.id, -1)}
                          aria-label="Geser naik"
                          className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E2E8F0] text-[#0F172A] flex items-center justify-center disabled:opacity-35 transition-transform active:scale-90"
                        >
                          <ArrowUp className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
                        </button>
                        <button
                          type="button"
                          disabled={activeIndex === draftIds.length - 1}
                          onClick={() => moveOrder(item.id, 1)}
                          aria-label="Geser turun"
                          className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E2E8F0] text-[#0F172A] flex items-center justify-center disabled:opacity-35 transition-transform active:scale-90"
                        >
                          <ArrowDown className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleAction(item.id)}
                      aria-label={isSelected ? 'Nonaktifkan' : 'Aktifkan'}
                      className={`w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-full flex items-center justify-center transition-transform active:scale-90 ${
                        isSelected
                          ? 'bg-[#276BF2] text-white'
                          : 'bg-[#F2F2F2] text-[#64748B]'
                      }`}
                    >
                      {isSelected ? (
                        <Check
                          className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]"
                          strokeWidth={2.5}
                        />
                      ) : (
                        <Plus
                          className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]"
                          strokeWidth={2.2}
                        />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </BottomSheet>
  );
};

export default CustomizeQuickActionsSheet;
