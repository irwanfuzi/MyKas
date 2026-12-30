import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ReceiptText
} from 'lucide-react';
import MkBottomNavBar, { MainTabKey } from './components/MkBottomNavBar';
import MkPullToRefresh from './components/MkPullToRefresh';
import BottomSheet from './components/BottomSheet';
import UpdateSnackbar from './components/UpdateSnackbar';
import BerandaPage, {
  BerandaBudgetQuickPick
} from './pages/beranda/BerandaPage';
import CatatPage, {
  SYSTEM_CATEGORIES,
  TransactionTypeKey
} from './pages/catat/CatatPage';
import ScanStrukPage from './pages/catat/ScanStrukPage';
import AnalisisPage from './pages/analisis/AnalisisPage';
import RiwayatPage from './pages/riwayat/RiwayatPage';
import ProfilPage, {
  UserGender,
  UserProfileData
} from './pages/profil/ProfilPage';
import NotifikasiPage from './pages/notifikasi/NotifikasiPage';
import RincianWalletPage from './pages/wallet/RincianWalletPage';
import TransferDanaPage from './pages/wallet/TransferDanaPage';
import PosRutinPage, {
  RoutineFrequency,
  RoutineItem
} from './pages/rutin/PosRutinPage';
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
  hashDedupeKeyToNotificationId,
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
  filterOutDismissedNotifications,
  getDismissedNotificationKeys,
  isAppUpdateDedupeKey,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  markNotificationKeysDismissed,
  mergeDismissedNotificationKeys,
  unmarkNotificationKeysDismissed
} from './lib/notifications';
import {
  auth,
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
  saveUserDismissedNotificationKeys,
  saveUserHiddenCategoryKeys,
  saveUserNotificationPreferences,
  subscribeAllMonthlyBudgets,
  subscribeAuthUser,
  subscribeMonthlyBudget,
  subscribeUserCustomCategories,
  subscribeUserDismissedNotificationKeys,
  subscribeUserGoals,
  subscribeUserHiddenCategoryKeys,
  subscribeUserProfile,
  subscribeUserRoutineItems,
  subscribeUserTransactions,
  subscribeUserWallets,
  updateAtomicTransaction,
  UpdateTransactionInput,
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

type FullSubpagePhase = 'idle' | 'entering' | 'settled' | 'exiting';

interface FullStackEntry {
  key: string;
  route: Exclude<SubpageRoute, null>;
}

interface SwipeBackState {
  tracking: boolean;
  locked: boolean;
  startX: number;
  startY: number;
  startTime: number;
  lastX: number;
  viewportW: number;
}

interface MyKasNativeWindow extends Window {
  MyKasNative?: {
    syncSystemBars?: (statusHex: string, darkTheme: boolean) => void;
  };
  __mykasSyncBars?: () => void;
}

const SPLASH_MASCOT_URL = '/images/mykas/mascot/mascot-full.png';
const LAST_AUTH_UID_STORAGE_KEY = 'mykas_last_auth_uid_v1';
const ALL_BUDGETS_PREF_KEY = 'mykas_all_monthly_budgets_v1';
const AUTH_READY_TIMEOUT_MS = 2500;
const AUTH_READY_WITH_SESSION_TIMEOUT_MS = 8000;
const NOTIF_EVAL_DEBOUNCE_MS = 450;
const SMART_SCHEDULE_DEBOUNCE_MS = 800;
const MAX_TRAY_DISPATCH_PER_BATCH = 3;
const NAV_ENTER_MS = 420;
const NAV_EXIT_MS = 380;
const SWIPE_SNAP_BACK_MS = 260;
const TAB_DISSOLVE_MS = 150;
const NAV_EASING = 'cubic-bezier(0.22, 0.61, 0.36, 1)';
const BACK_PARALLAX_REST = 'translate3d(-20%, 0, 0)';
const SWIPE_EDGE_PX = 28;
const SWIPE_LOCK_DX_PX = 10;
const SWIPE_DISMISS_RATIO = 0.35;
const SWIPE_DISMISS_VELOCITY_PX_MS = 0.45;
const SWIPE_EDGE_SHADOW = '-4px 0 18px rgba(0, 0, 0, 0.16)';

const ROUTINE_FREQ_MULTIPLIER: Record<RoutineFrequency, number> = {
  daily: 30,
  weekly: 4,
  biweekly: 2,
  monthly: 1
};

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

const LOCAL_DEFAULT_PROFILE: UserProfileData = {
  fullName: 'Pengguna MyKas',
  username: 'penggunamykas',
  email: '',
  memberId: 'MK-2026',
  avatarDataUrl: null,
  phoneNumber: null,
  birthDate: null,
  gender: null
};

const HEADER_TITLE_BASE_CLS =
  'text-[calc(19*var(--u))] font-bold tracking-[-0.02em] leading-none truncate';

let lastAppliedStatusBarKey = '';

function isFullScreenRoute(
  route: SubpageRoute
): route is Exclude<SubpageRoute, null> {
  return Boolean(route && FULL_SCREEN_SUBPAGE_IDS.has(route.id));
}

function readLastAuthUid(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(LAST_AUTH_UID_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function writeLastAuthUid(uid: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (uid && uid.trim()) {
      window.localStorage.setItem(LAST_AUTH_UID_STORAGE_KEY, uid.trim());
    } else {
      window.localStorage.removeItem(LAST_AUTH_UID_STORAGE_KEY);
    }
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi
  }
}

function getCurrentScrollY(): number {
  if (typeof window === 'undefined') return 0;
  return (
    window.scrollY ||
    document.documentElement.scrollTop ||
    document.body.scrollTop ||
    0
  );
}

function applyAppStatusBarColor(
  topColor: string,
  darkTheme: boolean,
  force = false
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const nextKey = `${topColor}|${darkTheme ? '1' : '0'}`;
  if (!force && lastAppliedStatusBarKey === nextKey) return;
  lastAppliedStatusBarKey = nextKey;

  let metaTheme = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]'
  );
  if (!metaTheme) {
    metaTheme = document.createElement('meta');
    metaTheme.setAttribute('name', 'theme-color');
    document.head.appendChild(metaTheme);
  }
  if (metaTheme.getAttribute('content') !== topColor) {
    metaTheme.setAttribute('content', topColor);
  }
  if (document.documentElement.style.backgroundColor !== topColor) {
    document.documentElement.style.backgroundColor = topColor;
  }
  if (document.body.style.backgroundColor !== topColor) {
    document.body.style.backgroundColor = topColor;
  }

  try {
    const nativeWin = window as MyKasNativeWindow;
    if (typeof nativeWin.MyKasNative?.syncSystemBars === 'function') {
      nativeWin.MyKasNative.syncSystemBars(topColor, darkTheme);
    } else if (typeof nativeWin.__mykasSyncBars === 'function') {
      nativeWin.__mykasSyncBars();
    }
  } catch {
    // Abaikan jika tidak berjalan di dalam wrapper native Android
  }
}

function formatPeriodChipLabel(periodKey: string, lang: 'id' | 'en'): string {
  const [y, m] = periodKey.split('-').map(Number);
  const dt = new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
  const rawMonth = dt
    .toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', { month: 'short' })
    .replace('.', '')
    .slice(0, 3);
  const month3 = rawMonth
    ? `${rawMonth.charAt(0).toUpperCase()}${rawMonth.slice(1).toLowerCase()}`
    : '';
  return `${month3} ${dt.getFullYear()}`.trim();
}

function computeRoutineEstimateByCategory(
  items: RoutineItem[]
): Map<string, number> {
  const map = new Map<string, number>();
  items.forEach((item) => {
    const est =
      Math.max(0, Math.round(item.amountPerCycle || 0)) *
      (ROUTINE_FREQ_MULTIPLIER[item.frequency] || 1);
    if (est > 0) {
      map.set(item.categoryKey, (map.get(item.categoryKey) || 0) + est);
    }
  });
  return map;
}

function getBudgetItemIdentity(item: CategoryBudgetItem): string {
  return (item.id || item.categoryKey).trim();
}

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

async function clearRemovedNotificationsFromNativeTray(
  dedupeKeys: string[]
): Promise<void> {
  if (!Capacitor.isNativePlatform() || dedupeKeys.length === 0) return;

  const keySet = new Set(dedupeKeys.map((k) => k.trim()).filter(Boolean));
  if (keySet.size === 0) return;

  try {
    const deliveredLocal = await LocalNotifications.getDeliveredNotifications();
    const idSet = new Set(
      Array.from(keySet).map((key) => hashDedupeKeyToNotificationId(key))
    );
    const matchingLocal = (deliveredLocal?.notifications ?? []).filter((n) => {
      const extraKey =
        typeof n.extra?.dedupeKey === 'string' ? n.extra.dedupeKey.trim() : '';
      return idSet.has(n.id) || (extraKey && keySet.has(extraKey));
    });
    if (matchingLocal.length > 0) {
      await LocalNotifications.removeDeliveredNotifications({
        notifications: matchingLocal
      });
    }
  } catch {
    // Abaikan jika OS tidak mendukung penghapusan tray lokal
  }

  try {
    const deliveredPush = await PushNotifications.getDeliveredNotifications();
    const matchingPush = (deliveredPush?.notifications ?? []).filter((n) => {
      const data = (n?.data || {}) as Record<string, unknown>;
      const rawKey =
        typeof data.dedupeKey === 'string' && data.dedupeKey.trim()
          ? data.dedupeKey.trim()
          : `fcm:${n.id || ''}`;
      return keySet.has(rawKey);
    });
    if (matchingPush.length > 0) {
      await PushNotifications.removeDeliveredNotifications({
        notifications: matchingPush
      });
    }
  } catch {
    // Abaikan jika OS tidak mendukung penghapusan tray push
  }
}

