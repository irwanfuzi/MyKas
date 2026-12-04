import React from 'react';
import {
  Home,
  PlusCircle,
  PieChart,
  ReceiptText,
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
  const { t } = useAppLanguage();

  const navItems: ReadonlyArray<{
    key: MainTabKey;
    label: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    isCenterAction?: boolean;
  }> = [
    {
      key: 'beranda',
      label: t.nav.beranda,
      Icon: Home
    },
    {
      key: 'analisis',
      label: t.nav.analisis,
      Icon: PieChart
    },
    {
      key: 'catat',
      label: t.nav.catat,
      Icon: PlusCircle,
      isCenterAction: true
    },
    {
      key: 'riwayat',
      label: t.nav.riwayat,
      Icon: ReceiptText
    },
    {
      key: 'profil',
      label: t.nav.profil,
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
        paddingBottom: 'calc(8 * var(--u) + var(--sab))',
        transition:
          'transform 400ms cubic-bezier(0.16, 1, 0.3, 1), opacity 320ms cubic-bezier(0.16, 1, 0.3, 1)'
      }}
      className="gpu-layer fixed bottom-0 left-0 right-0 z-30 flex justify-center"
    >
      <div className="w-full max-w-[680px] bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] px-[calc(8*var(--u))] pt-[calc(8*var(--u))]">
        <div className="grid grid-cols-5 items-end">
          {navItems.map(({ key, label, Icon, isCenterAction }) => {
            const isActive = activeTab === key;

            if (isCenterAction) {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleTap(key)}
                  aria-current={isActive ? 'page' : undefined}
                  className="group flex flex-col items-center justify-center gap-[calc(4*var(--u))] py-[calc(2*var(--u))] transition-transform duration-200 active:scale-90"
                >
                  <span
                    className={`w-[calc(44*var(--u))] h-[calc(44*var(--u))] -mt-[calc(14*var(--u))] rounded-full flex items-center justify-center transition-transform duration-300 ${
                      isActive
                        ? 'bg-[#276BF2] text-white scale-105'
                        : 'bg-[#276BF2] text-white'
                    }`}
                  >
                    <Icon
                      className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                      strokeWidth={2.2}
                    />
                  </span>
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
            }

            return (
              <button
                key={key}
                type="button"
                onClick={() => handleTap(key)}
                aria-current={isActive ? 'page' : undefined}
                className="flex flex-col items-center justify-center gap-[calc(4*var(--u))] py-[calc(4*var(--u))] transition-transform duration-200 active:scale-90"
              >
                <span
                  className={`w-[calc(36*var(--u))] h-[calc(28*var(--u))] rounded-full flex items-center justify-center transition-colors duration-200 ${
                    isActive
                      ? 'bg-[#276BF2]/12 text-[#276BF2]'
                      : 'bg-transparent text-[#64748B]'
                  }`}
                >
                  <Icon
                    className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                    strokeWidth={isActive ? 2.3 : 1.9}
                  />
                </span>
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
