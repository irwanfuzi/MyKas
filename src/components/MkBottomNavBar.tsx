import React from 'react';
import {
  ArrowLeftRight,
  CalendarRange,
  Home,
  Plus,
  UserRound
} from 'lucide-react';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';

export type MainTabKey =
  | 'beranda'
  | 'catat'
  | 'analisis'
  | 'riwayat'
  | 'profil';

export interface MkBottomNavBarProps {
  activeTab: MainTabKey;
  onSelectTab: (tab: MainTabKey) => void;
  /** Wajib true saat subpage terbuka agar navbar otomatis disembunyikan */
  hidden?: boolean;
}

export const MkBottomNavBar: React.FC<MkBottomNavBarProps> = ({
  activeTab,
  onSelectTab,
  hidden = false
}) => {
  const { language } = useAppLanguage();

  const navItems: ReadonlyArray<{
    key: MainTabKey;
    label: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    isCenterAction?: boolean;
  }> = [
    {
      key: 'beranda',
      label: language === 'id' ? 'Dashboard' : 'Dashboard',
      Icon: Home
    },
    {
      key: 'riwayat',
      label: language === 'id' ? 'Transaksi' : 'Transactions',
      Icon: ArrowLeftRight
    },
    {
      key: 'catat',
      label: '',
      Icon: Plus,
      isCenterAction: true
    },
    {
      key: 'analisis',
      label: language === 'id' ? 'Budget' : 'Budget',
      Icon: CalendarRange
    },
    {
      key: 'profil',
      label: language === 'id' ? 'Profil' : 'Profile',
      Icon: UserRound
    }
  ];

  const handleTap = (key: MainTabKey) => {
    if (key === activeTab) {
      triggerHaptic(6);
      return;
    }
    triggerHaptic(12);
    onSelectTab(key);
  };

  return (
    <nav
      aria-label="Navigasi Utama MyKas"
      aria-hidden={hidden}
      style={{
        transform: hidden ? 'translate3d(0, 115%, 0)' : 'translate3d(0, 0, 0)',
        opacity: hidden ? 0 : 1,
        pointerEvents: hidden ? 'none' : 'auto',
        paddingBottom: 'calc(10 * var(--u) + var(--sab))',
        transition:
          'transform 400ms cubic-bezier(0.16, 1, 0.3, 1), opacity 320ms cubic-bezier(0.16, 1, 0.3, 1)'
      }}
      className="gpu-layer fixed bottom-0 left-0 right-0 z-30 flex justify-center"
    >
      <div className="w-full max-w-[680px] bg-white border-t border-[#E2E8F0] px-[calc(8*var(--u))] pt-[calc(8*var(--u))]">
        <div className="grid grid-cols-5 items-center">
          {navItems.map(({ key, label, Icon, isCenterAction }) => {
            const isActive = activeTab === key;

            if (isCenterAction) {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleTap(key)}
                  aria-label={language === 'id' ? 'Catat Transaksi' : 'Add Transaction'}
                  aria-current={isActive ? 'page' : undefined}
                  className="flex items-center justify-center transition-transform duration-200 active:scale-90"
                >
                  <span
                    className={`w-[calc(48*var(--u))] h-[calc(48*var(--u))] -mt-[calc(14*var(--u))] rounded-full bg-[#276BF2] text-white flex items-center justify-center transition-transform duration-300 ${
                      isActive ? 'scale-105' : ''
                    }`}
                  >
                    <Icon
                      className="w-[calc(24*var(--u))] h-[calc(24*var(--u))]"
                      strokeWidth={2.5}
                    />
                  </span>
                </button>
              );
            }

            return (
              <button
                key={key}
                type="button"
                onClick={() => handleTap(key)}
                aria-current={isActive ? 'page' : undefined}
                className="flex flex-col items-center justify-center gap-[calc(4*var(--u))] py-[calc(4*var(--u))] transition-transform duration-200 active:scale-90"
              >
                <Icon
                  className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] transition-colors duration-200 ${
                    isActive ? 'text-[#276BF2]' : 'text-[#64748B]'
                  }`}
                  strokeWidth={isActive ? 2.3 : 1.9}
                />
                <span
                  className={`text-[calc(11*var(--u))] leading-none tracking-tight ${
                    isActive
                      ? 'font-bold text-[#276BF2]'
                      : 'font-medium text-[#64748B]'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};

export default MkBottomNavBar; 
