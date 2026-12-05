import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  Fuel,
  HeartPulse,
  Home,
  Receipt,
  ReceiptText,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  Utensils,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useAppLanguage } from '../../lib/language';
import { triggerHaptic } from '../../lib/context';
import { MyKasTransaction } from '../../types/finance';

export type HistoryFilterKey = 'all' | 'expense' | 'income' | 'transfer';

export interface RiwayatPageProps {
  transactions: MyKasTransaction[];
  onDeleteTransaction: (txId: string) => Promise<void>;
  onSelectTransaction?: (transactionId: string) => void;
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

function formatIDR(val: number): string {
  return (
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val)
  );
}

function getCategoryVisual(categoryKey: string, type: MyKasTransaction['type']) {
  if (type === 'transfer') {
    return {
      iconBg: 'bg-[#730217]/10',
      iconText: 'text-[#730217]',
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
        iconBg: 'bg-[#BF0B2C]/10',
        iconText: 'text-[#BF0B2C]',
        Icon: ShoppingCart
      };
    case 'transport':
      return {
        iconBg: 'bg-[#730217]/10',
        iconText: 'text-[#730217]',
        Icon: Fuel
      };
    case 'bills':
      return {
        iconBg: 'bg-[#F28C0F]/15',
        iconText: 'text-[#D97706]',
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
        iconBg: 'bg-[#F28C0F]/15',
        iconText: 'text-[#D97706]',
        Icon: Sparkles
      };
    default:
      return {
        iconBg: 'bg-[#730217]/10',
        iconText: 'text-[#730217]',
        Icon: Receipt
      };
  }
}

function formatDateHeading(dateISO: string, lang: 'id' | 'en'): string {
  const now = new Date();
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestISO = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;

  if (dateISO === todayISO) return lang === 'id' ? 'Hari Ini' : 'Today';
  if (dateISO === yestISO) return lang === 'id' ? 'Kemarin' : 'Yesterday';

  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  return new Date(y, m - 1, d).toLocaleDateString(
    lang === 'id' ? 'id-ID' : 'en-US',
    {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }
  );
}

