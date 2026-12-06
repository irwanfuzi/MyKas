import React, { useEffect, useState } from 'react';
import { useAppLanguage } from '../../lib/language';
import '../../styles/mascot-refresh-loader.css';

export interface MascotHeadLayeredAssets {
  headBaseSrc: string;
  eyesSrc?: string;
  walletIconSrc?: string;
}

export interface MascotRefreshLoaderProps {
  /** Status aktif refresh ringan */
  isRefreshing: boolean;
  /** Ukuran proporsional komponen agar tidak memicu layout shift */
  size?: 'sm' | 'md';
  /** Teks pendukung opsional di samping mini loader */
  label?: string;
  /** Tampilkan hanya ikon kepala + spinner tanpa teks */
  compact?: boolean;
  /** Path aset kepala master mascot resmi MyKas */
  headSrc?: string;
  /** Opsional: aset berlapis jika tersedia layer mata & simbol dompet terpisah */
  layeredAssets?: MascotHeadLayeredAssets;
  className?: string;
}

const DEFAULT_HEAD_SRC = '/images/mykas/mascot/mykas-mascot-head.png';

/**
 * Mini Mascot Refresh Loader menggunakan kepala master mascot resmi MyKas.
 * Dirancang untuk area refresh lokal (Total Saldo, Wallet, Ringkasan, Dashboard)
 * tanpa menutupi seluruh halaman dan tanpa layout shift.
 */
