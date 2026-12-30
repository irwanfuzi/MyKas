import { useCallback, useEffect, useState } from 'react';
import {
  detectDisplayContext,
  readContextPreference,
  writeContextPreference
} from './context';

export type AppLanguage = 'id' | 'en';

const LANG_STORAGE_KEY = 'language';
const LANG_CHANGE_EVENT = 'mykas:language-changed';

export const LANGUAGE_OPTIONS: ReadonlyArray<{
  code: AppLanguage;
  label: string;
  nativeLabel: string;
  flagSrc: string;
}> = [
  {
    code: 'id',
    label: 'Bahasa Indonesia',
    nativeLabel: 'Indonesia',
    flagSrc: '/images/mykas/bahasa/bahasa-indonesia.png'
  },
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    flagSrc: '/images/mykas/bahasa/bahasa-inggris.png'
  }
] as const;

export function getStoredLanguage(): AppLanguage {
  const ctx = detectDisplayContext();
  const saved = readContextPreference<AppLanguage>(LANG_STORAGE_KEY, 'id', ctx);
  return saved === 'en' ? 'en' : 'id';
}

export function setStoredLanguage(lang: AppLanguage): void {
  const ctx = detectDisplayContext();
  writeContextPreference<AppLanguage>(LANG_STORAGE_KEY, lang, ctx);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<AppLanguage>(LANG_CHANGE_EVENT, { detail: lang })
    );
  }
}

