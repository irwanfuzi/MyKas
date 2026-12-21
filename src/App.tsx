import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { User } from 'firebase/auth';
import { ArrowLeft, CheckCircle2, FileDown, ReceiptText } from 'lucide-react';
import MkBottomNavBar, { MainTabKey } from './components/MkBottomNavBar';
import MkPullToRefresh from './components/MkPullToRefresh';
import BottomSheet from './components/BottomSheet';
import UpdateSnackbar from './components/UpdateSnackbar';
import BerandaPage from './pages/beranda/BerandaPage';
import CatatPage, {
  SYSTEM_CATEGORIES,
  TransactionTypeKey
} from './pages/catat/CatatPage';
import ScanStrukPage from './pages/catat/ScanStrukPage';
import AnalisisPage from './pages/analisis/AnalisisPage';
import RiwayatPage from './pages/riwayat/RiwayatPage';
import ProfilPage, { UserProfileData } from './pages/profil/ProfilPage';
import NotifikasiPage from './pages/notifikasi/NotifikasiPage';
import RincianWalletPage from './pages/wallet/RincianWalletPage';
import TransferDanaPage from './pages/wallet/TransferDanaPage';
import PosRutinPage, { RoutineItem } from './pages/rutin/PosRutinPage';
import KelolaKategoriPage, {
  CustomCategoryItem
} from './pages/kategori/KelolaKategoriPage';
import LockScreen from './pages/auth/LockScreen';
import LoginPage from './pages/auth/LoginPage';
import {
  hasActiveBackAction,
  pushBackGuardNow,
  useScreenBack
} from './lib/back';
import {
  isImagePredecoded,
  preloadAndDecodeImage,
  useMyKasAssetsReady
} from './lib/imagePreload';
import { ScannedReceiptResult } from './lib/receiptScanner';
import { LANGUAGE_OPTIONS, useAppLanguage } from './lib/language';
import {
  readContextPreference,
  triggerHaptic,
  writeContextPreference
} from './lib/context';
import {
  dispatchLocalNotification,
  ensureAndroidNotificationChannels,
  isNotificationCategoryEnabled,
  NotificationTogglePreferences,
  registerLocalNotificationTapListener,
  requestLocalNotificationPermission,
  syncOfflineSmartNotificationSchedules
} from './lib/localNotifications';
import {
  fetchDeliveredPushNotifications,
  getStoredFcmToken,
  initNativePushNotifications
} from './lib/pushNotifications';
import {
  appendUniqueNotification,
  buildInitialMyKasNotifications,
  countUnreadNotifications,
  CreateNotificationInput,
  evaluateSystemNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  markNotificationKeysDismissed,
  unmarkNotificationKeysDismissed
} from './lib/notifications';
import {
  createAtomicTransaction,
  deleteAtomicTransaction,
  deleteUserCustomCategory,
  deleteUserGoal,
  deleteUserRoutineItem,
  depositToUserGoalAtomic,
  isFirebaseConfigured,
  logoutMyKas,
  removeCustomWallet,
  removeUserFcmToken,
  saveMonthlyBudget,
  saveUserHiddenCategoryKeys,
  saveUserNotificationPreferences,
  subscribeAuthUser,
  subscribeMonthlyBudget,
  subscribeUserCustomCategories,
  subscribeUserGoals,
  subscribeUserHiddenCategoryKeys,
  subscribeUserProfile,
  subscribeUserRoutineItems,
  subscribeUserTransactions,
  subscribeUserWallets,
  updateUserProfileData,
  upsertUserCustomCategory,
  upsertUserFcmToken,
  upsertUserGoal,
  upsertUserRoutineItem,
  upsertUserWallet
} from './lib/firebase';
import {
  CategoryBudgetItem,
  FinancialGoal,
  MonthlyBudgetPlan,
  MyKasNotification,
  MyKasTransaction,
  MyKasWallet,
  NewTransactionInput,
  WalletCategoryKey,
  WalletKind
} from './types/finance';

export type SubpageRoute =
  | { id: 'transaction-detail'; transactionId: string }
  | { id: 'wallet-detail'; walletId: string }
  | { id: 'wallets-all' }
  | {
      id: 'transfer-dana';
      fromWalletId?: string | null;
      returnTo?: 'wallets-all' | 'beranda';
    }
  | { id: 'scan-receipt'; returnTo?: 'beranda' | 'catat' }
  | { id: 'pos-rutin' }
  | { id: 'kelola-kategori' }
  | { id: 'notifications' }
  | null;

const SPLASH_MASCOT_URL = '/images/mykas/mascot/mascot-full.png';
const FULL_SCREEN_SUBPAGE_IDS = new Set([
  'scan-receipt',
  'pos-rutin',
  'kelola-kategori',
  'notifications',
  'transfer-dana',
  'wallets-all',
  'wallet-detail'
]);

const QUICK_ACTION_EXPENSE_KEYS = new Set([
  'record_transaction',
  'record_expense',
  'pay_bills'
]);

const LOCAL_FALLBACK_WALLETS: MyKasWallet[] = [
  {
    id: 'wallet-bca',
    name: 'BCA',
    kind: 'bank',
    balance: 5000000,
    category: 'daily_needs',
    providerName: 'BCA',
    iconKey: 'bank',
    order: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'wallet-gopay',
    name: 'GoPay',
    kind: 'ewallet',
    balance: 3250000,
    category: 'food',
    providerName: 'GoPay',
    iconKey: 'ewallet',
    order: 2,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'wallet-cash',
    name: 'Dompet Tunai',
    kind: 'cash',
    balance: 4330000,
    category: 'transport',
    providerName: null,
    iconKey: 'cash',
    order: 3,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z'
  }
];

const LOCAL_FALLBACK_ROUTINE_ITEMS: RoutineItem[] = [
  {
    id: 'rutin-makan',
    name: 'Makan',
    categoryKey: 'food_drink',
    frequency: 'daily',
    amountPerCycle: 46500,
    spentThisMonth: 0,
    walletId: 'wallet-gopay',
    recordedThisPeriod: false,
    createdAt: 4
  },
  {
    id: 'rutin-bensin',
    name: 'Bensin',
    categoryKey: 'transport',
    frequency: 'weekly',
    amountPerCycle: 35000,
    spentThisMonth: 0,
    walletId: 'wallet-cash',
    recordedThisPeriod: false,
    createdAt: 3
  },
  {
    id: 'rutin-listrik',
    name: 'Token Listrik',
    categoryKey: 'bills',
    frequency: 'biweekly',
    amountPerCycle: 100000,
    spentThisMonth: 0,
    walletId: 'wallet-bca',
    recordedThisPeriod: false,
    createdAt: 2
  },
  {
    id: 'rutin-kos',
    name: 'Bayar Kos',
    categoryKey: 'housing',
    frequency: 'monthly',
    amountPerCycle: 1500000,
    spentThisMonth: 0,
    walletId: 'wallet-bca',
    recordedThisPeriod: false,
    createdAt: 1
  }
];

const LOCAL_DEFAULT_PROFILE: UserProfileData = {
  fullName: 'Budi Santoso',
  username: 'budisantoso',
  email: 'budi.santoso@mykas.id',
  memberId: 'MK-2026-0841',
  avatarDataUrl: null
};

function readNotificationTogglePrefs(): NotificationTogglePreferences {
  const legacyBudgetAlert = readContextPreference<boolean>(
    'notif_budget_alert',
    true
  );
  return {
    dailyReminderEnabled: readContextPreference<boolean>(
      'notif_daily_reminder',
      true
    ),
    budgetWalletEnabled: readContextPreference<boolean>(
      'notif_budget_wallet',
      legacyBudgetAlert
    ),
    routineAlertEnabled: readContextPreference<boolean>(
      'notif_routine',
      legacyBudgetAlert
    ),
    goalsReportEnabled: readContextPreference<boolean>(
      'notif_goals_report',
      true
    ),
    insightEnabled: readContextPreference<boolean>('notif_insight', true)
  };
}

