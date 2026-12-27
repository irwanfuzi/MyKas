import React from 'react';
import { Plus } from 'lucide-react';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';

export type MainTabKey = 'beranda' | 'analisis' | 'catat' | 'riwayat' | 'profil';

export interface MkBottomNavBarProps {
  activeTab: MainTabKey;
  onSelectTab: (tab: MainTabKey) => void;
  hidden?: boolean;
}

/* 1. Beranda — Gaya GoPay / C-Access (Soft-Rounded House) */
const HomeOutlineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.85}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3.75 10.65a2.25 2.25 0 0 1 .84-1.76l6.02-4.82a2.25 2.25 0 0 1 2.78 0l6.02 4.82a2.25 2.25 0 0 1 .84 1.76v7.6a2.25 2.25 0 0 1-2.25 2.25h-3.25a.75.75 0 0 1-.75-.75v-3.75a2 2 0 1 0-4 0v3.75a.75.75 0 0 1-.75.75H6a2.25 2.25 0 0 1-2.25-2.25v-7.6Z" />
  </svg>
);

const HomeSolidIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13.66 3.36a2.65 2.65 0 0 0-3.32 0L4.1 8.35a2.65 2.65 0 0 0-.98 2.07v7.83A2.75 2.75 0 0 0 5.87 21h3.38a1 1 0 0 0 1-1v-3.85a1.75 1.75 0 1 1 3.5 0V20a1 1 0 0 0 1 1h3.38a2.75 2.75 0 0 0 2.75-2.75v-7.83a2.65 2.65 0 0 0-.98-2.07l-6.24-4.99Z" />
  </svg>
);

/* 2. Analisis — Chart Square (Soft-Rounded Square + 3 Bar) */
const AnalisisOutlineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.85}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="4" y="4" width="16" height="16" rx="3.25" />
    <path d="M8.5 15.75v-3.25" />
    <path d="M12 15.75v-7.25" />
    <path d="M15.5 15.75v-5" />
  </svg>
);

const AnalisisSolidIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M7 3.5H17A3.5 3.5 0 0 1 20.5 7V17A3.5 3.5 0 0 1 17 20.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5Zm1.5 8.1a.9.9 0 0 1 .9.9v3.1a.9.9 0 1 1-1.8 0v-3.1a.9.9 0 0 1 .9-.9Zm3.5-4.1a.9.9 0 0 1 .9.9v7.2a.9.9 0 1 1-1.8 0V8.4a.9.9 0 0 1 .9-.9Zm3.5 2.3a.9.9 0 0 1 .9.9v4.9a.9.9 0 1 1-1.8 0v-4.9a.9.9 0 0 1 .9-.9Z"
    />
  </svg>
);

/* 3. Riwayat — Gaya GoPay / C-Access (Soft-Rounded Receipt / Document List) */
const RiwayatOutlineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.85}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="4.5" y="3.5" width="15" height="17" rx="3" />
    <path d="M8.5 8.75h7" />
    <path d="M8.5 12.25h7" />
    <path d="M8.5 15.75h4.25" />
  </svg>
);

const RiwayatSolidIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M7.25 2.75A3.25 3.25 0 0 0 4 6v12a3.25 3.25 0 0 0 3.25 3.25h9.5A3.25 3.25 0 0 0 20 18V6a3.25 3.25 0 0 0-3.25-3.25h-9.5Zm1.25 5.15a.85.85 0 0 0 0 1.7h7a.85.85 0 0 0 0-1.7h-7Zm0 3.5a.85.85 0 0 0 0 1.7h7a.85.85 0 0 0 0-1.7h-7Zm0 3.5a.85.85 0 0 0 0 1.7h4.25a.85.85 0 0 0 0-1.7H8.5Z"
    />
  </svg>
);

/* 4. Profil — Gaya GoPay (Soft-Rounded User) */
const ProfilOutlineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.85}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="8" r="3.75" />
    <path d="M5.25 19.25a6.75 6.75 0 0 1 13.5 0" />
  </svg>
);

const ProfilSolidIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <circle cx="12" cy="7.75" r="4.25" />
    <path d="M4.5 19.25c0-3.31 3.36-5.75 7.5-5.75s7.5 2.44 7.5 5.75a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5Z" />
  </svg>
);

