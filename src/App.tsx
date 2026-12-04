import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet
} from 'lucide-react';
import MkBottomNavBar, { MainTabKey } from './components/MkBottomNavBar';
import BottomSheet from './components/BottomSheet';
import {
  LANGUAGE_OPTIONS,
  useAppLanguage
} from './lib/language';
import {
  readContextPreference,
  triggerHaptic,
  useDisplayContext,
  writeContextPreference
} from './lib/context';

export type SubpageRoute =
  | { id: 'transaction-detail'; transactionId: string }
  | { id: 'security-settings' }
  | { id: 'wallet-detail'; walletId: string }
  | { id: 'notifications' }
  | null;

interface OverlayHandler {
  id: string;
  close: () => void;
}

export default function App() {
  const { language, setLanguage, t } = useAppLanguage();
  const { context, isPWA } = useDisplayContext();

  // State tab utama & stack navigasi untuk sinkronisasi 100% tombol back / swipe-back / hardware back
  const [activeTab, setActiveTab] = useState<MainTabKey>('beranda');
  const [tabHistory, setTabHistory] = useState<MainTabKey[]>(['beranda']);
  const [subpage, setSubpage] = useState<SubpageRoute>(null);

  // State kunci PIN aplikasi (tersimpan per konteks tampilan)
  const [pinEnabled] = useState<boolean>(() =>
    readContextPreference<boolean>('pin_lock_enabled', false)
  );
  const [isLocked, setIsLocked] = useState<boolean>(() =>
    readContextPreference<boolean>('pin_lock_enabled', false)
  );
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  // State Bottom Sheet bawaan Shell (Pemilih Bahasa & Demo Suggestion Search)
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Makan & Minum');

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

  useEffect(() => {
    if (languageSheetOpen) {
      registerOverlay('language-sheet', () => setLanguageSheetOpen(false));
    } else {
      unregisterOverlay('language-sheet');
    }
  }, [languageSheetOpen, registerOverlay, unregisterOverlay]);

  useEffect(() => {
    if (categorySheetOpen) {
      registerOverlay('category-sheet', () => setCategorySheetOpen(false));
    } else {
      unregisterOverlay('category-sheet');
    }
  }, [categorySheetOpen, registerOverlay, unregisterOverlay]);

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

  // Sinkronisasi dengan tombol hardware/system back via History API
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

  // Pastikan setiap membuka overlay / subpage mendorong state history agar hardware back menangkapnya
  const pushGuardHistory = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.pushState({ mykasShell: true }, '');
    }
  }, []);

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

  // Handler LockScreen sementara sampai LockScreen.tsx penuh dipasang di Gelombang 3
  const handlePinDigit = (digit: string) => {
    triggerHaptic(10);
    setPinError(false);
    const next = (pinInput + digit).slice(0, 6);
    setPinInput(next);
    if (next.length === 6) {
      const savedPin = readContextPreference<string>('app_pin_code', '123456');
      if (next === savedPin) {
        triggerHaptic([12, 30, 12]);
        setIsLocked(false);
        setPinInput('');
      } else {
        triggerHaptic([30, 40, 30]);
        setPinError(true);
        setPinInput('');
      }
    }
  };

  if (isLocked) {
    return (
      <div className="min-h-dvh w-full bg-[#F2F2F2] text-[#0F172A] flex justify-center">
        <div className="w-full max-w-[680px] px-[calc(24*var(--u))] py-[calc(40*var(--u))] flex flex-col items-center justify-between">
          <div className="w-full flex flex-col items-center text-center pt-[calc(24*var(--u))]">
            <div className="w-[calc(56*var(--u))] h-[calc(56*var(--u))] rounded-[calc(18*var(--u))] bg-[#276BF2]/10 text-[#276BF2] flex items-center justify-center mb-[calc(16*var(--u))]">
              <Lock className="w-[calc(26*var(--u))] h-[calc(26*var(--u))]" />
            </div>
            <h1 className="text-[calc(20*var(--u))] font-bold text-[#0F172A]">
              {t.lock.title}
            </h1>
            <p className="text-[calc(13*var(--u))] text-[#64748B] mt-[calc(4*var(--u))]">
              {t.lock.subtitle}
            </p>

            {/* Indikator 6 Digit PIN */}
            <div className="flex items-center gap-[calc(12*var(--u))] my-[calc(28*var(--u))]">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <span
                  key={idx}
                  className={`w-[calc(12*var(--u))] h-[calc(12*var(--u))] rounded-full transition-transform duration-200 ${
                    idx < pinInput.length
                      ? 'bg-[#276BF2] scale-110'
                      : pinError
                        ? 'bg-[#E11D48]/30'
                        : 'bg-[#CBD5E1]'
                  }`}
                />
              ))}
            </div>

            {pinError && (
              <p className="text-[calc(12.5*var(--u))] font-medium text-[#E11D48] -mt-[calc(12*var(--u))] mb-[calc(12*var(--u))]">
                {t.lock.wrongPin}
              </p>
            )}
          </div>

          {/* Keypad PIN */}
          <div className="w-full max-w-[calc(280*var(--u))] grid grid-cols-3 gap-[calc(14*var(--u))]">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(
              (key, index) => {
                if (!key) return <div key={index} />;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (key === '⌫') {
                        triggerHaptic(8);
                        setPinInput((prev) => prev.slice(0, -1));
                      } else {
                        handlePinDigit(key);
                      }
                    }}
                    className="h-[calc(58*var(--u))] rounded-[calc(16*var(--u))] bg-white border border-[#E2E8F0] text-[calc(20*var(--u))] font-semibold text-[#0F172A] flex items-center justify-center transition-transform duration-150 active:scale-95"
                  >
                    {key}
                  </button>
                );
              }
            )}
          </div>
        </div>
      </div>
    );
  }

  // Data kategori contoh untuk verifikasi Suggestion Search di BottomSheet Gelombang 2
  const sampleCategories = [
    'Makan & Minum',
    'Transportasi & BBM',
    'Belanja Harian',
    'Tagihan & Listrik',
    'Gaji & Bonus',
    'Tabungan & Investasi',
    'Kesehatan',
    'Hiburan'
  ];

  const normalizedQuery = categorySearch.trim().toLowerCase();
  const filteredCategories = normalizedQuery
    ? sampleCategories.filter((item) =>
        item.toLowerCase().includes(normalizedQuery)
      )
    : sampleCategories;

  const isSubpageOpen = subpage !== null;

  return (
    <div
      onTouchStart={handleShellTouchStart}
      onTouchEnd={handleShellTouchEnd}
      className="min-h-dvh w-full bg-[#F2F2F2] text-[#0F172A] flex justify-center"
    >
      <div
        style={{
          paddingTop: 'calc(16 * var(--u) + var(--sat))',
          paddingBottom: isSubpageOpen
            ? 'calc(24 * var(--u) + var(--sab))'
            : 'calc(92 * var(--u) + var(--sab))'
        }}
        className="w-full max-w-[680px] px-[calc(16*var(--u))] flex flex-col"
      >
        {/* Top App Bar */}
        <header className="flex items-center justify-between gap-[calc(12*var(--u))] pb-[calc(16*var(--u))]">
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            {isSubpageOpen ? (
              <button
                type="button"
                onClick={handleUnifiedBack}
                aria-label="Kembali"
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
                className="w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded-[calc(10*var(--u))] object-contain shrink-0"
              />
            )}

            <div className="min-w-0">
              <h1 className="text-[calc(18*var(--u))] font-bold text-[#0F172A] leading-tight truncate">
                {isSubpageOpen
                  ? subpage.id === 'security-settings'
                    ? t.profil.security
                    : t.appName
                  : activeTab === 'beranda'
                    ? t.appName
                    : t.nav[activeTab]}
              </h1>
              {!isSubpageOpen && activeTab === 'beranda' && (
                <p className="text-[calc(11.5*var(--u))] text-[#64748B] leading-none mt-[calc(2*var(--u))]">
                  {t.tagline}
                </p>
              )}
            </div>
          </div>

          {/* Tombol Pemilih Bahasa Cepat di Header */}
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

        {/* Main View Area (Siap diisi halaman Gelombang 3) */}
        <main key={`${activeTab}-${subpage?.id || 'root'}`} className="animate-mk-enter flex-1 space-y-[calc(14*var(--u))]">
          {isSubpageOpen ? (
            <section className="bg-white rounded-[calc(20*var(--u))] p-[calc(20*var(--u))] border border-[#E2E8F0] space-y-[calc(14*var(--u))]">
              <div className="flex items-center gap-[calc(10*var(--u))] text-[#276BF2]">
                <ShieldCheck className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]" />
                <span className="text-[calc(14*var(--u))] font-bold">
                  {language === 'id'
                    ? 'Mode Subpage Aktif (Navbar Otomatis Tersembunyi)'
                    : 'Subpage Mode Active (Navbar Automatically Hidden)'}
                </span>
              </div>
              <p className="text-[calc(13.5*var(--u))] text-[#64748B] leading-relaxed">
                {language === 'id'
                  ? 'Coba tekan tombol panah kiri di atas, usap dari tepi kiri layar (swipe-back), atau tombol Back HP — semuanya sinkron mundur satu tingkat.'
                  : 'Try tapping the top-left back button, swiping from the left edge, or pressing system back — all stay 100% in sync.'}
              </p>
              <button
                type="button"
                onClick={handleUnifiedBack}
                className="w-full py-[calc(12*var(--u))] rounded-[calc(12*var(--u))] bg-[#276BF2] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
              >
                {language === 'id' ? 'Kembali ke Halaman Utama' : 'Back to Main Page'}
              </button>
            </section>
          ) : (
            <>
              {/* Kartu Status Shell Gelombang 2 */}
              <section className="bg-white rounded-[calc(20*var(--u))] p-[calc(20*var(--u))] border border-[#E2E8F0] space-y-[calc(14*var(--u))]">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-[calc(6*var(--u))] px-[calc(10*var(--u))] py-[calc(5*var(--u))] rounded-full bg-[#276BF2]/10 text-[#276BF2] text-[calc(11.5*var(--u))] font-semibold">
                    <Sparkles className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" />
                    <span>Shell Gelombang 2 Aktif</span>
                  </span>
                  <span className="text-[calc(12*var(--u))] font-medium text-[#64748B]">
                    {isPWA ? 'PWA Standalone' : context}
                  </span>
                </div>

                <div>
                  <p className="text-[calc(12.5*var(--u))] text-[#64748B]">
                    {t.beranda.totalBalance} ({t.nav[activeTab]})
                  </p>
                  <p className="text-[calc(26*var(--u))] font-bold text-[#0F172A] tracking-tight mt-[calc(2*var(--u))]">
                    Rp 12.450.000
                  </p>
                </div>

                {/* Tombol Uji BottomSheet Fixed-Height Suggestion Search */}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    pushGuardHistory();
                    setCategorySheetOpen(true);
                  }}
                  className="w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] rounded-[calc(14*var(--u))] bg-[#F2F2F2] flex items-center justify-between text-left transition-transform active:scale-[0.99]"
                >
                  <div className="flex items-center gap-[calc(10*var(--u))]">
                    <Wallet className="w-[calc(18*var(--u))] h-[calc(18*var(--u))] text-[#276BF2]" />
                    <div>
                      <p className="text-[calc(11.5*var(--u))] text-[#64748B]">
                        {t.catat.category}
                      </p>
                      <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                        {selectedCategory}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-[calc(18*var(--u))] h-[calc(18*var(--u))] text-[#64748B]" />
                </button>

                {/* Tombol Uji Subpage (Otomatis Menyembunyikan MkBottomNavBar) */}
                <button
                  type="button"
                  onClick={() => openSubpage({ id: 'security-settings' })}
                  className="w-full py-[calc(12*var(--u))] rounded-[calc(12*var(--u))] border border-[#276BF2] text-[#276BF2] text-[calc(13.5*var(--u))] font-semibold transition-transform active:scale-[0.98]"
                >
                  {language === 'id'
                    ? 'Uji Buka Subpage (Sembunyikan Navbar)'
                    : 'Test Open Subpage (Hide Navbar)'}
                </button>
              </section>
            </>
          )}
        </main>
      </div>

      {/* Bottom Navigation Bar (Otomatis sembunyi saat subpage terbuka) */}
      <MkBottomNavBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        hidden={isSubpageOpen}
      />

      {/* Bottom Sheet Pemilih Bahasa (Drag-to-Dismiss) */}
      <BottomSheet
        open={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}
        title={t.profil.selectLanguage}
        subtitle={
          language === 'id'
            ? 'Perubahan bahasa langsung berlaku serentak di konteks ini'
            : 'Language changes apply immediately across this display context'
        }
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
                    ? 'border-[#276BF2] bg-[#276BF2]/6'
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

      {/* Bottom Sheet Kategori dengan Fixed Height + Suggestion Search */}
      <BottomSheet
        open={categorySheetOpen}
        onClose={() => setCategorySheetOpen(false)}
        title={t.catat.selectCategory}
        fixedHeight
        heightValue="74dvh"
        headerExtra={
          <div className="space-y-[calc(8*var(--u))]">
            <div className="flex items-center gap-[calc(8*var(--u))] px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(12*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2] transition-colors">
              <Search className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#64748B] shrink-0" />
              <input
                type="text"
                value={categorySearch}
                onChange={(e) => setCategorySearch(e.target.value)}
                placeholder={t.common.search}
                className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
              />
            </div>
            <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              {t.common.suggestionsCount.replace(
                '{count}',
                String(filteredCategories.length)
              )}
            </p>
          </div>
        }
      >
        {filteredCategories.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-[calc(32*var(--u))]">
            <p className="text-[calc(14*var(--u))] font-semibold text-[#0F172A]">
              {t.common.noResults}
            </p>
            <p className="text-[calc(12.5*var(--u))] text-[#64748B] mt-[calc(4*var(--u))]">
              {categorySearch}
            </p>
          </div>
        ) : (
          <div className="space-y-[calc(8*var(--u))]">
            {filteredCategories.map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setSelectedCategory(cat);
                    setCategorySheetOpen(false);
                    writeContextPreference('last_selected_category', cat);
                  }}
                  className={`w-full px-[calc(14*var(--u))] py-[calc(13*var(--u))] rounded-[calc(14*var(--u))] border text-left flex items-center justify-between transition-transform active:scale-[0.99] ${
                    isSelected
                      ? 'border-[#276BF2] bg-[#276BF2]/6 text-[#276BF2] font-semibold'
                      : 'border-[#E2E8F0] bg-white text-[#0F172A] font-medium'
                  }`}
                >
                  <span className="text-[calc(14*var(--u))]">{cat}</span>
                  {isSelected && (
                    <span className="w-[calc(8*var(--u))] h-[calc(8*var(--u))] rounded-full bg-[#276BF2]" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