export const RiwayatPage: React.FC<RiwayatPageProps> = ({
  transactions,
  onDeleteTransaction,
  onSelectTransaction,
  onOverlayOpenChange
}) => {
  const { language, t } = useAppLanguage();

  const [filterType, setFilterType] = useState<HistoryFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDeleteItem, setPendingDeleteItem] =
    useState<MyKasTransaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openDeleteConfirm = (item: MyKasTransaction) => {
    triggerHaptic(12);
    setPendingDeleteItem(item);
    onOverlayOpenChange?.('riwayat-delete-confirm', true, () =>
      setPendingDeleteItem(null)
    );
  };

  const closeDeleteConfirm = () => {
    setPendingDeleteItem(null);
    onOverlayOpenChange?.('riwayat-delete-confirm', false, () =>
      setPendingDeleteItem(null)
    );
  };

  const confirmDelete = async () => {
    if (!pendingDeleteItem || deleting) return;
    setDeleting(true);
    try {
      await onDeleteTransaction(pendingDeleteItem.id);
      triggerHaptic([15, 30, 15]);
      closeDeleteConfirm();
    } finally {
      setDeleting(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) {
        return false;
      }
      if (!q) return true;
      return (
        item.categoryLabel[language].toLowerCase().includes(q) ||
        (item.note && item.note.toLowerCase().includes(q)) ||
        item.walletName.toLowerCase().includes(q)
      );
    });
  }, [transactions, filterType, searchQuery, language]);

  const groupedSections = useMemo(() => {
    const groups: Array<{
      dateKey: string;
      dateLabel: string;
      items: MyKasTransaction[];
    }> = [];

    filteredItems.forEach((item) => {
      const existing = groups.find((g) => g.dateKey === item.dateISO);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({
          dateKey: item.dateISO,
          dateLabel: formatDateHeading(item.dateISO, language),
          items: [item]
        });
      }
    });

    return groups;
  }, [filteredItems, language]);

  const filterChips: ReadonlyArray<{ key: HistoryFilterKey; label: string }> = [
    { key: 'all', label: t.common.all },
    { key: 'expense', label: t.common.expense },
    { key: 'income', label: t.common.income },
    { key: 'transfer', label: t.common.transfer }
  ];

  return (
    <div className="space-y-[calc(12*var(--u))]">
      {/* 1. Kolom Pencarian Cepat */}
      <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-white border border-[#E5E7EB] focus-within:border-[#730217] transition-colors duration-[240ms]">
        <Search className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] text-[#64748B] shrink-0" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.riwayat.searchPlaceholder}
          className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic(6);
              setSearchQuery('');
            }}
            aria-label={
              language === 'id' ? 'Hapus pencarian' : 'Clear search'
            }
            className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-[#F2F2F2] text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-[240ms] active:scale-90"
          >
            <X className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" />
          </button>
        )}
      </div>

      {/* 2. Chip Filter Jenis Transaksi */}
      <div className="flex items-center gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar">
        {filterChips.map((chip) => {
          const active = filterType === chip.key;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setFilterType(chip.key);
              }}
              className={`px-[calc(13*var(--u))] h-[calc(33*var(--u))] rounded-[calc(8*var(--u))] text-[calc(12*var(--u))] font-semibold shrink-0 transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
                active
                  ? 'bg-[#730217] text-white'
                  : 'bg-white border border-[#E5E7EB] text-[#64748B]'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* 3. Daftar Riwayat Transaksi */}
      {groupedSections.length === 0 ? (
        <div className="animate-mk-enter bg-white rounded-[calc(10*var(--u))] p-[calc(28*var(--u))] border border-[#E5E7EB] text-center space-y-[calc(8*var(--u))]">
          <div className="w-[calc(46*var(--u))] h-[calc(46*var(--u))] rounded-[calc(10*var(--u))] bg-[#F2F2F2] text-[#64748B] flex items-center justify-center mx-auto">
            <ReceiptText className="w-[calc(21*var(--u))] h-[calc(21*var(--u))]" />
          </div>
          <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A]">
            {t.common.noResults}
          </p>
          <p className="text-[calc(12*var(--u))] text-[#64748B]">
            {language === 'id'
              ? 'Belum ada transaksi atau coba ubah filter pencarian'
              : 'No transactions found or try changing your filter'}
          </p>
        </div>
      ) : (
        <div className="space-y-[calc(14*var(--u))]">
          {groupedSections.map((group) => (
            <section
              key={group.dateKey}
              className="space-y-[calc(7*var(--u))]"
            >
              <h3 className="text-[calc(12*var(--u))] font-semibold text-[#64748B] px-[calc(2*var(--u))]">
                {group.dateLabel}
              </h3>

              <div className="bg-white rounded-[calc(10*var(--u))] px-[calc(13*var(--u))] py-[calc(2*var(--u))] border border-[#E5E7EB] divide-y divide-[#F1F5F9]">
                {group.items.map((item) => {
                  const { iconBg, iconText, Icon: IconComp } = getCategoryVisual(
                    item.categoryKey,
                    item.type
                  );
                  const isIncome = item.type === 'income';
                  const isTransfer = item.type === 'transfer';

                  const walletLabel =
                    isTransfer && item.toWalletName
                      ? `${item.walletName} → ${item.toWalletName}`
                      : item.walletName;

                  return (
                    <div
                      key={item.id}
                      className="py-[calc(10.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          onSelectTransaction?.(item.id);
                        }}
                        className="flex-1 flex items-center gap-[calc(11*var(--u))] min-w-0 text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
                      >
                        <span
                          className={`w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
                        >
                          <IconComp
                            className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                            strokeWidth={2.1}
                          />
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                            {item.categoryLabel[language]}
                          </p>
                          <p className="text-[calc(11*var(--u))] text-[#64748B] truncate mt-[calc(1.5*var(--u))]">
                            {walletLabel}
                            {item.note ? ` • ${item.note}` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-[calc(8*var(--u))] shrink-0">
                        <p
                          className={`text-[calc(13*var(--u))] font-semibold tracking-[-0.015em] ${
                            isIncome
                              ? 'text-[#059669]'
                              : isTransfer
                                ? 'text-[#730217]'
                                : 'text-[#BF0B2C]'
                          }`}
                        >
                          {isIncome ? '+' : isTransfer ? '' : '-'}
                          {formatIDR(item.amount)}
                        </p>

                        <button
                          type="button"
                          onClick={() => openDeleteConfirm(item)}
                          aria-label={t.common.delete}
                          className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] text-[#64748B] hover:text-[#BF0B2C] flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                        >
                          <Trash2 className="w-[calc(14*var(--u))] h-[calc(14*var(--u))]" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Bottom Sheet Konfirmasi Hapus Transaksi */}
      <BottomSheet
        open={pendingDeleteItem !== null}
        onClose={closeDeleteConfirm}
        title={t.riwayat.deleteConfirmTitle}
        subtitle={t.riwayat.deleteConfirmDesc}
      >
        {pendingDeleteItem && (
          <div className="space-y-[calc(14*var(--u))]">
            <div className="p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] flex items-center justify-between gap-[calc(10*var(--u))]">
              <div className="min-w-0">
                <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] truncate">
                  {pendingDeleteItem.categoryLabel[language]}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#64748B] truncate mt-[calc(1.5*var(--u))]">
                  {pendingDeleteItem.walletName} • {pendingDeleteItem.dateISO}
                </p>
              </div>
              <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#BF0B2C] shrink-0">
                {formatIDR(pendingDeleteItem.amount)}
              </p>
            </div>

            <div className="flex items-center gap-[calc(8*var(--u))]">
              <button
                type="button"
                onClick={closeDeleteConfirm}
                className="flex-1 h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] text-[#0F172A] text-[calc(13*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="flex-1 h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold disabled:opacity-50 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
              >
                {deleting ? t.common.loading : t.common.delete}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};

export default RiwayatPage;
