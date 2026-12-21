import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Briefcase,
  Check,
  ChevronRight,
  HeartHandshake,
  Landmark,
  MoreHorizontal,
  PiggyBank,
  Receipt,
  Search,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
  X
} from 'lucide-react';
import BottomSheet from './BottomSheet';
import { useBackAction } from '../lib/back';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';
import {
  MYKAS_WALLET_CATEGORY_ASSETS,
  isImagePredecoded,
  preloadAndDecodeImage
} from '../lib/imagePreload';
import {
  MyKasWallet,
  WalletCategoryKey,
  WalletKind
} from '../types/finance';

export type { WalletCategoryKey };

export interface WalletEditableData extends MyKasWallet {
  category?: WalletCategoryKey | string | null;
  providerName?: string | null;
}

export interface ManageWalletSheetProps {
  open: boolean;
  onClose: () => void;
  editingWallet: WalletEditableData | null;
  isEditingPrimary?: boolean;
  onSave: (params: {
    id?: string;
    name: string;
    kind: WalletKind;
    balance: number;
    category?: WalletCategoryKey | string | null;
    providerName?: string | null;
    isPrimary?: boolean;
  }) => Promise<void>;
}

interface ProviderPreset {
  id: string;
  name: string;
  kind: WalletKind;
  logoFile: string | null;
  keywords: string[];
}

