import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  Bus,
  Car,
  Coffee,
  Coins,
  CornerDownLeft,
  CreditCard,
  Droplet,
  Dumbbell,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Info,
  LayoutGrid,
  MoreHorizontal,
  Music,
  PawPrint,
  Pencil,
  Plane,
  Plus,
  Receipt,
  Search,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Umbrella,
  Users,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  X,
  Zap
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useBackAction } from '../../lib/back';
import {
  readContextPreference,
  triggerHaptic,
  writeContextPreference
} from '../../lib/context';
import {
  MYKAS_TRANSACTION_CATEGORY_ASSETS,
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { AppLanguage, useAppLanguage } from '../../lib/language';

export type ManagedCategoryKind = 'expense' | 'income';

export type CustomCategoryPngIconKey =
  | 'png_perbaikan'
  | 'png_perawatan'
  | 'png_pakaian'
  | 'png_olahraga'
  | 'png_laundry'
  | 'png_langganan'
  | 'png_kebersihan'
  | 'png_hewan'
  | 'png_gadget'
  | 'png_elektronik'
  | 'png_anak'
  | 'png_aksesori'
  | 'png_cashback'
  | 'png_tunjangan'
  | 'png_tip'
  | 'png_sewa'
  | 'png_pengembalian_dana'
  | 'png_lembur'
  | 'png_komisi'
  | 'png_insentif'
  | 'png_honor'
  | 'png_freelance';

export type CustomCategoryLegacyIconKey =
  | 'tag'
  | 'coffee'
  | 'utensils'
  | 'shopping_cart'
  | 'car'
  | 'bus'
  | 'fuel'
  | 'home'
  | 'zap'
  | 'droplet'
  | 'wifi'
  | 'health'
  | 'education'
  | 'dumbbell'
  | 'gamepad'
  | 'film'
  | 'plane'
  | 'umbrella'
  | 'heart'
  | 'users'
  | 'gift'
  | 'coins'
  | 'wallet'
  | 'more'
  | 'music'
  | 'paw'
  | 'wrench'
  | 'shield'
  | 'briefcase'
  | 'sparkles'
  | 'shopping_bag';

export type CustomCategoryIconKey =
  | CustomCategoryPngIconKey
  | CustomCategoryLegacyIconKey;

export type CustomCategoryColorKey =
  | 'maroon'
  | 'crimson'
  | 'orange'
  | 'amber'
  | 'emerald'
  | 'sky'
  | 'violet'
  | 'slate';

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

export interface CustomCategoryItem {
  id: string;
  key: string;
  type: ManagedCategoryKind;
  name: string;
  iconKey: CustomCategoryIconKey;
  colorKey: CustomCategoryColorKey;
  createdAt: number;
  updatedAt: number;
}

export interface SystemCategoryDefinition {
  key: string;
  type: ManagedCategoryKind;
  label: Record<AppLanguage, string>;
  imageSrc: string;
  iconBg: string;
  iconText: string;
  Icon: IconCompType;
}

export interface KelolaKategoriPageProps {
  customCategories?: CustomCategoryItem[];
  hiddenCategoryKeys?: string[];
  onBack?: () => void;
  onToggleHiddenKey?: (
    categoryKey: string,
    nextHidden: boolean
  ) => Promise<void> | void;
  onSaveCustomCategory?: (
    category: CustomCategoryItem,
    isNew: boolean
  ) => Promise<void> | void;
  onDeleteCustomCategory?: (categoryId: string) => Promise<void> | void;
}

const CUSTOM_CATEGORIES_PREF_KEY = 'mykas_custom_categories_v1';
const HIDDEN_CATEGORIES_PREF_KEY = 'mykas_hidden_category_keys_v1';
const BANNER_ILLUSTRATION_SRC = '/images/mykas/transaksi/kelola-kategori.png';
const EXPENSE_ICON_DIR = '/images/mykas/transaksi/pengeluaran/';
const INCOME_ICON_DIR = '/images/mykas/transaksi/pemasukan/';
const ICONS_PER_CAROUSEL_SLIDE = 8; // Grid 4x2
const SWIPE_ACTION_WIDTH_PX = 128; // 2 tombol x 64px

const CARD_LIST_CLS =
  'bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden divide-y divide-[#F1F5F9]';
const OUTLINE_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]';
const PRIMARY_BTN_CLS =
  'h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]';

const CUSTOM_PNG_SPECS: ReadonlyArray<
  [CustomCategoryPngIconKey, ManagedCategoryKind, string, string, string]
> = [
  // 12 Pengeluaran
  ['png_perbaikan', 'expense', 'perbaikan.png', 'Perbaikan', 'Repair'],
  ['png_perawatan', 'expense', 'perawatan.png', 'Perawatan', 'Personal Care'],
  ['png_pakaian', 'expense', 'pakaian.png', 'Pakaian', 'Clothing'],
  ['png_olahraga', 'expense', 'olahraga.png', 'Olahraga', 'Sports'],
  ['png_laundry', 'expense', 'laundry.png', 'Laundry', 'Laundry'],
  ['png_langganan', 'expense', 'langganan.png', 'Langganan', 'Subscription'],
  ['png_kebersihan', 'expense', 'kebersihan.png', 'Kebersihan', 'Cleaning'],
  ['png_hewan', 'expense', 'hewan.png', 'Hewan Peliharaan', 'Pets'],
  ['png_gadget', 'expense', 'gadget.png', 'Gadget', 'Gadget'],
  ['png_elektronik', 'expense', 'elektronik.png', 'Elektronik', 'Electronics'],
  ['png_anak', 'expense', 'anak.png', 'Anak', 'Kids'],
  ['png_aksesori', 'expense', 'aksesori.png', 'Aksesori', 'Accessories'],
  // 10 Pemasukan
  ['png_cashback', 'income', 'cashback.png', 'Cashback', 'Cashback'],
  ['png_tunjangan', 'income', 'tunjangan.png', 'Tunjangan', 'Allowance'],
  ['png_tip', 'income', 'tip.png', 'Tip', 'Tip'],
  ['png_sewa', 'income', 'sewa.png', 'Sewa', 'Rental'],
  ['png_pengembalian_dana', 'income', 'pengembalian-dana.png', 'Pengembalian Dana', 'Refund'],
  ['png_lembur', 'income', 'lembur.png', 'Lembur', 'Overtime'],
  ['png_komisi', 'income', 'komisi.png', 'Komisi', 'Commission'],
  ['png_insentif', 'income', 'insentif.png', 'Insentif', 'Incentive'],
  ['png_honor', 'income', 'honor.png', 'Honor', 'Honorarium'],
  ['png_freelance', 'income', 'freelance.png', 'Freelance', 'Freelance']
];

export const CUSTOM_PNG_ICON_OPTIONS: ReadonlyArray<{
  key: CustomCategoryPngIconKey;
  type: ManagedCategoryKind;
  imageSrc: string;
  label: string;
  enLabel: string;
}> = CUSTOM_PNG_SPECS.map(([key, type, file, label, enLabel]) => ({
  key,
  type,
  imageSrc: `${type === 'income' ? INCOME_ICON_DIR : EXPENSE_ICON_DIR}${file}`,
  label,
  enLabel
}));

// Kamus kata umum sehari-hari untuk Inline Ghost Text / Autocomplete (ID & EN)
const COMMON_NAME_SUGGESTIONS: Record<
  ManagedCategoryKind,
  Record<AppLanguage, ReadonlyArray<string>>
