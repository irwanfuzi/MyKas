import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Edit3,
  Landmark,
  Plus,
  Smartphone,
  Trash2,
  TrendingUp,
  Wallet
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import ManageWalletSheet from '../../components/ManageWalletSheet';
import { useScreenBack } from '../../lib/back';
import { triggerHaptic } from '../../lib/context';
import { useAppLanguage } from '../../lib/language';
import { MyKasWallet, WalletKind } from '../../types/finance';

export interface RincianWalletPageProps {
  wallets: MyKasWallet[];
  highlightedWalletId?: string | null;
  onBack: () => void;
  onSaveWallet: (params: {
    id?: string;
    name: string;
    kind: WalletKind;
    balance: number;
  }) => Promise<void>;
  onDeleteWallet: (walletId: string) => Promise<void>;
}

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
  onDeleteWallet
}) => {
  const { language, t } = useAppLanguage();

  const [bannerError, setBannerError] = useState(false);
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});
  const [selectedWallet, setSelectedWallet] = useState<MyKasWallet | null>(
    null
  );
  const [walletFormOpen, setWalletFormOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<MyKasWallet | null>(null);
  const [pendingDeleteWallet, setPendingDeleteWallet] =
    useState<MyKasWallet | null>(null);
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

  const openEditWallet = (wallet: MyKasWallet) => {
    triggerHaptic(10);
    setSelectedWallet(null);
    setEditingWallet(wallet);
    setWalletFormOpen(true);
  };

  const openDeleteConfirm = (wallet: MyKasWallet) => {
    triggerHaptic(12);
    setSelectedWallet(null);
    setPendingDeleteWallet(wallet);
  };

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

      {/* Bottom Sheet Aksi Wallet (Edit / Hapus) */}
      <BottomSheet
        open={selectedWallet !== null}
        onClose={() => setSelectedWallet(null)}
        title={selectedWallet?.name}
        subtitle={
          selectedWallet
            ? `${getWalletKindLabel(selectedWallet.kind, language)} • ${formatIDR(selectedWallet.balance)}`
            : undefined
        }
      >
        {selectedWallet && (
          <div className="space-y-[calc(8*var(--u))]">
            <button
              type="button"
              onClick={() => openEditWallet(selectedWallet)}
              className="w-full p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] flex items-center gap-[calc(11*var(--u))] text-left transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
            >
              <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217]/10 text-[#730217] flex items-center justify-center shrink-0">
                <Edit3 className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                  {language === 'id' ? 'Ubah Wallet' : 'Edit Wallet'}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#64748B]">
                  {language === 'id'
                    ? 'Perbarui nama, jenis, atau saldo wallet'
                    : 'Update wallet name, type, or balance'}
                </p>
              </div>
            </button>

            {wallets.length > 1 && (
              <button
                type="button"
                onClick={() => openDeleteConfirm(selectedWallet)}
                className="w-full p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] flex items-center gap-[calc(11*var(--u))] text-left transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
              >
                <span className="w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 text-[#BF0B2C] flex items-center justify-center shrink-0">
                  <Trash2 className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[calc(13.5*var(--u))] font-semibold text-[#BF0B2C]">
                    {language === 'id' ? 'Hapus Wallet' : 'Delete Wallet'}
                  </p>
                  <p className="text-[calc(11.5*var(--u))] text-[#64748B]">
                    {language === 'id'
                      ? 'Hapus wallet ini dari daftar akun aktif'
                      : 'Remove this wallet from your active accounts'}
                  </p>
                </div>
              </button>
            )}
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
