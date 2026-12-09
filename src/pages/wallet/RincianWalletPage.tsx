import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Calendar,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Landmark,
  Pencil,
  Plus,
  RefreshCw,
  Smartphone,
  Tag,
  Trash2,
  TrendingUp,
  Wallet
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import ManageWalletSheet from '../../components/ManageWalletSheet';
import { useScreenBack } from '../../lib/back';
import { triggerHaptic } from '../../lib/context';
import { useAppLanguage } from '../../lib/language';
import {
  MyKasWallet,
  WalletCategoryKey,
  WalletKind
} from '../../types/finance';

export interface WalletWithMeta extends MyKasWallet {
  category?: WalletCategoryKey | string | null;
  providerName?: string | null;
}

export interface RincianWalletPageProps {
  wallets: WalletWithMeta[];
  highlightedWalletId?: string | null;
  onBack: () => void;
  onSaveWallet: (params: {
    id?: string;
    name: string;
    kind: WalletKind;
    balance: number;
    category?: WalletCategoryKey | string | null;
    providerName?: string | null;
  }) => Promise<void>;
  onDeleteWallet: (walletId: string) => Promise<void>;
  onTransferWallet?: (walletId: string) => void;
}

export const WALLET_CATEGORY_OPTIONS: Array<{
  key: WalletCategoryKey;
  label: { id: string; en: string };
}> = [
  {
    key: 'daily_needs',
    label: { id: 'Kebutuhan Harian', en: 'Daily Needs' }
  },
  {
    key: 'food',
    label: { id: 'Makanan', en: 'Food' }
  },
  {
    key: 'transport',
    label: { id: 'Transportasi', en: 'Transport' }
  },
  {
    key: 'bills',
    label: { id: 'Tagihan', en: 'Bills' }
  },
  {
    key: 'shopping',
    label: { id: 'Belanja', en: 'Shopping' }
  },
  {
    key: 'entertainment',
    label: { id: 'Hiburan', en: 'Entertainment' }
  },
  {
    key: 'savings',
    label: { id: 'Tabungan', en: 'Savings' }
  },
  {
    key: 'emergency_fund',
    label: { id: 'Dana Darurat', en: 'Emergency Fund' }
  },
  {
    key: 'education',
    label: { id: 'Pendidikan', en: 'Education' }
  },
  {
    key: 'health',
    label: { id: 'Kesehatan', en: 'Health' }
  },
  {
    key: 'business',
    label: { id: 'Usaha / Bisnis', en: 'Business' }
  },
  {
    key: 'investment',
    label: { id: 'Investasi', en: 'Investment' }
  },
  {
    key: 'other',
    label: { id: 'Lainnya', en: 'Other' }
  }
];

