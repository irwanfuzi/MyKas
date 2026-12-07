import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Landmark,
  Plus,
  ReceiptText,
  Smartphone,
  Trash2,
  TrendingUp,
  Wallet
} from 'lucide-react';
import MkBottomNavBar, { MainTabKey } from './components/MkBottomNavBar';
import MkPullToRefresh from './components/MkPullToRefresh';
import BottomSheet from './components/BottomSheet';
import ManageWalletSheet from './components/ManageWalletSheet';
import BerandaPage from './pages/beranda/BerandaPage';
import CatatPage, { TransactionTypeKey } from './pages/catat/CatatPage';
import AnalisisPage from './pages/analisis/AnalisisPage';
import RiwayatPage from './pages/riwayat/RiwayatPage';
import ProfilPage, { UserProfileData } from './pages/profil/ProfilPage';
import NotifikasiPage from './pages/notifikasi/NotifikasiPage';
import LockScreen from './pages/auth/LockScreen';
import LoginPage from './pages/auth/LoginPage';
import { LANGUAGE_OPTIONS, useAppLanguage } from './lib/language';
import {
  readContextPreference,
  triggerHaptic,
  writeContextPreference
} from './lib/context';
import {
  buildInitialMyKasNotifications,
  countUnreadNotifications,
  evaluateSystemNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead
} from './lib/notifications';
import {
  createAtomicTransaction,
  deleteAtomicTransaction,
  isFirebaseConfigured,
  logoutMyKas,
  removeCustomWallet,
  saveMonthlyBudget,
  subscribeAuthUser,
  subscribeMonthlyBudget,
  subscribeUserProfile,
  subscribeUserTransactions,
  subscribeUserWallets,
  updateUserProfileData,
  upsertUserWallet
} from './lib/firebase';
import {
  MonthlyBudgetPlan,
  MyKasNotification,
  MyKasTransaction,
  MyKasWallet,
  NewTransactionInput,
  WalletKind
} from './types/finance';

export type SubpageRoute =
  | { id: 'transaction-detail'; transactionId: string }
  | { id: 'wallet-detail'; walletId: string }
  | { id: 'wallets-all' }
  | { id: 'notifications' }
  | null;

interface OverlayHandler {
  id: string;
  close: () => void;
}

const LOCAL_FALLBACK_WALLETS: MyKasWallet[] = [
  {
    id: 'wallet-bca',
    name: 'BCA',
    kind: 'bank',
    balance: 5000000,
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
    iconKey: 'cash',
    order: 3,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z'
  }
];

const LOCAL_DEFAULT_PROFILE: UserProfileData = {
  fullName: 'Budi Santoso',
  username: 'budisantoso',
  email: 'budi.santoso@mykas.id',
  memberId: 'MK-2026-0841',
  avatarDataUrl: null
};