function getPushPlatform(): 'android' | 'ios' | 'web' {
  const platform = Capacitor.getPlatform();
  if (platform === 'android' || platform === 'ios') return platform;
  return 'web';
}

export default function App() {
  const { language, setLanguage, t } = useAppLanguage();
  const isID = language === 'id';

  // Gerbang Pre-Decode Aset Gambar Terpusat
  const { assetsReady } = useMyKasAssetsReady();
  const [splashMascotReady, setSplashMascotReady] = useState<boolean>(() =>
    isImagePredecoded(SPLASH_MASCOT_URL)
  );

  useEffect(() => {
    if (splashMascotReady) return;
    let active = true;
    void preloadAndDecodeImage(SPLASH_MASCOT_URL).then(() => {
      if (active) setSplashMascotReady(true);
    });
    return () => {
      active = false;
    };
  }, [splashMascotReady]);

  // State Tema Gelap per Konteks Tampilan
  const [darkModeEnabled, setDarkModeEnabled] = useState<boolean>(() =>
    readContextPreference<boolean>('dark_mode_enabled', false)
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', darkModeEnabled);
      document.documentElement.dataset.theme = darkModeEnabled
        ? 'dark'
        : 'light';
    }
  }, [darkModeEnabled]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onThemeChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ darkMode?: boolean }>;
      if (typeof customEvent.detail?.darkMode === 'boolean') {
        setDarkModeEnabled(customEvent.detail.darkMode);
      } else {
        setDarkModeEnabled(
          readContextPreference<boolean>('dark_mode_enabled', false)
        );
      }
    };
    window.addEventListener('mykas:theme-change', onThemeChange);
    return () =>
      window.removeEventListener('mykas:theme-change', onThemeChange);
  }, []);

  // State Koneksi Jaringan (Online / Offline) untuk delegasi anti-dobel FCM vs Alarm Lokal
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // State Firebase Auth
  const [authReady, setAuthReady] = useState<boolean>(!isFirebaseConfigured);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [offlineDemoMode, setOfflineDemoMode] = useState<boolean>(() =>
    readContextPreference<boolean>('offline_demo_mode', false)
  );

  // State Data Cloud & Lokal
  const [wallets, setWallets] = useState<MyKasWallet[]>(() =>
    readContextPreference<MyKasWallet[]>(
      'local_wallets_v1',
      LOCAL_FALLBACK_WALLETS
    )
  );
  const [transactions, setTransactions] = useState<MyKasTransaction[]>(() =>
    readContextPreference<MyKasTransaction[]>('local_transactions_v1', [])
  );
  const [routineItems, setRoutineItems] = useState<RoutineItem[]>(() =>
    readContextPreference<RoutineItem[]>(
      'mykas_routine_items_v1',
      LOCAL_FALLBACK_ROUTINE_ITEMS
    )
  );
  const [customCategories, setCustomCategories] = useState<
    CustomCategoryItem[]
  >(() =>
    readContextPreference<CustomCategoryItem[]>(
      'mykas_custom_categories_v1',
      []
    )
  );
  const [hiddenCategoryKeys, setHiddenCategoryKeys] = useState<string[]>(() =>
    readContextPreference<string[]>('mykas_hidden_category_keys_v1', [])
  );
  const [goals, setGoals] = useState<FinancialGoal[]>(() =>
    readContextPreference<FinancialGoal[]>('mykas_financial_goals_v1', [])
  );
  const [monthlyBudget, setMonthlyBudget] =
    useState<MonthlyBudgetPlan | null>(null);
  const [profileData, setProfileData] = useState<UserProfileData>(() =>
    readContextPreference<UserProfileData>(
      'user_profile_data',
      LOCAL_DEFAULT_PROFILE
    )
  );
  const [notifications, setNotifications] = useState<MyKasNotification[]>(() =>
    readContextPreference<MyKasNotification[]>(
      'mykas_notifications_v1',
      buildInitialMyKasNotifications()
    ).filter((item) => !item.id.startsWith('notif-seed-'))
  );
  const [notifEvalTick, setNotifEvalTick] = useState(0);
  const [fcmToken, setFcmToken] = useState<string | null>(() =>
    getStoredFcmToken()
  );

  const dispatchedDedupeKeysRef = useRef<Set<string>>(
    new Set(notifications.map((item) => item.dedupeKey))
  );
  const localNotifSetupDoneRef = useRef(false);

  // State Navigasi Utama
  const [activeTab, setActiveTab] = useState<MainTabKey>('beranda');
  const [tabHistory, setTabHistory] = useState<MainTabKey[]>(['beranda']);
  const [subpage, setSubpage] = useState<SubpageRoute>(null);
  const [catatInitialType, setCatatInitialType] =
    useState<TransactionTypeKey>('expense');
  const [scannedReceiptPrefill, setScannedReceiptPrefill] =
    useState<ScannedReceiptResult | null>(null);
  const [scanSelectedWalletId, setScanSelectedWalletId] = useState<
    string | null
  >(null);
  const [analisisExportSignal, setAnalisisExportSignal] = useState(0);

  const [isLocked, setIsLocked] = useState<boolean>(() =>
    readContextPreference<boolean>('pin_lock_enabled', false)
  );
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsDesktopViewport(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const currentPeriodKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const unreadNotificationsCount = useMemo(
    () => countUnreadNotifications(notifications),
    [notifications]
  );

  const catatWallets = useMemo(() => {
    if (!scannedReceiptPrefill || !scanSelectedWalletId) return wallets;
    const pickedWallet = wallets.find((w) => w.id === scanSelectedWalletId);
    if (!pickedWallet) return wallets;
    return [
      pickedWallet,
      ...wallets.filter((w) => w.id !== scanSelectedWalletId)
    ];
  }, [wallets, scannedReceiptPrefill, scanSelectedWalletId]);

  const isNotificationsSubpage = subpage?.id === 'notifications';
  const isWalletSubpage =
    subpage?.id === 'wallets-all' || subpage?.id === 'wallet-detail';
  const isFullScreenSubpage = Boolean(
    subpage && FULL_SCREEN_SUBPAGE_IDS.has(subpage.id)
  );
  const isSubpageOpen = subpage !== null;
  const isAppShellReady =
    authReady &&
    assetsReady &&
    !(isFirebaseConfigured && !firebaseUser && !offlineDemoMode) &&
    !isLocked;
  const isBerandaRoot =
    isAppShellReady && !isSubpageOpen && activeTab === 'beranda';
  const isAnalisisRoot =
    isAppShellReady && !isSubpageOpen && activeTab === 'analisis';
  const isProfilRoot =
    isAppShellReady && !isSubpageOpen && activeTab === 'profil';
  const isMaroonTopShell =
    isBerandaRoot || isAnalisisRoot || isFullScreenSubpage;

  const ingestDeliveredPushItems = useCallback(
    (items: CreateNotificationInput[]) => {
      if (items.length === 0) return;
      items.forEach((item) => {
        if (item.dedupeKey.trim()) {
          dispatchedDedupeKeysRef.current.add(item.dedupeKey.trim());
        }
      });
      setNotifications((prev) => {
        let next = prev;
        items.forEach((incoming) => {
          next = appendUniqueNotification(next, incoming);
        });
        if (next !== prev) {
          writeContextPreference('mykas_notifications_v1', next);
        }
        return next;
      });
    },
    []
  );

  // Inisialisasi izin, Android Notification Channels & Anti-Dobel Offline Smart Schedules
  useEffect(() => {
    if (!isAppShellReady) return;

    let cancelled = false;
    void (async () => {
      await ensureAndroidNotificationChannels();
      if (!localNotifSetupDoneRef.current) {
        localNotifSetupDoneRef.current = true;
        const granted = await requestLocalNotificationPermission();
        if (!granted || cancelled) return;
      }

      if (cancelled) return;
      const notifPrefs = readNotificationTogglePrefs();
      await syncOfflineSmartNotificationSchedules({
        lang: language,
        transactions,
        routineItems,
        goals,
        dailyReminderEnabled: notifPrefs.dailyReminderEnabled,
        routineAlertEnabled: notifPrefs.routineAlertEnabled,
        goalsReportEnabled: notifPrefs.goalsReportEnabled,
        dailyHour: 17,
        dailyMinute: 0,
        uid: firebaseUser?.uid ?? null,
        serverPushActive: Boolean(firebaseUser && fcmToken),
        isOnline,
        useRandomWindow: true
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isAppShellReady,
    language,
    transactions,
    routineItems,
    goals,
    notifEvalTick,
    firebaseUser,
    fcmToken,
    isOnline
  ]);

  // Evaluasi ulang aturan notifikasi, push tray saat resume, & sinkronisasi instan saat 5 toggle diubah di Profil
  useEffect(() => {
    if (
      !isAppShellReady ||
      typeof document === 'undefined' ||
      typeof window === 'undefined'
    ) {
      return;
    }

    const onResume = () => {
      if (document.visibilityState === 'visible') {
        setNotifEvalTick((n) => n + 1);
        void fetchDeliveredPushNotifications().then((delivered) => {
          if (delivered.length > 0) {
            ingestDeliveredPushItems(delivered);
          }
        });
      }
    };

    const onNotifPrefChange = () => {
      setNotifEvalTick((n) => n + 1);
      setDarkModeEnabled(
        readContextPreference<boolean>('dark_mode_enabled', false)
      );
    };

    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('mykas:notif-pref-change', onNotifPrefChange);
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('mykas:notif-pref-change', onNotifPrefChange);
    };
  }, [isAppShellReady, ingestDeliveredPushItems]);

  // Tap-to-open dari notifikasi lokal di system tray langsung menuju halaman Notifikasi
  useEffect(() => {
    if (!isAppShellReady) return;
    return registerLocalNotificationTapListener(() => {
      pushBackGuardNow();
      setSubpage({ id: 'notifications' });
    });
  }, [isAppShellReady]);

  // Inisialisasi Push Notifications (FCM) untuk Native Android/iOS
  useEffect(() => {
    if (!isAppShellReady) return;

    return initNativePushNotifications({
      onToken: (token) => {
        setFcmToken(token);
      },
      onForegroundNotification: (incoming) => {
        setNotifications((prev) => {
          const next = appendUniqueNotification(prev, incoming);
          writeContextPreference('mykas_notifications_v1', next);
          return next;
        });
      },
      onDeliveredNotifications: (delivered) => {
        ingestDeliveredPushItems(delivered);
      },
      onNotificationTap: (payload) => {
        if (payload.incoming) {
          ingestDeliveredPushItems([payload.incoming]);
        }
        pushBackGuardNow();
        setSubpage({ id: 'notifications' });
      }
    });
  }, [isAppShellReady, ingestDeliveredPushItems]);

  // Sinkronisasi FCM Token + bahasa + 5 toggle notifikasi ke Firestore untuk server FCM High-Priority
  useEffect(() => {
    if (!isAppShellReady || !firebaseUser || !isOnline) return;

    const notifPrefs = readNotificationTogglePrefs();
    void saveUserNotificationPreferences(firebaseUser.uid, {
      language,
      prefs: notifPrefs
    }).catch(() => {
      // Abaikan jika perangkat sedang offline; tersinkron otomatis saat kembali online
    });

    if (fcmToken) {
      void upsertUserFcmToken(firebaseUser.uid, {
        token: fcmToken,
        platform: getPushPlatform(),
        language,
        notifPrefs
      }).catch(() => {
        // Abaikan jika perangkat sedang offline
      });
    }
  }, [isAppShellReady, firebaseUser, fcmToken, language, notifEvalTick, isOnline]);

  // Sinkronkan theme-color & warna dasar html/body sesuai halaman & Mode Gelap
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const topColor = isMaroonTopShell
      ? '#730217'
      : darkModeEnabled
        ? '#0B1120'
        : '#FAFAFA';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', topColor);
    document.documentElement.style.backgroundColor = topColor;
    document.body.style.backgroundColor = topColor;
  }, [isMaroonTopShell, darkModeEnabled]);

  // Evaluasi 9 kelompok aturan notifikasi dinamis secara real-time dari data keuangan nyata
  useEffect(() => {
    if (!isAppShellReady) return;

    setNotifications((prev) => {
      const evaluated = evaluateSystemNotifications({
        existing: prev,
        transactions,
        monthlyBudget,
        wallets,
        routineItems,
        goals,
        syncStatus: 'idle'
      });
      writeContextPreference('mykas_notifications_v1', evaluated);
      return evaluated;
    });
  }, [
    isAppShellReady,
    transactions,
    monthlyBudget,
    wallets,
    routineItems,
    goals,
    notifEvalTick
  ]);

  // Kirim Local Notification ke system tray hanya untuk item baru & kategori yang diaktifkan di 5 toggle Profil
  useEffect(() => {
    if (!isAppShellReady) return;

    const notifPrefs = readNotificationTogglePrefs();
    notifications.forEach((item) => {
      if (item.isRead || dispatchedDedupeKeysRef.current.has(item.dedupeKey)) {
        return;
      }
      dispatchedDedupeKeysRef.current.add(item.dedupeKey);
      if (!isNotificationCategoryEnabled(item.category, notifPrefs)) {
        return;
      }
      void dispatchLocalNotification(item, language);
    });
  }, [notifications, isAppShellReady, language, notifEvalTick]);

  const handleMarkNotificationAsRead = useCallback((notificationId: string) => {
    setNotifications((prev) => {
      const next = markNotificationAsRead(prev, notificationId);
      writeContextPreference('mykas_notifications_v1', next);
      return next;
    });
  }, []);

  const handleMarkAllNotificationsAsRead = useCallback(() => {
    setNotifications((prev) => {
      const next = markAllNotificationsAsRead(prev);
      writeContextPreference('mykas_notifications_v1', next);
      return next;
    });
  }, []);

  const handleMarkNotificationsAsUnread = useCallback(
    (notificationIds: string[]) => {
      if (notificationIds.length === 0) return;
      const idSet = new Set(notificationIds);
      setNotifications((prev) => {
        const next = prev.map((item) =>
          idSet.has(item.id) ? { ...item, isRead: false } : item
        );
        writeContextPreference('mykas_notifications_v1', next);
        return next;
      });
    },
    []
  );

  const handleDeleteNotifications = useCallback(
    (notificationIds: string[]): MyKasNotification[] => {
      const idSet = new Set(notificationIds);
      const removedItems = notifications.filter((item) => idSet.has(item.id));
      if (removedItems.length === 0) return [];

      markNotificationKeysDismissed(
        removedItems.map((item) => item.dedupeKey)
      );

      setNotifications((prev) => {
        const next = prev.filter((item) => !idSet.has(item.id));
        writeContextPreference('mykas_notifications_v1', next);
        return next;
      });

      return removedItems;
    },
    [notifications]
  );

  const handleRestoreNotifications = useCallback(
    (restoredItems: MyKasNotification[]) => {
      if (restoredItems.length === 0) return;

      unmarkNotificationKeysDismissed(
        restoredItems.map((item) => item.dedupeKey)
      );

      setNotifications((prev) => {
        const existingIds = new Set(prev.map((item) => item.id));
        const toAdd = restoredItems.filter((item) => !existingIds.has(item.id));
        const next = [...toAdd, ...prev].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        writeContextPreference('mykas_notifications_v1', next);
        return next;
      });
    },
    []
  );

  // 1. Langganan Status Autentikasi Firebase
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }

    return subscribeAuthUser((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setOfflineDemoMode(false);
        writeContextPreference('offline_demo_mode', false);
      }
    });
  }, []);

  // 2. Langganan Data Firestore Real-Time saat User Login
  useEffect(() => {
    if (!firebaseUser) return;

    const uid = firebaseUser.uid;
    const unsubProfile = subscribeUserProfile(uid, (cloudProfile) => {
      if (cloudProfile) {
        setProfileData({
          fullName:
            cloudProfile.fullName ||
            firebaseUser.displayName ||
            'Pengguna MyKas',
          username: cloudProfile.username || 'penggunamykas',
          email: cloudProfile.email || firebaseUser.email || '',
          memberId: cloudProfile.memberId || 'MK-2026',
          avatarDataUrl: cloudProfile.avatarUrl ?? null
        });
      } else {
        setProfileData({
          fullName: firebaseUser.displayName || 'Pengguna MyKas',
          username: (firebaseUser.email || 'user').split('@')[0],
          email: firebaseUser.email || '',
          memberId: `MK-${uid.slice(0, 6).toUpperCase()}`,
          avatarDataUrl: firebaseUser.photoURL || null
        });
      }
    });

    const unsubWallets = subscribeUserWallets(uid, (cloudWallets) => {
      if (cloudWallets.length > 0) setWallets(cloudWallets);
    });

    const unsubTx = subscribeUserTransactions(uid, setTransactions);
    const unsubBudget = subscribeMonthlyBudget(
      uid,
      currentPeriodKey,
      setMonthlyBudget
    );

    const unsubRoutineItems = subscribeUserRoutineItems(uid, (cloudItems) => {
      setRoutineItems(cloudItems);
      writeContextPreference('mykas_routine_items_v1', cloudItems);
    });

    const unsubCustomCategories = subscribeUserCustomCategories(
      uid,
      (cloudCategories) => {
        setCustomCategories(cloudCategories);
        writeContextPreference('mykas_custom_categories_v1', cloudCategories);
      }
    );

    const unsubHiddenCategoryKeys = subscribeUserHiddenCategoryKeys(
      uid,
      (cloudHiddenKeys) => {
        setHiddenCategoryKeys(cloudHiddenKeys);
        writeContextPreference('mykas_hidden_category_keys_v1', cloudHiddenKeys);
      }
    );

    const unsubGoals = subscribeUserGoals(uid, (cloudGoals) => {
      setGoals(cloudGoals);
      writeContextPreference('mykas_financial_goals_v1', cloudGoals);
    });

    return () => {
      unsubProfile();
      unsubWallets();
      unsubTx();
      unsubBudget();
      unsubRoutineItems();
      unsubCustomCategories();
      unsubHiddenCategoryKeys();
      unsubGoals();
    };
  }, [firebaseUser, currentPeriodKey]);

  // Handler Simpan Transaksi (termasuk pengikat routineId opsional)
  const handleCreateTransaction = useCallback(
    async (input: NewTransactionInput) => {
      if (firebaseUser) {
        await createAtomicTransaction(firebaseUser.uid, input);
        return;
      }

      const nowIso = new Date().toISOString();
      const newTx: MyKasTransaction = {
        id: `tx-local-${Date.now()}`,
        type: input.type,
        amount: input.amount,
        categoryKey: input.categoryKey,
        categoryLabel: input.categoryLabel,
        walletId: input.walletId,
        walletName: input.walletName,
        ...(input.toWalletId ? { toWalletId: input.toWalletId } : {}),
        ...(input.toWalletName ? { toWalletName: input.toWalletName } : {}),
        ...(input.routineId ? { routineId: input.routineId } : {}),
        dateISO: input.dateISO,
        periodKey: input.dateISO.slice(0, 7),
        note: (input.note || '').trim(),
        createdAt: nowIso,
        updatedAt: nowIso
      };

      setTransactions((prev) => {
        const next = [newTx, ...prev];
        writeContextPreference('local_transactions_v1', next);
        return next;
      });

      setWallets((prev) => {
        const next = prev.map((w) => {
          if (w.id === input.walletId) {
            const delta =
              input.type === 'income' ? input.amount : -input.amount;
            return {
              ...w,
              balance: Math.max(0, w.balance + delta),
              updatedAt: nowIso
            };
          }
          if (input.type === 'transfer' && w.id === input.toWalletId) {
            return {
              ...w,
              balance: w.balance + input.amount,
              updatedAt: nowIso
            };
          }
          return w;
        });
        writeContextPreference('local_wallets_v1', next);
        return next;
      });
    },
    [firebaseUser]
  );

  // Handler Pos Rutin (Cloud Firestore + Lokal Fallback)
  const handleSaveRoutineItem = useCallback(
    async (item: RoutineItem, isNew: boolean) => {
      setRoutineItems((prev) => {
        const next = isNew
          ? [item, ...prev]
          : prev.map((it) => (it.id === item.id ? item : it));
        writeContextPreference('mykas_routine_items_v1', next);
        return next;
      });

      if (firebaseUser) {
        await upsertUserRoutineItem(firebaseUser.uid, item);
      }
    },
    [firebaseUser]
  );

  const handleDeleteRoutineItem = useCallback(
    async (itemId: string) => {
      setRoutineItems((prev) => {
        const next = prev.filter((it) => it.id !== itemId);
        writeContextPreference('mykas_routine_items_v1', next);
        return next;
      });

      if (firebaseUser) {
        await deleteUserRoutineItem(firebaseUser.uid, itemId);
      }
    },
    [firebaseUser]
  );

  // Catat langsung dari Pos Rutin -> buat transaksi utama dengan routineId (Single Source of Truth)
  const handleRecordRoutineTransaction = useCallback(
    async (payload: {
      item: RoutineItem;
      amount: number;
      walletId?: string;
      dateISO: string;
    }) => {
      const sorted = [...wallets].sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0)
      );
      const targetWallet =
        sorted.find(
          (w) => w.id === (payload.walletId || payload.item.walletId)
        ) || sorted[0];

      if (!targetWallet) return;

      const matchedSystemCategory = SYSTEM_CATEGORIES.find(
        (c) => c.key === payload.item.categoryKey
      );
      const matchedCustomCategory = customCategories.find(
        (c) => c.key === payload.item.categoryKey
      );

      await handleCreateTransaction({
        type: 'expense',
        amount: payload.amount,
        categoryKey: payload.item.categoryKey,
        categoryLabel: matchedSystemCategory
          ? matchedSystemCategory.label
          : matchedCustomCategory
            ? {
                id: matchedCustomCategory.name,
                en: matchedCustomCategory.name
              }
            : { id: 'Lainnya', en: 'Others' },
        walletId: targetWallet.id,
        walletName: targetWallet.name,
        routineId: payload.item.id,
        dateISO: payload.dateISO,
        note: payload.item.name
      });
    },
    [customCategories, handleCreateTransaction, wallets]
  );

  // Handler Kelola Kategori (Cloud Firestore + Lokal Fallback)
  const handleToggleHiddenCategoryKey = useCallback(
    async (categoryKey: string, nextHidden: boolean) => {
      const nextKeys = nextHidden
        ? Array.from(new Set([...hiddenCategoryKeys, categoryKey]))
        : hiddenCategoryKeys.filter((k) => k !== categoryKey);

      setHiddenCategoryKeys(nextKeys);
      writeContextPreference('mykas_hidden_category_keys_v1', nextKeys);

      if (firebaseUser) {
        await saveUserHiddenCategoryKeys(firebaseUser.uid, nextKeys);
      }
    },
    [firebaseUser, hiddenCategoryKeys]
  );

  const handleSaveCustomCategory = useCallback(
    async (category: CustomCategoryItem, isNew: boolean) => {
      setCustomCategories((prev) => {
        const next = isNew
          ? [category, ...prev]
          : prev.map((it) => (it.id === category.id ? category : it));
        writeContextPreference('mykas_custom_categories_v1', next);
        return next;
      });

      if (firebaseUser) {
        await upsertUserCustomCategory(firebaseUser.uid, category);
      }
    },
    [firebaseUser]
  );

  const handleDeleteCustomCategory = useCallback(
    async (categoryId: string) => {
      const target = customCategories.find((it) => it.id === categoryId);
      setCustomCategories((prev) => {
        const next = prev.filter((it) => it.id !== categoryId);
        writeContextPreference('mykas_custom_categories_v1', next);
        return next;
      });

      const nextHidden =
        target && hiddenCategoryKeys.includes(target.key)
          ? hiddenCategoryKeys.filter((k) => k !== target.key)
          : null;

      if (nextHidden) {
        setHiddenCategoryKeys(nextHidden);
        writeContextPreference('mykas_hidden_category_keys_v1', nextHidden);
      }

      if (firebaseUser) {
        await Promise.all([
          deleteUserCustomCategory(firebaseUser.uid, categoryId),
          ...(nextHidden
            ? [saveUserHiddenCategoryKeys(firebaseUser.uid, nextHidden)]
            : [])
        ]);
      }
    },
    [customCategories, firebaseUser, hiddenCategoryKeys]
  );

  // Handler Hapus Transaksi
  const handleDeleteTransaction = useCallback(
    async (txId: string) => {
      if (firebaseUser) {
        await deleteAtomicTransaction(firebaseUser.uid, txId);
        return;
      }

      const target = transactions.find((tItem) => tItem.id === txId);
      if (!target) return;

      setTransactions((prev) => {
        const next = prev.filter((item) => item.id !== txId);
        writeContextPreference('local_transactions_v1', next);
        return next;
      });

      setWallets((prev) => {
        const next = prev.map((w) => {
          if (w.id === target.walletId) {
            const restoreDelta =
              target.type === 'income' ? -target.amount : target.amount;
            return { ...w, balance: Math.max(0, w.balance + restoreDelta) };
          }
          if (target.type === 'transfer' && w.id === target.toWalletId) {
            return { ...w, balance: Math.max(0, w.balance - target.amount) };
          }
          return w;
        });
        writeContextPreference('local_wallets_v1', next);
        return next;
      });
    },
    [firebaseUser, transactions]
  );

  // Handler Tambah / Edit Wallet
  const handleSaveWallet = useCallback(
    async (params: {
      id?: string;
      name: string;
      kind: WalletKind;
      balance: number;
      category?: WalletCategoryKey | string | null;
      providerName?: string | null;
      isPrimary?: boolean;
    }) => {
      const sortedCurrent = [...wallets].sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0)
      );
      const minOrder =
        sortedCurrent.length > 0 ? (sortedCurrent[0].order ?? 0) : 1;
      const maxOrder =
        sortedCurrent.length > 0
          ? (sortedCurrent[sortedCurrent.length - 1].order ??
            sortedCurrent.length)
          : 0;
      const existingWallet = params.id
        ? wallets.find((w) => w.id === params.id)
        : undefined;
      const wasPrimary =
        Boolean(params.id) &&
        sortedCurrent.length > 0 &&
        sortedCurrent[0].id === params.id;

      let targetOrder: number;
      if (params.isPrimary) {
        targetOrder = wasPrimary
          ? (existingWallet?.order ?? minOrder)
          : minOrder - 1;
      } else if (existingWallet) {
        targetOrder =
          wasPrimary && params.isPrimary === false && wallets.length > 1
            ? maxOrder + 1
            : (existingWallet.order ?? maxOrder + 1);
      } else {
        targetOrder = maxOrder + 1;
      }

      const normalizedCategory = params.category || null;
      const normalizedProviderName =
        params.kind === 'cash' ? null : params.providerName?.trim() || null;

      if (firebaseUser) {
        await upsertUserWallet(firebaseUser.uid, {
          id: params.id,
          name: params.name,
          kind: params.kind,
          balance: params.balance,
          category: normalizedCategory,
          providerName: normalizedProviderName,
          order: targetOrder
        });
        return;
      }

      const nowIso = new Date().toISOString();
      setWallets((prev) => {
        const updated: MyKasWallet[] = params.id
          ? prev.map((w) =>
              w.id === params.id
                ? {
                    ...w,
                    name: params.name,
                    kind: params.kind,
                    iconKey: params.kind,
                    balance: Math.max(0, Math.round(params.balance)),
                    category: normalizedCategory,
                    providerName: normalizedProviderName,
                    order: targetOrder,
                    updatedAt: nowIso
                  }
                : w
            )
          : [
              ...prev,
              {
                id: `wallet-${Date.now()}`,
                name: params.name,
                kind: params.kind,
                iconKey: params.kind,
                balance: Math.max(0, Math.round(params.balance)),
                category: normalizedCategory,
                providerName: normalizedProviderName,
                order: targetOrder,
                createdAt: nowIso,
                updatedAt: nowIso
              }
            ];

        const next = [...updated]
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
          .map((w, idx) => ({ ...w, order: idx + 1 }));

        writeContextPreference('local_wallets_v1', next);
        return next;
      });
    },
    [firebaseUser, wallets]
  );

  // Handler Hapus Wallet
  const handleDeleteWallet = useCallback(
    async (walletId: string) => {
      if (wallets.length <= 1) return;

      if (firebaseUser) {
        await removeCustomWallet(firebaseUser.uid, walletId);
        return;
      }

      setWallets((prev) => {
        const next = prev.filter((w) => w.id !== walletId);
        writeContextPreference('local_wallets_v1', next);
        return next;
      });
    },
    [firebaseUser, wallets.length]
  );

  // Handler Simpan Batas Anggaran Total Bulanan
  const handleSaveBudgetLimit = useCallback(
    async (periodKey: string, totalLimit: number) => {
      const plan: MonthlyBudgetPlan = {
        periodKey,
        totalLimit,
        categories: monthlyBudget?.categories || [],
        updatedAt: new Date().toISOString()
      };

      if (firebaseUser) {
        await saveMonthlyBudget(firebaseUser.uid, plan);
      } else {
        setMonthlyBudget(plan);
      }
    },
    [firebaseUser, monthlyBudget?.categories]
  );

  // Handler Simpan Batas Anggaran per Kategori (Firestore + Lokal)
  const handleSaveCategoryBudget = useCallback(
    async (periodKey: string, item: CategoryBudgetItem) => {
      const existingCats = monthlyBudget?.categories || [];
      const filtered = existingCats.filter(
        (c) => c.categoryKey !== item.categoryKey
      );
      const nextCategories =
        item.limit > 0 ? [...filtered, item] : filtered;

      const plan: MonthlyBudgetPlan = {
        periodKey,
        totalLimit: monthlyBudget?.totalLimit || 12000000,
        categories: nextCategories,
        updatedAt: new Date().toISOString()
      };

      if (firebaseUser) {
        await saveMonthlyBudget(firebaseUser.uid, plan);
      } else {
        setMonthlyBudget(plan);
      }
    },
    [firebaseUser, monthlyBudget]
  );

  // Handler Tujuan Finansial / Goals (Firestore + Lokal)
  const handleSaveGoal = useCallback(
    async (goal: FinancialGoal, isNew: boolean) => {
      setGoals((prev) => {
        const next = isNew
          ? [goal, ...prev]
          : prev.map((it) => (it.id === goal.id ? goal : it));
        writeContextPreference('mykas_financial_goals_v1', next);
        return next;
      });

      if (firebaseUser) {
        await upsertUserGoal(firebaseUser.uid, goal);
      }
    },
    [firebaseUser]
  );

  const handleDeleteGoal = useCallback(
    async (goalId: string) => {
      setGoals((prev) => {
        const next = prev.filter((it) => it.id !== goalId);
        writeContextPreference('mykas_financial_goals_v1', next);
        return next;
      });

      if (firebaseUser) {
        await deleteUserGoal(firebaseUser.uid, goalId);
      }
    },
    [firebaseUser]
  );

  const handleDepositGoal = useCallback(
    async (payload: { goalId: string; amount: number; walletId?: string }) => {
      const cleanAmount = Math.max(0, Math.round(payload.amount));
      if (cleanAmount <= 0) return;

      if (firebaseUser) {
        await depositToUserGoalAtomic(firebaseUser.uid, {
          goalId: payload.goalId,
          amount: cleanAmount,
          walletId: payload.walletId
        });
        return;
      }

      const nowIso = new Date().toISOString();
      setGoals((prev) => {
        const next = prev.map((g) =>
          g.id === payload.goalId
            ? { ...g, savedAmount: g.savedAmount + cleanAmount, updatedAt: nowIso }
            : g
        );
        writeContextPreference('mykas_financial_goals_v1', next);
        return next;
      });

      if (payload.walletId) {
        setWallets((prev) => {
          const next = prev.map((w) =>
            w.id === payload.walletId
              ? {
                  ...w,
                  balance: Math.max(0, w.balance - cleanAmount),
                  updatedAt: nowIso
                }
              : w
          );
          writeContextPreference('local_wallets_v1', next);
          return next;
        });
      }
    },
    [firebaseUser]
  );

  // Handler Simpan Profil Pengguna
  const handleSaveProfile = useCallback(
    async (updates: {
      fullName: string;
      username: string;
      avatarUrl?: string | null;
    }) => {
      if (firebaseUser) {
        await updateUserProfileData(firebaseUser.uid, updates);
      }
      setProfileData((prev) => {
        const next: UserProfileData = {
          ...prev,
          fullName: updates.fullName,
          username: updates.username,
          avatarDataUrl:
            updates.avatarUrl !== undefined
              ? updates.avatarUrl
              : prev.avatarDataUrl
        };
        writeContextPreference('user_profile_data', next);
        return next;
      });
    },
    [firebaseUser]
  );

  // Mundur tepat 1 tingkat dari subpage aktif (transfer-dana -> wallets-all -> beranda)
  const stepBackSubpage = useCallback(() => {
    setSubpage((prev) => {
      if (!prev) return null;
      if (prev.id === 'transfer-dana' && prev.returnTo === 'wallets-all') {
        return { id: 'wallets-all' };
      }
      return null;
    });
  }, []);

  const isAppManagedSubpage =
    isAppShellReady && subpage !== null && !isNotificationsSubpage;

  useScreenBack(isAppManagedSubpage, stepBackSubpage);

  const canStepBackTab =
    isAppShellReady &&
    !isSubpageOpen &&
    tabHistory.length > 1 &&
    activeTab !== 'beranda';

  const stepBackTab = useCallback(() => {
    setTabHistory((prev) => {
      if (prev.length <= 1) return prev;
      const nextHistory = prev.slice(0, -1);
      const prevTab = nextHistory[nextHistory.length - 1];
      setActiveTab(prevTab);
      return nextHistory;
    });
  }, []);

  useScreenBack(canStepBackTab, stepBackTab);

  const handleHeaderBack = useCallback(() => {
    if (hasActiveBackAction()) return;

    if (subpage !== null) {
      triggerHaptic(10);
      stepBackSubpage();
      return;
    }

    if (tabHistory.length > 1) {
      triggerHaptic(10);
      stepBackTab();
    }
  }, [subpage, stepBackSubpage, tabHistory.length, stepBackTab]);

  const resetCatatDraft = useCallback((type: TransactionTypeKey) => {
    setCatatInitialType(type);
    setScannedReceiptPrefill(null);
    setScanSelectedWalletId(null);
  }, []);

  const handleSelectTab = useCallback(
    (nextTab: MainTabKey) => {
      if (subpage !== null) {
        setSubpage(null);
        if (nextTab === activeTab) return;
        setActiveTab(nextTab);
        setTabHistory((prev) => [...prev, nextTab]);
        return;
      }

      if (nextTab === activeTab) return;
      setActiveTab(nextTab);
      setTabHistory((prev) => [...prev, nextTab]);
    },
    [activeTab, subpage]
  );

  const openSubpage = useCallback((route: Exclude<SubpageRoute, null>) => {
    triggerHaptic(10);
    pushBackGuardNow();
    setSubpage(route);
  }, []);

  const handleOpenScanReceiptFlow = useCallback(
    (returnTo: 'beranda' | 'catat') => {
      triggerHaptic(12);
      pushBackGuardNow();
      setSubpage({ id: 'scan-receipt', returnTo });
    },
    []
  );

  /* Splash Loading Maskot MyKas */
  if (!authReady || !assetsReady) {
    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="min-h-dvh w-full bg-[#FAFAFA] flex items-center justify-center px-[calc(24*var(--u))] select-none overflow-x-clip"
      >
        <div className="flex flex-col items-center gap-[calc(12*var(--u))]">
          <div className="w-[calc(112*var(--u))] h-[calc(112*var(--u))] flex items-center justify-center">
            {splashMascotReady && (
              <img
                src={SPLASH_MASCOT_URL}
                alt="MyKas"
                draggable={false}
                decoding="sync"
                className="w-full h-full object-contain pointer-events-none animate-mk-breathe"
              />
            )}
          </div>

          <div className="w-[calc(116*var(--u))] h-[calc(3.5*var(--u))] rounded-full bg-[#730217]/10 overflow-hidden">
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#730217] to-[#F28C0F] animate-mk-indeterminate" />
          </div>

          <p className="text-[calc(12*var(--u))] font-medium text-[#64748B] tracking-[-0.01em]">
            {isID ? 'Menyiapkan MyKas...' : 'Preparing MyKas...'}
          </p>
        </div>
      </div>
    );
  }

  if (isFirebaseConfigured && !firebaseUser && !offlineDemoMode) {
    return (
      <LoginPage
        onContinueOfflineDemo={() => {
          setOfflineDemoMode(true);
          writeContextPreference('offline_demo_mode', true);
        }}
      />
    );
  }

  if (isLocked) {
    return <LockScreen onUnlock={() => setIsLocked(false)} />;
  }

  const getHeaderTitle = (): string => {
    if (subpage?.id === 'transaction-detail') {
      return isID ? 'Detail Transaksi' : 'Transaction Detail';
    }

    switch (activeTab) {
      case 'beranda':
        return t.appName;
      case 'catat':
        return t.catat.title;
      case 'analisis':
        return isID ? 'Analisis Keuangan' : 'Financial Analytics';
      case 'riwayat':
        return t.riwayat.title;
      case 'profil':
        return isID ? 'Profil' : 'Profile';
    }
  };

  return (
    <>
      {subpage?.id === 'scan-receipt' && (
        <ScanStrukPage
          wallets={wallets}
          transactions={transactions}
          routineItems={routineItems}
          customCategories={customCategories}
          hiddenCategoryKeys={hiddenCategoryKeys}
          initialSelectedWalletId={scanSelectedWalletId}
          onBack={stepBackSubpage}
          onDoneNavigate={() => handleSelectTab('beranda')}
          onSubmitTransaction={handleCreateTransaction}
          onApplyReceipt={(result, selectedWalletId) => {
            setScanSelectedWalletId(selectedWalletId ?? null);
            setScannedReceiptPrefill(result);
            setCatatInitialType('expense');
            setSubpage(null);
            setActiveTab('catat');
            setTabHistory((prev) =>
              prev[prev.length - 1] === 'catat' ? prev : [...prev, 'catat']
            );
          }}
        />
      )}

      {subpage?.id === 'pos-rutin' && (
        <PosRutinPage
          items={routineItems}
          wallets={wallets}
          transactions={transactions}
          customCategories={customCategories}
          hiddenCategoryKeys={hiddenCategoryKeys}
          onBack={stepBackSubpage}
          onSaveItem={handleSaveRoutineItem}
          onDeleteItem={handleDeleteRoutineItem}
          onRecordRoutineTx={handleRecordRoutineTransaction}
        />
      )}

      {subpage?.id === 'kelola-kategori' && (
        <KelolaKategoriPage
          customCategories={customCategories}
          hiddenCategoryKeys={hiddenCategoryKeys}
          onBack={stepBackSubpage}
          onToggleHiddenKey={handleToggleHiddenCategoryKey}
          onSaveCustomCategory={handleSaveCustomCategory}
          onDeleteCustomCategory={handleDeleteCustomCategory}
        />
      )}

      {isNotificationsSubpage && (
        <NotifikasiPage
          notifications={notifications}
          isDesktop={isDesktopViewport}
          onBack={stepBackSubpage}
          onMarkAsRead={handleMarkNotificationAsRead}
          onMarkAllAsRead={handleMarkAllNotificationsAsRead}
          onMarkAsUnread={handleMarkNotificationsAsUnread}
          onDeleteNotifications={handleDeleteNotifications}
          onRestoreNotifications={handleRestoreNotifications}
        />
      )}

      {subpage?.id === 'transfer-dana' && (
        <TransferDanaPage
          wallets={wallets}
          initialFromWalletId={subpage.fromWalletId ?? null}
          onBack={stepBackSubpage}
          onSubmitTransfer={handleCreateTransaction}
        />
      )}

      {isWalletSubpage && subpage && (
        <RincianWalletPage
          wallets={wallets}
          highlightedWalletId={
            subpage.id === 'wallet-detail' ? subpage.walletId : null
          }
          onBack={stepBackSubpage}
          onSaveWallet={handleSaveWallet}
          onDeleteWallet={handleDeleteWallet}
          onTransferWallet={(walletId) => {
            openSubpage({
              id: 'transfer-dana',
              fromWalletId: walletId,
              returnTo: 'wallets-all'
            });
          }}
        />
      )}

      {/* Shell Utama Tetap Mounted (Disembunyikan saat Subpage Penuh) agar Ilustrasi Beranda Bebas Render Ulang */}
      <div
        onContextMenu={(e) => e.preventDefault()}
        aria-hidden={isFullScreenSubpage}
        className={`relative min-h-dvh w-full bg-[#FAFAFA] text-[#0F172A] justify-center overscroll-y-none overflow-x-clip ${
          isFullScreenSubpage ? 'hidden' : 'flex'
        }`}
      >
        {/* Top Bleed Maroon Solid untuk Beranda & Analisis */}
        {(isBerandaRoot || isAnalisisRoot) && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none z-20"
          />
        )}

        <div
          style={{
            paddingTop:
              isBerandaRoot || isAnalisisRoot
                ? '0px'
                : 'calc(16 * var(--u) + var(--sat))',
            paddingBottom: isSubpageOpen
              ? 'calc(24 * var(--u) + var(--sab))'
              : 'calc(88 * var(--u) + var(--sab))'
          }}
          className={`w-full max-w-[680px] flex flex-col ${
            isBerandaRoot || isAnalisisRoot ? '' : 'px-[calc(16*var(--u))]'
          }`}
        >
          {isAnalisisRoot && (
            <header
              style={{ paddingTop: 'calc(11 * var(--u) + var(--sat) + 2px)' }}
              className="sticky top-0 z-30 shrink-0 bg-[#730217] text-white -mt-[2px] px-[calc(16*var(--u))] pb-[calc(12*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]"
            >
              <h1 className="text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] text-white truncate">
                {getHeaderTitle()}
              </h1>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setAnalisisExportSignal((n) => n + 1);
                }}
                className="h-[calc(32*var(--u))] px-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-white/[0.14] active:bg-white/[0.24] text-white text-[calc(12*var(--u))] font-semibold flex items-center gap-[calc(6*var(--u))] shrink-0 transition-[transform,background-color] duration-200 active:scale-95"
              >
                <FileDown
                  className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]"
                  strokeWidth={2.1}
                />
                <span>{isID ? 'Ekspor' : 'Export'}</span>
              </button>
            </header>
          )}

          {isProfilRoot && (
            <header className="pb-[calc(14*var(--u))]">
              <h1 className="text-[calc(22*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] leading-tight">
                {getHeaderTitle()}
              </h1>
            </header>
          )}

          {!isBerandaRoot && !isAnalisisRoot && !isProfilRoot && (
            <header className="flex items-center justify-between gap-[calc(12*var(--u))] pb-[calc(14*var(--u))]">
              <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                {isSubpageOpen ? (
                  <button
                    type="button"
                    onClick={handleHeaderBack}
                    aria-label={isID ? 'Kembali' : 'Back'}
                    className="w-[calc(35*var(--u))] h-[calc(35*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center justify-center text-[#0F172A] transition-transform duration-200 active:scale-90"
                  >
                    <ArrowLeft className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                  </button>
                ) : (
                  <img
                    src="/images/mykas/logo/logo_mykas.png"
                    alt="MyKas"
                    draggable={false}
                    decoding="sync"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(8*var(--u))] object-contain shrink-0 pointer-events-none"
                  />
                )}

                <h1 className="text-[calc(17.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] leading-tight truncate">
                  {getHeaderTitle()}
                </h1>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setLanguageSheetOpen(true);
                }}
                className="h-[calc(33*var(--u))] px-[calc(10*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center gap-[calc(6*var(--u))] text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] transition-transform duration-200 active:scale-95"
              >
                <img
                  src={
                    isID
                      ? '/images/mykas/bahasa/bahasa-indonesia.png'
                      : '/images/mykas/bahasa/bahasa-inggris.png'
                  }
                  alt={language.toUpperCase()}
                  draggable={false}
                  decoding="sync"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] rounded-full object-cover pointer-events-none"
                />
                <span>{language.toUpperCase()}</span>
              </button>
            </header>
          )}

          <main className="flex-1">
            {/* BerandaPage selalu tetap mounted agar ilustrasi tidak pernah render ulang saat pindah tab */}
            <div
              className={!isSubpageOpen && activeTab === 'beranda' ? '' : 'hidden'}
            >
              <BerandaPage
                userName={profileData.fullName}
                wallets={wallets}
                transactions={transactions}
                customCategories={customCategories}
                monthlyBudget={monthlyBudget}
                unreadNotifications={unreadNotificationsCount}
                onNavigateTab={(tab) => {
                  if (tab === 'catat') resetCatatDraft('expense');
                  handleSelectTab(tab);
                }}
                onTriggerQuickAction={(actionId) => {
                  if (actionId === 'record_income') {
                    resetCatatDraft('income');
                    handleSelectTab('catat');
                  } else if (QUICK_ACTION_EXPENSE_KEYS.has(actionId)) {
                    resetCatatDraft('expense');
                    handleSelectTab('catat');
                  } else if (actionId === 'transfer_wallet') {
                    openSubpage({ id: 'transfer-dana', returnTo: 'beranda' });
                  } else if (actionId === 'scan_receipt') {
                    handleOpenScanReceiptFlow('beranda');
                  } else if (actionId === 'recurring_transaction') {
                    openSubpage({ id: 'pos-rutin' });
                  } else if (actionId === 'manage_categories') {
                    openSubpage({ id: 'kelola-kategori' });
                  } else if (actionId === 'manage_wallets') {
                    openSubpage({ id: 'wallets-all' });
                  } else if (
                    actionId === 'financial_report' ||
                    actionId === 'manage_budget'
                  ) {
                    handleSelectTab('analisis');
                  }
                }}
                onOpenNotifications={() => openSubpage({ id: 'notifications' })}
                onOpenWallets={() => openSubpage({ id: 'wallets-all' })}
                onSelectWallet={(walletId) =>
                  openSubpage({ id: 'wallet-detail', walletId })
                }
                onSelectTransaction={(transactionId) =>
                  openSubpage({ id: 'transaction-detail', transactionId })
                }
              />
            </div>

            {isSubpageOpen ? (
              <SubpageView
                subpage={subpage}
                transactions={transactions}
                routineItems={routineItems}
                language={language}
                onBack={handleHeaderBack}
              />
            ) : activeTab === 'catat' ? (
              <CatatPage
                initialType={catatInitialType}
                wallets={catatWallets}
                transactions={transactions}
                routineItems={routineItems}
                customCategories={customCategories}
                hiddenCategoryKeys={hiddenCategoryKeys}
                prefillReceipt={scannedReceiptPrefill}
                onClearPrefillReceipt={() => {
                  setScannedReceiptPrefill(null);
                  setScanSelectedWalletId(null);
                }}
                onOpenScanReceipt={() => handleOpenScanReceiptFlow('catat')}
                onSubmitTransaction={handleCreateTransaction}
                onDoneNavigate={() => handleSelectTab('beranda')}
              />
            ) : activeTab === 'analisis' ? (
              <MkPullToRefresh>
                {({ isRefreshing }) => (
                  <AnalisisPage
                    transactions={transactions}
                    wallets={wallets}
                    customCategories={customCategories}
                    hiddenCategoryKeys={hiddenCategoryKeys}
                    monthlyBudget={monthlyBudget}
                    goals={goals}
                    isRefreshing={isRefreshing}
                    exportTriggerSignal={analisisExportSignal}
                    onSaveBudgetLimit={handleSaveBudgetLimit}
                    onSaveCategoryBudget={handleSaveCategoryBudget}
                    onSaveGoal={handleSaveGoal}
                    onDeleteGoal={handleDeleteGoal}
                    onDepositGoal={handleDepositGoal}
                  />
                )}
              </MkPullToRefresh>
            ) : activeTab === 'riwayat' ? (
              <MkPullToRefresh>
                {({ isRefreshing }) => (
                  <RiwayatPage
                    transactions={transactions}
                    customCategories={customCategories}
                    isRefreshing={isRefreshing}
                    onDeleteTransaction={handleDeleteTransaction}
                    onSelectTransaction={(transactionId) =>
                      openSubpage({ id: 'transaction-detail', transactionId })
                    }
                  />
                )}
              </MkPullToRefresh>
            ) : activeTab === 'profil' ? (
              <ProfilPage
                profileData={profileData}
                isCloudAuthenticated={Boolean(firebaseUser)}
                onSaveProfile={handleSaveProfile}
                onLockNow={() => setIsLocked(true)}
                onLogout={async () => {
                  if (firebaseUser && fcmToken) {
                    await removeUserFcmToken(firebaseUser.uid, fcmToken).catch(
                      () => {}
                    );
                  }
                  await logoutMyKas();
                  setOfflineDemoMode(false);
                  writeContextPreference('offline_demo_mode', false);
                }}
                onRequestLogin={() => {
                  setOfflineDemoMode(false);
                  writeContextPreference('offline_demo_mode', false);
                }}
              />
            ) : null}
          </main>
        </div>

        <MkBottomNavBar
          activeTab={activeTab}
          onSelectTab={(tab) => {
            if (tab === 'catat') resetCatatDraft('expense');
            handleSelectTab(tab);
          }}
          hidden={isSubpageOpen}
        />

        <UpdateSnackbar hasBottomNav={!isSubpageOpen} />

        <BottomSheet
          open={languageSheetOpen}
          onClose={() => setLanguageSheetOpen(false)}
          title={t.profil.selectLanguage}
        >
          <div className="space-y-[calc(8*var(--u))]">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    setLanguage(opt.code);
                    setLanguageSheetOpen(false);
                  }}
                  className={`w-full p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-between transition-colors ${
                    active ? 'bg-[#730217]/[0.07]' : 'bg-[#FAFAFA]'
                  }`}
                >
                  <div className="flex items-center gap-[calc(12*var(--u))]">
                    <img
                      src={opt.flagSrc}
                      alt={opt.label}
                      draggable={false}
                      decoding="sync"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-[calc(26*var(--u))] h-[calc(26*var(--u))] rounded-full object-cover pointer-events-none"
                    />
                    <div className="text-left">
                      <p
                        className={`text-[calc(13.5*var(--u))] font-semibold ${
                          active ? 'text-[#730217]' : 'text-[#0F172A]'
                        }`}
                      >
                        {opt.label}
                      </p>
                      <p className="text-[calc(11.5*var(--u))] text-[#64748B]">
                        {opt.nativeLabel}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`w-[calc(19*var(--u))] h-[calc(19*var(--u))] rounded-full border-2 flex items-center justify-center ${
                      active ? 'border-[#730217]' : 'border-[#CBD5E1]'
                    }`}
                  >
                    {active && (
                      <span className="w-[calc(9.5*var(--u))] h-[calc(9.5*var(--u))] rounded-full bg-[#730217]" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </BottomSheet>
      </div>
    </>
  );
}

