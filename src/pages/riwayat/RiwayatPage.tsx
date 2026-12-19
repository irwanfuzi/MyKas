import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  Briefcase,
  Film,
  Fuel,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  MoreHorizontal,
  Plane,
  Receipt,
  ReceiptText,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Trash2,
  TrendingUp,
  Utensils,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import {
  SkeletonList,
  SkeletonSection,
  SkeletonTitle
} from '../../components/skeleton';
import { useBackAction } from '../../lib/back';
import {
  MYKAS_TRANSACTION_CATEGORY_ASSETS,
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { useAppLanguage } from '../../lib/language';
import { readContextPreference, triggerHaptic } from '../../lib/context';
import {
  CustomCategoryItem,
  MYKAS_CUSTOM_CATEGORY_PNG_ASSETS,
  getCustomColorStyle,
  getCustomLegacyIconComponent,
  resolveCustomCategoryImageSrc
} from '../kategori/KelolaKategoriPage';
import { MyKasTransaction } from '../../types/finance';

export type HistoryFilterKey = 'all' | 'expense' | 'income' | 'transfer';

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

interface CategoryVisual {
  imageSrc: string | null;
  iconBg: string;
  iconText: string;
  Icon: IconCompType;
}

export interface RiwayatPageProps {
  transactions: MyKasTransaction[];
  customCategories?: CustomCategoryItem[];
  isLoading?: boolean;
  isRefreshing?: boolean;
  onDeleteTransaction: (txId: string) => Promise<void>;
  onSelectTransaction?: (transactionId: string) => void;
  /** @deprecated Ditangani otomatis oleh Global Back Handler (src/lib/back.ts) via BottomSheet */
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const CUSTOM_CATEGORIES_PREF_KEY = 'mykas_custom_categories_v1';
const CATEGORY_ICON_BASE_DIR = '/images/mykas/transaksi/';
const OUTLINE_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13*var(--u))] font-semibold transition-[transform,background-color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]';
const DANGER_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold disabled:opacity-50 transition-[transform,background-color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]';

const CATEGORY_VISUAL_SPECS: Record<
  string,
  [string, string, string, IconCompType]