const WALLET_LOGO_MATCHERS: Array<{ keywords: string[]; file: string }> = [
  // Prioritaskan nama spesifik/syariah lebih dulu agar tidak tertukar dengan nama pendek
  { keywords: ['bca syariah', 'bcasyariah'], file: 'bank-bca-syariah.svg' },
  { keywords: ['bjb syariah', 'bjbsyariah'], file: 'bank-bjb-syariah.svg' },
  { keywords: ['allo bank', 'allobank', 'allo'], file: 'allo-bank.svg' },
  { keywords: ['nanobank', 'nano bank'], file: 'nanobank-syariah.svg' },
  { keywords: ['bank jakarta', 'bank dki', 'dki'], file: 'bank-jakarta.svg' },
  { keywords: ['shopee pay', 'shopeepay', 'spay'], file: 'shopee-pay.svg' },
  { keywords: ['link aja', 'linkaja'], file: 'link-aja.svg' },
  { keywords: ['bank saqu', 'saqu'], file: 'bank-saqu.svg' },
  { keywords: ['neobank', 'neo bank', 'neo', 'bnc'], file: 'neobank.svg' },
  { keywords: ['seabank', 'sea bank'], file: 'seabank.svg' },
  { keywords: ['maybank'], file: 'bank-maybank.svg' },
  { keywords: ['muamalat'], file: 'bank-muamalat.svg' },
  { keywords: ['danamon'], file: 'bank-danamon.svg' },
  { keywords: ['citibank', 'citi'], file: 'bank-citibank.svg' },
  { keywords: ['mandiri', 'livin'], file: 'bank-mandiri.svg' },
  { keywords: ['permata'], file: 'bank-permata.svg' },
  { keywords: ['cimb', 'niaga', 'octo'], file: 'bank-cimb.svg' },
  { keywords: ['ocbc', 'nisp'], file: 'bank-ocbc.svg' },
  { keywords: ['panin'], file: 'bank-panin.svg' },
  { keywords: ['mega'], file: 'bank-mega.svg' },
  { keywords: ['uob', 'tmrw'], file: 'bank-uob.svg' },
  { keywords: ['bca'], file: 'bank-bca.svg' },
  { keywords: ['bjb'], file: 'bank-bjb.svg' },
  { keywords: ['bni', 'wondr'], file: 'bank-bni.svg' },
  { keywords: ['bri', 'brimo'], file: 'bank-bri.svg' },
  { keywords: ['bsi', 'byond'], file: 'bank-bsi.svg' },
  { keywords: ['btn'], file: 'bank-btn.svg' },
  { keywords: ['blu'], file: 'blu.svg' },
  { keywords: ['dana'], file: 'dana.svg' },
  { keywords: ['doku'], file: 'doku.svg' },
  { keywords: ['gopay', 'go-pay', 'go pay'], file: 'gopay.svg' },
  { keywords: ['jago'], file: 'jago.svg' },
  { keywords: ['jenius'], file: 'jenius.svg' },
  { keywords: ['krom'], file: 'krom.svg' },
  { keywords: ['ovo'], file: 'ovo.svg' }
];

function resolveWalletLogoSrc(walletName: string): string | null {
  const normalized = walletName
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return null;

  for (const matcher of WALLET_LOGO_MATCHERS) {
    if (matcher.keywords.some((kw) => normalized.includes(kw))) {
      return `/images/mykas/wallets/${matcher.file}`;
    }
  }

  return null;
}

function getWalletKindLabel(kind: WalletKind, language: 'id' | 'en'): string {
  switch (kind) {
    case 'bank':
      return 'Bank';
    case 'ewallet':
      return 'E-Wallet';
    case 'investment':
      return language === 'id' ? 'Investasi' : 'Investment';
    case 'cash':
    default:
      return language === 'id' ? 'Tunai' : 'Cash';
  }
}

function getWalletCategoryLabel(
  category: string | null | undefined,
  language: 'id' | 'en'
): string {
  if (!category) {
    return language === 'id' ? 'Belum diatur' : 'Not set';
  }
  const matched = WALLET_CATEGORY_OPTIONS.find(
    (item) =>
      item.key === category ||
      item.label.id.toLowerCase() === category.toLowerCase() ||
      item.label.en.toLowerCase() === category.toLowerCase()
  );
  return matched ? matched.label[language] : category;
}

function formatWalletDate(
  isoString: string | undefined,
  language: 'id' | 'en'
): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat(language === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(date);
}

function getWalletVisual(kind: WalletKind) {
  switch (kind) {
    case 'bank':
      return {
        bg: 'bg-[#FEF3E2]',
        text: 'text-[#C26A0A]',
        Icon: Landmark
      };
    case 'ewallet':
      return {
        bg: 'bg-[#E6F4FE]',
        text: 'text-[#0284C7]',
        Icon: Smartphone
      };
    case 'investment':
      return {
        bg: 'bg-[#E8F8F0]',
        text: 'text-[#059669]',
        Icon: TrendingUp
      };
    case 'cash':
    default:
      return {
        bg: 'bg-[#FCECEF]',
        text: 'text-[#730217]',
        Icon: Wallet
      };
  }
}

