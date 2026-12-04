import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  Fuel,
  Home,
  ReceiptText,
  Search,
  ShoppingCart,
  Trash2,
  Utensils,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { AppLanguage, useAppLanguage } from '../../lib/language';
import { triggerHaptic } from '../../lib/context';

export type HistoryFilterKey = 'all' | 'expense' | 'income' | 'transfer';

export interface HistoryTransactionItem {
  id: string;
  type: 'expense' | 'income' | 'transfer';
  categoryKey: string;
  title: Record<AppLanguage, string>;
  note?: string;
  walletName: string;
  amount: number;
  dateGroup: Record<AppLanguage, string>;
  timeLabel: string;
  iconBg: string;
  iconText: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export interface RiwayatPageProps {
  onSelectTransaction?: (transactionId: string) => void;
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const INITIAL_HISTORY_ITEMS: ReadonlyArray<HistoryTransactionItem> = [
  {
    id: 'tx-101',
    type: 'expense',
    categoryKey: 'food_drink',
    title: { id: 'Makanan & Minuman', en: 'Food & Beverages' },
    note: 'Makan siang + es kopi',
    walletName: 'GoPay',
    amount: 65000,
    dateGroup: { id: 'Hari Ini', en: 'Today' },
    timeLabel: '12:30',
    iconBg: 'bg-[#059669]/12',
    iconText: 'text-[#059669]',
    Icon: Utensils
  },
  {
    id: 'tx-102',
    type: 'expense',
    categoryKey: 'shopping',
    title: { id: 'Belanja', en: 'Shopping' },
    note: 'Kebutuhan bulanan',
    walletName: 'BCA',
    amount: 250000,
    dateGroup: { id: 'Hari Ini', en: 'Today' },
    timeLabel: '10:15',
    iconBg: 'bg-[#E11D48]/12',
    iconText: 'text-[#E11D48]',
    Icon: ShoppingCart
  },
  {
    id: 'tx-103',
    type: 'income',
    categoryKey: 'salary',
    title: { id: 'Gaji', en: 'Salary' },
    note: 'Gaji bulanan utama',
    walletName: 'BCA',
    amount: 5000000,
    dateGroup: { id: 'Kemarin', en: 'Yesterday' },
    timeLabel: '08:00',
    iconBg: 'bg-[#059669]/12',
    iconText: 'text-[#059669]',
    Icon: ArrowDown
  },
  {
    id: 'tx-104',
    type: 'transfer',
    categoryKey: 'transfer',
    title: { id: 'Top Up GoPay', en: 'GoPay Top Up' },
    note: 'BCA → GoPay',
    walletName: 'BCA → GoPay',
    amount: 500000,
    dateGroup: { id: 'Kemarin', en: 'Yesterday' },
    timeLabel: '07:45',
    iconBg: 'bg-[#276BF2]/12',
    iconText: 'text-[#276BF2]',
    Icon: ArrowLeftRight
  },
  {
    id: 'tx-105',
    type: 'expense',
    categoryKey: 'transport',
    title: { id: 'Transportasi & BBM', en: 'Transport & Fuel' },
    note: 'Pertamax full tank',
    walletName: 'Dompet Tunai',
    amount: 55000,
    dateGroup: { id: '2 Des 2026', en: 'Dec 2, 2026' },
    timeLabel: '17:10',
    iconBg: 'bg-[#276BF2]/12',
    iconText: 'text-[#276BF2]',
    Icon: Fuel
  },
  {
    id: 'tx-106',
    type: 'expense',
    categoryKey: 'bills',
    title: { id: 'Tagihan & Listrik', en: 'Bills & Utilities' },
    note: 'Token listrik & WiFi',
    walletName: 'BCA',
    amount: 485000,
    dateGroup: { id: '2 Des 2026', en: 'Dec 2, 2026' },
    timeLabel: '19:20',
    iconBg: 'bg-[#F29F05]/15',
    iconText: 'text-[#F29F05]',
    Icon: Home
  }
] as const;

function formatIDR(val: number): string {
  return (
    'Rp' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val)
  );
}

export const RiwayatPage: React.FC<RiwayatPageProps> = ({
  onSelectTransaction,
  onOverlayOpenChange
}) => {
  const { language, t } = useAppLanguage();

  // State filter memakai kunci netral bahasa
  const [filterType, setFilterType] = useState<HistoryFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [transactions, setTransactions] = useState<HistoryTransactionItem[]>(
    () => [...INITIAL_HISTORY_ITEMS]
  );

  // Konfirmasi aksi destruktif hapus transaksi
  const [pendingDeleteItem, setPendingDeleteItem] =
    useState<HistoryTransactionItem | null>(null);

  const openDeleteConfirm = (item: HistoryTransactionItem) => {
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

  const confirmDelete = () => {
    if (!pendingDeleteItem) return;
    triggerHaptic([15, 30, 15]);
    setTransactions((prev) =>
      prev.filter((tx) => tx.id !== pendingDeleteItem.id)
    );
    closeDeleteConfirm();
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) {
        return false;
      }
      if (!q) return true;
      return (
        item.title[language].toLowerCase().includes(q) ||
        (item.note && item.note.toLowerCase().includes(q)) ||
        item.walletName.toLowerCase().includes(q)
      );
    });
  }, [transactions, filterType, searchQuery, language]);

  // Kelompokkan transaksi berdasarkan tanggal
  const groupedSections = useMemo(() => {
    const groups: Array<{
      dateLabel: string;
      items: HistoryTransactionItem[];
    }> = [];

    filteredItems.forEach((item) => {
      const label = item.dateGroup[language];
      const existing = groups.find((g) => g.dateLabel === label);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({ dateLabel: label, items: [item] });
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
    <div className="space-y-[calc(14*var(--u))]">
      {/* 1. Kolom Pencarian Cepat (Bebas Outline Ganda) */}
      <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(14*var(--u))] h-[calc(44*var(--u))] rounded-[calc(14*var(--u))] bg-white border border-[#E2E8F0] focus-within:border-[#276BF2] transition-colors">
        <Search className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B] shrink-0" />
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
            aria-label="Hapus pencarian"
            className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-full bg-[#F2F2F2] text-[#64748B] flex items-center justify-center shrink-0"
          >
            <X className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" />
          </button>
        )}
      </div>

      {/* 2. Chip Filter Jenis Transaksi */}
      <div className="flex items-center gap-[calc(8*var(--u))] overflow-x-auto no-scrollbar">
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
              className={`px-[calc(14*var(--u))] h-[calc(34*var(--u))] rounded-full text-[calc(12.5*var(--u))] font-semibold shrink-0 transition-colors ${
                active
                  ? 'bg-[#276BF2] text-white'
                  : 'bg-white border border-[#E2E8F0] text-[#64748B]'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* 3. Daftar Riwayat Transaksi */}
      {groupedSections.length === 0 ? (
        <div className="animate-mk-enter bg-white rounded-[calc(20*var(--u))] p-[calc(32*var(--u))] border border-[#E2E8F0] text-center space-y-[calc(8*var(--u))]">
          <div className="w-[calc(48*var(--u))] h-[calc(48*var(--u))] rounded-full bg-[#F2F2F2] text-[#64748B] flex items-center justify-center mx-auto">
            <ReceiptText className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]" />
          </div>
          <p className="text-[calc(14.5*var(--u))] font-bold text-[#0F172A]">
            {t.common.noResults}
          </p>
          <p className="text-[calc(12.5*var(--u))] text-[#64748B]">
            {language === 'id'
              ? 'Coba ubah kata kunci atau filter jenis transaksi'
              : 'Try changing your search keywords or transaction filter'}
          </p>
        </div>
      ) : (
        <div className="space-y-[calc(14*var(--u))]">
          {groupedSections.map((group) => (
            <section key={group.dateLabel} className="space-y-[calc(8*var(--u))]">
              <h3 className="text-[calc(12.5*var(--u))] font-bold text-[#64748B] px-[calc(4*var(--u))]">
                {group.dateLabel}
              </h3>

              <div className="bg-white rounded-[calc(20*var(--u))] px-[calc(14*var(--u))] py-[calc(4*var(--u))] border border-[#E2E8F0] divide-y divide-[#F1F5F9]">
                {group.items.map((item) => {
                  const IconComp = item.Icon;
                  const isIncome = item.type === 'income';
                  const isTransfer = item.type === 'transfer';

                  return (
                    <div
                      key={item.id}
                      className="py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          onSelectTransaction?.(item.id);
                        }}
                        className="flex-1 flex items-center gap-[calc(12*var(--u))] min-w-0 text-left transition-transform active:scale-[0.99]"
                      >
                        <span
                          className={`w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-[calc(12*var(--u))] ${item.iconBg} ${item.iconText} flex items-center justify-center shrink-0`}
                        >
                          <IconComp
                            className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                            strokeWidth={2.2}
                          />
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A] truncate">
                            {item.title[language]}
                          </p>
                          <p className="text-[calc(11.5*var(--u))] text-[#64748B] truncate mt-[calc(2*var(--u))]">
                            {item.walletName} • {item.timeLabel}
                            {item.note ? ` • ${item.note}` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-[calc(8*var(--u))] shrink-0">
                        <p
                          className={`text-[calc(13.5*var(--u))] font-bold ${
                            isIncome
                              ? 'text-[#059669]'
                              : isTransfer
                                ? 'text-[#276BF2]'
                                : 'text-[#E11D48]'
                          }`}
                        >
                          {isIncome ? '+' : isTransfer ? '' : '-'}
                          {formatIDR(item.amount)}
                        </p>

                        <button
                          type="button"
                          onClick={() => openDeleteConfirm(item)}
                          aria-label={t.common.delete}
                          className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(9*var(--u))] bg-[#F2F2F2] text-[#64748B] hover:text-[#E11D48] flex items-center justify-center transition-transform active:scale-90"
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

      {/* Bottom Sheet Konfirmasi Hapus Transaksi (Aksi Destruktif) */}
      <BottomSheet
        open={pendingDeleteItem !== null}
        onClose={closeDeleteConfirm}
        title={t.riwayat.deleteConfirmTitle}
        subtitle={t.riwayat.deleteConfirmDesc}
      >
        {pendingDeleteItem && (
          <div className="space-y-[calc(16*var(--u))]">
            <div className="p-[calc(14*var(--u))] rounded-[calc(14*var(--u))] bg-[#F2F2F2] flex items-center justify-between">
              <div>
                <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A]">
                  {pendingDeleteItem.title[language]}
                </p>
                <p className="text-[calc(12*var(--u))] text-[#64748B]">
                  {pendingDeleteItem.walletName} •{' '}
                  {pendingDeleteItem.dateGroup[language]}
                </p>
              </div>
              <p className="text-[calc(14*var(--u))] font-bold text-[#E11D48]">
                {formatIDR(pendingDeleteItem.amount)}
              </p>
            </div>

            <div className="flex items-center gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={closeDeleteConfirm}
                className="flex-1 h-[calc(44*var(--u))] rounded-[calc(12*var(--u))] bg-[#F2F2F2] text-[#0F172A] text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-95"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="flex-1 h-[calc(44*var(--u))] rounded-[calc(12*var(--u))] bg-[#E11D48] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-95"
              >
                {t.common.delete}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};

export default RiwayatPage;