> = {
  // Pengeluaran (12 Kategori)
  food_drink: ['pengeluaran/konsumsi.png', 'bg-[#059669]/[0.09]', 'text-[#059669]', Utensils],
  household: ['pengeluaran/rumah-tangga.png', 'bg-[#0284C7]/[0.09]', 'text-[#0284C7]', ShoppingCart],
  shopping: ['pengeluaran/belanja.png', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', ShoppingBag],
  transport: ['pengeluaran/transportasi.png', 'bg-[#730217]/[0.08]', 'text-[#730217]', Fuel],
  bills: ['pengeluaran/tagihan.png', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', Receipt],
  housing: ['pengeluaran/hunian.png', 'bg-[#730217]/[0.08]', 'text-[#730217]', Home],
  health: ['pengeluaran/kesehatan.png', 'bg-[#059669]/[0.09]', 'text-[#059669]', HeartPulse],
  entertainment: ['pengeluaran/hiburan.png', 'bg-[#9333EA]/[0.09]', 'text-[#9333EA]', Film],
  travel: ['pengeluaran/travel.png', 'bg-[#0284C7]/[0.09]', 'text-[#0284C7]', Plane],
  education: ['pengeluaran/pendidikan.png', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', GraduationCap],
  social: ['pengeluaran/sosial.png', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', Heart],
  other_expense: ['pengeluaran/lainnya.png', 'bg-[#64748B]/[0.09]', 'text-[#64748B]', MoreHorizontal],

  // Pemasukan (6 Kategori)
  salary: ['pemasukan/gaji.png', 'bg-[#059669]/[0.09]', 'text-[#059669]', ArrowDown],
  bonus: ['pemasukan/bonus.png', 'bg-[#F28C0F]/[0.12]', 'text-[#D97706]', Sparkles],
  business: ['pemasukan/usaha.png', 'bg-[#730217]/[0.08]', 'text-[#730217]', Briefcase],
  investment_return: ['pemasukan/investasi.png', 'bg-[#059669]/[0.09]', 'text-[#059669]', TrendingUp],
  gift: ['pemasukan/hadiah.png', 'bg-[#BF0B2C]/[0.08]', 'text-[#BF0B2C]', Gift],
  other_income: ['pemasukan/lainnya.png', 'bg-[#64748B]/[0.09]', 'text-[#64748B]', MoreHorizontal]
};

const formatIDR = (val: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val)}`;

function getCategoryVisual(
  categoryKey: string,
  type: MyKasTransaction['type'],
  customCategory?: CustomCategoryItem
): CategoryVisual {
  if (type === 'transfer') {
    return {
      imageSrc: null,
      iconBg: 'bg-[#730217]/[0.08]',
      iconText: 'text-[#730217]',
      Icon: ArrowLeftRight
    };
  }
  if (customCategory) {
    const pngSrc = resolveCustomCategoryImageSrc(customCategory.iconKey);
    const colorStyle = getCustomColorStyle(customCategory.colorKey);
    return {
      imageSrc: pngSrc || null,
      iconBg: colorStyle.bgClass,
      iconText: colorStyle.textClass,
      Icon: getCustomLegacyIconComponent(customCategory.iconKey)
    };
  }
  const hit = CATEGORY_VISUAL_SPECS[categoryKey];
  if (hit) {
    return {
      imageSrc: `${CATEGORY_ICON_BASE_DIR}${hit[0]}`,
      iconBg: hit[1],
      iconText: hit[2],
      Icon: hit[3]
    };
  }
  return {
    imageSrc: `${CATEGORY_ICON_BASE_DIR}${type === 'income' ? 'pemasukan' : 'pengeluaran'}/lainnya.png`,
    iconBg: 'bg-[#730217]/[0.08]',
    iconText: 'text-[#730217]',
    Icon: Receipt
  };
}

function getRelativeDateISO(offsetDays = 0): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatDateHeading(dateISO: string, lang: 'id' | 'en'): string {
  if (dateISO === getRelativeDateISO(0)) return lang === 'id' ? 'Hari Ini' : 'Today';
  if (dateISO === getRelativeDateISO(-1)) return lang === 'id' ? 'Kemarin' : 'Yesterday';

  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  return new Date(y, m - 1, d).toLocaleDateString(
    lang === 'id' ? 'id-ID' : 'en-US',
    { day: 'numeric', month: 'short', year: 'numeric' }
  );
}

export const RiwayatPage: React.FC<RiwayatPageProps> = ({
  transactions,
  customCategories: controlledCustomCategories,
  isLoading = false,
  isRefreshing = false,
  onDeleteTransaction,
  onSelectTransaction
}) => {
  const { language, t } = useAppLanguage();
  const isID = language === 'id';

  const [filterType, setFilterType] = useState<HistoryFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [pendingDeleteItem, setPendingDeleteItem] =
    useState<MyKasTransaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failedCategoryImages, setFailedCategoryImages] = useState<
    Record<string, boolean>
  >({});
  const [, setCategoryAssetTick] = useState(0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const customCategoryByKey = useMemo(() => {
    const list =
      controlledCustomCategories ??
      readContextPreference<CustomCategoryItem[]>(CUSTOM_CATEGORIES_PREF_KEY, []);
    const map = new Map<string, CustomCategoryItem>();
    list.forEach((cat) => {
      map.set(cat.key, cat);
    });
    return map;
  }, [controlledCustomCategories, transactions]);

  // Pre-decode seluruh ikon PNG kategori utama & 22 ikon PNG kategori kustom
  useEffect(() => {
    let active = true;
    [
      ...MYKAS_TRANSACTION_CATEGORY_ASSETS,
      ...MYKAS_CUSTOM_CATEGORY_PNG_ASSETS
    ].forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src).then(() => {
          if (active) setCategoryAssetTick((n) => n + 1);
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const blurSearchInput = useCallback(() => {
    triggerHaptic(8);
    searchInputRef.current?.blur();
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
    setIsSearchFocused(false);
  }, []);

  const clearSearch = useCallback(() => {
    triggerHaptic(8);
    setSearchQuery('');
  }, []);

  // Prioritas 1 Back Handler bertahap (LIFO)
  useBackAction(
    pendingDeleteItem === null && searchQuery.trim().length > 0,
    clearSearch
  );
  useBackAction(
    pendingDeleteItem === null && isSearchFocused,
    blurSearchInput
  );

  const showSkeleton = isLoading || isRefreshing;
  const hasTransactionData = !showSkeleton && transactions.length > 0;

  const openDeleteConfirm = useCallback(
    (item: MyKasTransaction) => {
      if (isSearchFocused) blurSearchInput();
      triggerHaptic(12);
      setPendingDeleteItem(item);
    },
    [isSearchFocused, blurSearchInput]
  );

  const closeDeleteConfirm = useCallback(() => {
    setPendingDeleteItem(null);
  }, []);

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

  // Filter & urutkan kronologis dari tanggal transaksi (dateISO) terbaru, lalu waktu catat (createdAt) terbaru
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions
      .filter((item) => {
        if (filterType !== 'all' && item.type !== filterType) return false;
        if (!q) return true;
        return (
          item.categoryLabel[language].toLowerCase().includes(q) ||
          Boolean(item.note && item.note.toLowerCase().includes(q)) ||
          item.walletName.toLowerCase().includes(q) ||
          Boolean(
            item.toWalletName && item.toWalletName.toLowerCase().includes(q)
          )
        );
      })
      .sort((a, b) => {
        const dateDiff = (b.dateISO || '').localeCompare(a.dateISO || '');
        if (dateDiff !== 0) return dateDiff;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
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
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="space-y-[calc(24*var(--u))] pb-[calc(16*var(--u))] select-none"
    >
      {/* Kelompok Kontrol Pencarian & Filter */}
      <div className="space-y-[calc(12*var(--u))]">
        {/* 1. Kolom Pencarian Cepat */}
        {showSkeleton ? (
          <div className="mykas-skeleton h-[calc(44*var(--u))] w-full rounded-[calc(8*var(--u))]" />
        ) : (
          <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] border border-transparent focus-within:border-[#730217] transition-colors duration-[240ms] mykas-skeleton-reveal">
            <Search className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] text-[#64748B] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.riwayat.searchPlaceholder}
              className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label={isID ? 'Hapus pencarian' : 'Clear search'}
                className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-[#FAFAFA] active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
              >
                <X
                  className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]"
                  strokeWidth={2.4}
                />
              </button>
            )}
          </div>
        )}

        {/* 2. Chip Filter Jenis Transaksi */}
        {showSkeleton ? (
          <div className="flex items-center gap-[calc(6*var(--u))] overflow-hidden">
            {[58, 92, 86, 76].map((w, idx) => (
              <div
                key={idx}
                style={{ width: `calc(${w} * var(--u))` }}
                className="mykas-skeleton h-[calc(33*var(--u))] rounded-[calc(8*var(--u))] shrink-0"
              />
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar py-[calc(2*var(--u))] -my-[calc(2*var(--u))] mykas-skeleton-reveal">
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
                  className={`px-[calc(13*var(--u))] h-[calc(33*var(--u))] rounded-[calc(8*var(--u))] text-[calc(12*var(--u))] font-semibold shrink-0 transition-[transform,background-color,color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
                    active
                      ? 'bg-[#730217] text-white'
                      : 'bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#64748B]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Daftar Riwayat Transaksi */}
      <SkeletonSection
        isLoading={showSkeleton}
        hasData={hasTransactionData}
        fallback={
          <div className="space-y-[calc(24*var(--u))]">
            <div className="space-y-[calc(12*var(--u))]">
              <SkeletonTitle width="78px" size="sm" />
              <SkeletonList count={3} variant="transaction" />
            </div>
            <div className="space-y-[calc(12*var(--u))]">
              <SkeletonTitle width="96px" size="sm" />
              <SkeletonList count={2} variant="transaction" />
            </div>
          </div>
        }
      >
        {groupedSections.length === 0 ? (
          <div className="py-[calc(32*var(--u))] px-[calc(16*var(--u))] flex flex-col items-center justify-center text-center opacity-80">
            <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-full bg-[#F1F5F9] text-[#94A3B8] flex items-center justify-center mb-[calc(8*var(--u))]">
              <ReceiptText
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                strokeWidth={2}
              />
            </span>
            <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#64748B]">
              {t.common.noResults}
            </p>
            <p className="mt-[calc(3*var(--u))] text-[calc(11.5*var(--u))] font-normal text-[#94A3B8] max-w-[calc(240*var(--u))] leading-snug">
              {isID
                ? 'Belum ada transaksi atau coba ubah filter pencarian.'
                : 'No transactions found or try changing your filter.'}
            </p>
          </div>
        ) : (
          <div className="space-y-[calc(24*var(--u))]">
            {groupedSections.map((group) => (
              <section
                key={group.dateKey}
                className="space-y-[calc(12*var(--u))]"
              >
                <h3 className="text-[calc(12*var(--u))] font-semibold text-[#64748B] px-[calc(2*var(--u))]">
                  {group.dateLabel}
                </h3>

                <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] px-[calc(14*var(--u))] py-[calc(6*var(--u))] space-y-[calc(4*var(--u))]">
                  {group.items.map((item) => {
                    const customCategory = customCategoryByKey.get(
                      item.categoryKey
                    );
                    const {
                      imageSrc,
                      iconBg,
                      iconText,
                      Icon: IconComp
                    } = getCategoryVisual(
                      item.categoryKey,
                      item.type,
                      customCategory
                    );
                    const isIncome = item.type === 'income';
                    const isTransfer = item.type === 'transfer';
                    const showCatImage = Boolean(
                      imageSrc && !failedCategoryImages[imageSrc]
                    );

                    const walletLabel =
                      isTransfer && item.toWalletName
                        ? `${item.walletName} → ${item.toWalletName}`
                        : item.walletName;

                    return (
                      <div
                        key={item.id}
                        className="py-[calc(9*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (isSearchFocused) blurSearchInput();
                            triggerHaptic(10);
                            onSelectTransaction?.(item.id);
                          }}
                          className="flex-1 flex items-center gap-[calc(11*var(--u))] min-w-0 text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
                        >
                          {showCatImage && imageSrc ? (
                            <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] p-0 flex items-center justify-center shrink-0 overflow-hidden">
                              <img
                                src={imageSrc}
                                alt={item.categoryLabel[language]}
                                draggable={false}
                                decoding="sync"
                                onError={() =>
                                  setFailedCategoryImages((prev) => ({
                                    ...prev,
                                    [imageSrc]: true
                                  }))
                                }
                                className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
                              />
                            </span>
                          ) : (
                            <span
                              className={`w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] ${iconBg} ${iconText} flex items-center justify-center shrink-0`}
                            >
                              <IconComp
                                className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                                strokeWidth={2.1}
                              />
                            </span>
                          )}

                          <div className="min-w-0 flex-1">
                            <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate">
                              {item.categoryLabel[language]}
                            </p>
                            <p className="text-[calc(10.5*var(--u))] text-[#64748B] truncate mt-[calc(2*var(--u))]">
                              {walletLabel}
                              {item.note ? ` • ${item.note}` : ''}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-[calc(8*var(--u))] shrink-0">
                          <p
                            className={`text-[calc(13*var(--u))] font-semibold tracking-[-0.02em] tabular-nums ${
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
                            className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#64748B] hover:text-[#BF0B2C] flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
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
      </SkeletonSection>

      {/* Bottom Sheet Konfirmasi Hapus Transaksi */}
      <BottomSheet
        open={pendingDeleteItem !== null}
        onClose={closeDeleteConfirm}
        title={t.riwayat.deleteConfirmTitle}
        subtitle={t.riwayat.deleteConfirmDesc}
      >
        {pendingDeleteItem && (
          <div className="space-y-[calc(14*var(--u))]">
            <div className="p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] flex items-center justify-between gap-[calc(10*var(--u))]">
              <div className="min-w-0">
                <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] truncate">
                  {pendingDeleteItem.categoryLabel[language]}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#64748B] truncate mt-[calc(1.5*var(--u))]">
                  {pendingDeleteItem.walletName} • {pendingDeleteItem.dateISO}
                </p>
              </div>
              <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.02em] text-[#BF0B2C] tabular-nums shrink-0">
                {formatIDR(pendingDeleteItem.amount)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  closeDeleteConfirm();
                }}
                className={OUTLINE_BTN_CLS}
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className={DANGER_BTN_CLS}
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
