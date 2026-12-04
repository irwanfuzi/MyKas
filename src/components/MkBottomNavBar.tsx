import React from 'react';
import {
  ArrowLeftRight,
  Calendar,
  Home,
  Plus,
  User
} from 'lucide-react';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';

export type MainTabKey = 'beranda' | 'riwayat' | 'catat' | 'analisis' | 'profil';

export interface MkBottomNavBarProps {
  activeTab: MainTabKey;
  onSelectTab: (tab: MainTabKey) => void;
  /** Wajib true saat berada di subpage agar ruang layar fokus penuh */
  hidden?: boolean;
}

export const MkBottomNavBar: React.FC<MkBottomNavBarProps> = ({
  activeTab,
  onSelectTab,
  hidden = false
}) => {
  const { language } = useAppLanguage();

  if (hidden) return null;

  const handleTap = (tab: MainTabKey) => {
    if (tab === activeTab) return;
    triggerHaptic(10);
    onSelectTab(tab);
  };

  const navItems: Array<{
    key: Exclude<MainTabKey, 'catat'>;
    label: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    {
      key: 'beranda',
      label: language === 'id' ? 'Dashboard' : 'Dashboard',
      Icon: Home
    },
    {
      key: 'riwayat',
      label: language === 'id' ? 'Transaksi' : 'History',
      Icon: ArrowLeftRight
    },
    {
      key: 'analisis',
      label: language === 'id' ? 'Budget' : 'Budget',
      Icon: Calendar
    },
    {
      key: 'profil',
      label: language === 'id' ? 'Profil' : 'Profile',
      Icon: User
    }
  ];

  return (
    <nav
      aria-label="Navigasi Utama MyKas"
      style={{
        paddingBottom: 'calc(8 * var(--u) + var(--sab))',
        paddingTop: 'calc(8 * var(--u))'
      }}
      className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E2E8F0] px-[calc(12*var(--u))]"
    >
      <div className="max-w-[680px] mx-auto grid grid-cols-5 items-center">
        {navItems.slice(0, 2).map(({ key, label, Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleTap(key)}
              className="flex flex-col items-center justify-center transition-transform duration-200 active:scale-90"
            >
              <div
                className={`px-[calc(12*var(--u))] py-[calc(6*var(--u))] rounded-[calc(14*var(--u))] flex flex-col items-center justify-center gap-[calc(3*var(--u))] transition-colors duration-200 ${
                  isActive
                    ? 'bg-[#276BF2]/12 text-[#276BF2]'
                    : 'text-[#64748B]'
                }`}
              >
                <Icon
                  className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                  strokeWidth={isActive ? 2.4 : 2}
                />
                <span className="text-[calc(11*var(--u))] font-semibold leading-none">
                  {label}
                </span>
              </div>
            </button>
          );
        })}

        {/* Tombol FAB Tengah Solid Primary Blue (#276BF2) */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => handleTap('catat')}
            aria-label={language === 'id' ? 'Catat Transaksi' : 'Record Transaction'}
            className="w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-full bg-[#276BF2] text-white flex items-center justify-center transition-transform duration-200 active:scale-90"
          >
            <Plus
              className="w-[calc(26*var(--u))] h-[calc(26*var(--u))]"
              strokeWidth={2.5}
            />
          </button>
        </div>

        {navItems.slice(2, 4).map(({ key, label, Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleTap(key)}
              className="flex flex-col items-center justify-center transition-transform duration-200 active:scale-90"
            >
              <div
                className={`px-[calc(12*var(--u))] py-[calc(6*var(--u))] rounded-[calc(14*var(--u))] flex flex-col items-center justify-center gap-[calc(3*var(--u))] transition-colors duration-200 ${
                  isActive
                    ? 'bg-[#276BF2]/12 text-[#276BF2]'
                    : 'text-[#64748B]'
                }`}
              >
                <Icon
                  className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                  strokeWidth={isActive ? 2.4 : 2}
                />
                <span className="text-[calc(11*var(--u))] font-semibold leading-none">
                  {label}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default MkBottomNavBar;
