import React, { useEffect, useState } from 'react';
import { useAppLanguage } from '../../lib/language';
import {
  FriendlyMascotAnimator,
  type MascotLayeredAssets,
} from './FriendlyMascotAnimator';
import '../../styles/initial-mascot-loading.css';

export interface InitialMascotLoadingProps {
  /** Status aktif loading inisialisasi awal */
  isLoading: boolean;
  /** Opsional: path kustom aset maskot jika diperlukan */
  mascotSrc?: string;
  /** Opsional: aset berlapis untuk animasi mata & tangan independen */
  layeredAssets?: MascotLayeredAssets;
  /** Opsional: nilai progres 0–100 jika ingin mode determinate */
  progress?: number;
  /** Callback setelah animasi keluar selesai dan komponen siap di-unmount */
  onExited?: () => void;
}

const EXIT_TRANSITION_MS = 400;
const UNMOUNT_DELAY_MS = 440;

const COPY = {
  id: {
    title: 'Menyiapkan MyKas',
    description: 'Sebentar ya, kami sedang menyiapkan semuanya untukmu.',
    helper: 'Mohon tunggu...',
    mascotAlt: 'Maskot resmi MyKas melambai ramah',
    ariaLabel: 'Memuat aplikasi MyKas',
  },
  en: {
    title: 'Preparing MyKas',
    description: "Just a moment, we're getting everything ready for you.",
    helper: 'Please wait...',
    mascotAlt: 'Official MyKas mascot waving warmly',
    ariaLabel: 'Loading MyKas application',
  },
} as const;

/**
 * Full-Screen Initial Application Loading khusus Mobile + PWA.
 * Hanya ditampilkan saat inisialisasi awal aplikasi (cold start, cek sesi, konfigurasi awal).
 */
export const InitialMascotLoading: React.FC<InitialMascotLoadingProps> = ({
  isLoading,
  mascotSrc = '/images/mykas/mascot/mykas-mascot-friendly.png',
  layeredAssets,
  progress,
  onExited,
}) => {
  const { language } = useAppLanguage();
  const text = language === 'en' ? COPY.en : COPY.id;

  const [shouldRender, setShouldRender] = useState(isLoading);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (isLoading) {
      setShouldRender(true);
      setIsExiting(false);
      return;
    }

    if (!shouldRender) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    if (prefersReducedMotion) {
      setShouldRender(false);
      onExited?.();
      return;
    }

    setIsExiting(true);
    const unmountTimer = window.setTimeout(() => {
      setShouldRender(false);
      onExited?.();
    }, UNMOUNT_DELAY_MS);

    return () => {
      window.clearTimeout(unmountTimer);
    };
  }, [isLoading, shouldRender, onExited]);

  if (!shouldRender) return null;

  const isDeterminate =
    typeof progress === 'number' && Number.isFinite(progress);
  const clampedProgress = isDeterminate
    ? Math.max(0, Math.min(100, progress))
    : undefined;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={isLoading}
      aria-label={text.ariaLabel}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        transitionProperty: 'opacity, transform',
        transitionDuration: `${EXIT_TRANSITION_MS}ms`,
        transitionTimingFunction: 'cubic-bezier(0.32, 0.72, 0, 1)',
        paddingTop: 'max(env(safe-area-inset-top, 0px), calc(24 * var(--u, 1px)))',
        paddingBottom:
          'max(env(safe-area-inset-bottom, 0px), calc(24 * var(--u, 1px)))',
      }}
      className={`fixed inset-0 z-[9999] flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-[#FFFFFF] px-[calc(24*var(--u,1px))] font-['Inter',sans-serif] select-none touch-none ${
        isExiting
          ? 'pointer-events-none opacity-0 scale-[0.985]'
          : 'opacity-100 scale-100'
      }`}
    >
      <div className="flex w-full max-w-[680px] flex-col items-center text-center">
        {/* 1. Robot (Elemen visual utama, full-body, terpusat horizontal) */}
        <FriendlyMascotAnimator
          src={mascotSrc}
          layeredAssets={layeredAssets}
          alt={text.mascotAlt}
          className="mb-[calc(20*var(--u,1px))]"
        />

        {/* 2. Judul */}
        <h1 className="text-[calc(20*var(--u,1px))] leading-[1.25] font-bold tracking-[-0.02em] text-[#0F172A]">
          {text.title}
        </h1>

        {/* 3. Deskripsi */}
        <p className="mt-[calc(8*var(--u,1px))] max-w-[calc(290*var(--u,1px))] text-[calc(13*var(--u,1px))] leading-[1.45] font-normal text-[#64748B]">
          {text.description}
        </p>

        {/* 4. Indikator loading horizontal berwarna #730217 */}
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clampedProgress}
          className="relative mt-[calc(24*var(--u,1px))] h-[calc(4*var(--u,1px))] min-h-[4px] w-[calc(184*var(--u,1px))] max-w-[220px] overflow-hidden rounded-full bg-[#730217]/12"
        >
          {isDeterminate ? (
            <div
              className="h-full w-full origin-left rounded-full bg-[#730217] transition-transform duration-300 ease-out"
              style={{
                transform: `scale3d(${(clampedProgress ?? 0) / 100}, 1, 1)`,
              }}
            />
          ) : (
            <div className="mykas-loading-bar-indeterminate h-full w-full rounded-full bg-[#730217]" />
          )}
        </div>

        {/* 5. Teks pendukung */}
        <p className="mt-[calc(10*var(--u,1px))] text-[calc(11*var(--u,1px))] leading-[1.2] font-medium tracking-[0.01em] text-[#64748B] [font-variant-numeric:tabular-nums]">
          {text.helper}
        </p>
      </div>
    </div>
  );
};