export const RincianWalletPage: React.FC<RincianWalletPageProps> = ({
  wallets,
  highlightedWalletId = null,
  onBack,
  onSaveWallet,
  onDeleteWallet,
  onTransferWallet
}) => {
  const { language, t } = useAppLanguage();

  const [bannerError, setBannerError] = useState(false);
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});
  const [selectedWallet, setSelectedWallet] = useState<WalletWithMeta | null>(
    null
  );
  const [hideDetailBalance, setHideDetailBalance] = useState(false);
  const [walletFormOpen, setWalletFormOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<WalletWithMeta | null>(
    null
  );
  const [pendingDeleteWallet, setPendingDeleteWallet] =
    useState<WalletWithMeta | null>(null);
  const [deletingWallet, setDeletingWallet] = useState(false);

  // Daftarkan ke Global Back Handler (Prioritas 2: mundur 1 layar saat tidak ada BottomSheet terbuka)
  useScreenBack(true, onBack);

  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [wallets]
  );

  const formatIDR = (val: number) =>
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val);

  const openAddWallet = () => {
    triggerHaptic(10);
    setEditingWallet(null);
    setWalletFormOpen(true);
  };

  const openEditWallet = (wallet: WalletWithMeta) => {
    triggerHaptic(10);
    setSelectedWallet(null);
    setEditingWallet(wallet);
    setWalletFormOpen(true);
  };

  const openDeleteConfirm = (wallet: WalletWithMeta) => {
    triggerHaptic(12);
    setSelectedWallet(null);
    setPendingDeleteWallet(wallet);
  };

  const handleTransferFromDetail = (wallet: WalletWithMeta) => {
    if (wallets.length < 2) return;
    triggerHaptic(10);
    setSelectedWallet(null);
    onTransferWallet?.(wallet.id);
  };

  const selectedWalletIndex = useMemo(() => {
    if (!selectedWallet) return -1;
    return sortedWallets.findIndex((item) => item.id === selectedWallet.id);
  }, [selectedWallet, sortedWallets]);

  const selectedWalletVisual = selectedWallet
    ? getWalletVisual(selectedWallet.kind)
    : null;
  const selectedWalletLogo = selectedWallet
    ? resolveWalletLogoSrc(selectedWallet.name)
    : null;
  const showSelectedWalletLogo = Boolean(
    selectedWallet && selectedWalletLogo && !brokenLogos[selectedWallet.id]
  );

  const isSelectedPrimary = selectedWalletIndex === 0;
  const isSelectedActive =
    !isSelectedPrimary &&
    selectedWalletIndex === 1 &&
    (selectedWallet?.balance ?? 0) > 0;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="min-h-dvh w-full bg-[#FAFAFA] text-[#0F172A] select-none flex flex-col overscroll-y-none"
    >
      {/* Top Bleed Maroon Solid + Sticky Header Subpage (Tombol Back Tanpa Container) */}
      <header
        style={{ paddingTop: 'calc(11 * var(--u) + var(--sat))' }}
        className="sticky top-0 z-30 bg-[#730217] text-white"
      >
        <div className="max-w-[680px] mx-auto px-[calc(16*var(--u))] pb-[calc(11*var(--u))] flex items-center gap-[calc(12*var(--u))]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onBack();
            }}
            aria-label={language === 'id' ? 'Kembali' : 'Back'}
            className="p-[calc(3*var(--u))] -ml-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
          >
            <ArrowLeft
              className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
              strokeWidth={2.2}
            />
          </button>

          <h1 className="text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] text-white truncate">
            {language === 'id' ? 'Rincian Wallet' : 'Wallet Details'}
          </h1>
        </div>
      </header>

      {/* Konten Utama */}
      <main
        style={{
          paddingBottom: 'calc(104 * var(--u) + var(--sab))'
        }}
        className="w-full max-w-[680px] mx-auto flex-1 px-[calc(16*var(--u))] pt-[calc(16*var(--u))] space-y-[calc(24*var(--u))]"
      >
        {/* Banner Ilustrasi Kelola Semua Wallet — Borderless + Ambient Shadow 3% */}
        <section className="relative overflow-hidden rounded-[calc(10*var(--u))] bg-gradient-to-r from-[#FDF3F5] via-[#FCECEF] to-[#F9E3E8] shadow-[0_1px_4px_rgba(15,23,42,0.03)] px-[calc(16*var(--u))] py-[calc(18*var(--u))] min-h-[calc(124*var(--u))] flex items-center">
          <div className="relative z-10 w-[58%] pr-[calc(4*var(--u))]">
            <h2 className="text-[calc(15.5*var(--u))] font-bold tracking-[-0.02em] text-[#730217] leading-[1.24]">
              {language === 'id'
                ? 'Kelola Semua Wallet dalam Satu Tempat'
                : 'Manage All Wallets in One Place'}
            </h2>
            <p className="mt-[calc(6*var(--u))] text-[calc(11.5*var(--u))] font-normal text-[#475569] leading-[1.4]">
              {language === 'id'
                ? 'Atur saldo, pantau penggunaan, dan kelola keuanganmu lebih rapi.'
                : 'Manage balances, track usage, and keep your finances neatly organized.'}
            </p>
          </div>

          {!bannerError && (
            <img
              src="/images/mykas/wallets/banner-wallet.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              loading="eager"
              decoding="async"
              onError={() => setBannerError(true)}
              className="absolute -right-[calc(10*var(--u))] -bottom-[calc(11*var(--u))] h-[calc(138*var(--u))] w-auto max-w-none object-contain object-right-bottom pointer-events-none select-none"
            />
          )}
        </section>

        {/* Daftar Semua Wallet — Borderless + Ambient Shadow 3% */}
        <section>
          <h3 className="text-[calc(15*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] mb-[calc(12*var(--u))]">
            {language === 'id'
              ? `Semua Wallet (${sortedWallets.length})`
              : `All Wallets (${sortedWallets.length})`}
          </h3>

          <div className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden divide-y divide-[#F1F5F9]">
            {sortedWallets.map((w, index) => {
              const { bg, text, Icon: IconComp } = getWalletVisual(w.kind);
              const logoSrc = resolveWalletLogoSrc(w.name);
              const showLogo = Boolean(logoSrc && !brokenLogos[w.id]);
              const isHighlighted = highlightedWalletId === w.id;
              const isPrimary = index === 0;
              const isActiveBadge = !isPrimary && index === 1 && w.balance > 0;

              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setHideDetailBalance(false);
                    setSelectedWallet(w);
                  }}
                  className={`w-full px-[calc(14*var(--u))] py-[calc(13.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[220ms] active:bg-[#FAFAFA] ${
                    isHighlighted ? 'bg-[#730217]/[0.03]' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center gap-[calc(12*var(--u))] min-w-0 flex-1">
                    {showLogo && logoSrc ? (
                      <span className="w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-full bg-[#FAFAFA] p-[calc(7*var(--u))] flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src={logoSrc}
                          alt={w.name}
                          draggable={false}
                          loading="eager"
                          decoding="async"
                          onError={() =>
                            setBrokenLogos((prev) => ({
                              ...prev,
                              [w.id]: true
                            }))
                          }
                          className="w-full h-full object-contain pointer-events-none select-none"
                        />
                      </span>
                    ) : (
                      <span
                        className={`w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-full ${bg} ${text} flex items-center justify-center shrink-0`}
                      >
                        <IconComp
                          className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                          strokeWidth={2}
                        />
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                        <span className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate">
                          {w.name}
                        </span>

                        {isPrimary && (
                          <span className="px-[calc(7*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#FCECEF] text-[#730217] text-[calc(10*var(--u))] font-semibold leading-tight shrink-0">
                            {language === 'id' ? 'Utama' : 'Primary'}
                          </span>
                        )}

                        {isActiveBadge && (
                          <span className="px-[calc(7*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#E6F7F0] text-[#059669] text-[calc(10*var(--u))] font-semibold leading-tight shrink-0">
                            {language === 'id' ? 'Aktif' : 'Active'}
                          </span>
                        )}
                      </div>

                      <p className="text-[calc(11.5*var(--u))] font-normal text-[#64748B] mt-[calc(1.5*var(--u))] truncate">
                        {getWalletKindLabel(w.kind, language)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
                    <span className="text-[calc(14*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] tabular-nums">
                      {formatIDR(w.balance)}
                    </span>
                    <ChevronRight
                      className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0"
                      strokeWidth={2}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Tombol Aksi Utama (+ Tambah Wallet) — Sedikit Lebih ke Atas & Flat */}
      <div
        style={{
          paddingBottom: 'calc(28 * var(--u) + var(--sab))'
        }}
        className="fixed bottom-0 inset-x-0 z-20 bg-[#FAFAFA] pt-[calc(10*var(--u))] px-[calc(16*var(--u))]"
      >
        <div className="max-w-[680px] mx-auto">
          <button
            type="button"
            onClick={openAddWallet}
            className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold flex items-center justify-center gap-[calc(7*var(--u))] transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
          >
            <Plus
              className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
              strokeWidth={2.4}
            />
            <span>
              {language === 'id' ? 'Tambah Wallet' : 'Add Wallet'}
            </span>
          </button>
        </div>
      </div>

      {/* Bottom Sheet Detail Wallet */}
      <BottomSheet
        open={selectedWallet !== null}
        onClose={() => setSelectedWallet(null)}
        title={language === 'id' ? 'Detail Wallet' : 'Wallet Detail'}
      >
        {selectedWallet && selectedWalletVisual && (
          <div className="space-y-[calc(12*var(--u))]">
            {/* Identitas Wallet */}
            <div className="flex items-center gap-[calc(12*var(--u))]">
              {showSelectedWalletLogo && selectedWalletLogo ? (
                <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-full bg-[#FAFAFA] p-[calc(8*var(--u))] flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={selectedWalletLogo}
                    alt={selectedWallet.name}
                    draggable={false}
                    loading="eager"
                    decoding="async"
                    onError={() =>
                      setBrokenLogos((prev) => ({
                        ...prev,
                        [selectedWallet.id]: true
                      }))
                    }
                    className="w-full h-full object-contain pointer-events-none select-none"
                  />
                </span>
              ) : (
                <span
                  className={`w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-full ${selectedWalletVisual.bg} ${selectedWalletVisual.text} flex items-center justify-center shrink-0`}
                >
                  <selectedWalletVisual.Icon
                    className="w-[calc(21*var(--u))] h-[calc(21*var(--u))]"
                    strokeWidth={2}
                  />
                </span>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                  <h3 className="text-[calc(16*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] truncate">
                    {selectedWallet.name}
                  </h3>

                  {isSelectedPrimary && (
                    <span className="px-[calc(7.5*var(--u))] py-[calc(2*var(--u))] rounded-full bg-[#FCECEF] text-[#730217] text-[calc(10*var(--u))] font-semibold leading-tight shrink-0">
                      {language === 'id' ? 'Utama' : 'Primary'}
                    </span>
                  )}

                  {isSelectedActive && (
                    <span className="px-[calc(7.5*var(--u))] py-[calc(2*var(--u))] rounded-full bg-[#E6F7F0] text-[#059669] text-[calc(10*var(--u))] font-semibold leading-tight shrink-0">
                      {language === 'id' ? 'Aktif' : 'Active'}
                    </span>
                  )}
                </div>

                <p className="text-[calc(12.5*var(--u))] font-normal text-[#64748B] mt-[calc(1.5*var(--u))]">
                  {getWalletKindLabel(selectedWallet.kind, language)}
                </p>
              </div>
            </div>

            {/* Kartu Saldo Saat Ini */}
            <div className="rounded-[calc(10*var(--u))] bg-[#FDF2F4] px-[calc(16*var(--u))] py-[calc(14*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]">
              <div className="min-w-0">
                <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                  {language === 'id' ? 'Saldo Saat Ini' : 'Current Balance'}
                </p>
                <p className="mt-[calc(4*var(--u))] text-[calc(22*var(--u))] font-bold tracking-[-0.03em] text-[#0F172A] leading-tight tabular-nums truncate">
                  {hideDetailBalance
                    ? 'Rp ••••••••'
                    : formatIDR(selectedWallet.balance)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setHideDetailBalance((prev) => !prev);
                }}
                aria-label={
                  hideDetailBalance
                    ? language === 'id'
                      ? 'Tampilkan saldo'
                      : 'Show balance'
                    : language === 'id'
                      ? 'Sembunyikan saldo'
                      : 'Hide balance'
                }
                className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full text-[#64748B] active:bg-[#730217]/10 flex items-center justify-center shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
              >
                {hideDetailBalance ? (
                  <EyeOff
                    className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                    strokeWidth={2}
                  />
                ) : (
                  <Eye
                    className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                    strokeWidth={2}
                  />
                )}
              </button>
            </div>

            {/* Tombol Transfer Dana — Solid Primary Maroon */}
            <button
              type="button"
              disabled={wallets.length < 2}
              onClick={() => handleTransferFromDetail(selectedWallet)}
              className="w-full rounded-[calc(10*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white px-[calc(16*var(--u))] py-[calc(11*var(--u))] flex items-center justify-center gap-[calc(12*var(--u))] text-left disabled:opacity-45 transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
            >
              <ArrowLeftRight
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] text-white shrink-0"
                strokeWidth={2.2}
              />
              <div className="min-w-0">
                <p className="text-[calc(14*var(--u))] font-bold tracking-[-0.015em] text-white leading-tight">
                  {language === 'id' ? 'Transfer Dana' : 'Transfer Funds'}
                </p>
                <p className="mt-[calc(2*var(--u))] text-[calc(10.5*var(--u))] font-normal text-white/85 leading-tight">
                  {language === 'id'
                    ? 'Pindahkan dana ke wallet lain.'
                    : 'Move funds to another wallet.'}
                </p>
              </div>
            </button>

            {/* Daftar Informasi Detail Wallet */}
            <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] divide-y divide-[#F1F5F9] overflow-hidden">
              {/* Jenis Wallet */}
              <div className="px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
                <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                  <CreditCard
                    className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#730217] shrink-0"
                    strokeWidth={2}
                  />
                  <span className="text-[calc(12.5*var(--u))] font-normal text-[#64748B] truncate">
                    {language === 'id' ? 'Jenis Wallet' : 'Wallet Type'}
                  </span>
                </div>
                <span className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] shrink-0">
                  {getWalletKindLabel(selectedWallet.kind, language)}
                </span>
              </div>

              {/* Informasi Dinamis: Nama Bank / Nama Penyedia (Tidak Tampil untuk Tunai) */}
              {selectedWallet.kind !== 'cash' && (
                <div className="px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
                  <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                    {selectedWallet.kind === 'bank' ? (
                      <Landmark
                        className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#730217] shrink-0"
                        strokeWidth={2}
                      />
                    ) : (
                      <Smartphone
                        className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#730217] shrink-0"
                        strokeWidth={2}
                      />
                    )}
                    <span className="text-[calc(12.5*var(--u))] font-normal text-[#64748B] truncate">
                      {selectedWallet.kind === 'bank'
                        ? language === 'id'
                          ? 'Nama Bank'
                          : 'Bank Name'
                        : language === 'id'
                          ? 'Nama Penyedia'
                          : 'Provider Name'}
                    </span>
                  </div>
                  <span className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] truncate max-w-[52%] text-right">
                    {selectedWallet.providerName || selectedWallet.name}
                  </span>
                </div>
              )}

              {/* Kategori Wallet (Opsional) */}
              <div className="px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
                <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                  <Tag
                    className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#730217] shrink-0"
                    strokeWidth={2}
                  />
                  <span className="text-[calc(12.5*var(--u))] font-normal text-[#64748B] truncate">
                    {language === 'id' ? 'Kategori Wallet' : 'Wallet Category'}
                  </span>
                </div>
                <span
                  className={`text-[calc(13*var(--u))] font-semibold truncate max-w-[52%] text-right ${
                    selectedWallet.category
                      ? 'text-[#0F172A]'
                      : 'text-[#94A3B8] font-medium'
                  }`}
                >
                  {getWalletCategoryLabel(selectedWallet.category, language)}
                </span>
              </div>

              {/* Tanggal Dibuat */}
              <div className="px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
                <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                  <Calendar
                    className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#730217] shrink-0"
                    strokeWidth={2}
                  />
                  <span className="text-[calc(12.5*var(--u))] font-normal text-[#64748B] truncate">
                    {language === 'id' ? 'Tanggal Dibuat' : 'Created Date'}
                  </span>
                </div>
                <span className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] tabular-nums shrink-0">
                  {formatWalletDate(selectedWallet.createdAt, language)}
                </span>
              </div>

              {/* Terakhir Diperbarui */}
              <div className="px-[calc(14*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
                <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                  <RefreshCw
                    className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#730217] shrink-0"
                    strokeWidth={2}
                  />
                  <span className="text-[calc(12.5*var(--u))] font-normal text-[#64748B] truncate">
                    {language === 'id' ? 'Terakhir Diperbarui' : 'Last Updated'}
                  </span>
                </div>
                <span className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] tabular-nums shrink-0">
                  {formatWalletDate(selectedWallet.updatedAt, language)}
                </span>
              </div>
            </div>

            {/* Tombol Aksi Bawah: Ubah Wallet (Outline) & Hapus Wallet (Solid) */}
            <div className="grid grid-cols-2 gap-[calc(10*var(--u))] pt-[calc(4*var(--u))]">
              <button
                type="button"
                onClick={() => openEditWallet(selectedWallet)}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(7*var(--u))] transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
              >
                <Pencil
                  className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                  strokeWidth={2.2}
                />
                <span>
                  {language === 'id' ? 'Ubah Wallet' : 'Edit Wallet'}
                </span>
              </button>

              <button
                type="button"
                disabled={wallets.length <= 1}
                onClick={() => openDeleteConfirm(selectedWallet)}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(7*var(--u))] disabled:opacity-45 transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
              >
                <Trash2
                  className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
                  strokeWidth={2.2}
                />
                <span>
                  {language === 'id' ? 'Hapus Wallet' : 'Delete Wallet'}
                </span>
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Bottom Sheet Tambah / Edit Wallet */}
      <ManageWalletSheet
        open={walletFormOpen}
        onClose={() => setWalletFormOpen(false)}
        editingWallet={editingWallet}
        onSave={onSaveWallet}
      />

      {/* Bottom Sheet Konfirmasi Hapus Wallet */}
      <BottomSheet
        open={pendingDeleteWallet !== null}
        onClose={() => setPendingDeleteWallet(null)}
        title={language === 'id' ? 'Hapus Wallet Ini?' : 'Delete This Wallet?'}
        subtitle={
          language === 'id'
            ? 'Wallet akan dihapus dari daftar akun aktif Anda.'
            : 'This wallet will be removed from your active accounts.'
        }
      >
        {pendingDeleteWallet && (
          <div className="space-y-[calc(14*var(--u))]">
            <div className="p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] flex items-center justify-between gap-[calc(10*var(--u))]">
              <span className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] truncate">
                {pendingDeleteWallet.name}
              </span>
              <span className="text-[calc(13.5*var(--u))] font-semibold text-[#730217] shrink-0 tabular-nums">
                {formatIDR(pendingDeleteWallet.balance)}
              </span>
            </div>

            <div className="flex items-center gap-[calc(8*var(--u))]">
              <button
                type="button"
                onClick={() => setPendingDeleteWallet(null)}
                className="flex-1 h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#0F172A] text-[calc(13*var(--u))] font-semibold transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={deletingWallet}
                onClick={async () => {
                  setDeletingWallet(true);
                  try {
                    await onDeleteWallet(pendingDeleteWallet.id);
                    triggerHaptic([15, 25, 15]);
                    setPendingDeleteWallet(null);
                  } finally {
                    setDeletingWallet(false);
                  }
                }}
                className="flex-1 h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold disabled:opacity-50 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
              >
                {deletingWallet ? t.common.loading : t.common.delete}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};

export default RincianWalletPage;