export interface WalletCategoryOption {
  key: WalletCategoryKey;
  label: { id: string; en: string };
  desc: { id: string; en: string };
  imageSrc: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

type ProviderFilterKey = 'all' | 'bank' | 'ewallet' | 'cash';

const CASH_WALLET_LOGO_SRC = '/images/mykas/wallets/wallet-tunai.png';
const WALLET_CATEGORY_IMG_DIR = '/images/mykas/kategori wallet/';

const PROVIDER_FILTER_CHIPS: ReadonlyArray<{
  key: ProviderFilterKey;
  label: { id: string; en: string };
}> = [
  { key: 'all', label: { id: 'Semua', en: 'All' } },
  { key: 'bank', label: { id: 'Bank', en: 'Bank' } },
  { key: 'ewallet', label: { id: 'E-Wallet', en: 'E-Wallet' } },
  { key: 'cash', label: { id: 'Tunai', en: 'Cash' } }
];

const PROVIDER_PRESETS: ReadonlyArray<ProviderPreset> = [
  { id: 'bca', name: 'BCA', kind: 'bank', logoFile: 'bank-bca.svg', keywords: ['bca', 'bank central asia'] },
  { id: 'mandiri', name: 'Bank Mandiri', kind: 'bank', logoFile: 'bank-mandiri.svg', keywords: ['mandiri', 'livin'] },
  { id: 'bri', name: 'BRI', kind: 'bank', logoFile: 'bank-bri.svg', keywords: ['bri', 'brimo'] },
  { id: 'bni', name: 'BNI', kind: 'bank', logoFile: 'bank-bni.svg', keywords: ['bni', 'wondr'] },
  { id: 'bsi', name: 'BSI', kind: 'bank', logoFile: 'bank-bsi.svg', keywords: ['bsi', 'byond', 'syariah'] },
  { id: 'gopay', name: 'GoPay', kind: 'ewallet', logoFile: 'gopay.svg', keywords: ['gopay', 'go-pay', 'go pay'] },
  { id: 'ovo', name: 'OVO', kind: 'ewallet', logoFile: 'ovo.svg', keywords: ['ovo'] },
  { id: 'dana', name: 'DANA', kind: 'ewallet', logoFile: 'dana.svg', keywords: ['dana'] },
  { id: 'shopeepay', name: 'ShopeePay', kind: 'ewallet', logoFile: 'shopee-pay.svg', keywords: ['shopeepay', 'shopee pay', 'spay'] },
  { id: 'cash', name: 'Tunai', kind: 'cash', logoFile: 'wallet-tunai.png', keywords: ['tunai', 'cash', 'dompet'] },
  { id: 'seabank', name: 'SeaBank', kind: 'bank', logoFile: 'seabank.svg', keywords: ['seabank', 'sea bank'] },
  { id: 'jago', name: 'Bank Jago', kind: 'bank', logoFile: 'jago.svg', keywords: ['jago', 'bank jago'] },
  { id: 'blu', name: 'blu by BCA Digital', kind: 'bank', logoFile: 'blu.svg', keywords: ['blu', 'bca digital'] },
  { id: 'jenius', name: 'Jenius', kind: 'bank', logoFile: 'jenius.svg', keywords: ['jenius', 'btpn', 'smbc'] },
  { id: 'cimb', name: 'CIMB Niaga', kind: 'bank', logoFile: 'bank-cimb.svg', keywords: ['cimb', 'niaga', 'octo'] },
  { id: 'permata', name: 'PermataBank', kind: 'bank', logoFile: 'bank-permata.svg', keywords: ['permata'] },
  { id: 'btn', name: 'BTN', kind: 'bank', logoFile: 'bank-btn.svg', keywords: ['btn'] },
  { id: 'danamon', name: 'Danamon', kind: 'bank', logoFile: 'bank-danamon.svg', keywords: ['danamon'] },
  { id: 'ocbc', name: 'OCBC', kind: 'bank', logoFile: 'bank-ocbc.svg', keywords: ['ocbc', 'nisp'] },
  { id: 'maybank', name: 'Maybank', kind: 'bank', logoFile: 'bank-maybank.svg', keywords: ['maybank'] },
  { id: 'mega', name: 'Bank Mega', kind: 'bank', logoFile: 'bank-mega.svg', keywords: ['mega'] },
  { id: 'panin', name: 'PaninBank', kind: 'bank', logoFile: 'bank-panin.svg', keywords: ['panin'] },
  { id: 'uob', name: 'UOB', kind: 'bank', logoFile: 'bank-uob.svg', keywords: ['uob', 'tmrw'] },
  { id: 'bjb', name: 'Bank BJB', kind: 'bank', logoFile: 'bank-bjb.svg', keywords: ['bjb'] },
  { id: 'bca-syariah', name: 'BCA Syariah', kind: 'bank', logoFile: 'bank-bca-syariah.svg', keywords: ['bca syariah', 'bcasyariah'] },
  { id: 'bjb-syariah', name: 'BJB Syariah', kind: 'bank', logoFile: 'bank-bjb-syariah.svg', keywords: ['bjb syariah', 'bjbsyariah'] },
  { id: 'muamalat', name: 'Bank Muamalat', kind: 'bank', logoFile: 'bank-muamalat.svg', keywords: ['muamalat'] },
  { id: 'nanobank', name: 'Nanobank Syariah', kind: 'bank', logoFile: 'nanobank-syariah.svg', keywords: ['nanobank', 'nano bank'] },
  { id: 'bank-jakarta', name: 'Bank DKI', kind: 'bank', logoFile: 'bank-jakarta.svg', keywords: ['bank jakarta', 'bank dki', 'dki'] },
  { id: 'citibank', name: 'Citibank', kind: 'bank', logoFile: 'bank-citibank.svg', keywords: ['citibank', 'citi'] },
  { id: 'allo-bank', name: 'Allo Bank', kind: 'bank', logoFile: 'allo-bank.svg', keywords: ['allo bank', 'allobank', 'allo'] },
  { id: 'neobank', name: 'Neobank', kind: 'bank', logoFile: 'neobank.svg', keywords: ['neobank', 'neo bank', 'neo', 'bnc'] },
  { id: 'bank-saqu', name: 'Bank Saqu', kind: 'bank', logoFile: 'bank-saqu.svg', keywords: ['bank saqu', 'saqu'] },
  { id: 'krom', name: 'Krom Bank', kind: 'bank', logoFile: 'krom.svg', keywords: ['krom'] },
  { id: 'linkaja', name: 'LinkAja', kind: 'ewallet', logoFile: 'link-aja.svg', keywords: ['linkaja', 'link aja'] },
  { id: 'doku', name: 'DOKU', kind: 'ewallet', logoFile: 'doku.svg', keywords: ['doku'] }
];

export const WALLET_CATEGORY_OPTIONS: ReadonlyArray<WalletCategoryOption> = [
  {
    key: 'income_fund',
    label: { id: 'Dana Penghasilan', en: 'Income Fund' },
    desc: {
      id: 'Rekening gaji, honor, dan pemasukan utama',
      en: 'Salary account, payouts, and primary income'
    },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}dana-penghasilan.png`,
    Icon: Banknote
  },
  {
    key: 'daily_fund',
    label: { id: 'Dana Harian', en: 'Daily Fund' },
    desc: { id: 'Pengeluaran rutin sehari-hari', en: 'Everyday operational expenses' },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}dana-harian.png`,
    Icon: Wallet
  },
  {
    key: 'routine_bills',
    label: { id: 'Tagihan Rutin', en: 'Routine Bills' },
    desc: { id: 'Kos, listrik, internet, dan cicilan', en: 'Rent, utilities, internet, and installments' },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}tagihan-rutin.png`,
    Icon: Receipt
  },
  {
    key: 'savings',
    label: { id: 'Tabungan', en: 'Savings' },
    desc: { id: 'Simpanan dana jangka panjang', en: 'Long-term savings allocation' },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}tabungan.png`,
    Icon: PiggyBank
  },
  {
    key: 'emergency_fund',
    label: { id: 'Dana Darurat', en: 'Emergency Fund' },
    desc: { id: 'Cadangan khusus kondisi mendesak', en: 'Reserve for unexpected needs' },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}dana-darurat.png`,
    Icon: ShieldAlert
  },
  {
    key: 'investment',
    label: { id: 'Investasi', en: 'Investment' },
    desc: { id: 'Dana khusus aset dan instrumen investasi', en: 'Funds for investment instruments' },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}investasi.png`,
    Icon: TrendingUp
  },
  {
    key: 'goals',
    label: { id: 'Target', en: 'Goals' },
    desc: { id: 'Dana khusus impian dan rencana tertentu', en: 'Dedicated fund for specific goals' },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}target.png`,
    Icon: Target
  },
  {
    key: 'lifestyle',
    label: { id: 'Gaya Hidup', en: 'Lifestyle' },
    desc: { id: 'Belanja tersier, hobi, dan hiburan', en: 'Leisure, hobbies, and lifestyle spending' },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}gaya-hidup.png`,
    Icon: Sparkles
  },
  {
    key: 'business',
    label: { id: 'Bisnis', en: 'Business' },
    desc: { id: 'Modal dan operasional usaha', en: 'Business capital and operations' },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}bisnis.png`,
    Icon: Briefcase
  },
  {
    key: 'family_fund',
    label: { id: 'Dana Keluarga', en: 'Family Fund' },
    desc: { id: 'Dana bersama rumah tangga dan keluarga', en: 'Shared household and family funds' },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}dana-keluarga.png`,
    Icon: HeartHandshake
  },
  {
    key: 'other',
    label: { id: 'Lainnya', en: 'Other' },
    desc: { id: 'Peruntukan khusus di luar daftar', en: 'Other custom allocation' },
    imageSrc: `${WALLET_CATEGORY_IMG_DIR}lainnya.png`,
    Icon: MoreHorizontal
  }
];