export const MascotRefreshLoader: React.FC<MascotRefreshLoaderProps> = ({
  isRefreshing,
  size = 'md',
  label,
  compact = false,
  headSrc = DEFAULT_HEAD_SRC,
  layeredAssets,
  className = '',
}) => {
  const { language } = useAppLanguage();
  const [isBlinking, setIsBlinking] = useState(false);

  // Natural Blinking: 150ms, interval 3–5 detik (aktif saat aset mata berlapis tersedia)
  useEffect(() => {
    if (!isRefreshing || !layeredAssets?.eyesSrc) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) return;

    let blinkStartTimer: number | undefined;
    let blinkEndTimer: number | undefined;

    const scheduleBlink = () => {
      const intervalMs = 3000 + Math.floor(Math.random() * 2001);
      blinkStartTimer = window.setTimeout(() => {
        setIsBlinking(true);
        blinkEndTimer = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 150);
      }, intervalMs);
    };

    scheduleBlink();

    return () => {
      if (blinkStartTimer !== undefined) window.clearTimeout(blinkStartTimer);
      if (blinkEndTimer !== undefined) window.clearTimeout(blinkEndTimer);
    };
  }, [isRefreshing, layeredAssets?.eyesSrc]);

  const resolvedLabel =
    label ?? (language === 'en' ? 'Syncing data...' : 'Memperbarui data...');

  const boxSizeClass =
    size === 'sm'
      ? 'w-[calc(28*var(--u,1px))] h-[calc(28*var(--u,1px))] lg:w-7 lg:h-7'
      : 'w-[calc(36*var(--u,1px))] h-[calc(36*var(--u,1px))] lg:w-9 lg:h-9';

  const headImgClass =
    size === 'sm'
      ? 'w-[calc(19*var(--u,1px))] h-[calc(19*var(--u,1px))] lg:w-[19px] lg:h-[19px]'
      : 'w-[calc(24*var(--u,1px))] h-[calc(24*var(--u,1px))] lg:w-6 lg:h-6';

  const spinnerBorderClass = size === 'sm' ? 'border-[2px]' : 'border-[2.25px]';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={isRefreshing}
      aria-hidden={!isRefreshing}
      onContextMenu={(e) => e.preventDefault()}
      className={`inline-flex items-center gap-[calc(8*var(--u,1px))] lg:gap-2 select-none transition-opacity duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isRefreshing
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none'
      } ${className}`}
    >
      {/* Wadah ukuran tetap: mencegah layout shift */}
      <div
        className={`relative flex items-center justify-center shrink-0 ${boxSizeClass}`}
      >
        {/* Spinner melingkar kecil #730217 (800ms linear) */}
        <span
          aria-hidden="true"
          className={`mykas-refresh-spinner absolute inset-0 rounded-full ${spinnerBorderClass}`}
        />

        {/* Wallet Glow lembut berwarna Orange (#F28C0F) */}
        <span
          aria-hidden="true"
          className="mykas-refresh-wallet-glow pointer-events-none absolute inset-[14%] rounded-full"
        />

        {/* Kepala Master Mascot MyKas: Gentle Floating + Subtle Tilt */}
        <div className="mykas-refresh-head-float relative z-[1] flex items-center justify-center">
          <div className="mykas-refresh-head-tilt relative flex items-center justify-center">
            {layeredAssets ? (
              <div className={`relative ${headImgClass}`}>
                <img
                  src={layeredAssets.headBaseSrc}
                  alt="MyKas"
                  draggable={false}
                  decoding="async"
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain [-webkit-user-drag:none]"
                />
                {layeredAssets.eyesSrc && (
                  <img
                    src={layeredAssets.eyesSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    decoding="async"
                    className={`mykas-refresh-head-eyes pointer-events-none absolute inset-0 h-full w-full object-contain [-webkit-user-drag:none] ${
                      isBlinking ? 'mykas-refresh-head-eyes--blinking' : ''
                    }`}
                  />
                )}
                {layeredAssets.walletIconSrc && (
                  <img
                    src={layeredAssets.walletIconSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    decoding="async"
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain [-webkit-user-drag:none]"
                  />
                )}
              </div>
            ) : (
              <img
                src={headSrc}
                alt="MyKas"
                width={24}
                height={24}
                draggable={false}
                decoding="async"
                className={`pointer-events-none object-contain [-webkit-user-drag:none] ${headImgClass}`}
              />
            )}
          </div>
        </div>
      </div>

      {!compact && (
        <span className="text-[calc(11.5*var(--u,1px))] lg:text-xs font-medium tracking-[-0.01em] text-[#64748B] whitespace-nowrap">
          {resolvedLabel}
        </span>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Wrapper Area Refresh Lokal (Pertahankan Data Lama, Tanpa Full-Screen Block) */
/* -------------------------------------------------------------------------- */

export interface RefreshableSectionProps {
  /** True saat bagian ini sedang menyinkronkan/memperbarui data */
  isRefreshing: boolean;
  /** Label status opsional */
  label?: string;
  /** Ukuran mini loader */
  loaderSize?: 'sm' | 'md';
  /** Posisi indikator mini loader pada area yang diperbarui */
  placement?: 'top-right' | 'inline-header';
  /** Konten data aktual yang tetap ditampilkan selama refresh */
  children: React.ReactNode;
  className?: string;
}

export const RefreshableSection: React.FC<RefreshableSectionProps> = ({
  isRefreshing,
  label,
  loaderSize = 'sm',
  placement = 'top-right',
  children,
  className = '',
}) => {
  return (
    <div className={`relative ${className}`}>
      {placement === 'top-right' && (
        <div
          className={`pointer-events-none absolute top-[calc(10*var(--u,1px))] right-[calc(10*var(--u,1px))] lg:top-3 lg:right-3 z-10 rounded-full bg-white/90 px-[calc(8*var(--u,1px))] py-[calc(4*var(--u,1px))] shadow-[0_1px_4px_rgba(15,23,42,0.05)] transition-opacity duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isRefreshing ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <MascotRefreshLoader
            isRefreshing={isRefreshing}
            size={loaderSize}
            label={label}
            compact={!label}
          />
        </div>
      )}

      {/* Data lama tetap terlihat dan terbaca selama refresh berlangsung */}
      <div
        className={`transition-opacity duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isRefreshing ? 'opacity-85' : 'opacity-100'
        }`}
      >
        {children}
      </div>
    </div>
  );
};
