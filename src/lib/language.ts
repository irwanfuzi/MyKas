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
      emptyTransactions: 'Belum ada transaksi tercatat bulan ini'
    },
    catat: {
      title: 'Catat Transaksi',
      amount: 'Nominal',
      category: 'Kategori',
      selectCategory: 'Pilih Kategori',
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
      emptyTransactions: 'No transactions recorded this month'
    },
    catat: {
      title: 'Record Transaction',
      amount: 'Amount',
      category: 'Category',
      selectCategory: 'Select Category',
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