const LEGACY_WALLET_CATEGORY_MAP: Record<string, WalletCategoryKey> = {
  'dana penghasilan': 'income_fund',
  'income fund': 'income_fund',
  salary: 'income_fund',
  payroll: 'income_fund',
  gaji: 'income_fund',
  daily_needs: 'daily_fund',
  'kebutuhan harian': 'daily_fund',
  'daily needs': 'daily_fund',
  food: 'daily_fund',
  makanan: 'daily_fund',
  transport: 'daily_fund',
  transportasi: 'daily_fund',
  bills: 'routine_bills',
  tagihan: 'routine_bills',
  shopping: 'lifestyle',
  belanja: 'lifestyle',
  entertainment: 'lifestyle',
  hiburan: 'lifestyle',
  education: 'goals',
  pendidikan: 'goals',
  health: 'emergency_fund',
  kesehatan: 'emergency_fund',
  'usaha / bisnis': 'business'
};

export function normalizeWalletCategoryKey(
  raw: string | null | undefined
): WalletCategoryKey | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  const direct = WALLET_CATEGORY_OPTIONS.find(
    (item) =>
      item.key === lower ||
      item.label.id.toLowerCase() === lower ||
      item.label.en.toLowerCase() === lower
  );
  if (direct) return direct.key;

  return LEGACY_WALLET_CATEGORY_MAP[lower] ?? null;
}