export default function App() {
  const { language, setLanguage, t } = useAppLanguage();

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
    )
  );

  // State Navigasi Utama
  const [activeTab, setActiveTab] = useState<MainTabKey>('beranda');
  const [tabHistory, setTabHistory] = useState<MainTabKey[]>(['beranda']);
  const [subpage, setSubpage] = useState<SubpageRoute>(null);
  const [catatInitialType, setCatatInitialType] =
    useState<TransactionTypeKey>('expense');

  // State Lock Screen
  const [isLocked, setIsLocked] = useState<boolean>(() =>
    readContextPreference<boolean>('pin_lock_enabled', false)
  );

  // Bottom Sheet Pemilih Bahasa di Top Header
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);

  // Deteksi Konteks Desktop vs Mobile + PWA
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

  const isNotificationsSubpage = subpage?.id === 'notifications';
  const isSubpageOpen = subpage !== null;
  const isBerandaRoot =
    authReady &&
    !(isFirebaseConfigured && !firebaseUser && !offlineDemoMode) &&
    !isLocked &&
    !isSubpageOpen &&
    activeTab === 'beranda';

  // Sinkronkan theme-color & warna dasar html/body agar bebas garis putih di status bar
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const topColor =
      isBerandaRoot || isNotificationsSubpage ? '#730217' : '#FAFAFA';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', topColor);
    }
    document.documentElement.style.backgroundColor = topColor;
    document.body.style.backgroundColor = topColor;
  }, [isBerandaRoot, isNotificationsSubpage]);

  // Simpan notifikasi secara persisten & evaluasi aturan ambang anggaran (dengan deduplikasi)
  useEffect(() => {
    setNotifications((prev) => {
      const evaluated = evaluateSystemNotifications({
        existing: prev,
        transactions,
        monthlyBudget,
        syncStatus: 'idle'
      });
      writeContextPreference('mykas_notifications_v1', evaluated);
      return evaluated;
    });
  }, [transactions, monthlyBudget]);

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

  const handleDeleteNotifications = useCallback(
    (notificationIds: string[]): MyKasNotification[] => {
      const idSet = new Set(notificationIds);
      const removedItems = notifications.filter((item) => idSet.has(item.id));
      if (removedItems.length === 0) return [];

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

    const unsubscribe = subscribeAuthUser((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setOfflineDemoMode(false);
        writeContextPreference('offline_demo_mode', false);
      }
    });

    return () => unsubscribe();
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
      if (cloudWallets.length > 0) {
        setWallets(cloudWallets);
      }
    });

    const unsubTx = subscribeUserTransactions(uid, (cloudTx) => {
      setTransactions(cloudTx);
    });

    const unsubBudget = subscribeMonthlyBudget(
      uid,
      currentPeriodKey,
      (plan) => {
        setMonthlyBudget(plan);
      }
    );

    return () => {
      unsubProfile();
      unsubWallets();
      unsubTx();
      unsubBudget();
    };
  }, [firebaseUser, currentPeriodKey]);

  // Handler Simpan Transaksi (tidak memicu notifikasi rutin agar tidak spam)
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
        toWalletId: input.toWalletId,
        toWalletName: input.toWalletName,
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

  // Handler Hapus Transaksi (tidak memicu notifikasi rutin)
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
    }) => {
      const nextOrder = wallets.length + 1;

      if (firebaseUser) {
        await upsertUserWallet(firebaseUser.uid, {
          ...params,
          order: nextOrder
        });
        return;
      }

      const nowIso = new Date().toISOString();
      setWallets((prev) => {
        let next: MyKasWallet[];
        if (params.id) {
          next = prev.map((w) =>
            w.id === params.id
              ? {
                  ...w,
                  name: params.name,
                  kind: params.kind,
                  iconKey: params.kind,
                  balance: Math.max(0, Math.round(params.balance)),
                  updatedAt: nowIso
                }
              : w
          );
        } else {
          const newWallet: MyKasWallet = {
            id: `wallet-${Date.now()}`,
            name: params.name,
            kind: params.kind,
            iconKey: params.kind,
            balance: Math.max(0, Math.round(params.balance)),
            order: nextOrder,
            createdAt: nowIso,
            updatedAt: nowIso
          };
          next = [...prev, newWallet];
        }
        writeContextPreference('local_wallets_v1', next);
        return next;
      });
    },
    [firebaseUser, wallets.length]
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

  // Handler Simpan Batas Anggaran Bulanan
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

  // Registri overlay aktif untuk urutan prioritas Back Navigation
  const overlayStackRef = useRef<OverlayHandler[]>([]);

  const registerOverlay = useCallback((id: string, closeFn: () => void) => {
    overlayStackRef.current = [
      ...overlayStackRef.current.filter((item) => item.id !== id),
      { id, close: closeFn }
    ];
  }, []);

  const unregisterOverlay = useCallback((id: string) => {
    overlayStackRef.current = overlayStackRef.current.filter(
      (item) => item.id !== id
    );
  }, []);

  const pushGuardHistory = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.pushState({ mykasShell: true }, '');
    }
  }, []);

  const handleOverlayOpenChange = useCallback(
    (overlayId: string, isOpen: boolean, closeFn: () => void) => {
      if (isOpen) {
        pushGuardHistory();
        registerOverlay(overlayId, closeFn);
      } else {
        unregisterOverlay(overlayId);
      }
    },
    [pushGuardHistory, registerOverlay, unregisterOverlay]
  );

  useEffect(() => {
    if (languageSheetOpen) {
      registerOverlay('shell-language-sheet', () =>
        setLanguageSheetOpen(false)
      );
    } else {
      unregisterOverlay('shell-language-sheet');
    }
  }, [languageSheetOpen, registerOverlay, unregisterOverlay]);

  const handleUnifiedBack = useCallback((): boolean => {
    if (overlayStackRef.current.length > 0) {
      const topOverlay =
        overlayStackRef.current[overlayStackRef.current.length - 1];
      triggerHaptic(8);
      topOverlay.close();
      return true;
    }

    if (subpage !== null) {
      triggerHaptic(10);
      setSubpage(null);
      return true;
    }

    if (tabHistory.length > 1) {
      triggerHaptic(10);
      const nextHistory = tabHistory.slice(0, -1);
      const prevTab = nextHistory[nextHistory.length - 1];
      setTabHistory(nextHistory);
      setActiveTab(prevTab);
      return true;
    }

    return false;
  }, [subpage, tabHistory]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.history.replaceState({ mykasShell: true }, '');

    const onPopState = () => {
      const handled = handleUnifiedBack();
      if (handled) {
        window.history.pushState({ mykasShell: true }, '');
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleUnifiedBack]);

  const handleSelectTab = useCallback(
    (nextTab: MainTabKey) => {
      if (subpage !== null) {
        setSubpage(null);
      }
      if (nextTab === activeTab) return;
      pushGuardHistory();
      setActiveTab(nextTab);
      setTabHistory((prev) => [...prev, nextTab]);
    },
    [activeTab, pushGuardHistory, subpage]
  );

  const openSubpage = useCallback(
    (route: Exclude<SubpageRoute, null>) => {
      triggerHaptic(10);
      pushGuardHistory();
      setSubpage(route);
    },
    [pushGuardHistory]
  );

  const edgeSwipeStartX = useRef<number | null>(null);
  const edgeSwipeStartY = useRef<number | null>(null);

  const handleShellTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const x = e.touches[0].clientX;
    if (x <= 28) {
      edgeSwipeStartX.current = x;
      edgeSwipeStartY.current = e.touches[0].clientY;
    } else {
      edgeSwipeStartX.current = null;
      edgeSwipeStartY.current = null;
    }
  };

  const handleShellTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (edgeSwipeStartX.current === null || edgeSwipeStartY.current === null) {
      return;
    }
    const touch = e.changedTouches[0];
    const dx = touch.clientX - edgeSwipeStartX.current;
    const dy = Math.abs(touch.clientY - edgeSwipeStartY.current);

    edgeSwipeStartX.current = null;
    edgeSwipeStartY.current = null;

    if (dx > 64 && dy < 48) {
      handleUnifiedBack();
    }
  };

  /* Splash Loading Maskot MyKas */
  if (!authReady) {
    return (
      <div className="min-h-dvh w-full bg-[#FAFAFA] flex items-center justify-center px-[calc(24*var(--u))] select-none">
        <div className="flex flex-col items-center gap-[calc(12*var(--u))]">
          <img
            src="/images/mykas/mascot/mascot-full.png"
            alt="MyKas"
            draggable={false}
            className="w-[calc(112*var(--u))] h-[calc(112*var(--u))] object-contain pointer-events-none animate-mk-breathe"
          />

          <div className="w-[calc(116*var(--u))] h-[calc(3.5*var(--u))] rounded-full bg-[#730217]/10 overflow-hidden">
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#730217] to-[#F28C0F] animate-mk-indeterminate" />
          </div>

          <p className="text-[calc(12*var(--u))] font-medium text-[#64748B] tracking-[-0.01em]">
            {language === 'id' ? 'Menyiapkan MyKas...' : 'Preparing MyKas...'}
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

  if (isNotificationsSubpage) {
    return (
      <NotifikasiPage
        notifications={notifications}
        isDesktop={isDesktopViewport}
        onBack={handleUnifiedBack}
        onMarkAsRead={handleMarkNotificationAsRead}
        onMarkAllAsRead={handleMarkAllNotificationsAsRead}
        onDeleteNotifications={handleDeleteNotifications}
        onRestoreNotifications={handleRestoreNotifications}
      />
    );
  }

  const getHeaderTitle = (): string => {
    if (subpage) {
      switch (subpage.id) {
        case 'wallets-all':
        case 'wallet-detail':
          return language === 'id' ? 'Kelola Wallet' : 'Manage Wallets';
        case 'transaction-detail':
          return language === 'id' ? 'Detail Transaksi' : 'Transaction Detail';
      }
    }

    switch (activeTab) {
      case 'beranda':
        return t.appName;
      case 'catat':
        return t.catat.title;
      case 'analisis':
        return language === 'id' ? 'Budget & Analisis' : 'Budget & Analytics';
      case 'riwayat':
        return t.riwayat.title;
      case 'profil':
        return t.profil.title;
    }
  };

  return (
    <div
      onTouchStart={handleShellTouchStart}
      onTouchEnd={handleShellTouchEnd}
      onContextMenu={(e) => e.preventDefault()}
      className="min-h-dvh w-full bg-[#FAFAFA] text-[#0F172A] flex justify-center overscroll-y-none"
    >
      <div
        style={{
          paddingTop: isBerandaRoot
            ? '0px'
            : 'calc(16 * var(--u) + var(--sat))',
          paddingBottom: isSubpageOpen
            ? 'calc(24 * var(--u) + var(--sab))'
            : 'calc(88 * var(--u) + var(--sab))'
        }}
        className={`w-full max-w-[680px] flex flex-col ${
          isBerandaRoot ? '' : 'px-[calc(16*var(--u))]'
        }`}
      >
        {!isBerandaRoot && (
          <header className="flex items-center justify-between gap-[calc(12*var(--u))] pb-[calc(14*var(--u))]">
            <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
              {isSubpageOpen ? (
                <button
                  type="button"
                  onClick={handleUnifiedBack}
                  aria-label={language === 'id' ? 'Kembali' : 'Back'}
                  className="w-[calc(35*var(--u))] h-[calc(35*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center justify-center text-[#0F172A] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                >
                  <ArrowLeft className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                </button>
              ) : (
                <img
                  src="/images/mykas/logo/logo_mykas.png"
                  alt="MyKas"
                  draggable={false}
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
                pushGuardHistory();
                setLanguageSheetOpen(true);
              }}
              className="h-[calc(33*var(--u))] px-[calc(10*var(--u))] rounded-[calc(8*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center gap-[calc(6*var(--u))] text-[calc(11.5*var(--u))] font-semibold text-[#0F172A] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
            >
              <img
                src={
                  language === 'id'
                    ? '/images/mykas/bahasa/bahasa-indonesia.png'
                    : '/images/mykas/bahasa/bahasa-inggris.png'
                }
                alt={language.toUpperCase()}
                draggable={false}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] rounded-full object-cover pointer-events-none"
              />
              <span>{language.toUpperCase()}</span>
            </button>
          </header>
        )}

        <main
          key={`${activeTab}-${subpage?.id || 'root'}`}
          className={isBerandaRoot ? 'flex-1' : 'animate-mk-enter flex-1'}
        >
          {isSubpageOpen ? (
            <SubpageView
              subpage={subpage}
              wallets={wallets}
              transactions={transactions}
              language={language}
              onBack={handleUnifiedBack}
              onSaveWallet={handleSaveWallet}
              onDeleteWallet={handleDeleteWallet}
              onOverlayOpenChange={handleOverlayOpenChange}
            />
          ) : activeTab === 'beranda' ? (
            <BerandaPage
              userName={profileData.fullName}
              wallets={wallets}
              transactions={transactions}
              monthlyBudget={monthlyBudget}
              unreadNotifications={unreadNotificationsCount}
              onNavigateTab={(tab) => {
                if (tab === 'catat') setCatatInitialType('expense');
                handleSelectTab(tab);
              }}
              onTriggerQuickAction={(actionId) => {
                if (actionId === 'record_income') {
                  setCatatInitialType('income');
                  handleSelectTab('catat');
                } else if (actionId === 'transfer_wallet') {
                  setCatatInitialType('transfer');
                  handleSelectTab('catat');
                } else if (
                  actionId === 'record_transaction' ||
                  actionId === 'record_expense' ||
                  actionId === 'pay_bills' ||
                  actionId === 'scan_receipt' ||
                  actionId === 'recurring_transaction'
                ) {
                  setCatatInitialType('expense');
                  handleSelectTab('catat');
                } else if (actionId === 'manage_wallets') {
                  openSubpage({ id: 'wallets-all' });
                } else if (actionId === 'manage_categories') {
                  handleSelectTab('profil');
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
              onOverlayOpenChange={handleOverlayOpenChange}
            />
          ) : activeTab === 'catat' ? (
            <CatatPage
              initialType={catatInitialType}
              wallets={wallets}
              onSubmitTransaction={handleCreateTransaction}
              onDoneNavigate={() => handleSelectTab('beranda')}
              onOverlayOpenChange={handleOverlayOpenChange}
            />
          ) : activeTab === 'analisis' ? (
            <MkPullToRefresh>
              {({ isRefreshing }) => (
                <AnalisisPage
                  transactions={transactions}
                  monthlyBudget={monthlyBudget}
                  isRefreshing={isRefreshing}
                  onSaveBudgetLimit={handleSaveBudgetLimit}
                  onOverlayOpenChange={handleOverlayOpenChange}
                />
              )}
            </MkPullToRefresh>
          ) : activeTab === 'riwayat' ? (
            <MkPullToRefresh>
              {({ isRefreshing }) => (
                <RiwayatPage
                  transactions={transactions}
                  isRefreshing={isRefreshing}
                  onDeleteTransaction={handleDeleteTransaction}
                  onSelectTransaction={(transactionId) =>
                    openSubpage({ id: 'transaction-detail', transactionId })
                  }
                  onOverlayOpenChange={handleOverlayOpenChange}
                />
              )}
            </MkPullToRefresh>
          ) : (
            <ProfilPage
              profileData={profileData}
              isCloudAuthenticated={Boolean(firebaseUser)}
              onSaveProfile={handleSaveProfile}
              onLockNow={() => setIsLocked(true)}
              onLogout={async () => {
                await logoutMyKas();
                setOfflineDemoMode(false);
                writeContextPreference('offline_demo_mode', false);
              }}
              onRequestLogin={() => {
                setOfflineDemoMode(false);
                writeContextPreference('offline_demo_mode', false);
              }}
              onOverlayOpenChange={handleOverlayOpenChange}
            />
          )}
        </main>
      </div>

      <MkBottomNavBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'catat') setCatatInitialType('expense');
          handleSelectTab(tab);
        }}
        hidden={isSubpageOpen}
      />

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
                className={`w-full p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-between transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] ${
                  active ? 'bg-[#730217]/[0.07]' : 'bg-[#FAFAFA]'
                }`}
              >
                <div className="flex items-center gap-[calc(12*var(--u))]">
                  <img
                    src={opt.flagSrc}
                    alt={opt.label}
                    draggable={false}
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
  );
}

