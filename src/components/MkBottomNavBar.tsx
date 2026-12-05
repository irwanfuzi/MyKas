import React, { useState } from 'react';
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
  const [pressedTab, setPressedTab] = useState<MainTabKey | null>(null);

  if (hidden) return null;

  const handleTap = (tab: MainTabKey) => {
    triggerHaptic(tab === 'catat' ? 14 : 10);
    setPressedTab(tab);
    window.setTimeout(() => {
      setPressedTab((prev) => (prev === tab ? null : prev));
    }, 260);

    if (tab === activeTab) return;
    onSelectTab(tab);
  };

  const navItems: Array<{
    key: Exclude<MainTabKey, 'catat'>;
    label: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    {
      key: 'beranda',
      label: 'Dashboard',
      Icon: Home
    },
    {
      key: 'riwayat',
      label: language === 'id' ? 'Transaksi' : 'History',
      Icon: ArrowLeftRight
    },
    {
      key: 'analisis',
      label: 'Budget',
      Icon: Calendar
    },
    {
      key: 'profil',
      label: language === 'id' ? 'Profil' : 'Profile',
      Icon: User
    }
  ];

  const renderTabButton = ({
    key,
    label,
    Icon
  }: {
    key: Exclude<MainTabKey, 'catat'>;
    label: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }) => {
    const isActive = activeTab === key;
    const isBouncing = pressedTab === key;

    return (
      <button
        key={key}
        type="button"
        onClick={() => handleTap(key)}
        className="flex flex-col items-center justify-center focus:outline-none select-none"
      >
        <div
          style={{
            transform: isBouncing
              ? 'translate3d(0, 0, 0) scale(0.9)'
              : isActive
                ? 'translate3d(0, -1px, 0) scale(1)'
                : 'translate3d(0, 0, 0) scale(1)',
            transition:
              'transform 280ms cubic-bezier(0.16, 1, 0.3, 1), background-color 260ms ease, color 260ms ease'
          }}
          className={`px-[calc(11*var(--u))] py-[calc(5*var(--u))] rounded-[calc(13*var(--u))] flex flex-col items-center justify-center gap-[calc(2*var(--u))] ${
            isActive ? 'bg-[#276BF2]/12 text-[#276BF2]' : 'text-[#64748B]'
          }`}
        >
          <Icon
            className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
            strokeWidth={isActive ? 2.4 : 2}
          />
          <span className="text-[calc(10.5*var(--u))] font-semibold leading-none">
            {label}
          </span>
        </div>
      </button>
    );
  };

  const isFabPressed = pressedTab === 'catat' || activeTab === 'catat';

  return (
    <nav
      aria-label="Navigasi Utama MyKas"
      style={{
        paddingBottom: 'calc(6 * var(--u) + var(--sab))',
        paddingTop: 'calc(6 * var(--u))'
      }}
      className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E2E8F0] px-[calc(10*var(--u))]"
    >
      <div className="max-w-[680px] mx-auto grid grid-cols-5 items-center">
        {navItems.slice(0, 2).map(renderTabButton)}

        {/* Tombol FAB Tengah Solid Primary Blue (#276BF2) dengan Micro-Interaction */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => handleTap('catat')}
            aria-label={
              language === 'id' ? 'Catat Transaksi' : 'Record Transaction'
            }
            style={{
              transform:
                pressedTab === 'catat'
                  ? 'translate3d(0, 0, 0) scale(0.88)'
                  : 'translate3d(0, 0, 0) scale(1)',
              transition: 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)'
            }}
            className="w-[calc(48*var(--u))] h-[calc(48*var(--u))] rounded-full bg-[#276BF2] text-white flex items-center justify-center"
          >
            <Plus
              style={{
                transform: isFabPressed ? 'rotate(90deg)' : 'rotate(0deg)',
                transition: 'transform 300ms cubic-bezier(0.16, 1, 0.3, 1)'
              }}
              className="w-[calc(24*var(--u))] h-[calc(24*var(--u))]"
              strokeWidth={2.5}
            />
          </button>
        </div>

        {navItems.slice(2, 4).map(renderTabButton)}
      </div>
    </nav>
  );
};

export default MkBottomNavBar;
