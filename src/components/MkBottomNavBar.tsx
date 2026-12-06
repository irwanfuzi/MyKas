import React from 'react';
import {
  Clock,
  Home,
  PieChart,
  Plus,
  UserRound
} from 'lucide-react';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';

export type MainTabKey = 'beranda' | 'analisis' | 'catat' | 'riwayat' | 'profil';

export interface MkBottomNavBarProps {
  activeTab: MainTabKey;
  onSelectTab: (tab: MainTabKey) => void;
  hidden?: boolean;
}

const SolidHomeIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M11.47 3.841a.75.75 0 0 1 1.06 0l8.69 8.69a.75.75 0 1 0 1.06-1.061l-8.689-8.69a2.25 2.25 0 0 0-3.182 0l-8.69 8.69a.75.75 0 1 0 1.061 1.06l8.69-8.689Z" />
    <path d="m12 5.432 8.159 8.159c.03.03.06.058.091.086v6.198c0 1.035-.84 1.875-1.875 1.875H15a.75.75 0 0 1-.75-.75v-4.5a.75.75 0 0 0-.75-.75h-3a.75.75 0 0 0-.75.75V21a.75.75 0 0 1-.75.75H5.625a1.875 1.875 0 0 1-1.875-1.875v-6.198a2.29 2.29 0 0 0 .091-.086L12 5.432Z" />
  </svg>
);

const SolidPieChartIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M2.25 13.5a8.25 8.25 0 0 1 8.25-8.25.75.75 0 0 1 .75.75v6.75H18a.75.75 0 0 1 .75.75 8.25 8.25 0 0 1-16.5 0Z"
    />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12.75 3a.75.75 0 0 1 .75-.75 8.25 8.25 0 0 1 8.25 8.25.75.75 0 0 1-.75.75h-7.5a.75.75 0 0 1-.75-.75V3Z"
    />
  </svg>
);

const SolidClockIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25ZM12.75 6a.75.75 0 0 0-1.5 0v6c0 .414.336.75.75.75h4.5a.75.75 0 0 0 0-1.5h-3.75V6Z"
    />
  </svg>
);

const SolidUserIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M7.5 6a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM3.751 20.105a8.25 8.25 0 0 1 16.498 0 .75.75 0 0 1-.437.695A18.683 18.683 0 0 1 12 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 0 1-.437-.695Z"
    />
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
    OutlineIcon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    SolidIcon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'beranda', OutlineIcon: Home, SolidIcon: SolidHomeIcon },
    { key: 'analisis', OutlineIcon: PieChart, SolidIcon: SolidPieChartIcon },
    { key: 'riwayat', OutlineIcon: Clock, SolidIcon: SolidClockIcon },
    { key: 'profil', OutlineIcon: UserRound, SolidIcon: SolidUserIcon }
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
          className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isActive ? 'text-[#730217] scale-[1.06]' : 'text-[#94A3B8] scale-100'
          }`}
        >
          {isActive ? (
            <SolidIcon className="w-full h-full" />
          ) : (
            <OutlineIcon className="w-full h-full" strokeWidth={1.85} />
          )}
        </span>
        <span
          className={`text-[calc(10*var(--u))] leading-none transition-colors duration-[240ms] ${
            isActive
              ? 'font-semibold text-[#730217]'
              : 'font-medium text-[#94A3B8]'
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
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed bottom-0 inset-x-0 z-40 flex justify-center pointer-events-none select-none transition-[transform,opacity] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        hidden
          ? 'translate-y-full opacity-0'
          : 'translate-y-0 opacity-100'
      }`}
    >
      <div
        style={{ paddingBottom: 'var(--sab)' }}
        className="w-full max-w-[680px] bg-white shadow-[0_-4px_20px_rgba(15,23,42,0.04)] pointer-events-auto"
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
                  ? 'font-semibold text-[#730217]'
                  : 'font-medium text-[#94A3B8]'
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