interface SubpageViewProps {
  subpage: Exclude<SubpageRoute, null>;
  wallets: MyKasWallet[];
  transactions: MyKasTransaction[];
  language: 'id' | 'en';
  onBack: () => void;
  onSaveWallet: (params: {
    id?: string;
    name: string;
    kind: WalletKind;
    balance: number;
  }) => Promise<void>;
  onDeleteWallet: (walletId: string) => Promise<void>;
  onOverlayOpenChange: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const SubpageView: React.FC<SubpageViewProps> = ({
  subpage,
  wallets,
  transactions,
  language,
  onBack,
  onSaveWallet,
  onDeleteWallet,
  onOverlayOpenChange
}) => {
  const { t } = useAppLanguage();
  const [walletFormOpen, setWalletFormOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<MyKasWallet | null>(null);
  const [pendingDeleteWallet, setPendingDeleteWallet] =
    useState<MyKasWallet | null>(null);
  const [deletingWallet, setDeletingWallet] = useState(false);

  const formatIDR = (val: number) =>
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val);

  if (!subpage || subpage.id === 'notifications') {
    return null;
  }

  if (subpage.id === 'wallets-all' || subpage.id === 'wallet-detail') {
    const totalAllWallets = wallets.reduce((acc, w) => acc + w.balance, 0);

    const openWalletForm = (target: MyKasWallet | null) => {
      triggerHaptic(10);
      setEditingWallet(target);
      setWalletFormOpen(true);
      onOverlayOpenChange('manage-wallet-sheet', true, () =>
        setWalletFormOpen(false)
      );
    };

    const closeWalletForm = () => {
      setWalletFormOpen(false);
      onOverlayOpenChange('manage-wallet-sheet', false, () =>
        setWalletFormOpen(false)
      );
    };

    const openDeleteWalletConfirm = (w: MyKasWallet) => {
      triggerHaptic(12);
      setPendingDeleteWallet(w);
      onOverlayOpenChange('delete-wallet-sheet', true, () =>
        setPendingDeleteWallet(null)
      );
    };

    const closeDeleteWalletConfirm = () => {
      setPendingDeleteWallet(null);
      onOverlayOpenChange('delete-wallet-sheet', false, () =>
        setPendingDeleteWallet(null)
      );
    };

    return (
      <div className="space-y-[calc(12*var(--u))]">
        {/* Kartu Ringkasan Total Saldo Semua Wallet */}
        <div className="bg-[#730217] text-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(16*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]">
          <div className="min-w-0">
            <p className="text-[calc(11.5*var(--u))] font-normal text-white/85">
              {language === 'id'
                ? `Total Saldo (${wallets.length} Wallet)`
                : `Total Balance (${wallets.length} Wallets)`}
            </p>
            <p className="text-[calc(21*var(--u))] font-bold tracking-[-0.02em] mt-[calc(2*var(--u))] truncate tabular-nums">
              {formatIDR(totalAllWallets)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => openWalletForm(null)}
            className="h-[calc(36*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-white text-[#730217] text-[calc(12*var(--u))] font-semibold flex items-center gap-[calc(5*var(--u))] shrink-0 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
          >
            <Plus className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]" />
            <span>{language === 'id' ? 'Tambah' : 'Add'}</span>
          </button>
        </div>

        {/* Daftar Wallet */}
        <div className="space-y-[calc(8*var(--u))]">
          {wallets.map((w) => {
            const IconComp =
              w.kind === 'bank'
                ? Landmark
                : w.kind === 'ewallet'
                  ? Smartphone
                  : w.kind === 'investment'
                    ? TrendingUp
                    : Wallet;
            const highlighted =
              subpage.id === 'wallet-detail' && subpage.walletId === w.id;

            return (
              <div
                key={w.id}
                className={`bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(13.5*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] ${
                  highlighted ? 'ring-1 ring-[#730217]' : ''
                }`}
              >
                <div className="flex items-center gap-[calc(11*var(--u))] min-w-0">
                  <span className="w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217]/10 text-[#730217] flex items-center justify-center shrink-0">
                    <IconComp className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[calc(14*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] truncate">
                      {w.name}
                    </p>
                    <p className="text-[calc(13*var(--u))] font-semibold text-[#730217] mt-[calc(1.5*var(--u))] truncate tabular-nums">
                      {formatIDR(w.balance)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
                  <button
                    type="button"
                    onClick={() => openWalletForm(w)}
                    aria-label={t.common.edit}
                    className="w-[calc(33*var(--u))] h-[calc(33*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#0F172A] flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                  >
                    <Edit3 className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
                  </button>

                  {wallets.length > 1 && (
                    <button
                      type="button"
                      onClick={() => openDeleteWalletConfirm(w)}
                      aria-label={t.common.delete}
                      className="w-[calc(33*var(--u))] h-[calc(33*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#64748B] hover:text-[#BF0B2C] flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                    >
                      <Trash2 className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Sheet Tambah / Edit Wallet */}
        <ManageWalletSheet
          open={walletFormOpen}
          onClose={closeWalletForm}
          editingWallet={editingWallet}
          onSave={onSaveWallet}
        />

        {/* Bottom Sheet Konfirmasi Hapus Wallet */}
        <BottomSheet
          open={pendingDeleteWallet !== null}
          onClose={closeDeleteWalletConfirm}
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
                  onClick={closeDeleteWalletConfirm}
                  className="flex-1 h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#0F172A] text-[calc(13*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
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
                      closeDeleteWalletConfirm();
                    } finally {
                      setDeletingWallet(false);
                    }
                  }}
                  className="flex-1 h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold disabled:opacity-50 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
                >
                  {deletingWallet ? t.common.loading : t.common.delete}
                </button>
              </div>
            </div>
          )}
        </BottomSheet>
      </div>
    );
  }

  const matchedTx = transactions.find((tItem) => tItem.id === subpage.transactionId);

  return (
    <section className="bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(18*var(--u))] space-y-[calc(14*var(--u))]">
      <div className="flex items-center gap-[calc(10*var(--u))] text-[#059669]">
        <CheckCircle2 className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]" />
        <span className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A]">
          {matchedTx
            ? matchedTx.categoryLabel[language]
            : language === 'id'
              ? 'Detail Transaksi'
              : 'Transaction Detail'}
        </span>
      </div>

      {matchedTx ? (
        <div className="p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))]">
          <div className="flex justify-between gap-[calc(10*var(--u))]">
            <span className="text-[#64748B]">
              {language === 'id' ? 'Nominal' : 'Amount'}
            </span>
            <span className="font-semibold text-[#0F172A] tabular-nums">
              {formatIDR(matchedTx.amount)}
            </span>
          </div>
          <div className="flex justify-between gap-[calc(10*var(--u))]">
            <span className="text-[#64748B]">Wallet</span>
            <span className="font-semibold text-[#0F172A]">
              {matchedTx.type === 'transfer' && matchedTx.toWalletName
                ? `${matchedTx.walletName} → ${matchedTx.toWalletName}`
                : matchedTx.walletName}
            </span>
          </div>
          <div className="flex justify-between gap-[calc(10*var(--u))]">
            <span className="text-[#64748B]">
              {language === 'id' ? 'Tanggal' : 'Date'}
            </span>
            <span className="font-semibold text-[#0F172A] tabular-nums">
              {matchedTx.dateISO}
            </span>
          </div>
          {matchedTx.note && (
            <div className="flex justify-between gap-[calc(10*var(--u))]">
              <span className="text-[#64748B]">
                {language === 'id' ? 'Catatan' : 'Note'}
              </span>
              <span className="font-semibold text-[#0F172A] text-right">
                {matchedTx.note}
              </span>
            </div>
          )}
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
        className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
      >
        {language === 'id' ? 'Kembali' : 'Back'}
      </button>
    </section>
  );
};
