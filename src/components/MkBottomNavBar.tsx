import React from 'react';
import {
  BarChart3,
  Clock,
  Home,
  Plus,
  User
} from 'lucide-react';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';

export type MainTabKey =
  | 'beranda'
  | 'analisis'
  | 'catat'
  | 'riwayat'
  | 'profil';

export interface MkBottomNavBarProps {
  activeTab: MainTabKey;
  onSelectTab: (tab: MainTabKey) => void;
  hidden?: boolean;
}

interface NavItemConfig {
  key: Exclude<MainTabKey, 'catat'>;
  label: { id: string; en: string };
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const LEFT_NAV_ITEMS: NavItemConfig[] = [
  {
    key: 'beranda',
    label: { id: 'Beranda', en: 'Home' },
    Icon: Home
  },
  {
    key: 'analisis',
    label: { id: 'Analisis', en: 'Analytics' },
    Icon: BarChart3
  }
];

const RIGHT_NAV_ITEMS: NavItemConfig[] = [
  {
    key: 'riwayat',
    label: { id: 'Riwayat', en: 'History' },
    Icon: Clock
  },
  {
    key: 'profil',
    label: { id: 'Profil', en: 'Profile' },
    Icon: User
  }
];

export const MkBottomNavBar: React.FC<MkBottomNavBarProps> = ({
  activeTab,
  onSelectTab,
  hidden = false
}) => {
  const { language } = useAppLanguage();

  if (hidden) return null;

  const handleSelect = (tab: MainTabKey) => {
    triggerHaptic(tab === 'catat' ? 14 : 10);
    onSelectTab(tab);
  };

  const renderNavItem = (item: NavItemConfig) => {
    const isActive = activeTab === item.key;
    const IconComp = item.Icon;

    return (
      <button
        key={item.key}
        type="button"
        onClick={() => handleSelect(item.key)}
        aria-current={isActive ? 'page' : undefined}
        className="flex-1 flex flex-col items-center justify-center py-[calc(6*var(--u))] gap-[calc(3*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 select-none"
      >
        <span
          className={`flex items-center justify-center w-[calc(38*var(--u))] h-[calc(26*var(--u))] rounded-[calc(8*var(--u))] transition-colors duration-[240ms] ${
            isActive
              ? 'bg-[#730217]/10 text-[#730217]'
              : 'bg-transparent text-[#64748B]'
          }`}
        >
          <IconComp
            className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
            strokeWidth={isActive ? 2.3 : 1.9}
          />
        </span>
        <span
          className={`text-[calc(10*var(--u))] leading-none tracking-[-0.01em] transition-colors duration-[240ms] ${
            isActive
              ? 'font-semibold text-[#730217]'
              : 'font-medium text-[#64748B]'
          }`}
        >
          {item.label[language]}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label={language === 'id' ? 'Navigasi Utama' : 'Main Navigation'}
      style={{ paddingBottom: 'calc(6 * var(--u) + var(--sab))' }}
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[680px] z-40 bg-white border-t border-[#E5E7EB] px-[calc(8*var(--u))] pt-[calc(2*var(--u))]"
    >
      <div className="flex items-end justify-between">
        {/* Kiri: Beranda & Analisis */}
        <div className="flex flex-1 items-center">
          {LEFT_NAV_ITEMS.map(renderNavItem)}
        </div>

        {/* Tengah: Docked FAB Catat Transaksi */}
        <div className="px-[calc(6*var(--u))] -mt-[calc(18*var(--u))] flex flex-col items-center shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('catat')}
            aria-label={
              language === 'id' ? 'Catat Transaksi' : 'Record Transaction'
            }
            aria-current={activeTab === 'catat' ? 'page' : undefined}
            className="w-[calc(50*var(--u))] h-[calc(50*var(--u))] rounded-full bg-[#730217] active:bg-[#BF0B2C] text-white border-[3px] border-white flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
          >
            <Plus
              className="w-[calc(24*var(--u))] h-[calc(24*var(--u))]"
              strokeWidth={2.5}
            />
          </button>
        </div>

        {/* Kanan: Riwayat & Profil */}
        <div className="flex flex-1 items-center">
          {RIGHT_NAV_ITEMS.map(renderNavItem)}
        </div>
      </div>
    </nav>
  );
};

export default MkBottomNavBar;