> = {
  expense: {
    id: [
      'Kopi',
      'Jajan',
      'Camilan',
      'Ngopi',
      'Minuman',
      'Sarapan',
      'Makan Siang',
      'Makan Malam',
      'Katering',
      'Galon Air',
      'Bensin',
      'Parkir',
      'Tol',
      'Ojek Online',
      'Taksi',
      'Kereta',
      'Tiket Pesawat',
      'Servis Motor',
      'Servis Mobil',
      'Cuci Motor',
      'Cuci Mobil',
      'Bengkel',
      'Sparepart',
      'Pajak Kendaraan',
      'Listrik',
      'Token Listrik',
      'Air PDAM',
      'Internet',
      'WiFi',
      'Pulsa',
      'Paket Data',
      'Netflix',
      'Spotify',
      'YouTube Premium',
      'Streaming',
      'Cloud Storage',
      'Iuran RT',
      'IPL',
      'Skincare',
      'Kosmetik',
      'Salon',
      'Barbershop',
      'Potong Rambut',
      'Parfum',
      'Spa',
      'Gym',
      'Futsal',
      'Badminton',
      'Lari',
      'Sepeda',
      'Renang',
      'Hobi',
      'Buku',
      'Game',
      'Top Up Game',
      'Koleksi',
      'Bioskop',
      'Konser',
      'Nongkrong',
      'Liburan',
      'Hotel',
      'Kos',
      'Kontrakan',
      'Cicilan Rumah',
      'Perabotan',
      'Dekorasi',
      'Renovasi',
      'Gas LPG',
      'Deterjen',
      'Perlengkapan Mandi',
      'Sepatu',
      'Tas',
      'Baju',
      'Jaket',
      'Kacamata',
      'Jam Tangan',
      'Belanja Online',
      'Supermarket',
      'Minimarket',
      'Pasar',
      'Alat Tulis',
      'Cicilan',
      'Kartu Kredit',
      'Paylater',
      'Asuransi',
      'BPJS',
      'Pajak',
      'Biaya Admin',
      'Biaya Transfer',
      'Dana Darurat',
      'Tabungan',
      'Arisan',
      'Orang Tua',
      'Kiriman Keluarga',
      'Uang Saku',
      'Susu Anak',
      'Popok',
      'Mainan',
      'Sekolah',
      'Kursus',
      'Les',
      'Kado',
      'Kondangan',
      'Sedekah',
      'Zakat',
      'Infaq',
      'Donasi',
      'Patungan',
      'Obat',
      'Vitamin',
      'Dokter',
      'Apotek',
      'Kucing',
      'Anjing',
      'Pakan Hewan',
      'Dokter Hewan',
      'Domain',
      'Hosting',
      'Software',
      'Peralatan Kerja',
      'Fotokopi',
      'Ongkir',
      'Ekspedisi',
      'Kurir'
    ],
    en: [
      'Coffee',
      'Snacks',
      'Drinks',
      'Breakfast',
      'Lunch',
      'Dinner',
      'Catering',
      'Groceries',
      'Supermarket',
      'Online Shopping',
      'Fuel',
      'Parking',
      'Toll',
      'Ride Hailing',
      'Taxi',
      'Train',
      'Flight',
      'Bike Service',
      'Car Service',
      'Car Wash',
      'Workshop',
      'Electricity',
      'Water Bill',
      'Internet',
      'WiFi',
      'Mobile Data',
      'Netflix',
      'Spotify',
      'Streaming',
      'Cloud Storage',
      'Skincare',
      'Cosmetics',
      'Salon',
      'Barbershop',
      'Haircut',
      'Perfume',
      'Gym',
      'Fitness',
      'Badminton',
      'Running',
      'Cycling',
      'Hobby',
      'Books',
      'Gaming',
      'Movies',
      'Concert',
      'Hangout',
      'Vacation',
      'Hotel',
      'Rent',
      'Mortgage',
      'Furniture',
      'Decor',
      'Renovation',
      'Detergent',
      'Toiletries',
      'Shoes',
      'Bags',
      'Apparel',
      'Eyewear',
      'Watch',
      'Stationery',
      'Installment',
      'Credit Card',
      'Paylater',
      'Insurance',
      'Tax',
      'Admin Fee',
      'Transfer Fee',
      'Emergency Fund',
      'Savings',
      'Parents',
      'Family Support',
      'Pocket Money',
      'Baby Formula',
      'Diapers',
      'Toys',
      'Tuition',
      'Course',
      'Gifts',
      'Wedding Gift',
      'Charity',
      'Donation',
      'Medicine',
      'Vitamins',
      'Doctor',
      'Pharmacy',
      'Pet Food',
      'Vet',
      'Domain',
      'Hosting',
      'Software',
      'Shipping',
      'Delivery'
    ]
  },
  income: {
    id: [
      'THR',
      'Proyek',
      'Proyek Sampingan',
      'Sampingan',
      'Uang Makan',
      'Uang Transport',
      'Uang Lembur',
      'Uang Saku',
      'Uang Jajan',
      'Gaji Harian',
      'Gaji Mingguan',
      'Jasa',
      'Konsultasi',
      'Desain',
      'Narasumber',
      'Mengajar',
      'Endorse',
      'Konten Kreator',
      'Penjualan',
      'Omzet',
      'Laba',
      'Bagi Hasil',
      'Afiliasi',
      'Dropship',
      'Reseller',
      'Kontrakan',
      'Kos',
      'Royalti',
      'Dividen',
      'Bunga Tabungan',
      'Deposito',
      'Reksa Dana',
      'Saham',
      'Kripto',
      'Emas',
      'Reward',
      'Voucher',
      'Referral',
      'Refund',
      'Reimburse',
      'Klaim Asuransi',
      'Piutang',
      'Pelunasan Utang',
      'Kiriman',
      'Pesangon',
      'Pensiun',
      'Beasiswa',
      'Undian',
      'Jual Barang Bekas'
    ],
    en: [
      'Holiday Bonus',
      'Side Project',
      'Side Hustle',
      'Meal Allowance',
      'Pocket Money',
      'Consulting',
      'Design',
      'Teaching',
      'Sponsorship',
      'Sales',
      'Revenue',
      'Profit',
      'Profit Sharing',
      'Affiliate',
      'Dropship',
      'Reseller',
      'Royalty',
      'Dividend',
      'Interest',
      'Deposit',
      'Mutual Funds',
      'Stocks',
      'Crypto',
      'Gold',
      'Rewards',
      'Referral',
      'Reimbursement',
      'Insurance Claim',
      'Debt Repayment',
      'Severance',
      'Pension',
      'Scholarship',
      'Secondhand Sale'
    ]
  }
};

// Pemetaan kata kunci umum ke ikon PNG terkait saat user menerima ghost text
const KEYWORD_TO_PNG_ICON: ReadonlyArray<
  [ManagedCategoryKind, CustomCategoryPngIconKey, ReadonlyArray<string>]
> = [
  ['expense', 'png_perbaikan', ['servis', 'bengkel', 'renovasi', 'sparepart', 'service', 'workshop', 'repair']],
  ['expense', 'png_perawatan', ['skincare', 'kosmetik', 'salon', 'barbershop', 'potong rambut', 'parfum', 'spa', 'cosmetics', 'haircut', 'perfume']],
  ['expense', 'png_pakaian', ['baju', 'sepatu', 'jaket', 'apparel', 'shoes']],
  ['expense', 'png_olahraga', ['gym', 'futsal', 'badminton', 'lari', 'sepeda', 'renang', 'fitness', 'running', 'cycling']],
  ['expense', 'png_laundry', ['cuci', 'laundry', 'setrika']],
  ['expense', 'png_langganan', ['netflix', 'spotify', 'youtube', 'streaming', 'cloud', 'domain', 'hosting', 'software']],
  ['expense', 'png_kebersihan', ['deterjen', 'perlengkapan mandi', 'detergent', 'toiletries']],
  ['expense', 'png_hewan', ['kucing', 'anjing', 'hewan', 'pet', 'vet']],
  ['expense', 'png_gadget', ['hp', 'ponsel', 'laptop', 'gadget']],
  ['expense', 'png_anak', ['susu anak', 'popok', 'mainan', 'baby', 'diapers', 'toys']],
  ['expense', 'png_aksesori', ['tas', 'kacamata', 'jam tangan', 'bags', 'eyewear', 'watch']],
  ['income', 'png_cashback', ['reward', 'voucher', 'cashback']],
  ['income', 'png_tunjangan', ['thr', 'uang makan', 'uang transport', 'holiday bonus', 'meal allowance']],
  ['income', 'png_sewa', ['kontrakan', 'kos', 'rental']],
  ['income', 'png_pengembalian_dana', ['refund', 'reimburse', 'klaim', 'claim']],
  ['income', 'png_lembur', ['uang lembur', 'overtime']],
  ['income', 'png_komisi', ['afiliasi', 'referral', 'affiliate']],
  ['income', 'png_honor', ['narasumber', 'mengajar', 'teaching']],
  ['income', 'png_freelance', ['proyek', 'sampingan', 'desain', 'konsultasi', 'jasa', 'endorse', 'konten', 'side', 'design', 'consulting']]
];

export const MYKAS_CUSTOM_CATEGORY_PNG_ASSETS: ReadonlyArray<string> =
  CUSTOM_PNG_ICON_OPTIONS.map((item) => item.imageSrc);

const CUSTOM_PNG_SRC_MAP: Record<string, string> = Object.fromEntries(
  CUSTOM_PNG_ICON_OPTIONS.map((item) => [item.key, item.imageSrc])
);

export function resolveCustomCategoryImageSrc(
  iconKey: CustomCategoryIconKey | string | null | undefined
): string {
  if (!iconKey) return '';
  return CUSTOM_PNG_SRC_MAP[iconKey] || '';
}