interface SubpageViewProps {
  subpage: Exclude<SubpageRoute, null>;
  transactions: MyKasTransaction[];
  routineItems: RoutineItem[];
  language: 'id' | 'en';
  onBack: () => void;
}

const SubpageView: React.FC<SubpageViewProps> = ({
  subpage,
  transactions,
  routineItems,
  language,
  onBack
}) => {
  const isID = language === 'id';
  const formatIDR = (val: number) =>
    `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val)}`;

  if (subpage.id !== 'transaction-detail') return null;

  const matchedTx = transactions.find(
    (tItem) => tItem.id === subpage.transactionId
  );
  const linkedRoutineName = matchedTx?.routineId
    ? routineItems.find((r) => r.id === matchedTx.routineId)?.name
    : undefined;

  const detailRows = matchedTx
    ? [
        {
          label: isID ? 'Nominal' : 'Amount',
          value: formatIDR(matchedTx.amount),
          extraClass: 'tabular-nums'
        },
        ...(linkedRoutineName
          ? [
              {
                label: isID ? 'Pos Rutin' : 'Routine Item',
                value: linkedRoutineName,
                extraClass: ''
              }
            ]
          : []),
        {
          label: 'Wallet',
          value:
            matchedTx.type === 'transfer' && matchedTx.toWalletName
              ? `${matchedTx.walletName} → ${matchedTx.toWalletName}`
              : matchedTx.walletName,
          extraClass: ''
        },
        {
          label: isID ? 'Tanggal' : 'Date',
          value: matchedTx.dateISO,
          extraClass: 'tabular-nums'
        },
        ...(matchedTx.note
          ? [
              {
                label: isID ? 'Catatan' : 'Note',
                value: matchedTx.note,
                extraClass: 'text-right'
              }
            ]
          : [])
      ]
    : [];

  return (
    <section className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(18*var(--u))] space-y-[calc(14*var(--u))]">
      <div className="flex items-center gap-[calc(10*var(--u))] text-[#059669]">
        <CheckCircle2 className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]" />
        <span className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A]">
          {matchedTx
            ? matchedTx.categoryLabel[language]
            : isID
              ? 'Detail Transaksi'
              : 'Transaction Detail'}
        </span>
      </div>

      {matchedTx ? (
        <div className="p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))]">
          {detailRows.map((row) => (
            <div
              key={row.label}
              className="flex justify-between gap-[calc(10*var(--u))]"
            >
              <span className="text-[#64748B]">{row.label}</span>
              <span
                className={`font-semibold text-[#0F172A] ${row.extraClass}`.trim()}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] flex items-center justify-between text-[calc(12.5*var(--u))]">
          <span className="text-[#64748B] flex items-center gap-[calc(6*var(--u))]">
            <ReceiptText className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
            <span>ID</span>
          </span>
          <span className="font-semibold text-[#0F172A]">
            {subpage.transactionId}
          </span>
        </div>
      )}

      <button
        type="button"
        onClick={onBack}
        className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold active:scale-[0.98] transition-transform"
      >
        {isID ? 'Kembali' : 'Back'}
      </button>
    </section>
  );
};