export const MkBottomNavBar: React.FC<MkBottomNavBarProps> = ({
  activeTab,
  onSelectTab,
  hidden = false
}) => {
  const { language } = useAppLanguage();

  const labels: Record<MainTabKey, string> = {
    beranda: language === 'id' ? 'Beranda' : 'Home',
    analisis: language === 'id' ? 'Analisis' : 'Analytics',
    catat: language === 'id' ? 'Catat' : 'Record',
    riwayat: language === 'id' ? 'Riwayat' : 'History',
    profil: language === 'id' ? 'Profil' : 'Profile'
  };

  const navItems: Array<{
    key: Exclude<MainTabKey, 'catat'>;
    OutlineIcon: React.ComponentType<{ className?: string }>;
    SolidIcon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'beranda', OutlineIcon: HomeOutlineIcon, SolidIcon: HomeSolidIcon },
    { key: 'analisis', OutlineIcon: AnalisisOutlineIcon, SolidIcon: AnalisisSolidIcon },
    { key: 'riwayat', OutlineIcon: RiwayatOutlineIcon, SolidIcon: RiwayatSolidIcon },
    { key: 'profil', OutlineIcon: ProfilOutlineIcon, SolidIcon: ProfilSolidIcon }
  ];

  const renderTabButton = (item: (typeof navItems)[number]) => {
    const { key, OutlineIcon, SolidIcon } = item;
    const isActive = activeTab === key;

    return (
      <button
        key={key}
        type="button"
        onClick={() => {
          triggerHaptic(10);
          onSelectTab(key);
        }}
        aria-current={isActive ? 'page' : undefined}
        className="flex-1 h-full flex flex-col items-center justify-end pb-[calc(11*var(--u))] gap-[calc(3*var(--u))] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
      >
        <span
          className={`w-[calc(21*var(--u))] h-[calc(21*var(--u))] flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isActive
              ? 'text-[#730217] dark:text-[#E06A7D] scale-[1.06]'
              : 'text-[#94A3B8] dark:text-[#656B78] scale-100'
          }`}
        >
          {isActive ? (
            <SolidIcon className="w-full h-full" />
          ) : (
            <OutlineIcon className="w-full h-full" />
          )}
        </span>
        <span
          className={`text-[calc(10*var(--u))] leading-none transition-colors duration-[240ms] ${
            isActive
              ? 'font-semibold text-[#730217] dark:text-[#E06A7D]'
              : 'font-medium text-[#94A3B8] dark:text-[#656B78]'
          }`}
        >
          {labels[key]}
        </span>
      </button>
    );
  };

  const isCatatActive = activeTab === 'catat';

  return (
    <nav
      aria-label={language === 'id' ? 'Navigasi Utama' : 'Main Navigation'}
      aria-hidden={hidden}
      onContextMenu={(e) => e.preventDefault()}
      style={{ transform: hidden ? 'translate3d(0, 100%, 0)' : 'translate3d(0, 0, 0)' }}
      className={`fixed bottom-0 inset-x-0 z-40 flex justify-center pointer-events-none select-none will-change-transform ${
        hidden ? 'opacity-0 invisible' : 'opacity-100 visible'
      }`}
    >
      <div
        style={{ paddingBottom: 'var(--sab)' }}
        className="w-full max-w-[680px] bg-white dark:bg-[#191A20] shadow-[0_-4px_20px_rgba(15,23,42,0.04)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.32)] pointer-events-auto"
      >
        <div className="relative h-[calc(54*var(--u))] px-[calc(6*var(--u))] flex items-end justify-between">
          {renderTabButton(navItems[0])}
          {renderTabButton(navItems[1])}

          {/* Docked FAB Catat — 56u, Tanpa Border Putih, Tanpa Bayangan, Label Sejajar */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(14);
              onSelectTab('catat');
            }}
            aria-label={labels.catat}
            aria-current={isCatatActive ? 'page' : undefined}
            className="relative flex-1 h-full flex flex-col items-center justify-end pb-[calc(11*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
          >
            <span
              className={`absolute -top-[calc(27*var(--u))] left-1/2 -translate-x-1/2 w-[calc(56*var(--u))] h-[calc(56*var(--u))] rounded-full flex items-center justify-center text-white transition-[background-color,transform] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isCatatActive
                  ? 'bg-[#BF0B2C] scale-[1.04]'
                  : 'bg-[#730217] scale-100'
              }`}
            >
              <Plus
                className="w-[calc(26*var(--u))] h-[calc(26*var(--u))]"
                strokeWidth={2.5}
              />
            </span>
            <span
              className={`text-[calc(10*var(--u))] leading-none transition-colors duration-[240ms] ${
                isCatatActive
                  ? 'font-semibold text-[#730217] dark:text-[#E06A7D]'
                  : 'font-medium text-[#94A3B8] dark:text-[#656B78]'
              }`}
            >
              {labels.catat}
            </span>
          </button>

          {renderTabButton(navItems[2])}
          {renderTabButton(navItems[3])}
        </div>
      </div>
    </nav>
  );
};

export default MkBottomNavBar;
