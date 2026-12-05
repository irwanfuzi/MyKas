import React from 'react';
import {
  Clock,
  Home,
  PieChart,
  Plus,
  User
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
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    { key: 'beranda', Icon: Home },
    { key: 'analisis', Icon: PieChart },
    { key: 'riwayat', Icon: Clock },
    { key: 'profil', Icon: User }
  ];

  const renderTabButton = (
    key: Exclude<MainTabKey, 'catat'>,
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>
  ) => {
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
        className="flex-1 h-full flex flex-col items-center justify-center gap-[calc(3*var(--u))] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
      >
        <Icon
          className={`w-[calc(21*var(--u))] h-[calc(21*var(--u))] transition-colors duration-[240ms] ${
            isActive ? 'text-[#730217]' : 'text-[#94A3B8]'
          }`}
          strokeWidth={isActive ? 2.3 : 1.9}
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

  return (
    <nav
      aria-label={language === 'id' ? 'Navigasi Utama' : 'Main Navigation'}
      style={{ paddingBottom: 'var(--sab)' }}
      className={`fixed bottom-0 inset-x-0 z-40 flex justify-center pointer-events-none transition-[transform,opacity] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        hidden
          ? 'translate-y-full opacity-0'
          : 'translate-y-0 opacity-100'
      }`}
    >
      <div className="w-full max-w-[680px] bg-white shadow-[0_-4px_20px_rgba(15,23,42,0.04)] pointer-events-auto">
        <div className="relative h-[calc(62*var(--u))] px-[calc(6*var(--u))] flex items-center justify-between">
          {renderTabButton(navItems[0].key, navItems[0].Icon)}
          {renderTabButton(navItems[1].key, navItems[1].Icon)}

          {/* Docked FAB Catat di Tengah */}
          <div className="flex-1 flex items-center justify-center">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(14);
                onSelectTab('catat');
              }}
              aria-label={labels.catat}
              aria-current={activeTab === 'catat' ? 'page' : undefined}
              className={`-mt-[calc(24*var(--u))] w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-full flex items-center justify-center text-white shadow-[0_6px_16px_rgba(115,2,23,0.28)] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 ${
                activeTab === 'catat' ? 'bg-[#BF0B2C]' : 'bg-[#730217]'
              }`}
            >
              <Plus
                className="w-[calc(25*var(--u))] h-[calc(25*var(--u))]"
                strokeWidth={2.5}
              />
            </button>
          </div>

          {renderTabButton(navItems[2].key, navItems[2].Icon)}
          {renderTabButton(navItems[3].key, navItems[3].Icon)}
        </div>
      </div>
    </nav>
  );
};

export default MkBottomNavBar;