export function resolveWalletCategoryMeta(
  raw: string | null | undefined
): WalletCategoryOption | null {
  const key = normalizeWalletCategoryKey(raw);
  if (!key) return null;
  return WALLET_CATEGORY_OPTIONS.find((item) => item.key === key) || null;
}

function resolveLogoByProviderName(
  name: string,
  itemKind?: WalletKind
): string | null {
  const normalized = name
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    itemKind === 'cash' ||
    normalized.includes('tunai') ||
    normalized.includes('cash')
  ) {
    return CASH_WALLET_LOGO_SRC;
  }

  if (!normalized) return null;

  const ordered = [
    ...PROVIDER_PRESETS.filter(
      (p) => p.id.includes('syariah') || p.keywords.some((k) => k.includes(' '))
    ),
    ...PROVIDER_PRESETS.filter(
      (p) => !p.id.includes('syariah') && !p.keywords.some((k) => k.includes(' '))
    )
  ];

  for (const preset of ordered) {
    if (preset.logoFile && preset.keywords.some((kw) => normalized.includes(kw))) {
      return `/images/mykas/wallets/${preset.logoFile}`;
    }
  }
  return null;
}

function getKindLabel(kind: WalletKind, language: 'id' | 'en'): string {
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

function getKindVisual(kind: WalletKind) {
  switch (kind) {
    case 'bank':
      return { bg: 'bg-[#FEF3E2]', text: 'text-[#C26A0A]', Icon: Landmark };
    case 'ewallet':
      return { bg: 'bg-[#E6F4FE]', text: 'text-[#0284C7]', Icon: Smartphone };
    case 'investment':
      return { bg: 'bg-[#E8F8F0]', text: 'text-[#059669]', Icon: TrendingUp };
    case 'cash':
    default:
      return { bg: 'bg-[#FCECEF]', text: 'text-[#730217]', Icon: Wallet };
  }
}

function formatNumberID(num: number): string {
  if (!num) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <span className="text-[#730217] font-bold">
        {text.slice(idx, idx + q.length)}
      </span>
      {text.slice(idx + q.length)}
    </>
  );
}