export default function App() {
  const { language, setLanguage, t } = useAppLanguage();
  const isID = language === 'id';

  const { assetsReady } = useMyKasAssetsReady({ timeoutMs: 1200 });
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

  const [authReady, setAuthReady] = useState<boolean>(
    () => !isFirebaseConfigured || Boolean(auth?.currentUser)
  );
  const [firebaseUser, setFirebaseUser] = useState<User | null>(
    () => auth?.currentUser ?? null
  );
  const [offlineDemoMode, setOfflineDemoMode] = useState<boolean>(() =>
    readContextPreference<boolean>('offline_demo_mode', false)
  );

  const isLocalOnlyMode = !isFirebaseConfigured || offlineDemoMode;

  const [wallets, setWallets] = useState<MyKasWallet[]>(() =>
    isLocalOnlyMode
      ? readContextPreference<MyKasWallet[]>('local_wallets_v1', [])
      : []
  );
  const [transactions, setTransactions] = useState<MyKasTransaction[]>(() =>
    isLocalOnlyMode
      ? readContextPreference<MyKasTransaction[]>('local_transactions_v1', [])
      : []
  );
  const [routineItems, setRoutineItems] = useState<RoutineItem[]>(() =>
    isLocalOnlyMode
      ? readContextPreference<RoutineItem[]>('mykas_routine_items_v1', [])
      : []
  );
  const [customCategories, setCustomCategories] = useState<
    CustomCategoryItem[]
  >(() =>
    isLocalOnlyMode
      ? readContextPreference<CustomCategoryItem[]>(
          'mykas_custom_categories_v1',
          []
        )
      : []
  );
  const [hiddenCategoryKeys, setHiddenCategoryKeys] = useState<string[]>(() =>
    isLocalOnlyMode
      ? readContextPreference<string[]>('mykas_hidden_category_keys_v1', [])
      : []
  );
  const [goals, setGoals] = useState<FinancialGoal[]>(() =>
    isLocalOnlyMode
      ? readContextPreference<FinancialGoal[]>('mykas_financial_goals_v1', [])
      : []
  );
  const [monthlyBudget, setMonthlyBudget] =
    useState<MonthlyBudgetPlan | null>(() =>
      isLocalOnlyMode
        ? readContextPreference<MonthlyBudgetPlan | null>(
            'mykas_monthly_budget_v1',
            null
          )
        : null
    );
  const [allMonthlyBudgets, setAllMonthlyBudgets] = useState<
    MonthlyBudgetPlan[]
  >(() =>
    isLocalOnlyMode
      ? readContextPreference<MonthlyBudgetPlan[]>(ALL_BUDGETS_PREF_KEY, [])
      : []
  );
  const [profileData, setProfileData] = useState<UserProfileData>(() =>
    readContextPreference<UserProfileData>(
      'user_profile_data',
      LOCAL_DEFAULT_PROFILE
    )
  );
  const [notifications, setNotifications] = useState<MyKasNotification[]>(() =>
    filterOutDismissedNotifications(
      readContextPreference<MyKasNotification[]>(
        'mykas_notifications_v1',
        buildInitialMyKasNotifications()
      )
    )
  );
  const [notifEvalTick, setNotifEvalTick] = useState(0);
  const [fcmToken, setFcmToken] = useState<string | null>(() =>
    getStoredFcmToken()
  );

  const notificationsRef = useRef<MyKasNotification[]>(notifications);
  notificationsRef.current = notifications;

  const dispatchedDedupeKeysRef = useRef<Set<string>>(
    new Set(notifications.map((item) => item.dedupeKey))
  );
  const localNotifSetupDoneRef = useRef(false);
  const lastAuthUidRef = useRef<string | null>(
    auth?.currentUser?.uid ?? readLastAuthUid()
  );
  const tabScrollPositionsRef = useRef<Partial<Record<MainTabKey, number>>>({});

  const currentPeriodKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const [activeTab, setActiveTab] = useState<MainTabKey>('beranda');
  const [visitedTabs, setVisitedTabs] = useState<MainTabKey[]>(['beranda']);
  const [tabHistory, setTabHistory] = useState<MainTabKey[]>(['beranda']);
  const [subpage, setSubpage] = useState<SubpageRoute>(null);

  // Lazy-mount & Keep-Alive tab utama (0 remount saat pindah antar tab)
  useEffect(() => {
    setVisitedTabs((prev) =>
      prev.includes(activeTab) ? prev : [...prev, activeTab]
    );
  }, [activeTab]);

  // Persistent Native Stack Seragam (Geser Horizontal Kanan <-> Kiri + Parallax -20%, 60fps WAAPI — Mobile + PWA)
  const [fullStack, setFullStack] = useState<FullStackEntry[]>([]);
  const [fullSubpagePhase, setFullSubpagePhase] =
    useState<FullSubpagePhase>('idle');

  const subpageRef = useRef<SubpageRoute>(subpage);
  subpageRef.current = subpage;
  const fullStackRef = useRef<FullStackEntry[]>(fullStack);
  fullStackRef.current = fullStack;
  const fullSubpagePhaseRef = useRef<FullSubpagePhase>(fullSubpagePhase);
  fullSubpagePhaseRef.current = fullSubpagePhase;

  const stackCounterRef = useRef(0);
  const animSessionRef = useRef(0);
  const animRaf1Ref = useRef<number | null>(null);
  const animRaf2Ref = useRef<number | null>(null);
  const fullSubpageTimerRef = useRef<number | null>(null);
  const activeAnimationsRef = useRef<Animation[]>([]);

  const topLayerRef = useRef<HTMLDivElement | null>(null);
  const underLayerRef = useRef<HTMLDivElement | null>(null);
  const mainColumnRef = useRef<HTMLDivElement | null>(null);
  const bottomNavWrapRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);

  // Interactive Swipe-Back (Geser Tepi Kiri — 0 React re-render selama menarik)
  const swipeStateRef = useRef<SwipeBackState>({
    tracking: false,
    locked: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
    viewportW: 390
  });

  // Micro-Dissolve Native antar tab Bottom Navbar (opacity 0.92 -> 1, tanpa blank frame)
  const prevActiveTabRef = useRef<MainTabKey>('beranda');
  const tabPanelRefs = useRef<Partial<Record<MainTabKey, HTMLDivElement | null>>>(
    {}
  );
  const tabFadeAnimRef = useRef<Animation | null>(null);

  const [catatInitialType, setCatatInitialType] =
    useState<TransactionTypeKey>('expense');
  const [scannedReceiptPrefill, setScannedReceiptPrefill] =
    useState<ScannedReceiptResult | null>(null);
  const [scanSelectedWalletId, setScanSelectedWalletId] = useState<
    string | null
  >(null);
  const [budgetQuickPickPrefill, setBudgetQuickPickPrefill] =
    useState<BerandaBudgetQuickPick | null>(null);
  const [analisisPeriodKey, setAnalisisPeriodKey] =
    useState<string>(currentPeriodKey);
  const [analisisPeriodSignal, setAnalisisPeriodSignal] = useState(0);

  const [isLocked, setIsLocked] = useState<boolean>(
    () =>
      readContextPreference<boolean>('pin_lock_enabled', false) ||
      readContextPreference<boolean>('biometric_lock_enabled', false)
  );
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );

  const cancelRunningAnimations = useCallback(() => {
    animSessionRef.current += 1;
    if (animRaf1Ref.current !== null) {
      window.cancelAnimationFrame(animRaf1Ref.current);
      animRaf1Ref.current = null;
    }
    if (animRaf2Ref.current !== null) {
      window.cancelAnimationFrame(animRaf2Ref.current);
      animRaf2Ref.current = null;
    }
    if (fullSubpageTimerRef.current !== null) {
      window.clearTimeout(fullSubpageTimerRef.current);
      fullSubpageTimerRef.current = null;
    }
    activeAnimationsRef.current.forEach((anim) => {
      try {
        anim.cancel();
      } catch {
        // Abaikan
      }
    });
    activeAnimationsRef.current = [];
  }, []);

  const clearFullSubpageTransition = useCallback(() => {
    cancelRunningAnimations();
    swipeStateRef.current.tracking = false;
    swipeStateRef.current.locked = false;
    fullStackRef.current = [];
    setFullStack([]);
    fullSubpagePhaseRef.current = 'idle';
    setFullSubpagePhase('idle');
  }, [cancelRunningAnimations]);

  useEffect(() => {
    return () => {
      cancelRunningAnimations();
      try {
        tabFadeAnimRef.current?.cancel();
      } catch {
        // Abaikan
      }
    };
  }, [cancelRunningAnimations]);

  const saveActiveTabScroll = useCallback(() => {
    if (subpageRef.current === null && fullStackRef.current.length === 0) {
      tabScrollPositionsRef.current[activeTab] = getCurrentScrollY();
    }
  }, [activeTab]);

  const resetNavigationToBeranda = useCallback(() => {
    clearFullSubpageTransition();
    tabScrollPositionsRef.current = {};
    prevActiveTabRef.current = 'beranda';
    setActiveTab('beranda');
    setVisitedTabs(['beranda']);
    setTabHistory(['beranda']);
    setSubpage(null);
    setScannedReceiptPrefill(null);
    setScanSelectedWalletId(null);
    setBudgetQuickPickPrefill(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [clearFullSubpageTransition]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsDesktopViewport(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const analisisPeriodChipLabel = useMemo(
    () => formatPeriodChipLabel(analisisPeriodKey, language),
    [analisisPeriodKey, language]
  );

  // Daftar seluruh rencana budget lintas bulan (gabungkan allMonthlyBudgets + fallback monthlyBudget aktif)
  const effectiveAllMonthlyBudgets = useMemo<MonthlyBudgetPlan[]>(() => {
    const map = new Map<string, MonthlyBudgetPlan>();
    allMonthlyBudgets.forEach((plan) => {
      if (plan?.periodKey) map.set(plan.periodKey, plan);
    });
    if (monthlyBudget?.periodKey && !map.has(monthlyBudget.periodKey)) {
      map.set(monthlyBudget.periodKey, monthlyBudget);
    }
    return Array.from(map.values()).sort((a, b) =>
      b.periodKey.localeCompare(a.periodKey)
    );
  }, [allMonthlyBudgets, monthlyBudget]);

  // Budget aktif bulan berjalan (termasuk kompatibilitas data lama Pos Rutin bila belum punya pos budget baru)
  const effectiveMonthlyBudget = useMemo<MonthlyBudgetPlan | null>(() => {
    const currentPlan =
      effectiveAllMonthlyBudgets.find((p) => p.periodKey === currentPeriodKey) ||
      (monthlyBudget?.periodKey === currentPeriodKey ? monthlyBudget : null);

    if (currentPlan && (currentPlan.categories.length > 0 || currentPlan.totalLimit > 0)) {
      return currentPlan;
    }

    const routineEstByCat = computeRoutineEstimateByCategory(routineItems);
    if (!currentPlan && routineEstByCat.size === 0) return null;

    const fallbackCategories: CategoryBudgetItem[] = [];
    routineItems.forEach((rt) => {
      const limit =
        Math.max(0, Math.round(rt.amountPerCycle || 0)) *
        (ROUTINE_FREQ_MULTIPLIER[rt.frequency] || 1);
      if (limit <= 0) return;
      fallbackCategories.push({
        id: rt.id,
        name: rt.name,
        categoryKey: rt.id,
        baseCategoryKey: rt.categoryKey,
        categoryLabel: { id: rt.name, en: rt.name },
        limit,
        spent: 0,
        pattern: 'recurring',
        frequency: rt.frequency,
        amountPerCycle: Math.max(0, Math.round(rt.amountPerCycle || 0)),
        ...(rt.walletId ? { walletId: rt.walletId } : {}),
        syncedFromRoutine: true
      });
    });

    const sumCategories = fallbackCategories.reduce((acc, c) => acc + c.limit, 0);
    if (sumCategories <= 0) return currentPlan;

    return {
      periodKey: currentPeriodKey,
      totalLimit: sumCategories,
      categories: fallbackCategories,
      updatedAt: new Date().toISOString()
    };
  }, [
    currentPeriodKey,
    effectiveAllMonthlyBudgets,
    monthlyBudget,
    routineItems
  ]);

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
  const isFullScreenSubpage = isFullScreenRoute(subpage);
  const isInlineSubpageOpen = subpage !== null && !isFullScreenSubpage;
  const isEnteringPhase = fullSubpagePhase === 'entering';
  const isExitingPhase = fullSubpagePhase === 'exiting';
  const hasFullStack = fullStack.length > 0;
  const isSubpageOpen = subpage !== null;

  const isMainShellWarmUnderlay = !isDesktopViewport && fullStack.length === 1;
  const isMainShellInTransition =
    isMainShellWarmUnderlay && (isEnteringPhase || isExitingPhase);
  const isMainShellCovered = hasFullStack && !isMainShellInTransition;

  const isAuthenticatedReady =
    authReady &&
    assetsReady &&
    !(isFirebaseConfigured && !firebaseUser && !offlineDemoMode);
  const isLockedScreenActive = isAuthenticatedReady && isLocked;
  const isAppShellReady = isAuthenticatedReady && !isLocked;

  const isMainShellShowingRootTab = isAppShellReady && !isInlineSubpageOpen;
  const isBerandaRoot = isMainShellShowingRootTab && activeTab === 'beranda';
  const isAnalisisRoot = isMainShellShowingRootTab && activeTab === 'analisis';
  const isRiwayatRoot = isMainShellShowingRootTab && activeTab === 'riwayat';
  const isProfilRoot = isMainShellShowingRootTab && activeTab === 'profil';
  const isMaroonTopShell =
    isLockedScreenActive ||
    isFullScreenSubpage ||
    (!isSubpageOpen &&
      (isBerandaRoot || isAnalisisRoot || isRiwayatRoot || isProfilRoot));

  const expectedTopColor = isMaroonTopShell
    ? '#730217'
    : darkModeEnabled
      ? '#111216'
      : '#FAFAFA';

  useLayoutEffect(() => {
    if (!isAppShellReady || typeof window === 'undefined') return;

    if (isFullScreenSubpage) {
      if (isDesktopViewport) {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
      return;
    }

    if (isInlineSubpageOpen) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      return;
    }

    if (!isDesktopViewport && fullStackRef.current.length > 0) {
      return;
    }

    const savedY = tabScrollPositionsRef.current[activeTab] ?? 0;
    window.scrollTo({ top: savedY, left: 0, behavior: 'auto' });
  }, [
    activeTab,
    isInlineSubpageOpen,
    isFullScreenSubpage,
    isDesktopViewport,
    isAppShellReady
  ]);

  useLayoutEffect(() => {
    const prevTab = prevActiveTabRef.current;
    prevActiveTabRef.current = activeTab;

    if (
      prevTab === activeTab ||
      isDesktopViewport ||
      !isAppShellReady ||
      isSubpageOpen ||
      hasFullStack
    ) {
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (prefersReducedMotion) return;

    const targetEl = tabPanelRefs.current[activeTab];
    if (!targetEl || typeof targetEl.animate !== 'function') return;

    try {
      tabFadeAnimRef.current?.cancel();
      tabFadeAnimRef.current = targetEl.animate(
        [{ opacity: 0.92 }, { opacity: 1 }],
        {
          duration: TAB_DISSOLVE_MS,
          easing: NAV_EASING
        }
      );
    } catch {
      // Abaikan jika browser lama tidak mendukung WAAPI
    }
  }, [
    activeTab,
    isDesktopViewport,
    isAppShellReady,
    isSubpageOpen,
    hasFullStack
  ]);

  useLayoutEffect(() => {
    applyAppStatusBarColor(expectedTopColor, darkModeEnabled);
  }, [expectedTopColor, darkModeEnabled, isAppShellReady, isLockedScreenActive]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    const resyncStatusBar = () => {
      if (document.visibilityState === 'visible' && !hasActiveBackAction()) {
        applyAppStatusBarColor(expectedTopColor, darkModeEnabled, true);
      }
    };
    document.addEventListener('visibilitychange', resyncStatusBar);
    window.addEventListener('focus', resyncStatusBar);
    window.addEventListener('pageshow', resyncStatusBar);
    window.addEventListener('mykas:resync-status-bar', resyncStatusBar);
    return () => {
      document.removeEventListener('visibilitychange', resyncStatusBar);
      window.removeEventListener('focus', resyncStatusBar);
      window.removeEventListener('pageshow', resyncStatusBar);
      window.removeEventListener('mykas:resync-status-bar', resyncStatusBar);
    };
  }, [expectedTopColor, darkModeEnabled]);

  useLayoutEffect(() => {
    if (isDesktopViewport || fullStack.length === 0) {
      cancelRunningAnimations();
      return;
    }

    if (fullSubpagePhase !== 'entering' && fullSubpagePhase !== 'exiting') {
      return;
    }

    cancelRunningAnimations();
    const sessionId = animSessionRef.current;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const isEnter = fullSubpagePhase === 'entering';
    const duration = prefersReducedMotion
      ? 0
      : isEnter
        ? NAV_ENTER_MS
        : NAV_EXIT_MS;

    const topEl = topLayerRef.current;
    const scrimEl = scrimRef.current;
    const backMainEl = mainColumnRef.current;
    const backNavEl = bottomNavWrapRef.current;
    const backUnderEl = underLayerRef.current;

    const offscreen = 'translate3d(100%, 0, 0)';
    const origin = 'translate3d(0, 0, 0)';

    if (topEl) {
      topEl.style.transform = isEnter ? offscreen : origin;
    }
    if (scrimEl) {
      scrimEl.style.opacity = isEnter ? '0' : '1';
    }
    const startBack = isEnter ? origin : BACK_PARALLAX_REST;
    if (fullStack.length === 1) {
      if (backMainEl) backMainEl.style.transform = startBack;
      if (backNavEl) backNavEl.style.transform = startBack;
    } else if (backUnderEl) {
      backUnderEl.style.transform = startBack;
    }

    const commitSettledState = () => {
      if (animSessionRef.current !== sessionId) return;
      animRaf1Ref.current = null;
      animRaf2Ref.current = null;
      fullSubpageTimerRef.current = null;

      activeAnimationsRef.current.forEach((a) => {
        try {
          a.cancel();
        } catch {
          // Abaikan
        }
      });
      activeAnimationsRef.current = [];

      if (isEnter) {
        if (topEl) topEl.style.transform = origin;
        if (scrimEl) scrimEl.style.opacity = '0';
        if (fullStackRef.current.length === 1) {
          if (backMainEl) backMainEl.style.transform = BACK_PARALLAX_REST;
          if (backNavEl) backNavEl.style.transform = BACK_PARALLAX_REST;
        } else if (backUnderEl) {
          backUnderEl.style.transform = BACK_PARALLAX_REST;
        }
        fullSubpagePhaseRef.current = 'settled';
        setFullSubpagePhase('settled');
      } else {
        if (scrimEl) scrimEl.style.opacity = '0';
        const poppedStack = fullStackRef.current.slice(0, -1);
        fullStackRef.current = poppedStack;
        setFullStack(poppedStack);
        const nextPhase: FullSubpagePhase =
          poppedStack.length > 0 ? 'settled' : 'idle';
        fullSubpagePhaseRef.current = nextPhase;
        setFullSubpagePhase(nextPhase);
      }
    };

    if (duration <= 0) {
      commitSettledState();
      return;
    }

    const launchAnimations = () => {
      if (animSessionRef.current !== sessionId) return;

      const opts: KeyframeAnimationOptions = {
        duration,
        easing: NAV_EASING,
        fill: 'both'
      };
      const anims: Animation[] = [];
      const startAnim = (el: HTMLElement | null, keyframes: Keyframe[]) => {
        if (!el || typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(keyframes, opts));
        } catch {
          // Abaikan
        }
      };

      startAnim(topEl, [
        { transform: isEnter ? offscreen : origin },
        { transform: isEnter ? origin : offscreen }
      ]);

      startAnim(scrimEl, [
        { opacity: isEnter ? 0 : 1 },
        { opacity: isEnter ? 1 : 0 }
      ]);

      const backKeyframes = [
        { transform: isEnter ? origin : BACK_PARALLAX_REST },
        { transform: isEnter ? BACK_PARALLAX_REST : origin }
      ];
      if (fullStackRef.current.length === 1) {
        startAnim(backMainEl, backKeyframes);
        startAnim(backNavEl, backKeyframes);
      } else {
        startAnim(backUnderEl, backKeyframes);
      }

      activeAnimationsRef.current = anims;
      fullSubpageTimerRef.current = window.setTimeout(
        commitSettledState,
        duration
      );
    };

    if (isEnter) {
      animRaf1Ref.current = window.requestAnimationFrame(() => {
        animRaf1Ref.current = null;
        if (animSessionRef.current !== sessionId) return;
        animRaf2Ref.current = window.requestAnimationFrame(() => {
          animRaf2Ref.current = null;
          launchAnimations();
        });
      });
    } else {
      launchAnimations();
    }
  }, [fullSubpagePhase, fullStack, isDesktopViewport, cancelRunningAnimations]);

  const handleTopLayerTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (
        isDesktopViewport ||
        fullSubpagePhaseRef.current !== 'settled' ||
        fullStackRef.current.length === 0 ||
        e.touches.length !== 1 ||
        hasActiveBackAction()
      ) {
        return;
      }

      const touch = e.touches[0];
      if (touch.clientX > SWIPE_EDGE_PX) return;

      swipeStateRef.current = {
        tracking: true,
        locked: false,
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: performance.now(),
        lastX: touch.clientX,
        viewportW: Math.max(280, window.innerWidth || 390)
      };
    },
    [isDesktopViewport]
  );

  const handleTopLayerTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const s = swipeStateRef.current;
      if (!s.tracking || e.touches.length !== 1) return;

      const touch = e.touches[0];
      const dx = touch.clientX - s.startX;
      const dy = touch.clientY - s.startY;

      if (!s.locked) {
        if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > SWIPE_LOCK_DX_PX) {
          s.tracking = false;
          return;
        }
        if (dx > SWIPE_LOCK_DX_PX && dx > Math.abs(dy) * 1.25) {
          s.locked = true;
          if (topLayerRef.current) {
            topLayerRef.current.style.boxShadow = SWIPE_EDGE_SHADOW;
          }
        } else {
          return;
        }
      }

      const clampedDx = Math.max(0, Math.min(s.viewportW, dx));
      s.lastX = touch.clientX;
      const progress = clampedDx / s.viewportW;
      const backShiftPct = -20 * (1 - progress);
      const backTransform = `translate3d(${backShiftPct.toFixed(3)}%, 0, 0)`;

      if (topLayerRef.current) {
        topLayerRef.current.style.transform = `translate3d(${clampedDx.toFixed(1)}px, 0, 0)`;
      }
      if (scrimRef.current) {
        scrimRef.current.style.opacity = String(
          Math.max(0, Math.min(1, 1 - progress))
        );
      }
      if (fullStackRef.current.length === 1) {
        if (mainColumnRef.current) {
          mainColumnRef.current.style.transform = backTransform;
        }
        if (bottomNavWrapRef.current) {
          bottomNavWrapRef.current.style.transform = backTransform;
        }
      } else if (underLayerRef.current) {
        underLayerRef.current.style.transform = backTransform;
      }
    },
    []
  );

  const finishSwipeBackGesture = useCallback(
    (cancelled = false) => {
      const s = swipeStateRef.current;
      if (!s.tracking) return;
      const wasLocked = s.locked;
      s.tracking = false;
      s.locked = false;

      if (!wasLocked) return;

      const dx = Math.max(0, Math.min(s.viewportW, s.lastX - s.startX));
      const elapsed = Math.max(1, performance.now() - s.startTime);
      const velocity = dx / elapsed;
      const progress = dx / s.viewportW;
      const shouldDismiss =
        !cancelled &&
        (progress >= SWIPE_DISMISS_RATIO ||
          (dx > 48 && velocity > SWIPE_DISMISS_VELOCITY_PX_MS));

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

      cancelRunningAnimations();
      const sessionId = animSessionRef.current;

      const topEl = topLayerRef.current;
      const scrimEl = scrimRef.current;
      const backMainEl = mainColumnRef.current;
      const backNavEl = bottomNavWrapRef.current;
      const backUnderEl = underLayerRef.current;

      const currentTopTransform = `translate3d(${dx.toFixed(1)}px, 0, 0)`;
      const currentBackTransform = `translate3d(${(-20 * (1 - progress)).toFixed(3)}%, 0, 0)`;
      const currentScrimOpacity = Math.max(0, Math.min(1, 1 - progress));

      const duration = prefersReducedMotion
        ? 0
        : shouldDismiss
          ? Math.max(180, Math.round(NAV_EXIT_MS * (1 - progress * 0.55)))
          : SWIPE_SNAP_BACK_MS;

      const commitSwipeResult = () => {
        if (animSessionRef.current !== sessionId) return;
        fullSubpageTimerRef.current = null;
        activeAnimationsRef.current.forEach((a) => {
          try {
            a.cancel();
          } catch {
            // Abaikan
          }
        });
        activeAnimationsRef.current = [];

        if (topEl) topEl.style.boxShadow = '';
        if (scrimEl) scrimEl.style.opacity = '0';

        if (shouldDismiss) {
          const activeStack = fullStackRef.current;
          const prevRoute = subpageRef.current;
          const underEntry =
            activeStack.length > 1 ? activeStack[activeStack.length - 2] : null;
          const nextRoute: SubpageRoute = underEntry
            ? underEntry.route
            : prevRoute?.id === 'transfer-dana' &&
                prevRoute.returnTo === 'wallets-all'
              ? { id: 'wallets-all' }
              : null;

          const poppedStack = activeStack.slice(0, -1);
          fullStackRef.current = poppedStack;
          setFullStack(poppedStack);
          const nextPhase: FullSubpagePhase =
            poppedStack.length > 0 ? 'settled' : 'idle';
          fullSubpagePhaseRef.current = nextPhase;
          setFullSubpagePhase(nextPhase);
          setSubpage(nextRoute);
        } else {
          if (topEl) topEl.style.transform = 'translate3d(0, 0, 0)';
          if (fullStackRef.current.length === 1) {
            if (backMainEl) backMainEl.style.transform = BACK_PARALLAX_REST;
            if (backNavEl) backNavEl.style.transform = BACK_PARALLAX_REST;
          } else if (backUnderEl) {
            backUnderEl.style.transform = BACK_PARALLAX_REST;
          }
        }
      };

      if (shouldDismiss) {
        triggerHaptic(8);
      }

      if (duration <= 0) {
        commitSwipeResult();
        return;
      }

      const opts: KeyframeAnimationOptions = {
        duration,
        easing: NAV_EASING,
        fill: 'both'
      };
      const anims: Animation[] = [];
      const startAnim = (el: HTMLElement | null, keyframes: Keyframe[]) => {
        if (!el || typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(keyframes, opts));
        } catch {
          // Abaikan
        }
      };

      startAnim(topEl, [
        { transform: currentTopTransform },
        {
          transform: shouldDismiss
            ? 'translate3d(100%, 0, 0)'
            : 'translate3d(0, 0, 0)'
        }
      ]);

      startAnim(scrimEl, [
        { opacity: currentScrimOpacity },
        { opacity: shouldDismiss ? 0 : 1 }
      ]);

      const backTarget = shouldDismiss
        ? 'translate3d(0, 0, 0)'
        : BACK_PARALLAX_REST;
      const backKeyframes = [
        { transform: currentBackTransform },
        { transform: backTarget }
      ];
      if (fullStackRef.current.length === 1) {
        startAnim(backMainEl, backKeyframes);
        startAnim(backNavEl, backKeyframes);
      } else {
        startAnim(backUnderEl, backKeyframes);
      }

      activeAnimationsRef.current = anims;
      fullSubpageTimerRef.current = window.setTimeout(
        commitSwipeResult,
        duration
      );
    },
    [cancelRunningAnimations]
  );

  const openSubpage = useCallback(
    (route: Exclude<SubpageRoute, null>, withHaptic = true) => {
      if (subpageRef.current === null && fullStackRef.current.length === 0) {
        saveActiveTabScroll();
      }
      if (withHaptic) triggerHaptic(10);
      pushBackGuardNow();

      const wasExiting = fullSubpagePhaseRef.current === 'exiting';
      cancelRunningAnimations();

      if (isFullScreenRoute(route)) {
        const baseStack = wasExiting
          ? fullStackRef.current.slice(0, -1)
          : fullStackRef.current;

        const newEntry: FullStackEntry = {
          key: `mk-stack-${++stackCounterRef.current}`,
          route
        };

        if (isDesktopViewport) {
          const nextStack = [newEntry];
          fullStackRef.current = nextStack;
          setFullStack(nextStack);
          fullSubpagePhaseRef.current = 'settled';
          setFullSubpagePhase('settled');
          setSubpage(route);
          return;
        }

        const topEntry = baseStack[baseStack.length - 1];
        if (topEntry && topEntry.route.id === route.id) {
          const replaced = [
            ...baseStack.slice(0, -1),
            { key: topEntry.key, route }
          ];
          fullStackRef.current = replaced;
          setFullStack(replaced);
          fullSubpagePhaseRef.current = 'settled';
          setFullSubpagePhase('settled');
          setSubpage(route);
          return;
        }

        const nextStack = [...baseStack, newEntry];
        fullStackRef.current = nextStack;
        setFullStack(nextStack);
        fullSubpagePhaseRef.current = 'entering';
        setFullSubpagePhase('entering');
        setSubpage(route);
        return;
      }

      clearFullSubpageTransition();
      setSubpage(route);
    },
    [
      cancelRunningAnimations,
      clearFullSubpageTransition,
      isDesktopViewport,
      saveActiveTabScroll
    ]
  );

  const ingestDeliveredPushItems = useCallback(
    (items: CreateNotificationInput[]) => {
      const nonUpdateItems = items.filter(
        (item) => !isAppUpdateDedupeKey(item.dedupeKey)
      );
      if (nonUpdateItems.length === 0) return;

      nonUpdateItems.forEach((item) => {
        if (item.dedupeKey.trim()) {
          dispatchedDedupeKeysRef.current.add(item.dedupeKey.trim());
        }
      });

      setNotifications((prev) => {
        let next = prev;
        nonUpdateItems.forEach((incoming) => {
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

  useEffect(() => {
    if (!isAppShellReady) return;

    let cancelled = false;
    const scheduleTimer = window.setTimeout(() => {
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
    }, SMART_SCHEDULE_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(scheduleTimer);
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

  useEffect(() => {
    if (!isAppShellReady) return;
    return registerLocalNotificationTapListener(() => {
      openSubpage({ id: 'notifications' }, false);
    });
  }, [isAppShellReady, openSubpage]);

  useEffect(() => {
    if (!isAppShellReady) return;

    return initNativePushNotifications({
      onToken: (token) => {
        setFcmToken(token);
      },
      onForegroundNotification: (incoming) => {
        if (isAppUpdateDedupeKey(incoming.dedupeKey)) return;
        setNotifications((prev) => {
          const next = appendUniqueNotification(prev, incoming);
          if (next !== prev) {
            writeContextPreference('mykas_notifications_v1', next);
          }
          return next;
        });
      },
      onDeliveredNotifications: (delivered) => {
        ingestDeliveredPushItems(delivered);
      },
      onNotificationTap: (payload) => {
        const isUpdateTap =
          (payload.target as string) === 'update' ||
          Boolean(
            payload.incoming &&
              isAppUpdateDedupeKey(payload.incoming.dedupeKey)
          );
        if (isUpdateTap) return;

        if (payload.incoming) {
          ingestDeliveredPushItems([payload.incoming]);
        }
        openSubpage({ id: 'notifications' }, false);
      }
    });
  }, [isAppShellReady, ingestDeliveredPushItems, openSubpage]);

  useEffect(() => {
    if (!isAppShellReady || !firebaseUser || !isOnline) return;

    const notifPrefs = readNotificationTogglePrefs();
    void saveUserNotificationPreferences(firebaseUser.uid, {
      language,
      prefs: notifPrefs
    }).catch(() => {});

    if (fcmToken) {
      void upsertUserFcmToken(firebaseUser.uid, {
        token: fcmToken,
        platform: getPushPlatform(),
        language,
        notifPrefs
      }).catch(() => {});
    }
  }, [isAppShellReady, firebaseUser, fcmToken, language, notifEvalTick, isOnline]);

  useEffect(() => {
    if (!isAppShellReady) return;

    const evalTimer = window.setTimeout(() => {
      setNotifications((prev) => {
        const evaluated = evaluateSystemNotifications({
          existing: prev,
          transactions,
          monthlyBudget: effectiveMonthlyBudget,
          wallets,
          routineItems,
          goals,
          syncStatus: 'idle'
        });
        if (evaluated === prev) return prev;
        writeContextPreference('mykas_notifications_v1', evaluated);
        return evaluated;
      });
    }, NOTIF_EVAL_DEBOUNCE_MS);

    return () => window.clearTimeout(evalTimer);
  }, [
    isAppShellReady,
    transactions,
    effectiveMonthlyBudget,
    wallets,
    routineItems,
    goals,
    notifEvalTick
  ]);

  useEffect(() => {
    if (!isAppShellReady) return;

    const notifPrefs = readNotificationTogglePrefs();
    let dispatchedInBatch = 0;

    notifications.forEach((item) => {
      if (
        item.isRead ||
        isAppUpdateDedupeKey(item.dedupeKey) ||
        dispatchedDedupeKeysRef.current.has(item.dedupeKey)
      ) {
        return;
      }
      dispatchedDedupeKeysRef.current.add(item.dedupeKey);
      if (!isNotificationCategoryEnabled(item.category, notifPrefs)) {
        return;
      }
      if (dispatchedInBatch >= MAX_TRAY_DISPATCH_PER_BATCH) {
        return;
      }
      dispatchedInBatch += 1;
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
      const removedItems = notificationsRef.current.filter((item) =>
        idSet.has(item.id)
      );
      if (removedItems.length === 0) return [];

      const removedKeys = removedItems.map((item) => item.dedupeKey);
      const updatedDismissed = markNotificationKeysDismissed(removedKeys);

      setNotifications((prev) => {
        const next = prev.filter((item) => !idSet.has(item.id));
        writeContextPreference('mykas_notifications_v1', next);
        return next;
      });

      if (firebaseUser) {
        void saveUserDismissedNotificationKeys(
          firebaseUser.uid,
          updatedDismissed
        ).catch(() => {});
      }

      void clearRemovedNotificationsFromNativeTray(removedKeys);

      return removedItems;
    },
    [firebaseUser]
  );

  const handleRestoreNotifications = useCallback(
    (restoredItems: MyKasNotification[]) => {
      if (restoredItems.length === 0) return;

      const updatedDismissed = unmarkNotificationKeysDismissed(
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

      if (firebaseUser) {
        void saveUserDismissedNotificationKeys(
          firebaseUser.uid,
          updatedDismissed
        ).catch(() => {});
      }
    },
    [firebaseUser]
  );

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }

    const hasExpectedSession = Boolean(readLastAuthUid());
    const authGuardTimer = window.setTimeout(
      () => {
        setAuthReady(true);
      },
      hasExpectedSession
        ? AUTH_READY_WITH_SESSION_TIMEOUT_MS
        : AUTH_READY_TIMEOUT_MS
    );

    const unsub = subscribeAuthUser((user) => {
      window.clearTimeout(authGuardTimer);
      const nextUid = user?.uid ?? null;
      writeLastAuthUid(nextUid);
      if (nextUid !== lastAuthUidRef.current) {
        lastAuthUidRef.current = nextUid;
        resetNavigationToBeranda();
      }
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setOfflineDemoMode(false);
        writeContextPreference('offline_demo_mode', false);
      }
    });

    return () => {
      window.clearTimeout(authGuardTimer);
      unsub();
    };
  }, [resetNavigationToBeranda]);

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
          avatarDataUrl: cloudProfile.avatarUrl ?? null,
          phoneNumber: cloudProfile.phoneNumber ?? null,
          birthDate: cloudProfile.birthDate ?? null,
          gender: cloudProfile.gender ?? null
        });
      } else {
        setProfileData({
          fullName: firebaseUser.displayName || 'Pengguna MyKas',
          username: (firebaseUser.email || 'user').split('@')[0],
          email: firebaseUser.email || '',
          memberId: `MK-${uid.slice(0, 6).toUpperCase()}`,
          avatarDataUrl: firebaseUser.photoURL || null,
          phoneNumber: null,
          birthDate: null,
          gender: null
        });
      }
    });

    const unsubWallets = subscribeUserWallets(uid, (cloudWallets) => {
      setWallets(cloudWallets);
    });

    const unsubTx = subscribeUserTransactions(uid, setTransactions);
    const unsubBudget = subscribeMonthlyBudget(
      uid,
      currentPeriodKey,
      setMonthlyBudget
    );
    const unsubAllBudgets = subscribeAllMonthlyBudgets(
      uid,
      setAllMonthlyBudgets
    );
    const unsubRoutineItems = subscribeUserRoutineItems(uid, setRoutineItems);
    const unsubCustomCategories = subscribeUserCustomCategories(
      uid,
      setCustomCategories
    );
    const unsubHiddenCategoryKeys = subscribeUserHiddenCategoryKeys(
      uid,
      setHiddenCategoryKeys
    );
    const unsubGoals = subscribeUserGoals(uid, setGoals);

    const unsubDismissedNotif = subscribeUserDismissedNotificationKeys(
      uid,
      (cloudKeys) => {
        const localKeys = getDismissedNotificationKeys();
        const merged = mergeDismissedNotificationKeys(cloudKeys);
        setNotifications((prev) => {
          const filtered = filterOutDismissedNotifications(prev);
          if (filtered !== prev) {
            writeContextPreference('mykas_notifications_v1', filtered);
          }
          return filtered;
        });
        if (merged.length > cloudKeys.length && localKeys.length > 0) {
          void saveUserDismissedNotificationKeys(uid, merged).catch(() => {});
        }
      }
    );

    return () => {
      unsubProfile();
      unsubWallets();
      unsubTx();
      unsubBudget();
      unsubAllBudgets();
      unsubRoutineItems();
      unsubCustomCategories();
      unsubHiddenCategoryKeys();
      unsubGoals();
      unsubDismissedNotif();
    };
  }, [firebaseUser, currentPeriodKey]);

  const persistBudgetPlan = useCallback(
    async (plan: MonthlyBudgetPlan) => {
      if (firebaseUser) {
        await saveMonthlyBudget(firebaseUser.uid, plan);
        return;
      }

      setAllMonthlyBudgets((prev) => {
        const next = [
          plan,
          ...prev.filter((p) => p.periodKey !== plan.periodKey)
        ].sort((a, b) => b.periodKey.localeCompare(a.periodKey));
        writeContextPreference(ALL_BUDGETS_PREF_KEY, next);
        return next;
      });

      if (plan.periodKey === currentPeriodKey) {
        setMonthlyBudget(plan);
        writeContextPreference('mykas_monthly_budget_v1', plan);
      }
    },
    [currentPeriodKey, firebaseUser]
  );

  const handleCreateTransaction = useCallback(
    async (input: NewTransactionInput) => {
      if (firebaseUser) {
        await createAtomicTransaction(firebaseUser.uid, input);
        return;
      }

      const nowIso = new Date().toISOString();
      const cleanBudgetItemId = input.budgetItemId?.trim() || undefined;
      const hasLinkedBudget = Boolean(cleanBudgetItemId || input.routineId);
      const shouldExcludeFromBudget =
        input.type === 'expense' &&
        Boolean(input.excludeFromBudget) &&
        !hasLinkedBudget;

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
        ...(cleanBudgetItemId ? { budgetItemId: cleanBudgetItemId } : {}),
        ...(input.routineId ? { routineId: input.routineId } : {}),
        ...(shouldExcludeFromBudget ? { excludeFromBudget: true } : {}),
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

  const handleUpdateTransaction = useCallback(
    async (txId: string, updates: UpdateTransactionInput) => {
      if (firebaseUser) {
        await updateAtomicTransaction(firebaseUser.uid, txId, updates);
        return;
      }

      const oldTx = transactions.find((tItem) => tItem.id === txId);
      if (!oldTx) return;

      const cleanAmount = Math.max(0, Math.round(updates.amount));
      if (cleanAmount <= 0) return;

      const nowIso = new Date().toISOString();
      const nextBudgetItemId =
        updates.budgetItemId !== undefined
          ? updates.budgetItemId?.trim() || undefined
          : oldTx.budgetItemId;
      const hasLinkedBudget = Boolean(nextBudgetItemId || oldTx.routineId);
      const shouldExcludeFromBudget =
        oldTx.type === 'expense' &&
        Boolean(updates.excludeFromBudget) &&
        !hasLinkedBudget;

      setTransactions((prev) => {
        const next = prev.map((item) => {
          if (item.id !== txId) return item;
          const updatedItem: MyKasTransaction = {
            ...item,
            amount: cleanAmount,
            categoryKey: updates.categoryKey,
            categoryLabel: updates.categoryLabel,
            walletId: updates.walletId,
            walletName: updates.walletName,
            dateISO: updates.dateISO,
            periodKey: updates.dateISO.slice(0, 7),
            note: (updates.note || '').trim(),
            updatedAt: nowIso
          };
          if (nextBudgetItemId) {
            updatedItem.budgetItemId = nextBudgetItemId;
          } else {
            delete updatedItem.budgetItemId;
          }
          if (
            item.type === 'transfer' &&
            updates.toWalletId &&
            updates.toWalletName
          ) {
            updatedItem.toWalletId = updates.toWalletId;
            updatedItem.toWalletName = updates.toWalletName;
          }
          if (shouldExcludeFromBudget) {
            updatedItem.excludeFromBudget = true;
          } else {
            delete updatedItem.excludeFromBudget;
          }
          return updatedItem;
        });
        writeContextPreference('local_transactions_v1', next);
        return next;
      });

      setWallets((prev) => {
        const deltaMap = new Map<string, number>();
        const addDelta = (wId: string | undefined, delta: number) => {
          if (!wId) return;
          deltaMap.set(wId, (deltaMap.get(wId) || 0) + delta);
        };

        if (oldTx.type === 'income') {
          addDelta(oldTx.walletId, -oldTx.amount);
        } else if (oldTx.type === 'expense') {
          addDelta(oldTx.walletId, oldTx.amount);
        } else if (oldTx.type === 'transfer') {
          addDelta(oldTx.walletId, oldTx.amount);
          addDelta(oldTx.toWalletId, -oldTx.amount);
        }

        if (oldTx.type === 'income') {
          addDelta(updates.walletId, cleanAmount);
        } else if (oldTx.type === 'expense') {
          addDelta(updates.walletId, -cleanAmount);
        } else if (oldTx.type === 'transfer') {
          addDelta(updates.walletId, -cleanAmount);
          addDelta(updates.toWalletId, cleanAmount);
        }

        const next = prev.map((w) => {
          const delta = deltaMap.get(w.id);
          if (!delta) return w;
          return {
            ...w,
            balance: Math.max(0, Math.round(w.balance + delta)),
            updatedAt: nowIso
          };
        });
        writeContextPreference('local_wallets_v1', next);
        return next;
      });
    },
    [firebaseUser, transactions]
  );

  const handleSaveRoutineItem = useCallback(
    async (item: RoutineItem, isNew: boolean) => {
      const nextRoutines = isNew
        ? [item, ...routineItems]
        : routineItems.map((it) => (it.id === item.id ? item : it));

      if (firebaseUser) {
        await upsertUserRoutineItem(firebaseUser.uid, item);
        return;
      }

      setRoutineItems(nextRoutines);
      writeContextPreference('mykas_routine_items_v1', nextRoutines);
    },
    [firebaseUser, routineItems]
  );

  const handleDeleteRoutineItem = useCallback(
    async (itemId: string) => {
      const nextRoutines = routineItems.filter((it) => it.id !== itemId);

      if (firebaseUser) {
        await deleteUserRoutineItem(firebaseUser.uid, itemId);
        return;
      }

      setRoutineItems(nextRoutines);
      writeContextPreference('mykas_routine_items_v1', nextRoutines);
    },
    [firebaseUser, routineItems]
  );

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

  const handleToggleHiddenCategoryKey = useCallback(
    async (categoryKey: string, nextHidden: boolean) => {
      const nextKeys = nextHidden
        ? Array.from(new Set([...hiddenCategoryKeys, categoryKey]))
        : hiddenCategoryKeys.filter((k) => k !== categoryKey);

      setHiddenCategoryKeys(nextKeys);
      if (firebaseUser) {
        await saveUserHiddenCategoryKeys(firebaseUser.uid, nextKeys);
      } else {
        writeContextPreference('mykas_hidden_category_keys_v1', nextKeys);
      }
    },
    [firebaseUser, hiddenCategoryKeys]
  );

  const handleSaveCustomCategory = useCallback(
    async (category: CustomCategoryItem, isNew: boolean) => {
      if (firebaseUser) {
        await upsertUserCustomCategory(firebaseUser.uid, category);
        return;
      }

      setCustomCategories((prev) => {
        const next = isNew
          ? [category, ...prev]
          : prev.map((it) => (it.id === category.id ? category : it));
        writeContextPreference('mykas_custom_categories_v1', next);
        return next;
      });
    },
    [firebaseUser]
  );

  const handleDeleteCustomCategory = useCallback(
    async (categoryId: string) => {
      const target = customCategories.find((it) => it.id === categoryId);
      const nextHidden =
        target && hiddenCategoryKeys.includes(target.key)
          ? hiddenCategoryKeys.filter((k) => k !== target.key)
          : null;

      if (firebaseUser) {
        await Promise.all([
          deleteUserCustomCategory(firebaseUser.uid, categoryId),
          ...(nextHidden
            ? [saveUserHiddenCategoryKeys(firebaseUser.uid, nextHidden)]
            : [])
        ]);
        return;
      }

      setCustomCategories((prev) => {
        const next = prev.filter((it) => it.id !== categoryId);
        writeContextPreference('mykas_custom_categories_v1', next);
        return next;
      });

      if (nextHidden) {
        setHiddenCategoryKeys(nextHidden);
        writeContextPreference('mykas_hidden_category_keys_v1', nextHidden);
      }
    },
    [customCategories, firebaseUser, hiddenCategoryKeys]
  );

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

  const handleSaveBudgetLimit = useCallback(
    async (periodKey: string, totalLimit: number, isCustomTotal = true) => {
      const existingPlan =
        effectiveAllMonthlyBudgets.find((p) => p.periodKey === periodKey) ||
        (periodKey === currentPeriodKey ? effectiveMonthlyBudget : null);
      const categories = existingPlan?.categories || [];
      const sumCategories = categories.reduce((acc, c) => acc + c.limit, 0);
      const nextTotalLimit = isCustomTotal
        ? Math.max(Math.round(totalLimit), sumCategories)
        : sumCategories;

      const plan: MonthlyBudgetPlan = {
        periodKey,
        totalLimit: Math.max(0, nextTotalLimit),
        isCustomTotal,
        categories,
        updatedAt: new Date().toISOString()
      };

      await persistBudgetPlan(plan);
    },
    [
      currentPeriodKey,
      effectiveAllMonthlyBudgets,
      effectiveMonthlyBudget,
      persistBudgetPlan
    ]
  );

  const handleSaveCategoryBudget = useCallback(
    async (periodKey: string, item: CategoryBudgetItem) => {
      const existingPlan =
        effectiveAllMonthlyBudgets.find((p) => p.periodKey === periodKey) ||
        (periodKey === currentPeriodKey ? effectiveMonthlyBudget : null);
      const existingCats = existingPlan?.categories || [];
      const targetId = getBudgetItemIdentity(item);
      const finalLimit = Math.max(0, Math.round(item.limit || 0));

      const filtered = existingCats.filter(
        (c) =>
          getBudgetItemIdentity(c) !== targetId &&
          c.categoryKey !== item.categoryKey
      );
      const nextCategories =
        finalLimit > 0 ? [...filtered, { ...item, limit: finalLimit }] : filtered;

      const sumCategories = nextCategories.reduce((acc, c) => acc + c.limit, 0);
      const nextTotalLimit =
        existingPlan?.isCustomTotal && existingPlan.totalLimit > 0
          ? Math.max(Math.round(existingPlan.totalLimit), sumCategories)
          : sumCategories;

      const plan: MonthlyBudgetPlan = {
        periodKey,
        totalLimit: nextTotalLimit,
        ...(existingPlan?.isCustomTotal !== undefined
          ? { isCustomTotal: existingPlan.isCustomTotal }
          : {}),
        categories: nextCategories,
        updatedAt: new Date().toISOString()
      };

      await persistBudgetPlan(plan);
    },
    [
      currentPeriodKey,
      effectiveAllMonthlyBudgets,
      effectiveMonthlyBudget,
      persistBudgetPlan
    ]
  );

  const handleApplyBudgetItems = useCallback(
    async (periodKey: string, items: CategoryBudgetItem[]) => {
      if (items.length === 0) return;
      const existingPlan =
        effectiveAllMonthlyBudgets.find((p) => p.periodKey === periodKey) ||
        (periodKey === currentPeriodKey ? effectiveMonthlyBudget : null);
      const existingCats = existingPlan?.categories || [];

      const existingIds = new Set(existingCats.map(getBudgetItemIdentity));
      const toAppend = items.filter(
        (it) =>
          Math.round(it.limit || 0) > 0 &&
          !existingIds.has(getBudgetItemIdentity(it))
      );
      if (toAppend.length === 0) return;

      const nextCategories = [...existingCats, ...toAppend];
      const sumCategories = nextCategories.reduce((acc, c) => acc + c.limit, 0);
      const nextTotalLimit =
        existingPlan?.isCustomTotal && existingPlan.totalLimit > 0
          ? Math.max(Math.round(existingPlan.totalLimit), sumCategories)
          : sumCategories;

      const plan: MonthlyBudgetPlan = {
        periodKey,
        totalLimit: nextTotalLimit,
        ...(existingPlan?.isCustomTotal !== undefined
          ? { isCustomTotal: existingPlan.isCustomTotal }
          : {}),
        categories: nextCategories,
        updatedAt: new Date().toISOString()
      };

      await persistBudgetPlan(plan);
    },
    [
      currentPeriodKey,
      effectiveAllMonthlyBudgets,
      effectiveMonthlyBudget,
      persistBudgetPlan
    ]
  );

  const handleSaveGoal = useCallback(
    async (goal: FinancialGoal, isNew: boolean) => {
      if (firebaseUser) {
        await upsertUserGoal(firebaseUser.uid, goal);
        return;
      }

      setGoals((prev) => {
        const next = isNew
          ? [goal, ...prev]
          : prev.map((it) => (it.id === goal.id ? goal : it));
        writeContextPreference('mykas_financial_goals_v1', next);
        return next;
      });
    },
    [firebaseUser]
  );

  const handleDeleteGoal = useCallback(
    async (goalId: string) => {
      if (firebaseUser) {
        await deleteUserGoal(firebaseUser.uid, goalId);
        return;
      }

      setGoals((prev) => {
        const next = prev.filter((it) => it.id !== goalId);
        writeContextPreference('mykas_financial_goals_v1', next);
        return next;
      });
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

  const handleSaveProfile = useCallback(
    async (updates: {
      fullName: string;
      username: string;
      avatarUrl?: string | null;
      phoneNumber?: string | null;
      birthDate?: string | null;
      gender?: UserGender | null;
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
              : prev.avatarDataUrl,
          phoneNumber:
            updates.phoneNumber !== undefined
              ? updates.phoneNumber
              : prev.phoneNumber,
          birthDate:
            updates.birthDate !== undefined
              ? updates.birthDate
              : prev.birthDate,
          gender:
            updates.gender !== undefined ? updates.gender : prev.gender
        };
        writeContextPreference('user_profile_data', next);
        return next;
      });
    },
    [firebaseUser]
  );

  const stepBackSubpage = useCallback(() => {
    const prev = subpageRef.current;
    if (!prev) return;

    swipeStateRef.current.tracking = false;
    swipeStateRef.current.locked = false;

    const wasExiting = fullSubpagePhaseRef.current === 'exiting';
    cancelRunningAnimations();

    if (isFullScreenRoute(prev)) {
      const activeStack = wasExiting
        ? fullStackRef.current.slice(0, -1)
        : fullStackRef.current;

      const underEntry =
        activeStack.length > 1 ? activeStack[activeStack.length - 2] : null;
      const nextRoute: SubpageRoute = underEntry
        ? underEntry.route
        : prev.id === 'transfer-dana' && prev.returnTo === 'wallets-all'
          ? { id: 'wallets-all' }
          : null;

      if (isDesktopViewport || activeStack.length === 0) {
        const nextStack = nextRoute
          ? [
              {
                key: underEntry?.key || `mk-stack-${++stackCounterRef.current}`,
                route: nextRoute
              }
            ]
          : [];
        fullStackRef.current = nextStack;
        setFullStack(nextStack);
        const settledPhase: FullSubpagePhase =
          nextStack.length > 0 ? 'settled' : 'idle';
        fullSubpagePhaseRef.current = settledPhase;
        setFullSubpagePhase(settledPhase);
        setSubpage(nextRoute);
        return;
      }

      if (wasExiting) {
        fullStackRef.current = activeStack;
        setFullStack(activeStack);
      }

      fullSubpagePhaseRef.current = 'exiting';
      setFullSubpagePhase('exiting');
      setSubpage(nextRoute);
      return;
    }

    clearFullSubpageTransition();
    setSubpage(null);
  }, [cancelRunningAnimations, clearFullSubpageTransition, isDesktopViewport]);

  const isAppManagedSubpage =
    isAppShellReady && subpage !== null && !isNotificationsSubpage;

  useScreenBack(isAppManagedSubpage, stepBackSubpage);

  const canStepBackTab =
    isAppShellReady &&
    !isSubpageOpen &&
    tabHistory.length > 1 &&
    activeTab !== 'beranda';

  const stepBackTab = useCallback(() => {
    saveActiveTabScroll();
    setTabHistory((prev) => {
      if (prev.length <= 1) return prev;
      const nextHistory = prev.slice(0, -1);
      const prevTab = nextHistory[nextHistory.length - 1];
      setActiveTab(prevTab);
      return nextHistory;
    });
  }, [saveActiveTabScroll]);

  useScreenBack(canStepBackTab, stepBackTab);

  const handleHeaderBack = useCallback(() => {
    if (hasActiveBackAction()) return;

    if (subpageRef.current !== null) {
      triggerHaptic(10);
      stepBackSubpage();
      return;
    }

    if (tabHistory.length > 1) {
      triggerHaptic(10);
      stepBackTab();
    }
  }, [stepBackSubpage, tabHistory.length, stepBackTab]);

  const resetCatatDraft = useCallback((type: TransactionTypeKey) => {
    setCatatInitialType(type);
    setScannedReceiptPrefill(null);
    setScanSelectedWalletId(null);
    setBudgetQuickPickPrefill(null);
  }, []);

  const handleSelectTab = useCallback(
    (nextTab: MainTabKey) => {
      if (subpageRef.current !== null || fullStackRef.current.length > 0) {
        clearFullSubpageTransition();
        setSubpage(null);
        if (nextTab === activeTab) return;
        setActiveTab(nextTab);
        setTabHistory((prev) => [...prev, nextTab]);
        return;
      }

      if (nextTab === activeTab) {
        tabScrollPositionsRef.current[activeTab] = 0;
        if (typeof window !== 'undefined' && getCurrentScrollY() > 0) {
          window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
        }
        return;
      }

      saveActiveTabScroll();
      setActiveTab(nextTab);
      setTabHistory((prev) => [...prev, nextTab]);
    },
    [activeTab, clearFullSubpageTransition, saveActiveTabScroll]
  );

  const handleOpenScanReceiptFlow = useCallback(
    (returnTo: 'beranda' | 'catat') => {
      triggerHaptic(12);
      openSubpage({ id: 'scan-receipt', returnTo }, false);
    },
    [openSubpage]
  );

  const handleSelectBudgetQuickPick = useCallback(
    (pick: BerandaBudgetQuickPick) => {
      clearFullSubpageTransition();
      tabScrollPositionsRef.current.catat = 0;
      setScannedReceiptPrefill(null);
      setScanSelectedWalletId(null);
      setBudgetQuickPickPrefill(pick);
      setCatatInitialType('expense');
      setSubpage(null);
      setActiveTab('catat');
      setTabHistory((prev) =>
        prev[prev.length - 1] === 'catat' ? prev : [...prev, 'catat']
      );
    },
    [clearFullSubpageTransition]
  );

  const renderFullScreenRoute = (route: Exclude<SubpageRoute, null>) => {
    switch (route.id) {
      case 'scan-receipt':
        return (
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
              clearFullSubpageTransition();
              tabScrollPositionsRef.current.catat = 0;
              setBudgetQuickPickPrefill(null);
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
        );
      case 'pos-rutin':
        return (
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
            onDeleteHistoryEntry={handleDeleteTransaction}
          />
        );
      case 'kelola-kategori':
        return (
          <KelolaKategoriPage
            customCategories={customCategories}
            hiddenCategoryKeys={hiddenCategoryKeys}
            onBack={stepBackSubpage}
            onToggleHiddenKey={handleToggleHiddenCategoryKey}
            onSaveCustomCategory={handleSaveCustomCategory}
            onDeleteCustomCategory={handleDeleteCustomCategory}
          />
        );
      case 'notifications':
        return (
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
        );
      case 'transfer-dana':
        return (
          <TransferDanaPage
            wallets={wallets}
            initialFromWalletId={route.fromWalletId ?? null}
            onBack={stepBackSubpage}
            onSubmitTransfer={handleCreateTransaction}
          />
        );
      case 'wallets-all':
      case 'wallet-detail':
        return (
          <RincianWalletPage
            wallets={wallets}
            highlightedWalletId={
              route.id === 'wallet-detail' ? route.walletId : null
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
        );
      default:
        return null;
    }
  };

  if (!authReady || !assetsReady) {
    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className={`min-h-dvh w-full flex items-center justify-center px-[calc(24*var(--u))] select-none overflow-x-clip ${
          darkModeEnabled ? 'bg-[#111216]' : 'bg-[#FAFAFA]'
        }`}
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
          resetNavigationToBeranda();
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

  const isEdgeToEdgeMaroonTab =
    isBerandaRoot || isAnalisisRoot || isRiwayatRoot || isProfilRoot;
  const shellBgClass = darkModeEnabled ? 'bg-[#111216]' : 'bg-[#FAFAFA]';

  let mainColumnTransitionClass = '';
  let mainColumnStyle: React.CSSProperties | undefined;

  if (isMainShellWarmUnderlay) {
    mainColumnTransitionClass = 'z-0 mk-nav-layer pointer-events-none';
    if (fullSubpagePhase === 'settled') {
      mainColumnStyle = { transform: BACK_PARALLAX_REST };
    } else if (fullSubpagePhase === 'exiting') {
      mainColumnStyle = { transform: 'translate3d(0, 0, 0)' };
    }
  }

  const mountTransitionScrim = !isDesktopViewport && hasFullStack;

  const mainShellVisibilityClass = hasFullStack
    ? isDesktopViewport
      ? 'hidden'
      : fullStack.length >= 2
        ? 'flex invisible pointer-events-none'
        : 'flex'
    : 'flex';

  const hasVisitedAnalisis = visitedTabs.includes('analisis');
  const hasVisitedRiwayat = visitedTabs.includes('riwayat');
  const hasVisitedProfil = visitedTabs.includes('profil');

  return (
    <>
      {mountTransitionScrim && (
        <div
          ref={scrimRef}
          aria-hidden="true"
          style={{ opacity: 0 }}
          className="fixed inset-0 z-[47] bg-black/22 pointer-events-none will-change-[opacity]"
        />
      )}

      {fullStack.map((entry, idx) => {
        const isTop = idx === fullStack.length - 1;
        const isUnder = idx === fullStack.length - 2;

        if (isDesktopViewport) {
          if (!isTop) return null;
          return (
            <div key={entry.key} className="w-full min-h-dvh">
              {renderFullScreenRoute(entry.route)}
            </div>
          );
        }

        const fixedBase = `fixed inset-0 overflow-y-auto overscroll-y-none mk-nav-layer ${shellBgClass}`;
        let layerClass = `${fixedBase} z-[45] invisible pointer-events-none`;
        let layerStyle: React.CSSProperties | undefined;
        let layerAriaHidden = true;

        if (isTop) {
          const edgeShadow =
            isEnteringPhase || isExitingPhase
              ? 'shadow-[-4px_0_18px_rgba(0,0,0,0.16)]'
              : '';

          if (fullSubpagePhase === 'entering') {
            layerClass = `${fixedBase} z-[48] ${edgeShadow}`;
            layerStyle = { transform: 'translate3d(100%, 0, 0)' };
            layerAriaHidden = false;
          } else if (fullSubpagePhase === 'exiting') {
            layerClass = `${fixedBase} z-[48] ${edgeShadow} pointer-events-none`;
            layerStyle = { transform: 'translate3d(0, 0, 0)' };
            layerAriaHidden = true;
          } else {
            layerClass = `${fixedBase} z-[48]`;
            layerStyle = { transform: 'translate3d(0, 0, 0)' };
            layerAriaHidden = false;
          }
        } else if (isUnder) {
          if (fullSubpagePhase === 'settled') {
            layerClass = `${fixedBase} z-[46] pointer-events-none`;
            layerStyle = { transform: BACK_PARALLAX_REST };
            layerAriaHidden = true;
          } else if (fullSubpagePhase === 'entering') {
            layerClass = `${fixedBase} z-[46] pointer-events-none`;
            layerStyle = { transform: 'translate3d(0, 0, 0)' };
            layerAriaHidden = false;
          } else if (fullSubpagePhase === 'exiting') {
            layerClass = `${fixedBase} z-[46] pointer-events-none`;
            layerStyle = { transform: BACK_PARALLAX_REST };
            layerAriaHidden = false;
          }
        }

        return (
          <div
            key={entry.key}
            ref={isTop ? topLayerRef : isUnder ? underLayerRef : undefined}
            aria-hidden={layerAriaHidden}
            style={layerStyle}
            className={layerClass}
            onTouchStart={isTop ? handleTopLayerTouchStart : undefined}
            onTouchMove={isTop ? handleTopLayerTouchMove : undefined}
            onTouchEnd={isTop ? () => finishSwipeBackGesture(false) : undefined}
            onTouchCancel={
              isTop ? () => finishSwipeBackGesture(true) : undefined
            }
          >
            {renderFullScreenRoute(entry.route)}
          </div>
        );
      })}

      <div
        onContextMenu={(e) => e.preventDefault()}
        aria-hidden={isMainShellCovered}
        className={`relative min-h-dvh w-full text-[#0F172A] justify-center overscroll-y-none overflow-x-clip ${shellBgClass} ${mainShellVisibilityClass}`}
      >
        <div
          ref={mainColumnRef}
          style={{
            paddingTop: isEdgeToEdgeMaroonTab
              ? '0px'
              : 'calc(16 * var(--u) + var(--sat))',
            paddingBottom: !isMainShellShowingRootTab
              ? 'calc(24 * var(--u) + var(--sab))'
              : 'calc(88 * var(--u) + var(--sab))',
            ...mainColumnStyle
          }}
          className={`relative w-full max-w-[680px] flex flex-col ${
            isEdgeToEdgeMaroonTab ? '' : 'px-[calc(16*var(--u))]'
          } ${mainColumnTransitionClass}`}
        >
          {isEdgeToEdgeMaroonTab && (
            <div
              aria-hidden="true"
              className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none z-20"
            />
          )}

          {isBerandaRoot && (
            <div
              aria-hidden="true"
              style={{ height: 'calc(84 * var(--u) + var(--sat))' }}
              className="absolute inset-x-0 top-0 bg-[#730217] pointer-events-none z-0"
            />
          )}

          {isAnalisisRoot && (
            <header
              style={{ paddingTop: 'calc(14 * var(--u) + var(--sat))' }}
              className="sticky top-0 z-30 shrink-0 bg-[#730217] text-white px-[calc(16*var(--u))] pb-[calc(12*var(--u))]"
            >
              <div className="flex items-center justify-between gap-[calc(12*var(--u))] h-[calc(32*var(--u))]">
                <h1 className={`${HEADER_TITLE_BASE_CLS} pl-[2px] text-white`}>
                  {getHeaderTitle()}
                </h1>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setAnalisisPeriodSignal((n) => n + 1);
                  }}
                  aria-label={t.analisis.period}
                  className="h-[calc(32*var(--u))] px-[calc(11*var(--u))] rounded-full bg-white/[0.15] active:bg-white/[0.25] text-white text-[calc(12*var(--u))] font-semibold flex items-center gap-[calc(5.5*var(--u))] shrink-0 transition-[transform,background-color] duration-200 active:scale-95"
                >
                  <Calendar
                    className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] shrink-0"
                    strokeWidth={2.2}
                  />
                  <span className="whitespace-nowrap">
                    {analisisPeriodChipLabel}
                  </span>
                  <ChevronDown
                    className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] text-white/85 shrink-0"
                    strokeWidth={2.2}
                  />
                </button>
              </div>
            </header>
          )}

          {(isRiwayatRoot || isProfilRoot) && (
            <header
              style={{ paddingTop: 'calc(14 * var(--u) + var(--sat))' }}
              className="sticky top-0 z-30 shrink-0 bg-[#730217] text-white px-[calc(16*var(--u))] pb-[calc(12*var(--u))]"
            >
              <div className="flex items-center justify-between gap-[calc(12*var(--u))] h-[calc(32*var(--u))]">
                <h1 className={`${HEADER_TITLE_BASE_CLS} pl-[2px] text-white`}>
                  {getHeaderTitle()}
                </h1>
              </div>
            </header>
          )}

          {!isEdgeToEdgeMaroonTab && (
            <header className="flex items-center justify-between gap-[calc(12*var(--u))] pb-[calc(14*var(--u))]">
              <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                {!isMainShellShowingRootTab ? (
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

                <h1 className={`${HEADER_TITLE_BASE_CLS} text-[#0F172A]`}>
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

          <main className="relative z-10 flex-1">
            {/* Keep-Alive Tab 1: Beranda */}
            <div
              ref={(el) => {
                tabPanelRefs.current.beranda = el;
              }}
              aria-hidden={
                !isMainShellShowingRootTab || activeTab !== 'beranda'
              }
              className={
                isMainShellShowingRootTab && activeTab === 'beranda'
                  ? ''
                  : 'invisible fixed inset-x-0 top-0 h-dvh overflow-hidden opacity-0 pointer-events-none -z-10'
              }
            >
              <BerandaPage
                userName={profileData.fullName}
                wallets={wallets}
                transactions={transactions}
                routineItems={routineItems}
                customCategories={customCategories}
                monthlyBudget={effectiveMonthlyBudget}
                unreadNotifications={unreadNotificationsCount}
                onNavigateTab={(tab) => {
                  if (tab === 'catat') resetCatatDraft('expense');
                  handleSelectTab(tab);
                }}
                onSelectBudgetQuickPick={handleSelectBudgetQuickPick}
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
                  } else if (
                    actionId === 'recurring_transaction' ||
                    actionId === 'use_budget'
                  ) {
                    handleSelectTab('analisis');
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

            {/* Keep-Alive Tab 2: Analisis */}
            {hasVisitedAnalisis && (
              <div
                ref={(el) => {
                  tabPanelRefs.current.analisis = el;
                }}
                aria-hidden={
                  !isMainShellShowingRootTab || activeTab !== 'analisis'
                }
                className={
                  isMainShellShowingRootTab && activeTab === 'analisis'
                    ? ''
                    : 'hidden'
                }
              >
                <MkPullToRefresh>
                  {({ isRefreshing }) => (
                    <AnalisisPage
                      transactions={transactions}
                      wallets={wallets}
                      routineItems={routineItems}
                      customCategories={customCategories}
                      hiddenCategoryKeys={hiddenCategoryKeys}
                      monthlyBudget={effectiveMonthlyBudget}
                      allMonthlyBudgets={effectiveAllMonthlyBudgets}
                      goals={goals}
                      isRefreshing={isRefreshing}
                      selectedPeriodKey={analisisPeriodKey}
                      onSelectedPeriodChange={setAnalisisPeriodKey}
                      periodTriggerSignal={analisisPeriodSignal}
                      onSaveBudgetLimit={handleSaveBudgetLimit}
                      onSaveCategoryBudget={handleSaveCategoryBudget}
                      onApplyBudgetItems={handleApplyBudgetItems}
                      onSaveGoal={handleSaveGoal}
                      onDeleteGoal={handleDeleteGoal}
                      onDepositGoal={handleDepositGoal}
                    />
                  )}
                </MkPullToRefresh>
              </div>
            )}

            {/* Keep-Alive Tab 3: Riwayat */}
            {hasVisitedRiwayat && (
              <div
                ref={(el) => {
                  tabPanelRefs.current.riwayat = el;
                }}
                aria-hidden={
                  !isMainShellShowingRootTab || activeTab !== 'riwayat'
                }
                className={
                  isMainShellShowingRootTab && activeTab === 'riwayat'
                    ? ''
                    : 'hidden'
                }
              >
                <MkPullToRefresh>
                  {({ isRefreshing }) => (
                    <RiwayatPage
                      transactions={transactions}
                      wallets={wallets}
                      customCategories={customCategories}
                      hiddenCategoryKeys={hiddenCategoryKeys}
                      isRefreshing={isRefreshing}
                      onUpdateTransaction={handleUpdateTransaction}
                      onDeleteTransaction={handleDeleteTransaction}
                      onSelectTransaction={(transactionId) =>
                        openSubpage({ id: 'transaction-detail', transactionId })
                      }
                    />
                  )}
                </MkPullToRefresh>
              </div>
            )}

            {/* Keep-Alive Tab 4: Profil */}
            {hasVisitedProfil && (
              <div
                ref={(el) => {
                  tabPanelRefs.current.profil = el;
                }}
                aria-hidden={
                  !isMainShellShowingRootTab || activeTab !== 'profil'
                }
                className={
                  isMainShellShowingRootTab && activeTab === 'profil'
                    ? ''
                    : 'hidden'
                }
              >
                <ProfilPage
                  profileData={profileData}
                  isCloudAuthenticated={Boolean(firebaseUser)}
                  onSaveProfile={handleSaveProfile}
                  onLockNow={() => setIsLocked(true)}
                  onLogout={async () => {
                    if (firebaseUser && fcmToken) {
                      await removeUserFcmToken(
                        firebaseUser.uid,
                        fcmToken
                      ).catch(() => {});
                    }
                    writeLastAuthUid(null);
                    await logoutMyKas();
                    resetNavigationToBeranda();
                    setAnalisisPeriodKey(currentPeriodKey);
                    setWallets([]);
                    setTransactions([]);
                    setRoutineItems([]);
                    setCustomCategories([]);
                    setHiddenCategoryKeys([]);
                    setGoals([]);
                    setMonthlyBudget(null);
                    setAllMonthlyBudgets([]);
                    setNotifications([]);
                    writeContextPreference('mykas_notifications_v1', []);
                    writeContextPreference('mykas_monthly_budget_v1', null);
                    writeContextPreference(ALL_BUDGETS_PREF_KEY, []);
                    setOfflineDemoMode(false);
                    writeContextPreference('offline_demo_mode', false);
                  }}
                  onRequestLogin={() => {
                    resetNavigationToBeranda();
                    setOfflineDemoMode(false);
                    writeContextPreference('offline_demo_mode', false);
                  }}
                />
              </div>
            )}

            {isInlineSubpageOpen && subpage ? (
              <SubpageView
                subpage={subpage}
                transactions={transactions}
                routineItems={routineItems}
                allMonthlyBudgets={effectiveAllMonthlyBudgets}
                language={language}
                onBack={handleHeaderBack}
              />
            ) : activeTab === 'catat' ? (
              <div
                ref={(el) => {
                  tabPanelRefs.current.catat = el;
                }}
              >
                <CatatPage
                  initialType={catatInitialType}
                  wallets={catatWallets}
                  transactions={transactions}
                  routineItems={routineItems}
                  monthlyBudget={effectiveMonthlyBudget}
                  customCategories={customCategories}
                  hiddenCategoryKeys={hiddenCategoryKeys}
                  prefillReceipt={scannedReceiptPrefill}
                  onClearPrefillReceipt={() => {
                    setScannedReceiptPrefill(null);
                    setScanSelectedWalletId(null);
                  }}
                  prefillBudgetPick={budgetQuickPickPrefill}
                  onClearPrefillBudgetPick={() =>
                    setBudgetQuickPickPrefill(null)
                  }
                  onOpenScanReceipt={() => handleOpenScanReceiptFlow('catat')}
                  onSubmitTransaction={handleCreateTransaction}
                  onDoneNavigate={() => handleSelectTab('beranda')}
                />
              </div>
            ) : null}
          </main>
        </div>

        {/* Bottom Navbar tetap GPU-warm & ikut parallax -20% bersama layar utama */}
        <div
          ref={bottomNavWrapRef}
          style={mainColumnStyle}
          className={
            isMainShellWarmUnderlay
              ? 'fixed inset-0 z-[40] mk-nav-layer pointer-events-none'
              : 'contents'
          }
        >
          <MkBottomNavBar
            activeTab={activeTab}
            onSelectTab={(tab) => {
              if (tab === 'catat') resetCatatDraft('expense');
              handleSelectTab(tab);
            }}
            hidden={
              isInlineSubpageOpen ||
              (hasFullStack && (isDesktopViewport || fullStack.length >= 2))
            }
          />
        </div>

        <UpdateSnackbar hasBottomNav={!isSubpageOpen && !hasFullStack} />

        <BottomSheet
          open={languageSheetOpen}
          onClose={() => setLanguageSheetOpen(false)}
          title={t.profil.selectLanguage}
        >
          <div className="pb-[calc(4*var(--u))]">
            <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] dark:bg-[#202229] divide-y divide-[#E2E8F0]/60 dark:divide-[#292B33]">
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
                    className={`w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-colors ${
                      active
                        ? 'bg-[#FCECEF] dark:bg-[#3B1720]'
                        : 'bg-[#FAFAFA] dark:bg-[#202229] active:bg-[#F1F5F9] dark:active:bg-[#292B34]'
                    }`}
                  >
                    <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
                      <img
                        src={opt.flagSrc}
                        alt={opt.label}
                        draggable={false}
                        decoding="sync"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-[calc(26*var(--u))] h-[calc(26*var(--u))] rounded-full object-cover shrink-0 pointer-events-none"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-[calc(14*var(--u))] leading-snug text-[#0F172A] dark:text-[#E7E8EC] ${
                            active ? 'font-bold' : 'font-medium'
                          }`}
                        >
                          {opt.code === 'id' ? 'Indonesia' : opt.label}
                        </p>
                        <p className="text-[calc(11.5*var(--u))] leading-tight mt-[calc(1*var(--u))] text-[#64748B] dark:text-[#8D94A3]">
                          {opt.nativeLabel}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? 'bg-[#730217] text-white'
                          : 'border-[1.75px] border-[#CBD5E1] dark:border-[#656B78]'
                      }`}
                    >
                      {active && (
                        <Check
                          className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
                          strokeWidth={2.8}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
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
  allMonthlyBudgets: MonthlyBudgetPlan[];
  language: 'id' | 'en';
  onBack: () => void;
}

const SubpageView: React.FC<SubpageViewProps> = ({
  subpage,
  transactions,
  routineItems,
  allMonthlyBudgets,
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

  let linkedBudgetName: string | undefined;
  if (matchedTx?.budgetItemId) {
    for (const plan of allMonthlyBudgets) {
      const hit = plan.categories.find(
        (c) =>
          (c.id || c.categoryKey) === matchedTx.budgetItemId ||
          c.categoryKey === matchedTx.budgetItemId
      );
      if (hit) {
        linkedBudgetName =
          hit.name?.trim() || hit.categoryLabel?.[language] || hit.categoryLabel?.id;
        break;
      }
    }
  }
  if (!linkedBudgetName && matchedTx?.routineId) {
    linkedBudgetName = routineItems.find(
      (r) => r.id === matchedTx.routineId
    )?.name;
  }

  const detailRows = matchedTx
    ? [
        {
          label: isID ? 'Nominal' : 'Amount',
          value: formatIDR(matchedTx.amount),
          extraClass: 'tabular-nums'
        },
        ...(linkedBudgetName
          ? [
              {
                label: isID ? 'Pos Budget' : 'Budget Item',
                value: linkedBudgetName,
                extraClass: ''
              }
            ]
          : []),
        ...(matchedTx.type === 'expense' && matchedTx.excludeFromBudget
          ? [
              {
                label: isID ? 'Anggaran' : 'Budget',
                value: isID ? 'Di luar anggaran' : 'Excluded from budget',
                extraClass: 'text-[#64748B]'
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
    <section className="mk-nav-detail-in bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(18*var(--u))] space-y-[calc(14*var(--u))]">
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
