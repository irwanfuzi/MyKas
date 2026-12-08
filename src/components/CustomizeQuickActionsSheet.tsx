import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BarChart3,
  Check,
  PieChart,
  Plus,
  Receipt,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
  X
} from 'lucide-react';
import BottomSheet from './BottomSheet';
import { useBackAction } from '../lib/back';
import { AppLanguage, useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';

export type QuickActionId =
  | 'record_transaction'
  | 'manage_wallets'
  | 'financial_report'
  | 'manage_budget'
  | 'record_expense'
  | 'record_income'
  | 'transfer_wallet'
  | 'pay_bills';

export interface QuickActionDefinition {
  id: QuickActionId;
  label: Record<AppLanguage, string>;
  description: Record<AppLanguage, string>;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const ALL_QUICK_ACTIONS: ReadonlyArray<QuickActionDefinition> = [
  {
    id: 'record_transaction',
    label: { id: 'Catat Transaksi', en: 'Add Transaction' },
    description: {
      id: 'Catat pemasukan atau pengeluaran baru',
      en: 'Record a new income or expense'
    },
    Icon: Plus
  },
  {
    id: 'manage_wallets',
    label: { id: 'Kelola Wallet', en: 'Manage Wallets' },
    description: {
      id: 'Lihat & atur saldo BCA, GoPay, dan Tunai',
      en: 'View & manage BCA, GoPay, and Cash balances'
    },
    Icon: Wallet
  },
  {
    id: 'financial_report',
    label: { id: 'Laporan Keuangan', en: 'Financial Report' },
    description: {
      id: 'Ringkasan arus kas dan grafik pengeluaran',
      en: 'Cash flow summary and expense breakdown'
    },
    Icon: BarChart3
  },
  {
    id: 'manage_budget',
    label: { id: 'Kelola Budget', en: 'Manage Budget' },
    description: {
      id: 'Atur batas anggaran bulanan per kategori',
      en: 'Set monthly spending limits by category'
    },
    Icon: PieChart
  },
  {
    id: 'record_expense',
    label: { id: 'Catat Keluar', en: 'Quick Expense' },
    description: {
      id: 'Langsung buka formulir pengeluaran',
      en: 'Jump straight to expense entry'
    },
    Icon: TrendingDown
  },
  {
    id: 'record_income',
    label: { id: 'Catat Masuk', en: 'Quick Income' },
    description: {
      id: 'Langsung buka formulir pemasukan',
      en: 'Jump straight to income entry'
    },
    Icon: TrendingUp
  },
  {
    id: 'transfer_wallet',
    label: { id: 'Transfer Saldo', en: 'Transfer Balance' },
    description: {
      id: 'Pindahkan dana antar wallet pribadi',
      en: 'Move funds between personal wallets'
    },
    Icon: ArrowLeftRight
  },
  {
    id: 'pay_bills',
    label: { id: 'Tagihan Rutin', en: 'Routine Bills' },
    description: {
      id: 'Catat pembayaran listrik, internet & kos',
      en: 'Record electricity, internet & rent bills'
    },
    Icon: Receipt
  }
] as const;

export const DEFAULT_QUICK_ACTION_IDS: QuickActionId[] = [
  'record_transaction',
  'manage_wallets',
  'financial_report',
  'manage_budget'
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
        className="bg-[#F28C0F]/25 text-[#0F172A] rounded-[calc(4*var(--u))] px-[calc(2*var(--u))] font-semibold"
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

  const clearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  // Prioritas 1 bertingkat: bersihkan pencarian aktif dulu sebelum menutup Bottom Sheet
  useBackAction(open && searchQuery.trim().length > 0, clearSearch);

  useEffect(() => {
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
          <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
            <Search className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] text-[#64748B] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                language === 'id'
                  ? 'Cari pintasan aksi cepat...'
                  : 'Search quick action shortcuts...'
              }
              className="w-full bg-transparent text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(6);
                  clearSearch();
                }}
                aria-label={
                  language === 'id' ? 'Hapus pencarian' : 'Clear search'
                }
                className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-[240ms] active:scale-90"
              >
                <X className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" />
              </button>
            )}
          </div>
          <div className="flex items-center justify-between text-[calc(11*var(--u))] text-[#64748B] tabular-nums">
            <span>
              {t.common.suggestionsCount.replace(
                '{count}',
                String(filteredActions.length)
              )}
            </span>
            <span className="font-semibold text-[#730217]">
              {draftIds.length}/{MAX_ACTIVE_ACTIONS}{' '}
              {language === 'id' ? 'Aktif' : 'Active'}
            </span>
          </div>
        </div>
      }
      footer={
        <div className="flex items-center gap-[calc(8*var(--u))]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setDraftIds(DEFAULT_QUICK_ACTION_IDS);
            }}
            className="px-[calc(14*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#0F172A] text-[calc(13*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={handleConfirmSave}
            className="flex-1 h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
          >
            {t.common.save}
          </button>
        </div>
      }
    >
      {filteredActions.length === 0 ? (
        <div
          onContextMenu={(e) => e.preventDefault()}
          className="h-full flex flex-col items-center justify-center text-center py-[calc(36*var(--u))] select-none"
        >
          <Sparkles className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] text-[#94A3B8] mb-[calc(8*var(--u))]" />
          <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
            {t.common.noResults}
          </p>
          <p className="text-[calc(12*var(--u))] text-[#64748B] mt-[calc(4*var(--u))]">
            {searchQuery}
          </p>
        </div>
      ) : (
        <div
          onContextMenu={(e) => e.preventDefault()}
          className="space-y-[calc(8*var(--u))] select-none"
        >
          {filteredActions.map((item) => {
            const activeIndex = draftIds.indexOf(item.id);
            const isSelected = activeIndex !== -1;
            const isLimitReached =
              !isSelected && draftIds.length >= MAX_ACTIVE_ACTIONS;
            const IconComponent = item.Icon;

            return (
              <div
                key={item.id}
                className={`p-[calc(11.5*var(--u))] rounded-[calc(10*var(--u))] transition-[background-color,opacity] duration-[240ms] ${
                  isSelected
                    ? 'bg-[#730217]/[0.07]'
                    : isLimitReached
                      ? 'bg-[#FAFAFA] opacity-55'
                      : 'bg-[#FAFAFA]'
                }`}
              >
                <div className="flex items-center justify-between gap-[calc(10*var(--u))]">
                  <button
                    type="button"
                    onClick={() => toggleAction(item.id)}
                    className="flex-1 flex items-center gap-[calc(11*var(--u))] text-left min-w-0 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99]"
                  >
                    <div className="w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] text-white flex items-center justify-center shrink-0">
                      <IconComponent
                        className="w-[calc(18.5*var(--u))] h-[calc(18.5*var(--u))]"
                        strokeWidth={2.1}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-[calc(6*var(--u))]">
                        <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                          {renderHighlightedText(
                            item.label[language],
                            searchQuery
                          )}
                        </p>
                        {isSelected && (
                          <span className="px-[calc(6*var(--u))] py-[calc(1.5*var(--u))] rounded-[calc(6*var(--u))] bg-[#730217] text-white text-[calc(9.5*var(--u))] font-semibold tabular-nums shrink-0">
                            #{activeIndex + 1}
                          </span>
                        )}
                      </div>
                      <p className="text-[calc(11.5*var(--u))] text-[#64748B] truncate mt-[calc(1.5*var(--u))]">
                        {renderHighlightedText(
                          item.description[language],
                          searchQuery
                        )}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
                    {isSelected && draftIds.length > 1 && (
                      <div className="flex items-center gap-[calc(4*var(--u))]">
                        <button
                          type="button"
                          disabled={activeIndex === 0}
                          onClick={() => moveOrder(item.id, -1)}
                          aria-label={
                            language === 'id' ? 'Geser naik' : 'Move up'
                          }
                          className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.04)] text-[#0F172A] flex items-center justify-center disabled:opacity-35 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                        >
                          <ArrowUp className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" />
                        </button>
                        <button
                          type="button"
                          disabled={activeIndex === draftIds.length - 1}
                          onClick={() => moveOrder(item.id, 1)}
                          aria-label={
                            language === 'id' ? 'Geser turun' : 'Move down'
                          }
                          className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.04)] text-[#0F172A] flex items-center justify-center disabled:opacity-35 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                        >
                          <ArrowDown className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleAction(item.id)}
                      aria-label={
                        isSelected
                          ? language === 'id'
                            ? 'Nonaktifkan'
                            : 'Disable'
                          : language === 'id'
                            ? 'Aktifkan'
                            : 'Enable'
                      }
                      className={`w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 ${
                        isSelected
                          ? 'bg-[#730217] text-white'
                          : 'bg-white shadow-[0_1px_4px_rgba(15,23,42,0.04)] text-[#64748B]'
                      }`}
                    >
                      {isSelected ? (
                        <Check
                          className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                          strokeWidth={2.5}
                        />
                      ) : (
                        <Plus
                          className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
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