export const ManageWalletSheet: React.FC<ManageWalletSheetProps> = ({
  open,
  onClose,
  editingWallet,
  isEditingPrimary = false,
  onSave
}) => {
  const { language, t } = useAppLanguage();

  const [name, setName] = useState('BCA');
  const [kind, setKind] = useState<WalletKind>('bank');
  const [providerName, setProviderName] = useState('BCA');
  const [category, setCategory] = useState<WalletCategoryKey | null>(null);
  const [balance, setBalance] = useState<number>(0);
  const [isPrimary, setIsPrimary] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);

  const [providerSheetOpen, setProviderSheetOpen] = useState(false);
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [providerSearch, setProviderSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState<ProviderFilterKey>('all');
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});
  const [brokenCategoryImages, setBrokenCategoryImages] = useState<
    Record<string, boolean>
  >({});
  const [isBalanceFocused, setIsBalanceFocused] = useState(false);

  const balanceInputRef = useRef<HTMLInputElement | null>(null);
  const providerSearchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (!isImagePredecoded(CASH_WALLET_LOGO_SRC)) {
      void preloadAndDecodeImage(CASH_WALLET_LOGO_SRC);
    }
    MYKAS_WALLET_CATEGORY_ASSETS.forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src);
      }
    });
  }, [open]);

  useEffect(() => {
    if (!open) {
      setProviderSheetOpen(false);
      setCategorySheetOpen(false);
      setProviderSearch('');
      setProviderFilter('all');
      setIsBalanceFocused(false);
      return;
    }

    if (editingWallet) {
      setName(editingWallet.name);
      setKind(editingWallet.kind);
      setProviderName(
        editingWallet.kind === 'cash'
          ? language === 'id'
            ? 'Tunai'
            : 'Cash'
          : editingWallet.providerName?.trim() || editingWallet.name
      );
      setCategory(normalizeWalletCategoryKey(editingWallet.category));
      setBalance(editingWallet.balance);
      setIsPrimary(isEditingPrimary);
    } else {
      setName('BCA');
      setKind('bank');
      setProviderName('BCA');
      setCategory(null);
      setBalance(0);
      setIsPrimary(false);
    }
  }, [open, editingWallet, isEditingPrimary, language]);

  const blurBalanceInput = useCallback(() => {
    triggerHaptic(8);
    balanceInputRef.current?.blur();
    setIsBalanceFocused(false);
  }, []);

  const clearProviderSearch = useCallback(() => {
    triggerHaptic(8);
    setProviderSearch('');
    providerSearchRef.current?.blur();
  }, []);

  useBackAction(
    open && isBalanceFocused && !providerSheetOpen && !categorySheetOpen,
    blurBalanceInput
  );

  useBackAction(
    providerSheetOpen && providerSearch.trim().length > 0,
    clearProviderSearch
  );

  const selectedCategoryMeta = useMemo(
    () => resolveWalletCategoryMeta(category),
    [category]
  );

  const filteredProviders = useMemo(() => {
    const q = providerSearch.trim().toLowerCase();
    return PROVIDER_PRESETS.filter((item) => {
      if (providerFilter !== 'all' && item.kind !== providerFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.includes(q)) ||
        getKindLabel(item.kind, language).toLowerCase().includes(q)
      );
    });
  }, [providerSearch, providerFilter, language]);

  const selectedProviderLabel =
    kind === 'cash'
      ? language === 'id'
        ? 'Tunai'
        : 'Cash'
      : providerName.trim() || name.trim();

  const selectedProviderLogo = useMemo(
    () => resolveLogoByProviderName(selectedProviderLabel, kind),
    [kind, selectedProviderLabel]
  );

  const canSubmit = selectedProviderLabel.length >= 2 && !saving;

  const handleSelectProvider = (preset: ProviderPreset) => {
    triggerHaptic(8);
    const displayName =
      preset.kind === 'cash'
        ? language === 'id'
          ? 'Tunai'
          : 'Cash'
        : preset.name;
    setName(displayName);
    setProviderName(displayName);
    setKind(preset.kind);
    setProviderSearch('');
    setProviderFilter('all');
    setProviderSheetOpen(false);
  };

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
        name: selectedProviderLabel,
        kind,
        balance,
        category: category || null,
        providerName: kind === 'cash' ? null : selectedProviderLabel,
        isPrimary
      });
      triggerHaptic([12, 25, 12]);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const renderProviderAvatar = (
    label: string,
    itemKind: WalletKind,
    logoSrc: string | null,
    logoKey: string,
    bgClass = 'bg-[#FAFAFA]'
  ) => {
    const showLogo = Boolean(logoSrc && !brokenLogos[logoKey]);
    const visual = getKindVisual(itemKind);

    if (showLogo && logoSrc) {
      return (
        <span
          className={`w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded-full ${bgClass} p-[calc(4*var(--u))] flex items-center justify-center shrink-0 overflow-hidden`}
        >
          <img
            src={logoSrc}
            alt={label}
            draggable={false}
            loading="eager"
            decoding="sync"
            onError={() =>
              setBrokenLogos((prev) => ({
                ...prev,
                [logoKey]: true
              }))
            }
            className="w-full h-full object-contain pointer-events-none select-none"
          />
        </span>
      );
    }

    return (
      <span
        className={`w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded-full ${visual.bg} ${visual.text} flex items-center justify-center shrink-0`}
      >
        <visual.Icon
          className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]"
          strokeWidth={2}
        />
      </span>
    );
  };

  const renderCategoryAvatar = (
    opt: WalletCategoryOption | null,
    sizeClass: string,
    fallbackBgClass: string
  ) => {
    if (opt && !brokenCategoryImages[opt.key]) {
      return (
        <span
          className={`${sizeClass} p-0 overflow-hidden rounded-[calc(8*var(--u))] flex items-center justify-center shrink-0`}
        >
          <img
            src={opt.imageSrc}
            alt={opt.label[language]}
            draggable={false}
            loading="eager"
            decoding="sync"
            onError={() =>
              setBrokenCategoryImages((prev) => ({
                ...prev,
                [opt.key]: true
              }))
            }
            className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
          />
        </span>
      );
    }

    const FallbackIcon = opt?.Icon || ShoppingBag;
    return (
      <span
        className={`${sizeClass} rounded-[calc(8*var(--u))] ${fallbackBgClass} text-[#730217] flex items-center justify-center shrink-0`}
      >
        <FallbackIcon
          className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]"
          strokeWidth={2}
        />
      </span>
    );
  };

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={
          editingWallet
            ? language === 'id'
              ? 'Ubah Wallet'
              : 'Edit Wallet'
            : language === 'id'
              ? 'Tambah Wallet'
              : 'Add Wallet'
        }
      >
        <form
          onSubmit={handleSubmit}
          onContextMenu={(e) => e.preventDefault()}
          className="space-y-[calc(14*var(--u))] select-none"
        >
          {/* Nama Wallet */}
          <div className="space-y-[calc(6*var(--u))]">
            <label className="block text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A]">
              {language === 'id' ? 'Nama Wallet' : 'Wallet Name'}
            </label>

            <button
              type="button"
              onClick={() => {
                if (isBalanceFocused) blurBalanceInput();
                triggerHaptic(8);
                setProviderFilter('all');
                setProviderSheetOpen(true);
              }}
              className="w-full h-[calc(48*var(--u))] px-[calc(12*var(--u))] rounded-[calc(10*var(--u))] bg-white border border-[#E2E8F0] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
            >
              <div className="flex items-center gap-[calc(10*var(--u))] min-w-0 flex-1">
                {renderProviderAvatar(
                  selectedProviderLabel,
                  kind,
                  selectedProviderLogo,
                  `selected-${selectedProviderLabel}`,
                  'bg-[#FAFAFA]'
                )}
                <span className="text-[calc(14*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                  {selectedProviderLabel}
                </span>
              </div>

              <ChevronRight
                className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B] shrink-0"
                strokeWidth={2}
              />
            </button>
          </div>

          {/* Kategori Wallet */}
          <div className="space-y-[calc(6*var(--u))]">
            <label className="block text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A]">
              {language === 'id' ? 'Kategori Wallet' : 'Wallet Category'}
            </label>

            <button
              type="button"
              onClick={() => {
                if (isBalanceFocused) blurBalanceInput();
                triggerHaptic(8);
                setCategorySheetOpen(true);
              }}
              className="w-full h-[calc(48*var(--u))] px-[calc(12*var(--u))] rounded-[calc(10*var(--u))] bg-white border border-[#E2E8F0] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
            >
              <div className="flex items-center gap-[calc(10*var(--u))] min-w-0 flex-1">
                {renderCategoryAvatar(
                  selectedCategoryMeta,
                  'w-[calc(34*var(--u))] h-[calc(34*var(--u))]',
                  'bg-[#FCECEF]'
                )}
                <span
                  className={`text-[calc(14*var(--u))] tracking-[-0.01em] truncate ${
                    selectedCategoryMeta
                      ? 'font-semibold text-[#0F172A]'
                      : 'font-normal text-[#94A3B8]'
                  }`}
                >
                  {selectedCategoryMeta
                    ? selectedCategoryMeta.label[language]
                    : language === 'id'
                      ? 'Pilih kategori (Opsional)'
                      : 'Select category (Optional)'}
                </span>
              </div>

              <ChevronRight
                className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B] shrink-0"
                strokeWidth={2}
              />
            </button>
          </div>

          {/* Saldo Awal / Saldo Saat Ini */}
          <div className="space-y-[calc(6*var(--u))]">
            <label className="block text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A]">
              {editingWallet
                ? language === 'id'
                  ? 'Saldo Saat Ini'
                  : 'Current Balance'
                : language === 'id'
                  ? 'Saldo Awal'
                  : 'Initial Balance'}
            </label>

            <div className="flex items-center gap-[calc(6*var(--u))] px-[calc(14*var(--u))] h-[calc(48*var(--u))] rounded-[calc(10*var(--u))] bg-[#FAFAFA] border border-[#E2E8F0] focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
              <span
                className={`text-[calc(15*var(--u))] font-semibold shrink-0 ${
                  balance > 0 ? 'text-[#0F172A]' : 'text-[#94A3B8]'
                }`}
              >
                Rp
              </span>
              <input
                ref={balanceInputRef}
                type="text"
                inputMode="numeric"
                value={formatNumberID(balance)}
                onFocus={() => setIsBalanceFocused(true)}
                onBlur={() => setIsBalanceFocused(false)}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  const num = digits ? Number(digits) : 0;
                  if (num <= 999_999_999_999) {
                    setBalance(num);
                  }
                }}
                placeholder="0"
                className="w-full bg-transparent text-[calc(16*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] placeholder:text-[#94A3B8] placeholder:font-semibold tabular-nums outline-none focus:outline-none select-text"
              />

              {balance > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setBalance(0);
                  }}
                  aria-label={
                    language === 'id' ? 'Hapus nominal' : 'Clear amount'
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
          </div>

          {/* Toggle Jadikan Wallet Utama */}
          <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] px-[calc(14*var(--u))] py-[calc(12.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]">
            <div className="min-w-0 flex-1">
              <p className="text-[calc(13.5*var(--u))] font-bold tracking-[-0.01em] text-[#0F172A] leading-snug">
                {language === 'id'
                  ? 'Jadikan Wallet Utama'
                  : 'Set as Primary Wallet'}
              </p>
              <p className="text-[calc(11*var(--u))] font-normal text-[#64748B] mt-[calc(2*var(--u))] leading-[1.35]">
                {language === 'id'
                  ? 'Digunakan sebagai wallet default untuk transaksi.'
                  : 'Used as your default wallet for transactions.'}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isPrimary}
              aria-label={
                language === 'id'
                  ? 'Jadikan Wallet Utama'
                  : 'Set as Primary Wallet'
              }
              onClick={() => {
                triggerHaptic(10);
                setIsPrimary((prev) => !prev);
              }}
              className={`relative w-[calc(44*var(--u))] h-[calc(26*var(--u))] rounded-full transition-colors duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${
                isPrimary ? 'bg-[#730217]' : 'bg-[#CBD5E1]'
              }`}
            >
              <span
                style={{
                  transform: isPrimary
                    ? 'translate3d(calc(20 * var(--u)), 0, 0)'
                    : 'translate3d(calc(2 * var(--u)), 0, 0)'
                }}
                className="block w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.16)] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              />
            </button>
          </div>

          {/* Tombol Aksi Bawah (Batal & Simpan Wallet) */}
          <div className="pt-[calc(4*var(--u))] grid grid-cols-2 gap-[calc(10*var(--u))]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onClose();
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
              {saving
                ? t.common.loading
                : language === 'id'
                  ? 'Simpan Wallet'
                  : 'Save Wallet'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Bottom Sheet Pemilih Wallet */}
      <BottomSheet
        open={providerSheetOpen}
        onClose={() => {
          setProviderSearch('');
          setProviderFilter('all');
          setProviderSheetOpen(false);
        }}
        title={language === 'id' ? 'Pilih Wallet' : 'Select Wallet'}
      >
        <div className="h-[62dvh] flex flex-col space-y-[calc(10*var(--u))] select-none">
          <div className="px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-[#E2E8F0] focus-within:border-[#730217] focus-within:bg-white flex items-center gap-[calc(8*var(--u))] shrink-0 transition-colors duration-[240ms]">
            <Search
              className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] shrink-0"
              strokeWidth={2}
            />
            <input
              ref={providerSearchRef}
              type="text"
              value={providerSearch}
              onChange={(e) => setProviderSearch(e.target.value)}
              placeholder={
                language === 'id'
                  ? 'Cari bank, e-wallet, atau tunai...'
                  : 'Search bank, e-wallet, or cash...'
              }
              className="w-full bg-transparent text-[calc(13*var(--u))] font-medium text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
            />
            {providerSearch.length > 0 && (
              <button
                type="button"
                onClick={clearProviderSearch}
                aria-label={language === 'id' ? 'Hapus pencarian' : 'Clear search'}
                className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
              >
                <X className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" strokeWidth={2.4} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-[calc(6*var(--u))] overflow-x-auto no-scrollbar shrink-0">
            {PROVIDER_FILTER_CHIPS.map((chip) => {
              const active = providerFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setProviderFilter(chip.key);
                  }}
                  className={`h-[calc(32*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] text-[calc(12*var(--u))] font-semibold whitespace-nowrap shrink-0 transition-[transform,background-color,color] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
                    active
                      ? 'bg-[#730217] text-white'
                      : 'bg-[#FAFAFA] text-[#475569]'
                  }`}
                >
                  {chip.label[language]}
                </button>
              );
            })}
          </div>

          {providerSearch.trim().length > 0 && (
            <p className="text-[calc(11*var(--u))] font-medium text-[#64748B] shrink-0">
              {language === 'id'
                ? `${filteredProviders.length} saran ditemukan`
                : `${filteredProviders.length} suggestions found`}
            </p>
          )}

          <div className="flex-1 overflow-y-auto no-scrollbar pb-[calc(6*var(--u))]">
            {filteredProviders.length > 0 ? (
              <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
                {filteredProviders.map((item) => {
                  const displayName =
                    item.kind === 'cash'
                      ? language === 'id'
                        ? 'Tunai'
                        : 'Cash'
                      : item.name;
                  const isSelected =
                    selectedProviderLabel.toLowerCase() === displayName.toLowerCase() &&
                    kind === item.kind;
                  const logoSrc = item.logoFile
                    ? `/images/mykas/wallets/${item.logoFile}`
                    : null;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectProvider(item)}
                      className={`w-full px-[calc(13*var(--u))] py-[calc(9.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[220ms] active:opacity-80 ${
                        isSelected ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                      }`}
                    >
                      <div className="flex items-center gap-[calc(10*var(--u))] min-w-0 flex-1">
                        {renderProviderAvatar(
                          displayName,
                          item.kind,
                          logoSrc,
                          `list-${item.id}`,
                          'bg-white'
                        )}
                        <p
                          className={`text-[calc(13.5*var(--u))] font-semibold leading-snug truncate ${
                            isSelected ? 'text-[#730217]' : 'text-[#0F172A]'
                          }`}
                        >
                          {renderHighlightedText(displayName, providerSearch)}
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
            ) : (
              <div className="py-[calc(28*var(--u))] px-[calc(12*var(--u))] text-center">
                <p className="text-[calc(12.5*var(--u))] text-[#64748B]">
                  {language === 'id'
                    ? `Wallet "${providerSearch.trim()}" tidak ditemukan.`
                    : `Wallet "${providerSearch.trim()}" not found.`}
                </p>
              </div>
            )}
          </div>
        </div>
      </BottomSheet>

      {/* Bottom Sheet Pemilih Kategori Wallet dengan Ilustrasi PNG */}
      <BottomSheet
        open={categorySheetOpen}
        onClose={() => setCategorySheetOpen(false)}
        title={language === 'id' ? 'Kategori Wallet' : 'Wallet Category'}
      >
        <div className="max-h-[58dvh] overflow-y-auto no-scrollbar pb-[calc(6*var(--u))] select-none">
          <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
            {WALLET_CATEGORY_OPTIONS.map((opt) => {
              const isSelected = category === opt.key;

              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setCategory(isSelected ? null : opt.key);
                    setCategorySheetOpen(false);
                  }}
                  className={`w-full px-[calc(13*var(--u))] py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[220ms] active:opacity-80 ${
                    isSelected ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                  }`}
                >
                  <div className="flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1">
                    {renderCategoryAvatar(
                      opt,
                      'w-[calc(42*var(--u))] h-[calc(42*var(--u))]',
                      isSelected ? 'bg-[#FCECEF]' : 'bg-white'
                    )}

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[calc(13.5*var(--u))] font-semibold truncate ${
                          isSelected ? 'text-[#730217]' : 'text-[#0F172A]'
                        }`}
                      >
                        {opt.label[language]}
                      </p>
                      <p className="text-[calc(11*var(--u))] text-[#64748B] truncate mt-[calc(1*var(--u))]">
                        {opt.desc[language]}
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
    </>
  );
};

export default ManageWalletSheet;