export const translations = {
  id: {
    appName: 'MyKas',
    tagline: 'Own Your Money',
    nav: {
      beranda: 'Beranda',
      catat: 'Catat',
      analisis: 'Analisis',
      riwayat: 'Riwayat',
      profil: 'Profil'
    },
    common: {
      save: 'Simpan',
      cancel: 'Batal',
      delete: 'Hapus',
      edit: 'Ubah',
      close: 'Tutup',
      confirm: 'Konfirmasi',
      search: 'Cari...',
      noResults: 'Tidak ada hasil yang cocok',
      loading: 'Memuat data...',
      all: 'Semua',
      income: 'Pemasukan',
      expense: 'Pengeluaran',
      transfer: 'Transfer',
      today: 'Hari Ini',
      yesterday: 'Kemarin',
      suggestionsCount: '{count} saran ditemukan'
    },
    beranda: {
      totalBalance: 'Total Saldo',
      monthlyIncome: 'Pemasukan Bulan Ini',
      monthlyExpense: 'Pengeluaran Bulan Ini',
      quickActions: 'Aksi Cepat',
      customize: 'Atur',
      recentTransactions: 'Transaksi Terbaru',
      seeAll: 'Lihat Semua',
      emptyTransactions: 'Belum ada transaksi tercatat bulan ini',
      useBudget: 'Pakai Budget'
    },
    catat: {
      title: 'Catat Transaksi',
      amount: 'Nominal',
      category: 'Kategori',
      selectCategory: 'Pilih Kategori',
      budgetAllocation: 'Alokasi Budget',
      outOfBudget: 'Di Luar Budget',
      wallet: 'Dompet / Akun',
      selectWallet: 'Pilih Dompet',
      date: 'Tanggal',
      note: 'Catatan (Opsional)',
      notePlaceholder: 'Tulis keterangan transaksi...',
      saveTransaction: 'Simpan Transaksi',
      savedSuccess: 'Transaksi berhasil dicatat'
    },
    analisis: {
      title: 'Analisis Keuangan',
      cashflow: 'Arus Kas',
      topCategories: 'Kategori Terbesar',
      savingRate: 'Rasio Tabungan',
      period: 'Periode'
    },
    budget: {
      title: 'Pos Budget',
      useBudget: 'Pakai Budget',
      manageBudget: 'Atur Budget',
      addBudget: 'Tambah',
      history: 'Riwayat',
      historyTitle: 'Riwayat Pos Budget',
      historySubtitle: 'Gunakan ulang pos budget dari bulan sebelumnya',
      historyEmpty: 'Belum ada riwayat pos budget dari bulan sebelumnya.',
      reuseBannerTitle: 'Pakai Budget Bulan Lalu?',
      reuseBannerDesc: '{count} pos budget dari {period} siap diterapkan.',
      reuseAll: 'Gunakan Semua',
      reuseSelect: 'Pilih & Sesuaikan',
      applySelected: 'Terapkan ({count})',
      alreadyAdded: 'Sudah ada',
      patternLabel: 'Pola Waktu',
      recurring: 'Berkala',
      flexible: 'Fleksibel',
      recurringUnpaid: 'Berkala (Belum Lunas)',
      flexibleList: 'Fleksibel',
      frequencyLabel: 'Siklus',
      daily: 'Harian',
      weekly: 'Mingguan',
      biweekly: '2 Mingguan',
      monthly: 'Bulanan',
      amountPerCycle: 'Nominal per Siklus',
      monthlyLimit: 'Batas Bulanan',
      monthlyEstimate: 'Estimasi bulanan',
      itemNameLabel: 'Nama Pos Budget',
      itemNamePlaceholder: 'Contoh: Listrik, Internet, Bensin',
      parentCategoryLabel: 'Kategori Induk (Grafik)',
      paid: 'Lunas',
      unpaid: 'Belum bayar',
      remaining: 'Sisa',
      overBy: 'Lewat',
      outOfBudgetTitle: 'Pengeluaran Di Luar Budget',
      outOfBudgetSubtitle: '{count} transaksi belum masuk pos budget',
      createBudgetFromOut: 'Buat Budget',
      emptyUseBudgetTitle: 'Belum ada pos budget bulan ini',
      emptyUseBudgetDesc:
        'Buat pos budget terlebih dahulu agar bisa langsung dipakai dari Beranda.'
    },
    riwayat: {
      title: 'Riwayat Transaksi',
      filter: 'Filter',
      searchPlaceholder: 'Cari catatan atau kategori...',
      deleteConfirmTitle: 'Hapus Transaksi?',
      deleteConfirmDesc: 'Transaksi yang dihapus tidak dapat dikembalikan.'
    },
    profil: {
      title: 'Profil Saya',
      personalData: 'Data Pribadi',
      preferences: 'Preferensi Tampilan',
      language: 'Bahasa Aplikasi',
      selectLanguage: 'Pilih Bahasa',
      security: 'Keamanan & Kunci PIN',
      lockApp: 'Kunci Aplikasi'
    },
    lock: {
      title: 'Masukkan PIN MyKas',
      subtitle: 'Buka kunci untuk mengakses data keuangan Anda',
      wrongPin: 'PIN salah, silakan coba lagi',
      forgotPin: 'Lupa PIN?'
    }
  },
  en: {
    appName: 'MyKas',
    tagline: 'Own Your Money',
    nav: {
      beranda: 'Home',
      catat: 'Record',
      analisis: 'Analytics',
      riwayat: 'History',
      profil: 'Profile'
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      close: 'Close',
      confirm: 'Confirm',
      search: 'Search...',
      noResults: 'No matching results found',
      loading: 'Loading data...',
      all: 'All',
      income: 'Income',
      expense: 'Expense',
      transfer: 'Transfer',
      today: 'Today',
      yesterday: 'Yesterday',
      suggestionsCount: '{count} suggestions found'
    },
    beranda: {
      totalBalance: 'Total Balance',
      monthlyIncome: 'Monthly Income',
      monthlyExpense: 'Monthly Expense',
      quickActions: 'Quick Actions',
      customize: 'Customize',
      recentTransactions: 'Recent Transactions',
      seeAll: 'See All',
      emptyTransactions: 'No transactions recorded this month',
      useBudget: 'Use Budget'
    },
    catat: {
      title: 'Record Transaction',
      amount: 'Amount',
      category: 'Category',
      selectCategory: 'Select Category',
      budgetAllocation: 'Budget Allocation',
      outOfBudget: 'Out of Budget',
      wallet: 'Wallet / Account',
      selectWallet: 'Select Wallet',
      date: 'Date',
      note: 'Note (Optional)',
      notePlaceholder: 'Write transaction note...',
      saveTransaction: 'Save Transaction',
      savedSuccess: 'Transaction saved successfully'
    },
    analisis: {
      title: 'Financial Analytics',
      cashflow: 'Cash Flow',
      topCategories: 'Top Categories',
      savingRate: 'Savings Rate',
      period: 'Period'
    },
    budget: {
      title: 'Budget Items',
      useBudget: 'Use Budget',
      manageBudget: 'Manage Budget',
      addBudget: 'Add',
      history: 'History',
      historyTitle: 'Budget Item History',
      historySubtitle: 'Reuse budget items from previous months',
      historyEmpty: 'No budget item history from previous months yet.',
      reuseBannerTitle: 'Reuse Last Month’s Budget?',
      reuseBannerDesc: '{count} budget items from {period} are ready to apply.',
      reuseAll: 'Use All',
      reuseSelect: 'Select & Adjust',
      applySelected: 'Apply ({count})',
      alreadyAdded: 'Added',
      patternLabel: 'Schedule Pattern',
      recurring: 'Recurring',
      flexible: 'Flexible',
      recurringUnpaid: 'Recurring (Unpaid)',
      flexibleList: 'Flexible',
      frequencyLabel: 'Cycle',
      daily: 'Daily',
      weekly: 'Weekly',
      biweekly: 'Biweekly',
      monthly: 'Monthly',
      amountPerCycle: 'Amount per Cycle',
      monthlyLimit: 'Monthly Limit',
      monthlyEstimate: 'Monthly estimate',
      itemNameLabel: 'Budget Item Name',
      itemNamePlaceholder: 'e.g. Electricity, Internet, Fuel',
      parentCategoryLabel: 'Parent Category (Chart)',
      paid: 'Paid',
      unpaid: 'Unpaid',
      remaining: 'Remaining',
      overBy: 'Over by',
      outOfBudgetTitle: 'Out of Budget Expenses',
      outOfBudgetSubtitle: '{count} transactions outside budget items',
      createBudgetFromOut: 'Create Budget',
      emptyUseBudgetTitle: 'No budget items this month',
      emptyUseBudgetDesc:
        'Create budget items first so you can log them directly from Home.'
    },
    riwayat: {
      title: 'Transaction History',
      filter: 'Filter',
      searchPlaceholder: 'Search notes or categories...',
      deleteConfirmTitle: 'Delete Transaction?',
      deleteConfirmDesc: 'Deleted transactions cannot be restored.'
    },
    profil: {
      title: 'My Profile',
      personalData: 'Personal Information',
      preferences: 'Display Preferences',
      language: 'App Language',
      selectLanguage: 'Select Language',
      security: 'Security & PIN Lock',
      lockApp: 'Lock App'
    },
    lock: {
      title: 'Enter MyKas PIN',
      subtitle: 'Unlock to access your financial records',
      wrongPin: 'Incorrect PIN, please try again',
      forgotPin: 'Forgot PIN?'
    }
  }
} as const;

export type TranslationSchema = typeof translations.id;

export function useAppLanguage() {
  const [language, setLanguageState] = useState<AppLanguage>(() =>
    getStoredLanguage()
  );

  useEffect(() => {
    const syncLanguage = () => {
      setLanguageState(getStoredLanguage());
    };

    const handleCustomEvent = (e: Event) => {
      const custom = e as CustomEvent<AppLanguage>;
      if (custom.detail === 'id' || custom.detail === 'en') {
        setLanguageState(custom.detail);
      } else {
        syncLanguage();
      }
    };

    window.addEventListener(LANG_CHANGE_EVENT, handleCustomEvent);
    window.addEventListener('storage', syncLanguage);
    window.addEventListener('resize', syncLanguage);

    return () => {
      window.removeEventListener(LANG_CHANGE_EVENT, handleCustomEvent);
      window.removeEventListener('storage', syncLanguage);
      window.removeEventListener('resize', syncLanguage);
    };
  }, []);

  const setLanguage = useCallback((nextLang: AppLanguage) => {
    setStoredLanguage(nextLang);
    setLanguageState(nextLang);
  }, []);

  const t = translations[language];

  return {
    language,
    setLanguage,
    t
  };
}
