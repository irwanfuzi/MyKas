import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  ChevronDown,
  Info,
  Landmark,
  Smartphone,
  TrendingUp,
  Wallet,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useBackAction } from '../../lib/back';
import { triggerHaptic } from '../../lib/context';
import {
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { useAppLanguage } from '../../lib/language';
import {
  MyKasWallet,
  NewTransactionInput,
  WalletKind
} from '../../types/finance';

export interface TransferDanaPageProps {
  wallets: MyKasWallet[];
  initialFromWalletId?: string | null;
  onBack: () => void;
  onSubmitTransfer: (input: NewTransactionInput) => Promise<void>;
}

const CASH_WALLET_LOGO_SRC = '/images/mykas/wallets/wallet-tunai.png';
const QUICK_TRANSFER_AMOUNTS = [100000, 250000, 500000, 1000000] as const;

const WALLET_LOGO_MATCHERS: Array<{ keywords: string[]; file: string }> = [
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

function resolveWalletLogoSrc(wallet: MyKasWallet): string | null {
  const normalized = `${wallet.providerName || ''} ${wallet.name || ''}`
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    wallet.kind === 'cash' ||
    normalized.includes('tunai') ||
    normalized.includes('cash')
  ) {
    return CASH_WALLET_LOGO_SRC;
  }

  if (!normalized) return null;

  for (const matcher of WALLET_LOGO_MATCHERS) {
    if (matcher.keywords.some((kw) => normalized.includes(kw))) {
      return `/images/mykas/wallets/${matcher.file}`;
    }
  }

  return null;
}

function getWalletDisplayLabel(
  wallet: MyKasWallet & { providerName?: string | null },
  language: 'id' | 'en'
): string {
  if (wallet.kind === 'cash') {
    return language === 'id' ? 'Tunai' : 'Cash';
  }
  return wallet.providerName?.trim() || wallet.name;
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

function formatNumberID(num: number): string {
  if (!num) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
}

function formatIDR(num: number): string {
  return (
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num)
  );
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const TransferDanaPage: React.FC<TransferDanaPageProps> = ({
  wallets,
  initialFromWalletId = null,
  onBack,
  onSubmitTransfer
}) => {
  const { language, t } = useAppLanguage();

  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [wallets]
  );

  const primaryWalletId = sortedWallets[0]?.id ?? null;

  const [fromWalletId, setFromWalletId] = useState<string>(() => {
    if (
      initialFromWalletId &&
      sortedWallets.some((w) => w.id === initialFromWalletId)
    ) {
      return initialFromWalletId;
    }
    return sortedWallets[0]?.id || '';
  });

  const [toWalletId, setToWalletId] = useState<string>(() => {
    const firstId =
      initialFromWalletId &&
      sortedWallets.some((w) => w.id === initialFromWalletId)
        ? initialFromWalletId
        : sortedWallets[0]?.id || '';
    const second = sortedWallets.find((w) => w.id !== firstId);
    return second?.id || '';
  });

  const [amount, setAmount] = useState<number>(0);
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [swapRotated, setSwapRotated] = useState<boolean>(false);
  const [bannerError, setBannerError] = useState<boolean>(false);
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});
  const [pickerMode, setPickerMode] = useState<'from' | 'to' | null>(null);
  const [isFieldFocused, setIsFieldFocused] = useState<boolean>(false);

  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isLeavingRef = useRef(false);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!isImagePredecoded(CASH_WALLET_LOGO_SRC)) {
      void preloadAndDecodeImage(CASH_WALLET_LOGO_SRC);
    }
  }, []);

  useEffect(() => {
    isLeavingRef.current = false;
    return () => {
      isLeavingRef.current = false;
    };
  }, []);

  const blurActiveField = useCallback(() => {
    triggerHaptic(8);
    amountInputRef.current?.blur();
    noteTextareaRef.current?.blur();
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
    setIsFieldFocused(false);
  }, []);

  const safeBack = useCallback(() => {
    if (isLeavingRef.current) return;
    isLeavingRef.current = true;
    onBackRef.current();
  }, []);

  useBackAction(isFieldFocused && pickerMode === null, blurActiveField);

  useEffect(() => {
    if (sortedWallets.length === 0) return;
    if (!sortedWallets.some((w) => w.id === fromWalletId)) {
      setFromWalletId(sortedWallets[0].id);
    }
    if (
      !sortedWallets.some((w) => w.id === toWalletId) ||
      toWalletId === fromWalletId
    ) {
      const alt = sortedWallets.find((w) => w.id !== fromWalletId);
      setToWalletId(alt?.id || '');
    }
  }, [sortedWallets, fromWalletId, toWalletId]);

  const fromWallet = useMemo(
    () => sortedWallets.find((w) => w.id === fromWalletId) || null,
    [sortedWallets, fromWalletId]
  );

  const toWallet = useMemo(
    () => sortedWallets.find((w) => w.id === toWalletId) || null,
    [sortedWallets, toWalletId]
  );

  const availableBalance = fromWallet?.balance ?? 0;
  const isInsufficientBalance = amount > availableBalance;
  const canSubmit =
    !submitting &&
    Boolean(fromWallet) &&
    Boolean(toWallet) &&
    fromWallet?.id !== toWallet?.id &&
    amount > 0 &&
    !isInsufficientBalance;

  const openWalletPicker = (mode: 'from' | 'to') => {
    if (isFieldFocused) {
      blurActiveField();
    }
    triggerHaptic(8);
    setPickerMode(mode);
  };

  const handleSwapWallets = () => {
    if (!fromWallet || !toWallet) return;
    triggerHaptic(10);
    setSwapRotated((prev) => !prev);
    const prevFrom = fromWalletId;
    const prevTo = toWalletId;
    setFromWalletId(prevTo);
    setToWalletId(prevFrom);
  };

  const handleSelectWallet = (walletId: string) => {
    triggerHaptic(8);
    if (pickerMode === 'from') {
      if (walletId === toWalletId) {
        setToWalletId(fromWalletId);
      }
      setFromWalletId(walletId);
    } else if (pickerMode === 'to') {
      if (walletId === fromWalletId) {
        setFromWalletId(toWalletId);
      }
      setToWalletId(walletId);
    }
    setPickerMode(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !fromWallet || !toWallet) {
      triggerHaptic([24, 34, 24]);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitTransfer({
        type: 'transfer',
        amount,
        categoryKey: 'transfer',
        categoryLabel: {
          id: 'Transfer Dana',
          en: 'Fund Transfer'
        },
        walletId: fromWallet.id,
        walletName: fromWallet.name,
        toWalletId: toWallet.id,
        toWalletName: toWallet.name,
        dateISO: getTodayISO(),
        note: note.trim()
      });
      triggerHaptic([12, 24, 12]);
      safeBack();
    } catch {
      setSubmitting(false);
    }
  };

  const renderWalletIcon = (
    wallet: MyKasWallet,
    logoBgClass: string = 'bg-[#FAFAFA]'
  ) => {
    const logoSrc = resolveWalletLogoSrc(wallet);
    const showLogo = Boolean(logoSrc && !brokenLogos[wallet.id]);
    const { bg, text, Icon: IconComp } = getWalletVisual(wallet.kind);

    if (showLogo && logoSrc) {
      return (
        <span
          className={`w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-full ${logoBgClass} p-[calc(4*var(--u))] flex items-center justify-center shrink-0 overflow-hidden`}
        >
          <img
            src={logoSrc}
            alt={wallet.name}
            draggable={false}
            loading="eager"
            decoding="async"
            onError={() =>
              setBrokenLogos((prev) => ({
                ...prev,
                [wallet.id]: true
              }))
            }
            className="w-full h-full object-contain pointer-events-none select-none"
          />
        </span>
      );
    }

    return (
      <span
        className={`w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-full ${bg} ${text} flex items-center justify-center shrink-0`}
      >
        <IconComp
          className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]"
          strokeWidth={2}
        />
      </span>
    );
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
              safeBack();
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
            {language === 'id' ? 'Transfer Dana' : 'Transfer Funds'}
          </h1>
        </div>
      </header>

      {/* Konten Utama */}
      <form
        id="mykas-transfer-form"
        onSubmit={handleSubmit}
        style={{
          paddingBottom: 'calc(24 * var(--u) + var(--sab))'
        }}
        className="w-full max-w-[680px] mx-auto flex-1 px-[calc(16*var(--u))] pt-[calc(16*var(--u))] space-y-[calc(16*var(--u))]"
      >
        {/* Banner Ilustrasi Pindahkan Dana Antar Wallet (Judul Satu Baris) */}
        <section className="relative overflow-hidden rounded-[calc(10*var(--u))] bg-gradient-to-r from-[#FDF3F5] via-[#FCECEF] to-[#F9E3E8] shadow-[0_1px_4px_rgba(15,23,42,0.03)] pl-[calc(16*var(--u))] pr-0 py-0 min-h-[calc(122*var(--u))] flex items-center">
          <div className="relative z-10 w-[56%] py-[calc(18*var(--u))]">
            <h2 className="text-[calc(14.5*var(--u))] font-bold tracking-[-0.02em] text-[#730217] leading-[1.24] whitespace-nowrap">
              {language === 'id'
                ? 'Pindahkan Dana Antar Wallet'
                : 'Move Funds Between Wallets'}
            </h2>
            <p className="mt-[calc(6*var(--u))] text-[calc(11.5*var(--u))] font-normal text-[#475569] leading-[1.4]">
              {language === 'id'
                ? 'Transfer saldo dengan mudah, cepat, dan aman di MyKas.'
                : 'Transfer balances easily, quickly, and securely in MyKas.'}
            </p>
          </div>

          {!bannerError && (
            <img
              src="/images/mykas/wallets/banner-transfer-dana.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              loading="eager"
              decoding="async"
              onError={() => setBannerError(true)}
              style={{
                transform: 'translate3d(calc(22 * var(--u) + 22px), 0, 0)'
              }}
              className="absolute right-0 bottom-0 p-0 m-0 h-[calc(118*var(--u))] w-auto max-w-none object-contain object-right-bottom pointer-events-none select-none will-change-transform"
            />
          )}
        </section>

        {/* Dari Wallet */}
        <section className="space-y-[calc(5*var(--u))]">
          <label className="block text-[calc(12.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A]">
            {language === 'id' ? 'Dari Wallet' : 'From Wallet'}
          </label>

          <button
            type="button"
            onClick={() => openWalletPicker('from')}
            className="w-full bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] px-[calc(12*var(--u))] py-[calc(9*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
          >
            {fromWallet ? (
              <div className="flex items-center gap-[calc(10*var(--u))] min-w-0 flex-1">
                {renderWalletIcon(fromWallet)}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                    <p className="text-[calc(13.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] truncate leading-tight">
                      {getWalletDisplayLabel(fromWallet, language)}
                    </p>
                    {fromWallet.id === primaryWalletId && (
                      <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#FCECEF] text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                        {language === 'id' ? 'Utama' : 'Primary'}
                      </span>
                    )}
                  </div>
                  <p className="text-[calc(11.5*var(--u))] font-semibold text-[#64748B] truncate mt-[calc(1.5*var(--u))] tabular-nums leading-tight">
                    {formatIDR(fromWallet.balance)}
                  </p>
                </div>
              </div>
            ) : (
              <span className="text-[calc(12.5*var(--u))] text-[#94A3B8]">
                {language === 'id' ? 'Pilih wallet sumber' : 'Select source wallet'}
              </span>
            )}

            <ChevronDown
              className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B] shrink-0"
              strokeWidth={2}
            />
          </button>
        </section>

        {/* Tombol Reverse Tanpa Container */}
        <div className="flex items-center justify-center -my-[calc(6*var(--u))]">
          <button
            type="button"
            onClick={handleSwapWallets}
            aria-label={
              language === 'id'
                ? 'Tukar wallet sumber dan tujuan'
                : 'Swap source and destination wallets'
            }
            className="p-[calc(4*var(--u))] text-[#730217] flex items-center justify-center shrink-0 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
          >
            <ArrowUpDown
              className={`w-[calc(18*var(--u))] h-[calc(18*var(--u))] transition-transform duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                swapRotated ? 'rotate-180' : 'rotate-0'
              }`}
              strokeWidth={2.2}
            />
          </button>
        </div>

        {/* Ke Wallet */}
        <section className="space-y-[calc(5*var(--u))]">
          <label className="block text-[calc(12.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A]">
            {language === 'id' ? 'Ke Wallet' : 'To Wallet'}
          </label>

          <button
            type="button"
            onClick={() => openWalletPicker('to')}
            className="w-full bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] px-[calc(12*var(--u))] py-[calc(9*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
          >
            {toWallet ? (
              <div className="flex items-center gap-[calc(10*var(--u))] min-w-0 flex-1">
                {renderWalletIcon(toWallet)}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                    <p className="text-[calc(13.5*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] truncate leading-tight">
                      {getWalletDisplayLabel(toWallet, language)}
                    </p>
                    {toWallet.id === primaryWalletId && (
                      <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-[#FCECEF] text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                        {language === 'id' ? 'Utama' : 'Primary'}
                      </span>
                    )}
                  </div>
                  <p className="text-[calc(11.5*var(--u))] font-semibold text-[#64748B] truncate mt-[calc(1.5*var(--u))] tabular-nums leading-tight">
                    {formatIDR(toWallet.balance)}
                  </p>
                </div>
              </div>
            ) : (
              <span className="text-[calc(12.5*var(--u))] text-[#94A3B8]">
                {language === 'id'
                  ? 'Pilih wallet tujuan'
                  : 'Select destination wallet'}
              </span>
            )}

            <ChevronDown
              className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B] shrink-0"
              strokeWidth={2}
            />
          </button>
        </section>

        {/* Nominal Transfer + Container Silang Batal Seragam dengan Bottom Sheet */}
        <section className="space-y-[calc(8*var(--u))] pt-[calc(2*var(--u))]">
          <label className="block text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A]">
            {language === 'id' ? 'Nominal Transfer' : 'Transfer Amount'}
          </label>

          <div
            className={`px-[calc(14*var(--u))] h-[calc(48*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] border flex items-center gap-[calc(8*var(--u))] transition-colors duration-[240ms] ${
              isInsufficientBalance
                ? 'border-[#BF0B2C]'
                : 'border-transparent focus-within:border-[#730217]'
            }`}
          >
            <span className="text-[calc(17*var(--u))] font-bold text-[#0F172A] shrink-0">
              Rp
            </span>
            <input
              ref={amountInputRef}
              type="text"
              inputMode="numeric"
              value={formatNumberID(amount)}
              onFocus={() => setIsFieldFocused(true)}
              onBlur={() => setIsFieldFocused(false)}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '');
                const num = digits ? Number(digits) : 0;
                if (num <= 999_999_999_999) {
                  setAmount(num);
                }
              }}
              placeholder="0"
              className="w-full bg-transparent text-[calc(18*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] placeholder:text-[#94A3B8] tabular-nums outline-none focus:outline-none select-text"
            />

            {amount > 0 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setAmount(0);
                }}
                aria-label={
                  language === 'id' ? 'Batalkan nominal' : 'Clear amount'
                }
                className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-[#FAFAFA] text-[#64748B] active:bg-[#F1F5F9] flex items-center justify-center shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
              >
                <X
                  className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]"
                  strokeWidth={2.4}
                />
              </button>
            )}
          </div>

          {isInsufficientBalance && (
            <p className="text-[calc(11.5*var(--u))] text-[#BF0B2C] font-medium tabular-nums">
              {language === 'id'
                ? `Saldo tidak mencukupi (Tersedia: ${formatIDR(availableBalance)})`
                : `Insufficient balance (Available: ${formatIDR(availableBalance)})`}
            </p>
          )}

          {/* 4 Chip Nominal Cepat (Netral saat tidak dipilih, Marun saat dipilih) */}
          <div className="grid grid-cols-4 gap-[calc(6*var(--u))] pt-[calc(2*var(--u))]">
            {QUICK_TRANSFER_AMOUNTS.map((preset) => {
              const active = amount === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setAmount(preset);
                  }}
                  className={`h-[calc(34*var(--u))] px-[calc(4*var(--u))] rounded-[calc(8*var(--u))] text-[calc(10.5*var(--u))] font-semibold tabular-nums transition-[transform,background-color,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
                    active
                      ? 'bg-[#730217] text-white'
                      : 'bg-white text-[#475569] shadow-[0_1px_4px_rgba(15,23,42,0.03)]'
                  }`}
                >
                  {formatIDR(preset)}
                </button>
              );
            })}
          </div>
        </section>

        {/* Catatan (Opsional) */}
        <section className="space-y-[calc(7*var(--u))]">
          <label className="block text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A]">
            {language === 'id' ? 'Catatan' : 'Note'}{' '}
            <span className="font-normal text-[#64748B]">
              ({language === 'id' ? 'Opsional' : 'Optional'})
            </span>
          </label>

          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] border border-transparent focus-within:border-[#730217] transition-colors duration-[240ms]">
            <textarea
              ref={noteTextareaRef}
              rows={3}
              maxLength={100}
              value={note}
              onFocus={() => setIsFieldFocused(true)}
              onBlur={() => setIsFieldFocused(false)}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                language === 'id'
                  ? 'Contoh: Pindah dana ke GoPay.'
                  : 'e.g. Move funds to GoPay.'
              }
              className="w-full resize-none bg-transparent text-[calc(13*var(--u))] font-normal text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
            />
          </div>

          <p className="text-right text-[calc(11*var(--u))] text-[#64748B] tabular-nums">
            {note.length}/100
          </p>
        </section>

        {/* Kotak Informasi Transfer (Warna Netral) */}
        <section className="rounded-[calc(10*var(--u))] bg-[#F1F5F9] px-[calc(14*var(--u))] py-[calc(13*var(--u))] space-y-[calc(6*var(--u))]">
          <div className="flex items-center gap-[calc(8*var(--u))]">
            <Info
              className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#475569] shrink-0"
              strokeWidth={2.2}
            />
            <h3 className="text-[calc(13*var(--u))] font-bold text-[#0F172A]">
              {language === 'id' ? 'Informasi Transfer' : 'Transfer Information'}
            </h3>
          </div>

          <ul className="pl-[calc(22*var(--u))] space-y-[calc(3*var(--u))] list-disc text-[calc(11.5*var(--u))] text-[#475569] leading-[1.45]">
            <li>
              {language === 'id'
                ? 'Transfer dana hanya memindahkan saldo antar wallet.'
                : 'Fund transfers only move balances between wallets.'}
            </li>
            <li>
              {language === 'id'
                ? 'Total saldo keseluruhan tidak berubah.'
                : 'Your overall total balance remains unchanged.'}
            </li>
            <li>
              {language === 'id'
                ? 'Transfer akan dicatat sebagai transaksi transfer.'
                : 'Transfers will be recorded as transfer transactions.'}
            </li>
          </ul>
        </section>

        {/* Tombol Aksi Bawah (Batal & Transfer Sekarang) */}
        <div className="pt-[calc(4*var(--u))] grid grid-cols-2 gap-[calc(10*var(--u))]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              safeBack();
            }}
            className="h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
          >
            {t.common.cancel}
          </button>

          <button
            type="submit"
            disabled={!canSubmit}
            className={`h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13.5*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              canSubmit
                ? 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.97]'
                : 'bg-[#CBD5E1] text-white cursor-not-allowed'
            }`}
          >
            {submitting
              ? t.common.loading
              : language === 'id'
                ? 'Transfer Sekarang'
                : 'Transfer Now'}
          </button>
        </div>
      </form>

      {/* Bottom Sheet Pemilih Wallet (Dari / Ke) — Seragam dengan Container Detail Wallet (#FAFAFA) */}
      <BottomSheet
        open={pickerMode !== null}
        onClose={() => setPickerMode(null)}
        title={
          pickerMode === 'from'
            ? language === 'id'
              ? 'Pilih Wallet Sumber'
              : 'Select Source Wallet'
            : language === 'id'
              ? 'Pilih Wallet Tujuan'
              : 'Select Destination Wallet'
        }
      >
        <div className="max-h-[56dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
            {sortedWallets.map((w) => {
              const isSelected =
                pickerMode === 'from'
                  ? w.id === fromWalletId
                  : w.id === toWalletId;
              const isPrimary = w.id === primaryWalletId;

              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => handleSelectWallet(w.id)}
                  className={`w-full px-[calc(13*var(--u))] py-[calc(10.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:opacity-80 ${
                    isSelected ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                  }`}
                >
                  <div className="flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1">
                    {renderWalletIcon(w, 'bg-white')}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-[calc(6*var(--u))] min-w-0">
                        <p
                          className={`text-[calc(13.5*var(--u))] font-semibold leading-snug truncate ${
                            isSelected ? 'text-[#730217]' : 'text-[#0F172A]'
                          }`}
                        >
                          {getWalletDisplayLabel(w, language)}
                        </p>
                        {isPrimary && (
                          <span className="px-[calc(6.5*var(--u))] py-[calc(1.5*var(--u))] rounded-full bg-white text-[#730217] text-[calc(9.5*var(--u))] font-semibold leading-tight shrink-0">
                            {language === 'id' ? 'Utama' : 'Primary'}
                          </span>
                        )}
                      </div>
                      <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] truncate tabular-nums mt-[calc(1*var(--u))]">
                        {formatIDR(w.balance)}
                      </p>
                    </div>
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
        </div>
      </BottomSheet>
    </div>
  );
};

export default TransferDanaPage;
