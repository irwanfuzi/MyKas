import React, { useEffect, useState } from 'react';
import { useAppLanguage } from '../../lib/language';
import '../../styles/filter-loading.css';

export interface FilterLoadingProps {
  /** State loading filter yang sudah ada di modul pemanggil */
  isLoading: boolean;
  /**
   * Jeda singkat (ms) sebelum indikator muncul.
   * Mencegah loading berkedip jika hasil filter tersedia instan secara lokal.
   * Default: 120ms.
   */
  delayMs?: number;
  /** Ukuran titik: sm = 6px, md = 7px, lg = 8px */
  size?: 'sm' | 'md' | 'lg';
  /** Teks pendukung opsional */
  label?: string;
  /** Mode tata letak indikator */
  layout?: 'stacked' | 'inline';
  className?: string;
}

/**
 * Reusable Filter Loading (3 titik Burgundy #730217, tanpa maskot robot).
 * Tidak mengubah business logic dan tidak membuat request tambahan.
 */
export const FilterLoading: React.FC<FilterLoadingProps> = ({
  isLoading,
  delayMs = 120,
  size = 'md',
  label,
  layout = 'stacked',
  className = '',
}) => {
  const { language } = useAppLanguage();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      setVisible(false);
      return;
    }

    if (delayMs <= 0) {
      setVisible(true);
      return;
    }

    const timer = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isLoading, delayMs]);

  if (!visible) return null;

  const dotSizeClass =
    size === 'sm'
      ? 'w-[6px] h-[6px]'
      : size === 'lg'
        ? 'w-[8px] h-[8px]'
        : 'w-[7px] h-[7px]';

  const gapClass =
    size === 'sm' ? 'gap-[5px]' : size === 'lg' ? 'gap-[7px]' : 'gap-[6px]';

  const ariaLabel =
    label ??
    (language === 'en' ? 'Applying filter...' : 'Menerapkan filter...');

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={ariaLabel}
      className={`select-none ${
        layout === 'inline'
          ? 'inline-flex items-center gap-[calc(8*var(--u,1px))] lg:gap-2'
          : 'flex flex-col items-center justify-center gap-[calc(8*var(--u,1px))] lg:gap-2'
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className={`flex items-center justify-center py-[4px] ${gapClass}`}
      >
        <span
          className={`mykas-filter-dot mykas-filter-dot--1 rounded-full ${dotSizeClass}`}
        />
        <span
          className={`mykas-filter-dot mykas-filter-dot--2 rounded-full ${dotSizeClass}`}
        />
        <span
          className={`mykas-filter-dot mykas-filter-dot--3 rounded-full ${dotSizeClass}`}
        />
      </div>

      {label && (
        <span className="text-[calc(11.5*var(--u,1px))] lg:text-xs font-medium tracking-[-0.01em] text-[#64748B]">
          {label}
        </span>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Wrapper Area Konten Hasil Filter (Struktur Halaman & Navigasi Tetap Aktif)  */
/* -------------------------------------------------------------------------- */

export interface FilterContentContainerProps {
  /** State loading dari modul filter yang sudah ada */
  isFiltering: boolean;
  /**
   * True jika filter diproses langsung secara lokal & sinkron.
   * Jika true, indikator loading tidak akan ditampilkan.
   */
  isLocalInstant?: boolean;
  /** Jeda sebelum menampilkan loading agar tidak berkedip pada respons cepat */
  delayMs?: number;
  /** Label opsional di bawah 3 titik loading */
  loadingLabel?: string;
  /**
   * 'overlay' mempertahankan struktur konten sebelumnya dengan overlay tipis lokal;
   * 'replace' mengganti hanya area daftar konten saat belum ada data.
   */
  mode?: 'overlay' | 'replace';
  /** Tinggi minimum area saat mode 'replace' untuk mencegah layout shift */
  minHeightClassName?: string;
  /** Konten hasil filter */
  children: React.ReactNode;
  className?: string;
}

export const FilterContentContainer: React.FC<FilterContentContainerProps> = ({
  isFiltering,
  isLocalInstant = false,
  delayMs = 120,
  loadingLabel,
  mode = 'overlay',
  minHeightClassName = 'min-h-[calc(140*var(--u,1px))] lg:min-h-[160px]',
  children,
  className = '',
}) => {
  const shouldLoad = isFiltering && !isLocalInstant;

  if (mode === 'replace' && shouldLoad) {
    return (
      <div
        className={`flex w-full items-center justify-center py-[calc(28*var(--u,1px))] lg:py-8 ${minHeightClassName} ${className}`}
      >
        <FilterLoading
          isLoading={shouldLoad}
          delayMs={delayMs}
          label={loadingLabel}
        />
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      <div
        className={`transition-opacity duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          shouldLoad ? 'opacity-55 pointer-events-none' : 'opacity-100'
        }`}
      >
        {children}
      </div>

      {shouldLoad && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[calc(10*var(--u,1px))] lg:rounded-[10px]">
          <div className="rounded-full bg-white/95 px-[calc(14*var(--u,1px))] py-[calc(8*var(--u,1px))] lg:px-4 lg:py-2 shadow-[0_2px_10px_rgba(15,23,42,0.06)]">
            <FilterLoading
              isLoading={shouldLoad}
              delayMs={delayMs}
              label={loadingLabel}
              layout={loadingLabel ? 'inline' : 'stacked'}
            />
          </div>
        </div>
      )}
    </div>
  );
};