function capitalizeFirstChar(value: string): string {
  if (!value) return '';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const SYSTEM_CATEGORY_SPECS: ReadonlyArray<
  [string, ManagedCategoryKind, string, string, string, string, string, IconCompType]
> = [
  ['food_drink', 'expense', 'Konsumsi', 'Food', 'konsumsi.png', 'bg-[#059669]/10', 'text-[#059669]', Utensils],
  ['household', 'expense', 'Rumah Tangga', 'Household', 'rumah-tangga.png', 'bg-[#0284C7]/10', 'text-[#0284C7]', ShoppingCart],
  ['shopping', 'expense', 'Belanja', 'Shopping', 'belanja.png', 'bg-[#BF0B2C]/10', 'text-[#BF0B2C]', ShoppingBag],
  ['transport', 'expense', 'Transportasi', 'Transport', 'transportasi.png', 'bg-[#730217]/10', 'text-[#730217]', Fuel],
  ['bills', 'expense', 'Tagihan', 'Bills', 'tagihan.png', 'bg-[#F28C0F]/15', 'text-[#D97706]', Receipt],
  ['housing', 'expense', 'Hunian', 'Housing', 'hunian.png', 'bg-[#730217]/10', 'text-[#730217]', Home],
  ['health', 'expense', 'Kesehatan', 'Healthcare', 'kesehatan.png', 'bg-[#059669]/10', 'text-[#059669]', HeartPulse],
  ['entertainment', 'expense', 'Hiburan', 'Entertainment', 'hiburan.png', 'bg-[#9333EA]/10', 'text-[#9333EA]', Film],
  ['travel', 'expense', 'Travel', 'Travel', 'travel.png', 'bg-[#0284C7]/10', 'text-[#0284C7]', Plane],
  ['education', 'expense', 'Pendidikan', 'Education', 'pendidikan.png', 'bg-[#F28C0F]/15', 'text-[#D97706]', GraduationCap],
  ['social', 'expense', 'Sosial', 'Social', 'sosial.png', 'bg-[#BF0B2C]/10', 'text-[#BF0B2C]', Heart],
  ['other_expense', 'expense', 'Lainnya', 'Others', 'lainnya.png', 'bg-[#64748B]/10', 'text-[#64748B]', MoreHorizontal],
  ['salary', 'income', 'Gaji', 'Salary', 'gaji.png', 'bg-[#059669]/10', 'text-[#059669]', CreditCard],
  ['bonus', 'income', 'Bonus', 'Bonus', 'bonus.png', 'bg-[#F28C0F]/15', 'text-[#D97706]', Sparkles],
  ['business', 'income', 'Usaha', 'Business', 'usaha.png', 'bg-[#730217]/10', 'text-[#730217]', Briefcase],
  ['investment_return', 'income', 'Investasi', 'Investment', 'investasi.png', 'bg-[#059669]/10', 'text-[#059669]', TrendingUp],
  ['gift', 'income', 'Hadiah', 'Gift', 'hadiah.png', 'bg-[#BF0B2C]/10', 'text-[#BF0B2C]', Gift],
  ['other_income', 'income', 'Lainnya', 'Others', 'lainnya.png', 'bg-[#64748B]/10', 'text-[#64748B]', MoreHorizontal]
];

const SYSTEM_CATEGORIES_LIST: ReadonlyArray<SystemCategoryDefinition> =
  SYSTEM_CATEGORY_SPECS.map(([key, type, id, en, file, iconBg, iconText, Icon]) => ({
    key,
    type,
    label: { id, en },
    imageSrc: `${type === 'income' ? INCOME_ICON_DIR : EXPENSE_ICON_DIR}${file}`,
    iconBg,
    iconText,
    Icon
  }));

// Peta fallback ikon Lucide untuk kategori kustom lama
const LEGACY_ICON_MAP: Record<CustomCategoryLegacyIconKey, IconCompType> = {
  tag: Tag,
  coffee: Coffee,
  utensils: Utensils,
  shopping_cart: ShoppingCart,
  car: Car,
  bus: Bus,
  fuel: Fuel,
  home: Home,
  zap: Zap,
  droplet: Droplet,
  wifi: Wifi,
  health: HeartPulse,
  education: GraduationCap,
  dumbbell: Dumbbell,
  gamepad: Gamepad2,
  film: Film,
  plane: Plane,
  umbrella: Umbrella,
  heart: Heart,
  users: Users,
  gift: Gift,
  coins: Coins,
  wallet: Wallet,
  more: MoreHorizontal,
  music: Music,
  paw: PawPrint,
  wrench: Wrench,
  shield: Shield,
  briefcase: Briefcase,
  sparkles: Sparkles,
  shopping_bag: ShoppingBag
};

const CUSTOM_COLOR_STYLE_MAP: Record<
  CustomCategoryColorKey,
  { bgClass: string; textClass: string }
> = {
  maroon: { bgClass: 'bg-[#730217]/[0.10]', textClass: 'text-[#730217]' },
  crimson: { bgClass: 'bg-[#BF0B2C]/[0.10]', textClass: 'text-[#BF0B2C]' },
  orange: { bgClass: 'bg-[#F97316]/[0.12]', textClass: 'text-[#EA580C]' },
  amber: { bgClass: 'bg-[#F28C0F]/[0.14]', textClass: 'text-[#D97706]' },
  emerald: { bgClass: 'bg-[#10B981]/[0.11]', textClass: 'text-[#059669]' },
  sky: { bgClass: 'bg-[#0284C7]/[0.11]', textClass: 'text-[#0284C7]' },
  violet: { bgClass: 'bg-[#7C3AED]/[0.11]', textClass: 'text-[#7C3AED]' },
  slate: { bgClass: 'bg-[#64748B]/[0.12]', textClass: 'text-[#475569]' }
};

export const getCustomLegacyIconComponent = (
  key: CustomCategoryIconKey | string
): IconCompType =>
  (LEGACY_ICON_MAP as Record<string, IconCompType>)[key] || Tag;

export const getCustomColorStyle = (key: CustomCategoryColorKey) =>
  CUSTOM_COLOR_STYLE_MAP[key] || CUSTOM_COLOR_STYLE_MAP.maroon;

interface SwipeGestureState {
  id: string;
  startX: number;
  startY: number;
  baseOffset: number;
  currentOffset: number;
  lockedAxis: 'x' | 'y' | null;
}

export const KelolaKategoriPage: React.FC<KelolaKategoriPageProps> = ({
  customCategories: controlledCustom,
  hiddenCategoryKeys: controlledHiddenKeys,
  onBack,
  onToggleHiddenKey,
  onSaveCustomCategory,
  onDeleteCustomCategory
}) => {
  const { language } = useAppLanguage();
  const isID = language === 'id';

  const [localCustomCategories, setLocalCustomCategories] = useState<
    CustomCategoryItem[]
  >(() =>
    readContextPreference<CustomCategoryItem[]>(CUSTOM_CATEGORIES_PREF_KEY, [])
  );
  const [localHiddenKeys, setLocalHiddenKeys] = useState<string[]>(() =>
    readContextPreference<string[]>(HIDDEN_CATEGORIES_PREF_KEY, [])
  );

  const activeCustomCategories = controlledCustom ?? localCustomCategories;
  const activeHiddenKeys = controlledHiddenKeys ?? localHiddenKeys;
  const hiddenSet = useMemo(() => new Set(activeHiddenKeys), [activeHiddenKeys]);

  const [activeKind, setActiveKind] = useState<ManagedCategoryKind>('expense');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [noticeText, setNoticeText] = useState('');
  const noticeTimerRef = useRef<number | null>(null);

  // State Swipe-to-Reveal pada Baris Kategori Kustom
  const [swipedCategoryId, setSwipedCategoryId] = useState<string | null>(null);
  const [swipeDrag, setSwipeDrag] = useState<SwipeGestureState | null>(null);
  const swipeDragRef = useRef<SwipeGestureState | null>(null);
  const suppressRowClickRef = useRef(false);

  const [formSheetOpen, setFormSheetOpen] = useState(false);
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [formType, setFormType] = useState<ManagedCategoryKind>('expense');
  const [formName, setFormName] = useState('');
  const [formIconKey, setFormIconKey] = useState<CustomCategoryIconKey | null>(
    null
  );
  const [formColorKey, setFormColorKey] =
    useState<CustomCategoryColorKey>('maroon');
  const [iconSlideIndex, setIconSlideIndex] = useState(0);
  const iconCarouselRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [deleteConfirmStep, setDeleteConfirmStep] = useState(false);
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);

  const [bannerImgBroken, setBannerImgBroken] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [, setAssetTick] = useState(0);

  // Sinkronisasi warna status bar Maroon solid (#730217)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', '#730217');
    document.documentElement.style.backgroundColor = '#730217';
    document.body.style.backgroundColor = '#FAFAFA';

    return () => {
      if (metaTheme) metaTheme.setAttribute('content', '#FAFAFA');
      document.documentElement.style.backgroundColor = '#FAFAFA';
      document.body.style.backgroundColor = '#FAFAFA';
    };
  }, []);

  // Pre-decode banner, 18 kategori utama & 22 ikon PNG kategori kustom
  useEffect(() => {
    let active = true;
    [
      BANNER_ILLUSTRATION_SRC,
      ...MYKAS_TRANSACTION_CATEGORY_ASSETS,
      ...MYKAS_CUSTOM_CATEGORY_PNG_ASSETS
    ].forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src).then(() => {
          if (active) setAssetTick((n) => n + 1);
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showNotice = useCallback((message: string) => {
    setNoticeText(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNoticeText('');
      noticeTimerRef.current = null;
    }, 2600);
  }, []);

  const closeSearch = useCallback(() => {
    triggerHaptic(8);
    searchInputRef.current?.blur();
    setSearchQuery('');
    setSearchOpen(false);
  }, []);

  const closeSwipedRow = useCallback(() => {
    setSwipedCategoryId(null);
    swipeDragRef.current = null;
    setSwipeDrag(null);
  }, []);

  const isAnySheetOpen = formSheetOpen || infoSheetOpen;

  // Global Back Handler Prioritas 1 bertingkat (LIFO)
  useBackAction(searchOpen && !isAnySheetOpen, closeSearch);
  useBackAction(swipedCategoryId !== null && !isAnySheetOpen, () => {
    triggerHaptic(6);
    closeSwipedRow();
  });
  useBackAction(formSheetOpen && deleteConfirmStep, () => {
    triggerHaptic(8);
    setDeleteConfirmStep(false);
  });

  const systemCategoriesOfKind = useMemo(
    () => SYSTEM_CATEGORIES_LIST.filter((c) => c.type === activeKind),
    [activeKind]
  );

  const customCategoriesOfKind = useMemo(
    () =>
      activeCustomCategories
        .filter((c) => c.type === activeKind)
        .sort((a, b) => b.createdAt - a.createdAt),
    [activeCustomCategories, activeKind]
  );

  const formPngOptions = useMemo(
    () => CUSTOM_PNG_ICON_OPTIONS.filter((opt) => opt.type === formType),
    [formType]
  );

  const formPngSlides = useMemo(() => {
    const slides: Array<typeof formPngOptions> = [];
    for (let i = 0; i < formPngOptions.length; i += ICONS_PER_CAROUSEL_SLIDE) {
      slides.push(formPngOptions.slice(i, i + ICONS_PER_CAROUSEL_SLIDE));
    }
    return slides;
  }, [formPngOptions]);

  const scrollIconCarouselTo = useCallback(
    (slideIdx: number, behavior: ScrollBehavior = 'smooth') => {
      const clamped = Math.max(0, Math.min(slideIdx, formPngSlides.length - 1));
      setIconSlideIndex(clamped);
      const el = iconCarouselRef.current;
      if (el && el.clientWidth > 0) {
        el.scrollTo({ left: clamped * el.clientWidth, behavior });
      }
    },
    [formPngSlides.length]
  );

  // Sinkronkan posisi slide saat sheet dibuka (otomatis ke slide ikon terpilih saat edit)
  useEffect(() => {
    if (!formSheetOpen || deleteConfirmStep) return;
    const selectedIdx = formIconKey
      ? formPngOptions.findIndex((opt) => opt.key === formIconKey)
      : -1;
    const targetSlide =
      selectedIdx >= 0
        ? Math.floor(selectedIdx / ICONS_PER_CAROUSEL_SLIDE)
        : 0;
    setIconSlideIndex(targetSlide);
    const rafId = window.requestAnimationFrame(() => {
      const el = iconCarouselRef.current;
      if (el && el.clientWidth > 0) {
        el.scrollTo({ left: targetSlide * el.clientWidth, behavior: 'auto' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [formSheetOpen, deleteConfirmStep, formType]);

  const handleIconCarouselScroll = () => {
    const el = iconCarouselRef.current;
    if (!el || el.clientWidth <= 0) return;
    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(nextIdx, formPngSlides.length - 1));
    if (clamped !== iconSlideIndex) {
      setIconSlideIndex(clamped);
    }
  };

  // Daftar saran Inline Ghost Text bebas duplikat (ikon PNG + kamus kata umum harian)
  const ghostSuggestionPool = useMemo(() => {
    const takenLower = new Set<string>();
    SYSTEM_CATEGORIES_LIST.forEach((cat) => {
      if (cat.type === formType) {
        takenLower.add(cat.label.id.toLowerCase());
        takenLower.add(cat.label.en.toLowerCase());
      }
    });
    activeCustomCategories.forEach((cat) => {
      if (cat.type === formType && cat.id !== editingCustomId) {
        takenLower.add(cat.name.trim().toLowerCase());
      }
    });

    const pngLabels = formPngOptions.map((opt) =>
      isID ? opt.label : opt.enLabel
    );
    const commonLabels = COMMON_NAME_SUGGESTIONS[formType][language];
    const seen = new Set<string>();

    return [...pngLabels, ...commonLabels].filter((name) => {
      const lower = name.toLowerCase();
      if (name.length > 24 || takenLower.has(lower) || seen.has(lower)) {
        return false;
      }
      seen.add(lower);
      return true;
    });
  }, [
    activeCustomCategories,
    editingCustomId,
    formPngOptions,
    formType,
    isID,
    language
  ]);

  const ghostSuggestion = useMemo(() => {
    if (!formName || !formName.trim()) return '';
    const lowerInput = formName.toLowerCase();
    const matched = ghostSuggestionPool.find(
      (candidate) =>
        candidate.toLowerCase().startsWith(lowerInput) &&
        candidate.length > formName.length
    );
    return matched || '';
  }, [formName, ghostSuggestionPool]);

  const ghostSuffix = ghostSuggestion
    ? ghostSuggestion.slice(formName.length)
    : '';

  const handleNameChange = (rawValue: string) => {
    const cleaned = rawValue.startsWith(' ') ? rawValue.trimStart() : rawValue;
    setFormName(capitalizeFirstChar(cleaned).slice(0, 24));
  };

  const acceptGhostSuggestion = useCallback(() => {
    if (!ghostSuggestion) return;
    triggerHaptic(8);
    setFormName(ghostSuggestion);

    // Jika ikon belum dipilih, cocokkan otomatis dengan ikon PNG langsung atau kata kunci kontekstual
    if (!formIconKey) {
      const lower = ghostSuggestion.toLowerCase();
      let matchedIdx = formPngOptions.findIndex(
        (opt) =>
          opt.label.toLowerCase() === lower ||
          opt.enLabel.toLowerCase() === lower
      );

      if (matchedIdx < 0) {
        const keywordHit = KEYWORD_TO_PNG_ICON.find(
          ([kind, , kws]) =>
            kind === formType && kws.some((kw) => lower.includes(kw))
        );
        if (keywordHit) {
          matchedIdx = formPngOptions.findIndex(
            (opt) => opt.key === keywordHit[1]
          );
        }
      }

      if (matchedIdx >= 0) {
        setFormIconKey(formPngOptions[matchedIdx].key);
        const targetSlide = Math.floor(matchedIdx / ICONS_PER_CAROUSEL_SLIDE);
        scrollIconCarouselTo(targetSlide);
      }
    }

    nameInputRef.current?.focus();
  }, [
    formIconKey,
    formPngOptions,
    formType,
    ghostSuggestion,
    scrollIconCarouselTo
  ]);

  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!ghostSuggestion) return;
    const caretAtEnd =
      e.currentTarget.selectionStart === formName.length &&
      e.currentTarget.selectionEnd === formName.length;
    if (e.key === 'Tab' || (e.key === 'ArrowRight' && caretAtEnd)) {
      e.preventDefault();
      acceptGhostSuggestion();
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCustomCategories = useMemo(
    () =>
      normalizedQuery
        ? customCategoriesOfKind.filter((item) =>
            item.name.toLowerCase().includes(normalizedQuery)
          )
        : customCategoriesOfKind,
    [customCategoriesOfKind, normalizedQuery]
  );

  const filteredSystemCategories = useMemo(
    () =>
      normalizedQuery
        ? systemCategoriesOfKind.filter(
            (item) =>
              item.label.id.toLowerCase().includes(normalizedQuery) ||
              item.label.en.toLowerCase().includes(normalizedQuery)
          )
        : systemCategoriesOfKind,
    [normalizedQuery, systemCategoriesOfKind]
  );

  const countRemainingActive = useCallback(
    (kind: ManagedCategoryKind, excludedKey: string) => {
      const kindAllKeys = [
        ...SYSTEM_CATEGORIES_LIST.filter((c) => c.type === kind).map(
          (c) => c.key
        ),
        ...activeCustomCategories
          .filter((c) => c.type === kind)
          .map((c) => c.key)
      ];
      return kindAllKeys.filter((k) => k !== excludedKey && !hiddenSet.has(k))
        .length;
    },
    [activeCustomCategories, hiddenSet]
  );

  const handleToggleVisibility = async (
    categoryKey: string,
    kind: ManagedCategoryKind
  ) => {
    const nextHidden = !hiddenSet.has(categoryKey);

    if (nextHidden && countRemainingActive(kind, categoryKey) < 1) {
      triggerHaptic([24, 34, 24]);
      showNotice(
        isID
          ? 'Minimal 1 kategori harus tetap aktif.'
          : 'At least 1 category must remain active.'
      );
      return;
    }

    triggerHaptic(10);

    if (!controlledHiddenKeys) {
      setLocalHiddenKeys((prev) => {
        const next = nextHidden
          ? Array.from(new Set([...prev, categoryKey]))
          : prev.filter((k) => k !== categoryKey);
        writeContextPreference(HIDDEN_CATEGORIES_PREF_KEY, next);
        return next;
      });
    }

    await Promise.resolve(onToggleHiddenKey?.(categoryKey, nextHidden));
  };

  const openCreateCustomSheet = useCallback(() => {
    triggerHaptic(10);
    closeSwipedRow();
    setEditingCustomId(null);
    setDeleteConfirmStep(false);
    setFormType(activeKind);
    setFormName('');
    setFormIconKey(null);
    setFormColorKey(activeKind === 'income' ? 'emerald' : 'maroon');
    setIconSlideIndex(0);
    setFormSheetOpen(true);
  }, [activeKind, closeSwipedRow]);

  const openEditCustomSheet = useCallback(
    (item: CustomCategoryItem, startOnDelete = false) => {
      triggerHaptic(8);
      closeSwipedRow();
      setEditingCustomId(item.id);
      setDeleteConfirmStep(startOnDelete);
      setFormType(item.type);
      setFormName(capitalizeFirstChar(item.name));
      setFormIconKey(item.iconKey);
      setFormColorKey(item.colorKey);
      setFormSheetOpen(true);
    },
    [closeSwipedRow]
  );

  // Handler Gestur Swipe Horizontal pada Baris Kategori Kustom
  const handleRowTouchStart = (
    e: React.TouchEvent<HTMLDivElement>,
    itemId: string
  ) => {
    if (e.touches.length !== 1) return;
    if (swipedCategoryId && swipedCategoryId !== itemId) {
      setSwipedCategoryId(null);
    }
    const baseOffset = swipedCategoryId === itemId ? -SWIPE_ACTION_WIDTH_PX : 0;
    const nextState: SwipeGestureState = {
      id: itemId,
      startX: e.touches[0].clientX,
      startY: e.touches[0].clientY,
      baseOffset,
      currentOffset: baseOffset,
      lockedAxis: null
    };
    swipeDragRef.current = nextState;
    setSwipeDrag(nextState);
  };

  const handleRowTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const cur = swipeDragRef.current;
    if (!cur || e.touches.length !== 1) return;

    const dx = e.touches[0].clientX - cur.startX;
    const dy = e.touches[0].clientY - cur.startY;

    let axis = cur.lockedAxis;
    if (!axis) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        axis = 'y';
      } else if (Math.abs(dx) > 8 && Math.abs(dx) >= Math.abs(dy)) {
        axis = 'x';
      }
    }

    if (axis === 'y') {
      swipeDragRef.current = null;
      setSwipeDrag(null);
      return;
    }

    if (axis === 'x') {
      const rawOffset = cur.baseOffset + dx;
      const clampedOffset = Math.max(
        -SWIPE_ACTION_WIDTH_PX - 12,
        Math.min(0, rawOffset)
      );
      const updated: SwipeGestureState = {
        ...cur,
        lockedAxis: 'x',
        currentOffset: clampedOffset
      };
      swipeDragRef.current = updated;
      setSwipeDrag(updated);
    }
  };

  const handleRowTouchEnd = () => {
    const cur = swipeDragRef.current;
    swipeDragRef.current = null;
    setSwipeDrag(null);

    if (!cur || cur.lockedAxis !== 'x') return;

    suppressRowClickRef.current = true;
    window.setTimeout(() => {
      suppressRowClickRef.current = false;
    }, 180);

    const deltaX = cur.currentOffset - cur.baseOffset;
    const shouldOpen =
      cur.currentOffset < -SWIPE_ACTION_WIDTH_PX * 0.42 || deltaX < -34;

    if (shouldOpen) {
      if (swipedCategoryId !== cur.id) triggerHaptic(8);
      setSwipedCategoryId(cur.id);
    } else {
      setSwipedCategoryId(null);
    }
  };

  const handleSwitchFormType = (nextType: ManagedCategoryKind) => {
    if (formType === nextType) return;
    triggerHaptic(6);
    setFormType(nextType);
    setFormColorKey(nextType === 'income' ? 'emerald' : 'maroon');
    setIconSlideIndex(0);
    const validForNextType = CUSTOM_PNG_ICON_OPTIONS.some(
      (opt) => opt.type === nextType && opt.key === formIconKey
    );
    if (!validForNextType) {
      setFormIconKey(null);
    }
  };

  const formValidationError = useMemo(() => {
    const trimmed = formName.trim();
    if (!trimmed) return '';
    if (trimmed.length < 2) {
      return isID
        ? 'Nama kategori minimal 2 karakter.'
        : 'Category name must be at least 2 characters.';
    }
    const lower = trimmed.toLowerCase();

    const duplicateSystem = SYSTEM_CATEGORIES_LIST.some(
      (cat) =>
        cat.type === formType &&
        (cat.label.id.toLowerCase() === lower ||
          cat.label.en.toLowerCase() === lower)
    );
    if (duplicateSystem) {
      return isID
        ? 'Nama sudah digunakan oleh kategori utama.'
        : 'This name is already used by a main category.';
    }

    const duplicateCustom = activeCustomCategories.some(
      (cat) =>
        cat.type === formType &&
        cat.id !== editingCustomId &&
        cat.name.trim().toLowerCase() === lower
    );
    if (duplicateCustom) {
      return isID
        ? 'Kategori kustom dengan nama ini sudah ada.'
        : 'A custom category with this name already exists.';
    }

    return '';
  }, [activeCustomCategories, editingCustomId, formName, formType, isID]);

  // Tombol Simpan hanya aktif jika jenis, nama valid, dan ikon sudah dipilih
  const canSaveCustom = Boolean(
    formType &&
      formName.trim().length >= 2 &&
      formIconKey &&
      formValidationError === ''
  );

  const handleSubmitCustomForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveCustom || !formIconKey) {
      triggerHaptic([24, 34, 24]);
      return;
    }

    triggerHaptic([10, 24, 12]);
    const now = Date.now();
    const finalName = capitalizeFirstChar(formName.trim());
    const existing = activeCustomCategories.find(
      (c) => c.id === editingCustomId
    );
    const isNew = !existing;

    const payload: CustomCategoryItem = existing
      ? {
          ...existing,
          name: finalName,
          type: formType,
          iconKey: formIconKey,
          colorKey: formColorKey,
          updatedAt: now
        }
      : {
          id: `custom-cat-${now}`,
          key: `custom_${now}`,
          type: formType,
          name: finalName,
          iconKey: formIconKey,
          colorKey: formColorKey,
          createdAt: now,
          updatedAt: now
        };

    if (!controlledCustom) {
      setLocalCustomCategories((prev) => {
        const next = isNew
          ? [payload, ...prev]
          : prev.map((it) => (it.id === payload.id ? payload : it));
        writeContextPreference(CUSTOM_CATEGORIES_PREF_KEY, next);
        return next;
      });
    }

    await Promise.resolve(onSaveCustomCategory?.(payload, isNew));
    setActiveKind(formType);
    setFormSheetOpen(false);
  };

  const handleConfirmDeleteCustom = async () => {
    if (!editingCustomId) return;
    const target = activeCustomCategories.find((c) => c.id === editingCustomId);
    if (!target) return;

    if (countRemainingActive(target.type, target.key) < 1) {
      triggerHaptic([24, 34, 24]);
      setDeleteConfirmStep(false);
      showNotice(
        isID
          ? 'Aktifkan kategori lain dulu sebelum menghapus.'
          : 'Enable another category first before deleting.'
      );
      return;
    }

    triggerHaptic([14, 28, 14]);

    if (!controlledCustom) {
      setLocalCustomCategories((prev) => {
        const next = prev.filter((it) => it.id !== target.id);
        writeContextPreference(CUSTOM_CATEGORIES_PREF_KEY, next);
        return next;
      });
    }

    if (!controlledHiddenKeys && hiddenSet.has(target.key)) {
      setLocalHiddenKeys((prev) => {
        const next = prev.filter((k) => k !== target.key);
        writeContextPreference(HIDDEN_CATEGORIES_PREF_KEY, next);
        return next;
      });
    }

    await Promise.resolve(onDeleteCustomCategory?.(target.id));
    setDeleteConfirmStep(false);
    setFormSheetOpen(false);
  };

  const renderSectionHeader = (title: string, count: number) => (
    <div className="flex items-center justify-between gap-[calc(10*var(--u))] mb-[calc(10*var(--u))]">
      <h2 className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
        {title}
      </h2>
      <span className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] tabular-nums">
        {count} {isID ? 'kategori' : 'categories'}
      </span>
    </div>
  );

  const renderPngOrFallbackIcon = (
    src: string,
    alt: string,
    FallbackIcon: IconCompType,
    fallbackBg: string,
    fallbackText: string,
    sizeClass = 'w-[calc(38*var(--u))] h-[calc(38*var(--u))]',
    containerBg = 'bg-[#FAFAFA]'
  ) => {
    if (src && !brokenImages[src]) {
      return (
        <span
          className={`${sizeClass} rounded-[calc(8*var(--u))] ${containerBg} p-0 flex items-center justify-center shrink-0 overflow-hidden`}
        >
          <img
            src={src}
            alt={alt}
            draggable={false}
            decoding="sync"
            onError={() => setBrokenImages((prev) => ({ ...prev, [src]: true }))}
            className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
          />
        </span>
      );
    }

    return (
      <span
        className={`${sizeClass} rounded-[calc(8*var(--u))] ${fallbackBg} ${fallbackText} flex items-center justify-center shrink-0`}
      >
        <FallbackIcon
          className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
          strokeWidth={2}
        />
      </span>
    );
  };

  const renderCreateCustomDashedButton = (compact: boolean) => (
    <button
      type="button"
      onClick={openCreateCustomSheet}
      className={`relative w-full rounded-[calc(10*var(--u))] bg-white active:bg-[#FAFAFA] px-[calc(14*var(--u))] ${
        compact ? 'py-[calc(10*var(--u))]' : 'py-[calc(13*var(--u))]'
      } flex items-center gap-[calc(12*var(--u))] text-left transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]`}
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full rounded-[calc(10*var(--u))] overflow-hidden pointer-events-none text-[#CBD5E1]"
      >
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          rx="10"
          ry="10"
          fill="none"
          stroke="currentColor"
          strokeWidth={compact ? '2.4' : '3.2'}
          strokeDasharray={compact ? '7 5' : '10 6'}
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`${
          compact
            ? 'w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-[calc(8*var(--u))]'
            : 'w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-[calc(10*var(--u))]'
        } bg-[#FCECEF] text-[#730217] flex items-center justify-center shrink-0`}
      >
        <Plus
          className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
          strokeWidth={2.1}
        />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[calc(14*var(--u))] font-bold tracking-[-0.015em] text-[#730217] leading-snug">
          {isID ? 'Buat Kategori Kustom' : 'Create Custom Category'}
        </p>
        {!compact && (
          <p className="text-[calc(12*var(--u))] text-[#475569] leading-snug mt-[calc(2*var(--u))]">
            {isID
              ? 'Tambahkan kategori sesuai kebutuhanmu.'
              : 'Add categories tailored to your needs.'}
          </p>
        )}
      </div>
    </button>
  );

  const renderToggleSwitch = (
    checked: boolean,
    label: string,
    onToggle: () => void
  ) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`relative w-[calc(42*var(--u))] h-[calc(24*var(--u))] rounded-full p-[calc(2.5*var(--u))] shrink-0 transition-colors duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        checked ? 'bg-[#730217]' : 'bg-[#CBD5E1]'
      }`}
    >
      <span
        style={{
          transform: checked
            ? 'translate3d(calc(18 * var(--u)), 0, 0)'
            : 'translate3d(0, 0, 0)'
        }}
        className="block w-[calc(19*var(--u))] h-[calc(19*var(--u))] rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.18)] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
      />
    </button>
  );

  const previewImageSrc = resolveCustomCategoryImageSrc(formIconKey);
  const PreviewLegacyIcon = getCustomLegacyIconComponent(formIconKey || 'tag');
  const previewColorStyle = getCustomColorStyle(formColorKey);
  const showBannerImg =
    !bannerImgBroken && isImagePredecoded(BANNER_ILLUSTRATION_SRC);
  const hasNoSearchResults =
    normalizedQuery.length > 0 &&
    filteredCustomCategories.length === 0 &&
    filteredSystemCategories.length === 0;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative min-h-dvh w-full bg-[#FAFAFA] text-[#0F172A] flex justify-center select-none overscroll-y-none overflow-x-clip"
    >
      {/* Top Bleed Maroon Solid Anti Garis Putih Status Bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none z-30"
      />

      <div className="relative w-full max-w-[680px] min-h-dvh flex flex-col bg-[#FAFAFA]">
        {/* 1. Bold Color-Block Header Solid (#730217) */}
        <header
          style={{ paddingTop: 'calc(11 * var(--u) + var(--sat) + 2px)' }}
          className="sticky top-0 z-30 shrink-0 bg-[#730217] text-white -mt-[2px] px-[calc(16*var(--u))] pb-[calc(12*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]"
        >
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onBack?.();
              }}
              aria-label={isID ? 'Kembali' : 'Back'}
              className="p-[calc(3*var(--u))] -ml-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
            >
              <ArrowLeft
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                strokeWidth={2.2}
              />
            </button>

            <h1 className="text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] text-white truncate">
              {isID ? 'Kelola Kategori' : 'Manage Categories'}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              closeSwipedRow();
              setSearchOpen((prev) => {
                const next = !prev;
                if (next) {
                  window.setTimeout(() => searchInputRef.current?.focus(), 80);
                } else {
                  setSearchQuery('');
                }
                return next;
              });
            }}
            aria-label={isID ? 'Cari Kategori' : 'Search Categories'}
            className="p-[calc(3*var(--u))] -mr-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] active:scale-90 active:opacity-75 shrink-0"
          >
            <Search
              className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
              strokeWidth={2.1}
            />
          </button>
        </header>

        {/* Kolom Pencarian Collapsible (GPU Grid Collapse) */}
        <div
          className={`grid transition-[grid-template-rows] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] bg-white ${
            searchOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="px-[calc(16*var(--u))] pt-[calc(10*var(--u))] pb-[calc(6*var(--u))]">
              <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-[#E2E8F0] focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
                <Search className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#64748B] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isID
                      ? 'Cari kategori pengeluaran atau pemasukan...'
                      : 'Search expense or income categories...'
                  }
                  className="w-full bg-transparent text-[calc(13*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      setSearchQuery('');
                    }}
                    aria-label={isID ? 'Hapus pencarian' : 'Clear search'}
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-white text-[#64748B] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                  >
                    <X
                      className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]"
                      strokeWidth={2.4}
                    />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. Segmented Tab Jenis Kategori (Pengeluaran / Pemasukan) */}
        <div className="bg-white px-[calc(16*var(--u))] py-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
            {(
              [
                {
                  key: 'expense',
                  label: isID ? 'Pengeluaran' : 'Expense',
                  Icon: ArrowUpRight
                },
                {
                  key: 'income',
                  label: isID ? 'Pemasukan' : 'Income',
                  Icon: ArrowDownLeft
                }
              ] as const
            ).map(({ key, label, Icon }) => {
              const active = activeKind === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (activeKind === key) return;
                    triggerHaptic(8);
                    closeSwipedRow();
                    setActiveKind(key);
                  }}
                  className={`h-[calc(36*var(--u))] px-[calc(10*var(--u))] rounded-full flex items-center justify-center gap-[calc(6*var(--u))] text-[calc(12.5*var(--u))] font-semibold transition-[transform,background-color,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
                    active
                      ? 'bg-[#730217] text-white'
                      : 'bg-[#FAFAFA] text-[#475569] active:bg-[#F1F5F9]'
                  }`}
                >
                  <Icon
                    className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] shrink-0"
                    strokeWidth={2.2}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Area Konten Utama */}
        <div
          style={{ paddingBottom: 'calc(28 * var(--u) + var(--sab))' }}
          className="flex-1 px-[calc(16*var(--u))] pt-[calc(14*var(--u))] space-y-[calc(20*var(--u))]"
        >
          {/* Banner Kelola Kategori */}
          <section className="relative overflow-hidden rounded-[calc(10*var(--u))] bg-[#730217] text-white pl-[calc(16*var(--u))] pr-[calc(112*var(--u))] py-[calc(14*var(--u))] min-h-[calc(88*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center">
            <div className="relative z-10 min-w-0 space-y-[calc(4*var(--u))]">
              <div className="flex items-center gap-[calc(6*var(--u))]">
                <h2 className="text-[calc(14.5*var(--u))] font-bold tracking-[-0.015em] text-white leading-tight whitespace-nowrap">
                  {activeKind === 'expense'
                    ? isID
                      ? 'Kategori Pengeluaran'
                      : 'Expense Categories'
                    : isID
                      ? 'Kategori Pemasukan'
                      : 'Income Categories'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    closeSwipedRow();
                    setInfoSheetOpen(true);
                  }}
                  aria-label={isID ? 'Info Kategori' : 'Category Info'}
                  className="text-white/85 active:opacity-60 transition-opacity shrink-0"
                >
                  <Info
                    className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]"
                    strokeWidth={2}
                  />
                </button>
              </div>
              <p className="text-[calc(11.5*var(--u))] text-white/85 leading-[1.35] line-clamp-2">
                {isID
                  ? 'Sembunyikan atau tambah kategori sesuai kebutuhanmu.'
                  : 'Hide or add custom categories to match your needs.'}
              </p>
            </div>

            {showBannerImg ? (
              <img
                src={BANNER_ILLUSTRATION_SRC}
                alt=""
                aria-hidden="true"
                draggable={false}
                decoding="sync"
                onError={() => setBannerImgBroken(true)}
                className="absolute right-0 top-1/2 -translate-y-1/2 w-[calc(114*var(--u))] h-[calc(114*var(--u))] p-0 object-contain object-right scale-[1.12] pointer-events-none select-none z-0"
              />
            ) : (
              <div
                aria-hidden="true"
                className="absolute right-[calc(14*var(--u))] top-1/2 -translate-y-1/2 w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-[calc(12*var(--u))] bg-white/[0.14] flex items-center justify-center pointer-events-none z-0"
              >
                <LayoutGrid
                  className="w-[calc(26*var(--u))] h-[calc(26*var(--u))] text-[#F28C0F]"
                  strokeWidth={1.9}
                />
              </div>
            )}
          </section>

          {hasNoSearchResults ? (
            <div className="py-[calc(36*var(--u))] px-[calc(16*var(--u))] text-center space-y-[calc(6*var(--u))]">
              <Search
                className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] text-[#94A3B8] mx-auto"
                strokeWidth={1.8}
              />
              <p className="text-[calc(14*var(--u))] font-semibold text-[#0F172A]">
                {isID ? 'Kategori tidak ditemukan' : 'No categories found'}
              </p>
              <p className="text-[calc(12*var(--u))] text-[#64748B]">
                {searchQuery}
              </p>
            </div>
          ) : (
            <>
              {/* 3A. Bagian Kategori Kustom (Swipe Left untuk Ubah & Hapus) */}
              <section>
                {renderSectionHeader(
                  isID ? 'Kategori Kustom' : 'Custom Categories',
                  filteredCustomCategories.length
                )}

                {filteredCustomCategories.length === 0 ? (
                  normalizedQuery ? (
                    <div className="bg-white rounded-[calc(10*var(--u))] px-[calc(14*var(--u))] py-[calc(14*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-center">
                      <p className="text-[calc(12.5*var(--u))] font-medium text-[#64748B]">
                        {isID
                          ? 'Tidak ada kategori kustom yang cocok'
                          : 'No matching custom categories'}
                      </p>
                    </div>
                  ) : (
                    renderCreateCustomDashedButton(false)
                  )
                ) : (
                  <div className="space-y-[calc(10*var(--u))]">
                    <div className={CARD_LIST_CLS}>
                      {filteredCustomCategories.map((cat) => {
                        const isHidden = hiddenSet.has(cat.key);
                        const pngSrc = resolveCustomCategoryImageSrc(
                          cat.iconKey
                        );
                        const FallbackIcon = getCustomLegacyIconComponent(
                          cat.iconKey
                        );
                        const colorStyle = getCustomColorStyle(cat.colorKey);

                        const isDraggingThis =
                          swipeDrag !== null && swipeDrag.id === cat.id;
                        const isOpenThis = swipedCategoryId === cat.id;
                        const currentOffset = isDraggingThis
                          ? swipeDrag.currentOffset
                          : isOpenThis
                            ? -SWIPE_ACTION_WIDTH_PX
                            : 0;
                        const showActionTray =
                          isDraggingThis ||
                          isOpenThis ||
                          currentOffset < -1;
                        const trayOpacity = Math.min(
                          1,
                          Math.abs(currentOffset) / 28
                        );

                        return (
                          <div
                            key={cat.id}
                            className="relative overflow-hidden bg-white"
                          >
                            {/* Lapisan Belakang: Tombol Aksi Swipe (Ubah & Hapus) — Anti Bocor Merah */}
                            {showActionTray && (
                              <div
                                style={{ opacity: trayOpacity }}
                                className="absolute inset-y-0 right-0 flex items-stretch z-0"
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditCustomSheet(cat, false);
                                  }}
                                  aria-label={
                                    isID ? `Ubah ${cat.name}` : `Edit ${cat.name}`
                                  }
                                  className="w-[64px] bg-[#730217] active:bg-[#5E0213] text-white flex flex-col items-center justify-center gap-[calc(3*var(--u))] transition-colors"
                                >
                                  <Pencil
                                    className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
                                    strokeWidth={2.1}
                                  />
                                  <span className="text-[calc(10.5*var(--u))] font-semibold leading-none">
                                    {isID ? 'Ubah' : 'Edit'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditCustomSheet(cat, true);
                                  }}
                                  aria-label={
                                    isID
                                      ? `Hapus ${cat.name}`
                                      : `Delete ${cat.name}`
                                  }
                                  className="w-[64px] bg-[#BF0B2C] active:bg-[#9F1239] text-white flex flex-col items-center justify-center gap-[calc(3*var(--u))] transition-colors"
                                >
                                  <Trash2
                                    className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
                                    strokeWidth={2.1}
                                  />
                                  <span className="text-[calc(10.5*var(--u))] font-semibold leading-none">
                                    {isID ? 'Hapus' : 'Delete'}
                                  </span>
                                </button>
                              </div>
                            )}

                            {/* Lapisan Depan: Konten Baris Kategori Kustom (60fps GPU translate3d) */}
                            <div
                              role="button"
                              tabIndex={0}
                              onTouchStart={(e) =>
                                handleRowTouchStart(e, cat.id)
                              }
                              onTouchMove={handleRowTouchMove}
                              onTouchEnd={handleRowTouchEnd}
                              onTouchCancel={handleRowTouchEnd}
                              onClick={() => {
                                if (suppressRowClickRef.current) return;
                                if (isOpenThis) {
                                  triggerHaptic(6);
                                  closeSwipedRow();
                                  return;
                                }
                                openEditCustomSheet(cat, false);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openEditCustomSheet(cat, false);
                                }
                              }}
                              style={{
                                transform: `translate3d(${currentOffset}px, 0, 0)`,
                                transition: isDraggingThis
                                  ? 'none'
                                  : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)'
                              }}
                              className="relative z-10 w-full bg-white px-[calc(14*var(--u))] py-[calc(9*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left cursor-pointer will-change-transform active:bg-[#FAFAFA]"
                            >
                              <div
                                className={`flex items-center gap-[calc(12*var(--u))] min-w-0 flex-1 transition-opacity duration-200 ${
                                  isHidden ? 'opacity-45' : 'opacity-100'
                                }`}
                              >
                                {renderPngOrFallbackIcon(
                                  pngSrc,
                                  cat.name,
                                  FallbackIcon,
                                  colorStyle.bgClass,
                                  colorStyle.textClass,
                                  'w-[calc(38*var(--u))] h-[calc(38*var(--u))]',
                                  'bg-[#FCECEF]/70'
                                )}
                                <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] leading-snug truncate">
                                  {cat.name}
                                </p>
                              </div>

                              {renderToggleSwitch(
                                !isHidden,
                                `${cat.name} ${
                                  isHidden
                                    ? isID
                                      ? 'aktifkan'
                                      : 'enable'
                                    : isID
                                      ? 'nonaktifkan'
                                      : 'disable'
                                }`,
                                () => {
                                  if (isOpenThis) closeSwipedRow();
                                  void handleToggleVisibility(cat.key, cat.type);
                                }
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {!normalizedQuery && renderCreateCustomDashedButton(true)}
                  </div>
                )}
              </section>

              {/* 3B. Bagian Kategori Utama (18 Aset PNG) */}
              {filteredSystemCategories.length > 0 && (
                <section>
                  {renderSectionHeader(
                    isID ? 'Kategori Utama' : 'Main Categories',
                    filteredSystemCategories.length
                  )}

                  <div className={CARD_LIST_CLS}>
                    {filteredSystemCategories.map((cat) => {
                      const isHidden = hiddenSet.has(cat.key);
                      return (
                        <div
                          key={cat.key}
                          className="w-full px-[calc(14*var(--u))] py-[calc(7*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]"
                        >
                          <div
                            className={`flex items-center gap-[calc(11*var(--u))] min-w-0 flex-1 transition-opacity duration-200 ${
                              isHidden ? 'opacity-45' : 'opacity-100'
                            }`}
                          >
                            {renderPngOrFallbackIcon(
                              cat.imageSrc,
                              cat.label[language],
                              cat.Icon,
                              cat.iconBg,
                              cat.iconText
                            )}
                            <p className="text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] leading-snug truncate">
                              {cat.label[language]}
                            </p>
                          </div>

                          {renderToggleSwitch(
                            !isHidden,
                            `${cat.label[language]} ${
                              isHidden
                                ? isID
                                  ? 'aktifkan'
                                  : 'enable'
                                : isID
                                  ? 'nonaktifkan'
                                  : 'disable'
                            }`,
                            () => void handleToggleVisibility(cat.key, cat.type)
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>

      {/* Snackbar Notifikasi Ringan Bawah (GPU-only) */}
      <div
        aria-live="polite"
        style={{
          bottom: 'calc(18 * var(--u) + var(--sab))',
          transform: noticeText
            ? 'translate3d(0, 0, 0)'
            : 'translate3d(0, 18px, 0)',
          opacity: noticeText ? 1 : 0
        }}
        className="fixed inset-x-0 z-40 flex justify-center px-[calc(16*var(--u))] transition-[transform,opacity] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,opacity] pointer-events-none"
      >
        <div className="w-full max-w-[calc(380*var(--u))] rounded-[calc(10*var(--u))] bg-[#0F172A] text-white px-[calc(14*var(--u))] py-[calc(11*var(--u))] shadow-[0_8px_24px_rgba(15,23,42,0.22)] flex items-center gap-[calc(9*var(--u))]">
          <AlertCircle
            className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#F28C0F] shrink-0"
            strokeWidth={2.2}
          />
          <p className="text-[calc(12.5*var(--u))] font-medium leading-snug">
            {noticeText}
          </p>
        </div>
      </div>

      {/* BottomSheet Tambah / Ubah / Hapus Kategori Kustom (Opsi A - Carousel 4x2) */}
      <BottomSheet
        open={formSheetOpen}
        onClose={() => {
          setDeleteConfirmStep(false);
          setFormSheetOpen(false);
        }}
        title={
          deleteConfirmStep
            ? isID
              ? 'Konfirmasi'
              : 'Confirmation'
            : editingCustomId
              ? isID
                ? 'Ubah Kategori'
                : 'Edit Category'
              : isID
                ? 'Tambah Kategori'
                : 'Add Category'
        }
      >
        {deleteConfirmStep ? (
          <div className="space-y-[calc(14*var(--u))] pt-[calc(4*var(--u))]">
            <div className="rounded-[calc(10*var(--u))] bg-[#FDF2F5] p-[calc(14*var(--u))] space-y-[calc(4*var(--u))]">
              <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A]">
                {isID
                  ? `Hapus kategori "${formName.trim()}"?`
                  : `Delete category "${formName.trim()}"?`}
              </p>
              <p className="text-[calc(12*var(--u))] text-[#64748B] leading-relaxed">
                {isID
                  ? 'Kategori ini akan dihapus dari daftar pilihan. Riwayat transaksi sebelumnya tetap aman.'
                  : 'This category will be removed from options. Previous transaction history remains safe.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setDeleteConfirmStep(false);
                }}
                className={OUTLINE_BTN_CLS}
              >
                {isID ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteCustom()}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] active:bg-[#9F1239] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
              >
                {isID ? 'Hapus' : 'Delete'}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSubmitCustomForm(e)}
            className="space-y-[calc(14*var(--u))] max-h-[76dvh] overflow-y-auto no-scrollbar pb-[calc(4*var(--u))]"
          >
            {/* Kartu Pratinjau Kategori Kustom */}
            <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] px-[calc(12*var(--u))] py-[calc(10*var(--u))] flex items-center gap-[calc(12*var(--u))]">
              {previewImageSrc && !brokenImages[previewImageSrc] ? (
                <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-0 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={previewImageSrc}
                    alt={formName.trim() || 'Kategori Kustom'}
                    draggable={false}
                    decoding="sync"
                    onError={() =>
                      setBrokenImages((prev) => ({
                        ...prev,
                        [previewImageSrc]: true
                      }))
                    }
                    className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
                  />
                </span>
              ) : (
                <span
                  className={`w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${
                    formIconKey ? previewColorStyle.textClass : 'text-[#730217]'
                  } flex items-center justify-center shrink-0`}
                >
                  <PreviewLegacyIcon
                    className="w-[calc(21*var(--u))] h-[calc(21*var(--u))]"
                    strokeWidth={2}
                  />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[calc(14*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] leading-tight truncate">
                  {formName.trim() ||
                    (isID ? 'Kategori Kustom' : 'Custom Category')}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#64748B] leading-snug mt-[calc(2*var(--u))] truncate">
                  {isID
                    ? 'Buat kategori sesuai kebutuhanmu.'
                    : 'Create categories tailored to your needs.'}
                </p>
              </div>
            </div>

            {/* Jenis Transaksi (Tanpa Tanda Panah) */}
            {!editingCustomId && (
              <div className="space-y-[calc(7*var(--u))]">
                <p className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]">
                  {isID ? 'Jenis Transaksi' : 'Transaction Type'}
                </p>
                <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
                  {(
                    [
                      {
                        key: 'expense',
                        label: isID ? 'Pengeluaran' : 'Expense'
                      },
                      { key: 'income', label: isID ? 'Pemasukan' : 'Income' }
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleSwitchFormType(opt.key)}
                      className={`h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13*var(--u))] font-semibold transition-colors active:scale-95 ${
                        formType === opt.key
                          ? 'bg-[#730217] text-white'
                          : 'bg-[#FAFAFA] text-[#0F172A]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Nama Kategori dengan Inline Ghost Text & Auto-Kapital */}
            <div className="space-y-[calc(7*var(--u))]">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="mk-custom-cat-name"
                  className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]"
                >
                  {isID ? 'Nama Kategori' : 'Category Name'}
                </label>
                <span className="text-[calc(11*var(--u))] font-medium text-[#64748B] tabular-nums">
                  {formName.length}/24
                </span>
              </div>

              <div
                className={`flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-white border transition-colors duration-[240ms] ${
                  formValidationError
                    ? 'border-[#BF0B2C]'
                    : 'border-[#E2E8F0] focus-within:border-[#730217]'
                }`}
              >
                <Tag
                  className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#64748B] shrink-0"
                  strokeWidth={2}
                />

                {/* Area Input + Lapisan Teks Bayangan (Ghost Text) Sejajar Presisi */}
                <div className="relative flex-1 min-w-0 h-full flex items-center overflow-hidden">
                  {ghostSuffix && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center whitespace-pre overflow-hidden text-[calc(13*var(--u))] font-normal leading-normal tracking-normal"
                    >
                      <span className="invisible">{formName}</span>
                      <span className="text-[#94A3B8]/80">{ghostSuffix}</span>
                    </div>
                  )}

                  <input
                    ref={nameInputRef}
                    id="mk-custom-cat-name"
                    type="text"
                    maxLength={24}
                    autoCapitalize="sentences"
                    autoCorrect="off"
                    autoComplete="off"
                    spellCheck={false}
                    value={formName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    onKeyDown={handleNameKeyDown}
                    placeholder={
                      formType === 'expense'
                        ? isID
                          ? 'Contoh: Kopi, Bensin, Laundry'
                          : 'e.g. Coffee, Fuel, Laundry'
                        : isID
                          ? 'Contoh: Freelance, THR, Dividen'
                          : 'e.g. Freelance, Dividend, Refund'
                    }
                    className="relative z-10 w-full bg-transparent p-0 text-[calc(13*var(--u))] font-normal leading-normal tracking-normal text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
                  />
                </div>

                {/* Tombol Mikro 1-Tap Terima Ghost Text (Mobile + PWA) */}
                {ghostSuggestion && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={acceptGhostSuggestion}
                    aria-label={
                      isID
                        ? `Lengkapi menjadi ${ghostSuggestion}`
                        : `Complete to ${ghostSuggestion}`
                    }
                    className="h-[calc(24*var(--u))] px-[calc(7.5*var(--u))] rounded-[calc(6*var(--u))] bg-[#730217]/[0.08] active:bg-[#730217]/[0.15] text-[#730217] text-[calc(10.5*var(--u))] font-semibold inline-flex items-center gap-[calc(3*var(--u))] shrink-0 transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
                  >
                    <span>{isID ? 'Isi' : 'Fill'}</span>
                    <CornerDownLeft
                      className="w-[calc(11*var(--u))] h-[calc(11*var(--u))]"
                      strokeWidth={2.3}
                    />
                  </button>
                )}

                {formName.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      setFormName('');
                      nameInputRef.current?.focus();
                    }}
                    aria-label={isID ? 'Hapus nama' : 'Clear name'}
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-[#FAFAFA] active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                  >
                    <X
                      className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]"
                      strokeWidth={2.4}
                    />
                  </button>
                )}
              </div>

              {formValidationError && (
                <p className="text-[calc(11.5*var(--u))] font-medium text-[#BF0B2C]">
                  {formValidationError}
                </p>
              )}
            </div>

            {/* Pilih Ikon Ilustrasi PNG (Carousel Grid 4x2) */}
            <div className="space-y-[calc(8*var(--u))]">
              <p className="text-[calc(12*var(--u))] font-semibold text-[#0F172A]">
                {isID ? 'Pilih Ikon' : 'Choose Icon'}
              </p>

              <div
                ref={iconCarouselRef}
                onScroll={handleIconCarouselScroll}
                onTouchStart={(e) => e.stopPropagation()}
                className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar touch-pan-x overscroll-x-contain"
              >
                {formPngSlides.map((slideItems, slideIdx) => (
                  <div
                    key={`${formType}-slide-${slideIdx}`}
                    className="w-full shrink-0 snap-center grid grid-cols-4 grid-rows-2 gap-[calc(8*var(--u))]"
                  >
                    {slideItems.map((opt) => {
                      const selected = formIconKey === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            triggerHaptic(6);
                            setFormIconKey(opt.key);
                          }}
                          aria-label={isID ? opt.label : opt.enLabel}
                          className={`h-[calc(64*var(--u))] rounded-[calc(10*var(--u))] border flex items-center justify-center transition-[transform,background-color,border-color] duration-200 active:scale-95 ${
                            selected
                              ? 'bg-[#730217]/[0.07] border-[#730217]'
                              : 'bg-[#FAFAFA] border-[#F1F5F9]'
                          }`}
                        >
                          <span className="w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] p-0 flex items-center justify-center overflow-hidden">
                            <img
                              src={opt.imageSrc}
                              alt={isID ? opt.label : opt.enLabel}
                              draggable={false}
                              decoding="sync"
                              onError={() =>
                                setBrokenImages((prev) => ({
                                  ...prev,
                                  [opt.imageSrc]: true
                                }))
                              }
                              className="w-full h-full object-contain scale-[1.12] pointer-events-none select-none"
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>

              {formPngSlides.length > 1 && (
                <div className="flex items-center justify-center gap-[calc(6*var(--u))] pt-[calc(2*var(--u))]">
                  {formPngSlides.map((_, idx) => {
                    const active = idx === iconSlideIndex;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          triggerHaptic(6);
                          scrollIconCarouselTo(idx);
                        }}
                        aria-label={
                          isID
                            ? `Halaman ikon ${idx + 1}`
                            : `Icon page ${idx + 1}`
                        }
                        className={`h-[calc(5*var(--u))] rounded-full transition-[width,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          active
                            ? 'w-[calc(16*var(--u))] bg-[#730217]'
                            : 'w-[calc(5*var(--u))] bg-[#CBD5E1]'
                        }`}
                      />
                    );
                  })}
                </div>
              )}
            </div>

            {/* Tombol Aksi Form */}
            <div className="space-y-[calc(8*var(--u))] pt-[calc(4*var(--u))]">
              <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setFormSheetOpen(false);
                  }}
                  className={OUTLINE_BTN_CLS}
                >
                  {isID ? 'Batal' : 'Cancel'}
                </button>

                <button
                  type="submit"
                  disabled={!canSaveCustom}
                  className={`${PRIMARY_BTN_CLS} disabled:bg-[#CBD5E1] disabled:cursor-not-allowed`}
                >
                  {isID ? 'Simpan' : 'Save'}
                </button>
              </div>

              {editingCustomId && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setDeleteConfirmStep(true);
                  }}
                  className="w-full h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FDF2F5] active:bg-[#FCECEF] text-[#BF0B2C] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-transform active:scale-[0.98]"
                >
                  <Trash2
                    className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
                    strokeWidth={2}
                  />
                  <span>{isID ? 'Hapus Kategori' : 'Delete Category'}</span>
                </button>
              )}
            </div>
          </form>
        )}
      </BottomSheet>

      {/* BottomSheet Info Pengelolaan Kategori */}
      <BottomSheet
        open={infoSheetOpen}
        onClose={() => setInfoSheetOpen(false)}
        title={isID ? 'Tentang Kategori' : 'About Categories'}
      >
        <div className="space-y-[calc(12*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] p-[calc(14*var(--u))] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))] text-[#475569] leading-[1.5]">
            <p>
              <strong className="text-[#0F172A]">
                {isID ? 'Kategori Utama:' : 'Main Categories:'}
              </strong>{' '}
              {isID
                ? 'Tidak dapat diubah nama atau dihapus agar analisis keuangan tetap konsisten, namun bisa disembunyikan kapan saja.'
                : 'Cannot be renamed or deleted to keep analytics consistent, but can be hidden anytime.'}
            </p>
            <p>
              <strong className="text-[#0F172A]">
                {isID ? 'Kategori Kustom:' : 'Custom Categories:'}
              </strong>{' '}
              {isID
                ? 'Bebas ditambah, diubah, disembunyikan, atau dihapus sesuai kebutuhan transaksimu.'
                : 'Can be freely added, edited, hidden, or deleted to match your needs.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setInfoSheetOpen(false);
            }}
            className={`w-full ${PRIMARY_BTN_CLS}`}
          >
            {isID ? 'Mengerti' : 'Got It'}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};

export default KelolaKategoriPage;
