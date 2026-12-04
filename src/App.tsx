import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Landmark,
  ReceiptText,
  Smartphone,
  Wallet
} from 'lucide-react';
import MkBottomNavBar, { MainTabKey } from './components/MkBottomNavBar';
import BottomSheet from './components/BottomSheet';
import BerandaPage from './pages/beranda/BerandaPage';
import CatatPage, { TransactionTypeKey } from './pages/catat/CatatPage';
import AnalisisPage from './pages/analisis/AnalisisPage';
import RiwayatPage from './pages/riwayat/RiwayatPage';
import ProfilPage, { UserProfileData } from './pages/profil/ProfilPage';
import LockScreen from './pages/auth/LockScreen';
import { LANGUAGE_OPTIONS, useAppLanguage } from './lib/language';
import {
  readContextPreference,
  triggerHaptic
} from './lib/context';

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

export default function App() {
  const { language, setLanguage, t } = useAppLanguage();

  // State tab utama & stack navigasi untuk sinkronisasi 100% tombol back / swipe-back / hardware back
  const [activeTab, setActiveTab] = useState<MainTabKey>('beranda');
  const [tabHistory, setTabHistory] = useState<MainTabKey[]>(['beranda']);
  const [subpage, setSubpage] = useState<SubpageRoute>(null);
  const [catatInitialType, setCatatInitialType] =
    useState<TransactionTypeKey>('expense');

  // Data profil pengguna tersinkronisasi untuk sapaan Beranda
  const [userName, setUserName] = useState<string>(() => {
    const saved = readContextPreference<UserProfileData | null>(
      'user_profile_data',
      null
    );
    return saved?.fullName || 'Budi Santoso';
  });

  // State Lock Screen
  const [isLocked, setIsLocked] = useState<boolean>(() =>
    readContextPreference<boolean>('pin_lock_enabled', false)
  );

  // Bottom Sheet Pemilih Bahasa di Top Header
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);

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

  // Sinkronisasi Navigasi Kembali 100% (Top Back, Edge Swipe-Back, & Hardware/Browser Back)
  const handleUnifiedBack = useCallback((): boolean => {
    // Prioritas 1: Tutup overlay / Bottom Sheet paling atas terlebih dahulu
    if (overlayStackRef.current.length > 0) {
      const topOverlay =
        overlayStackRef.current[overlayStackRef.current.length - 1];
      triggerHaptic(8);
      topOverlay.close();
      return true;
    }

    // Prioritas 2: Mundur dari subpage ke halaman induknya
    if (subpage !== null) {
      triggerHaptic(10);
      setSubpage(null);
      return true;
    }

    // Prioritas 3: Mundur satu tingkat riwayat tab tanpa langsung keluar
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

  // Edge Swipe-Back dari tepi kiri layar (<= 28px)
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

  if (isLocked) {
    return <LockScreen onUnlock={() => setIsLocked(false)} />;
  }

  const isSubpageOpen = subpage !== null;
  const isBerandaRoot = !isSubpageOpen && activeTab === 'beranda';

  const getHeaderTitle = (): string => {
    if (subpage) {
      switch (subpage.id) {
        case 'notifications':
          return language === 'id' ? 'Notifikasi' : 'Notifications';
        case 'wallets-all':
        case 'wallet-detail':
          return language === 'id' ? 'Rincian Wallet' : 'Wallet Breakdown';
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
      className="min-h-dvh w-full bg-[#F2F2F2] text-[#0F172A] flex justify-center"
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
        {/* Top App Bar untuk tab selain Beranda dan seluruh Subpage */}
        {!isBerandaRoot && (
          <header className="flex items-center justify-between gap-[calc(12*var(--u))] pb-[calc(16*var(--u))]">
            <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
              {isSubpageOpen ? (
                <button
                  type="button"
                  onClick={handleUnifiedBack}
                  aria-label={language === 'id' ? 'Kembali' : 'Back'}
                  className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center text-[#0F172A] transition-transform duration-200 active:scale-90"
                >
                  <ArrowLeft className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]" />
                </button>
              ) : (
                <img
                  src="/images/mykas/logo/logo_mykas.png"
                  alt="MyKas"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(9*var(--u))] object-contain shrink-0"
                />
              )}

              <h1 className="text-[calc(18*var(--u))] font-bold text-[#0F172A] leading-tight truncate">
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
              className="h-[calc(34*var(--u))] px-[calc(10*var(--u))] rounded-full bg-white border border-[#E2E8F0] flex items-center gap-[calc(6*var(--u))] text-[calc(12*var(--u))] font-semibold text-[#0F172A] transition-transform duration-200 active:scale-95"
            >
              <img
                src={
                  language === 'id'
                    ? '/images/mykas/bahasa/bahasa-indonesia.png'
                    : '/images/mykas/bahasa/bahasa-inggris.png'
                }
                alt={language.toUpperCase()}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] rounded-full object-cover"
              />
              <span>{language.toUpperCase()}</span>
            </button>
          </header>
        )}

        {/* Main Content View */}
        <main
          key={`${activeTab}-${subpage?.id || 'root'}`}
          className="animate-mk-enter flex-1"
        >
          {isSubpageOpen ? (
            <SubpageView
              subpage={subpage}
              language={language}
              onBack={handleUnifiedBack}
            />
          ) : activeTab === 'beranda' ? (
            <BerandaPage
              userName={userName}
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
                  actionId === 'pay_bills'
                ) {
                  setCatatInitialType('expense');
                  handleSelectTab('catat');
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
              onOverlayOpenChange={handleOverlayOpenChange}
            />
          ) : activeTab === 'catat' ? (
            <CatatPage
              initialType={catatInitialType}
              onDoneNavigate={() => handleSelectTab('beranda')}
              onOverlayOpenChange={handleOverlayOpenChange}
            />
          ) : activeTab === 'analisis' ? (
            <AnalisisPage onOverlayOpenChange={handleOverlayOpenChange} />
          ) : activeTab === 'riwayat' ? (
            <RiwayatPage
              onSelectTransaction={(transactionId) =>
                openSubpage({ id: 'transaction-detail', transactionId })
              }
              onOverlayOpenChange={handleOverlayOpenChange}
            />
          ) : (
            <ProfilPage
              onLockNow={() => setIsLocked(true)}
              onProfileUpdated={(updated) => setUserName(updated.fullName)}
              onOverlayOpenChange={handleOverlayOpenChange}
            />
          )}
        </main>
      </div>

      {/* Bottom Navigation Bar (Otomatis sembunyi saat subpage terbuka) */}
      <MkBottomNavBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'catat') setCatatInitialType('expense');
          handleSelectTab(tab);
        }}
        hidden={isSubpageOpen}
      />

      {/* Bottom Sheet Pemilih Bahasa di Header */}
      <BottomSheet
        open={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}
        title={t.profil.selectLanguage}
      >
        <div className="space-y-[calc(10*var(--u))]">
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
                className={`w-full p-[calc(14*var(--u))] rounded-[calc(14*var(--u))] border flex items-center justify-between transition-transform active:scale-[0.99] ${
                  active
                    ? 'border-[#276BF2] bg-[#276BF2]/[0.05]'
                    : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <div className="flex items-center gap-[calc(12*var(--u))]">
                  <img
                    src={opt.flagSrc}
                    alt={opt.label}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-full object-cover border border-[#E2E8F0]"
                  />
                  <div className="text-left">
                    <p className="text-[calc(14*var(--u))] font-semibold text-[#0F172A]">
                      {opt.label}
                    </p>
                    <p className="text-[calc(12*var(--u))] text-[#64748B]">
                      {opt.nativeLabel}
                    </p>
                  </div>
                </div>

                <span
                  className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full border-2 flex items-center justify-center ${
                    active ? 'border-[#276BF2]' : 'border-[#CBD5E1]'
                  }`}
                >
                  {active && (
                    <span className="w-[calc(10*var(--u))] h-[calc(10*var(--u))] rounded-full bg-[#276BF2]" />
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

/* Subpage Views (Navbar otomatis disembunyikan saat subpage ini terbuka) */
interface SubpageViewProps {
  subpage: Exclude<SubpageRoute, null>;
  language: 'id' | 'en';
  onBack: () => void;
}

const SubpageView: React.FC<SubpageViewProps> = ({
  subpage,
  language,
  onBack
}) => {
  if (subpage.id === 'notifications') {
    const notifications = [
      {
        id: 'n1',
        title:
          language === 'id'
            ? 'Anggaran Bulan Ini Mencapai 87%'
            : 'Monthly Budget Reached 87%',
        desc:
          language === 'id'
            ? 'Sisa anggaran Rp1.580.000 untuk bulan Desember 2026.'
            : 'Remaining budget Rp1,580,000 for December 2026.',
        time: '10m'
      },
      {
        id: 'n2',
        title:
          language === 'id'
            ? 'Pemasukan Gaji Tercatat'
            : 'Salary Income Recorded',
        desc:
          language === 'id'
            ? 'Saldo BCA bertambah +Rp5.000.000.'
            : 'BCA balance increased by +Rp5,000,000.',
        time: '1d'
      }
    ];

    return (
      <div className="space-y-[calc(10*var(--u))]">
        {notifications.map((item) => (
          <div
            key={item.id}
            className="bg-white rounded-[calc(18*var(--u))] p-[calc(16*var(--u))] border border-[#E2E8F0] flex items-start gap-[calc(12*var(--u))]"
          >
            <span className="w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-[calc(12*var(--u))] bg-[#276BF2]/10 text-[#276BF2] flex items-center justify-center shrink-0">
              <Bell className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]" />
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
                <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A] truncate">
                  {item.title}
                </p>
                <span className="text-[calc(11*var(--u))] text-[#94A3B8] shrink-0">
                  {item.time}
                </span>
              </div>
              <p className="text-[calc(12.5*var(--u))] text-[#64748B] mt-[calc(3*var(--u))]">
                {item.desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (subpage.id === 'wallets-all' || subpage.id === 'wallet-detail') {
    const wallets = [
      { id: 'wallet-bca', name: 'BCA', balance: 'Rp5.000.000', Icon: Landmark },
      { id: 'wallet-gopay', name: 'GoPay', balance: 'Rp3.250.000', Icon: Smartphone },
      {
        id: 'wallet-cash',
        name: language === 'id' ? 'Dompet Tunai' : 'Cash Wallet',
        balance: 'Rp4.330.000',
        Icon: Wallet
      }
    ];

    return (
      <div className="space-y-[calc(12*var(--u))]">
        {wallets.map((w) => {
          const IconComp = w.Icon;
          const highlighted =
            subpage.id === 'wallet-detail' && subpage.walletId === w.id;
          return (
            <div
              key={w.id}
              className={`bg-white rounded-[calc(18*var(--u))] p-[calc(16*var(--u))] border flex items-center justify-between ${
                highlighted ? 'border-[#276BF2]' : 'border-[#E2E8F0]'
              }`}
            >
              <div className="flex items-center gap-[calc(12*var(--u))]">
                <span className="w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-[calc(12*var(--u))] bg-[#276BF2]/10 text-[#276BF2] flex items-center justify-center">
                  <IconComp className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]" />
                </span>
                <div>
                  <p className="text-[calc(14.5*var(--u))] font-bold text-[#0F172A]">
                    {w.name}
                  </p>
                  <p className="text-[calc(12*var(--u))] text-[#64748B]">
                    {language === 'id' ? 'Aktif' : 'Active'}
                  </p>
                </div>
              </div>
              <p className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
                {w.balance}
              </p>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <section className="bg-white rounded-[calc(20*var(--u))] p-[calc(20*var(--u))] border border-[#E2E8F0] space-y-[calc(14*var(--u))]">
      <div className="flex items-center gap-[calc(10*var(--u))] text-[#059669]">
        <CheckCircle2 className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]" />
        <span className="text-[calc(14.5*var(--u))] font-bold text-[#0F172A]">
          {language === 'id' ? 'Transaksi Terverifikasi' : 'Verified Transaction'}
        </span>
      </div>
      <div className="p-[calc(14*var(--u))] rounded-[calc(14*var(--u))] bg-[#F2F2F2] flex items-center justify-between text-[calc(13*var(--u))]">
        <span className="text-[#64748B] flex items-center gap-[calc(6*var(--u))]">
          <ReceiptText className="w-[calc(15*var(--u))] h-[calc(15*var(--u))]" />
          <span>ID</span>
        </span>
        <span className="font-bold text-[#0F172A]">{subpage.transactionId}</span>
      </div>
      <button
        type="button"
        onClick={onBack}
        className="w-full h-[calc(44*var(--u))] rounded-[calc(12*var(--u))] bg-[#276BF2] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
      >
        {language === 'id' ? 'Kembali' : 'Back'}
      </button>
    </section>
  );
};
