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
    Icon: React.ComponentType<{
      className?: string;
      strokeWidth?: number;
      fill?: string;
    }>;
    activeDetailClass: string;
  }> = [
    {
      key: 'beranda',
      Icon: Home,
      activeDetailClass: '[&>path:first-of-type]:stroke-white'
    },
    {
      key: 'analisis',
      Icon: PieChart,
      activeDetailClass: 'stroke-white'
    },
    {
      key: 'riwayat',
      Icon: Clock,
      activeDetailClass: '[&_polyline]:stroke-white'
    },
    {
      key: 'profil',
      Icon: UserRound,
      activeDetailClass: ''
    }
  ];

  const renderTabButton = (item: (typeof navItems)[number]) => {
    const { key, Icon, activeDetailClass } = item;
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
        className="flex-1 h-full flex flex-col items-center justify-end pb-[calc(9*var(--u))] gap-[calc(3*var(--u))] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
      >
        <Icon
          fill={isActive ? 'currentColor' : 'none'}
          className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] transition-[color,fill,transform] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isActive
              ? `text-[#730217] scale-[1.06] ${activeDetailClass}`
              : 'text-[#94A3B8] scale-100'
          }`}
          strokeWidth={isActive ? 1.9 : 1.85}
        />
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
        style={{ paddingBottom: 'calc(var(--sab) + 4 * var(--u))' }}
        className="w-full max-w-[680px] bg-white shadow-[0_-4px_20px_rgba(15,23,42,0.04)] pointer-events-auto"
      >
        <div className="relative h-[calc(56*var(--u))] px-[calc(6*var(--u))] flex items-end justify-between">
          {renderTabButton(navItems[0])}
          {renderTabButton(navItems[1])}

          {/* Docked FAB Catat — 50u, Tanpa Bayangan, Border Putih, Label Sejajar */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(14);
              onSelectTab('catat');
            }}
            aria-label={labels.catat}
            aria-current={isCatatActive ? 'page' : undefined}
            className="relative flex-1 h-full flex flex-col items-center justify-end pb-[calc(9*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
          >
            <span
              className={`absolute -top-[calc(16*var(--u))] left-1/2 -translate-x-1/2 w-[calc(50*var(--u))] h-[calc(50*var(--u))] rounded-full border-[calc(3*var(--u))] border-white flex items-center justify-center text-white transition-[background-color,transform] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isCatatActive
                  ? 'bg-[#BF0B2C] scale-[1.04]'
                  : 'bg-[#730217] scale-100'
              }`}
            >
              <Plus
                className="w-[calc(24*var(--u))] h-[calc(24*var(--u))]"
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
