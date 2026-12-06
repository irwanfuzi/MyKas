import React from 'react';
import { SearchX } from 'lucide-react';
import { useAppLanguage } from '../../lib/language';
import '../../styles/search-dots-loader.css';

export interface SearchDotsLoaderProps {
  /** Ukuran titik: sm = 6px, md = 7px, lg = 8px */
  size?: 'sm' | 'md' | 'lg';
  /** Teks pendukung opsional di bawah/samping titik */
  label?: string;
  /** Tata letak vertikal (area hasil pencarian) atau horizontal (inline) */
  layout?: 'stacked' | 'inline';
  className?: string;
}

/**
 * Reusable 3-Dot Search Loader resmi MyKas (#730217).
 * Khusus untuk pencarian normal (tanpa ilustrasi robot).
 */
export const SearchDotsLoader: React.FC<SearchDotsLoaderProps> = ({
  size = 'md',
  label,
  layout = 'stacked',
  className = '',
}) => {
  const { language } = useAppLanguage();

  const dotSizeClass =
    size === 'sm'
      ? 'w-[6px] h-[6px]'
      : size === 'lg'
        ? 'w-[8px] h-[8px]'
        : 'w-[7px] h-[7px]';

  const gapClass =
    size === 'sm' ? 'gap-[5px]' : size === 'lg' ? 'gap-[7px]' : 'gap-[6px]';

  const defaultAriaLabel =
    language === 'en' ? 'Searching...' : 'Sedang mencari...';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label || defaultAriaLabel}
      className={`select-none ${
        layout === 'inline'
          ? 'inline-flex items-center gap-[calc(8*var(--u,1px))] lg:gap-2'
          : 'flex flex-col items-center justify-center gap-[calc(10*var(--u,1px))] lg:gap-2.5'
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className={`flex items-center justify-center py-[4px] ${gapClass}`}
      >
        <span className={`mykas-search-dot mykas-search-dot--1 rounded-full ${dotSizeClass}`} />
        <span className={`mykas-search-dot mykas-search-dot--2 rounded-full ${dotSizeClass}`} />
        <span className={`mykas-search-dot mykas-search-dot--3 rounded-full ${dotSizeClass}`} />
      </div>

      {label && (
        <span className="text-[calc(12*var(--u,1px))] lg:text-xs font-medium tracking-[-0.01em] text-[#64748B]">
          {label}
        </span>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Wrapper Area Hasil Pencarian (Query Tetap Terjaga, Tidak Ganti Halaman)     */
/* -------------------------------------------------------------------------- */

export interface SearchResultsContainerProps {
  /** True hanya selama request/filtering pencarian sedang berjalan */
  isSearching: boolean;
  /** True jika pencarian selesai dan hasil kosong */
  isEmpty: boolean;
  /** Kata kunci pencarian saat ini (untuk pesan empty state yang kontekstual) */
  query?: string;
  /** Label opsional saat loading pencarian */
  loadingLabel?: string;
  /** Custom Empty State jika modul punya tampilan kosong sendiri */
  emptyState?: React.ReactNode;
  /** Tinggi minimum area hasil agar stabil tanpa layout shift berlebihan */
  minHeightClassName?: string;
  /** Daftar hasil pencarian aktual */
  children: React.ReactNode;
  className?: string;
}

export const SearchResultsContainer: React.FC<SearchResultsContainerProps> = ({
  isSearching,
  isEmpty,
  query = '',
  loadingLabel,
  emptyState,
  minHeightClassName = 'min-h-[calc(140*var(--u,1px))] lg:min-h-[160px]',
  children,
  className = '',
}) => {
  const { language } = useAppLanguage();
  const trimmedQuery = query.trim();

  if (isSearching) {
    return (
      <div
        className={`flex w-full items-center justify-center py-[calc(28*var(--u,1px))] lg:py-8 ${minHeightClassName} ${className}`}
      >
        <SearchDotsLoader
          size="md"
          label={
            loadingLabel ??
            (language === 'en' ? 'Searching...' : 'Mencari...')
          }
        />
      </div>
    );
  }

  if (isEmpty) {
    if (emptyState) {
      return (
        <div className={`mykas-search-results-reveal ${className}`}>
          {emptyState}
        </div>
      );
    }

    return (
      <div
        className={`mykas-search-results-reveal flex w-full flex-col items-center justify-center px-[calc(20*var(--u,1px))] py-[calc(32*var(--u,1px))] lg:py-10 text-center select-none ${minHeightClassName} ${className}`}
      >
        <span className="mb-[calc(10*var(--u,1px))] lg:mb-2.5 flex h-[calc(42*var(--u,1px))] w-[calc(42*var(--u,1px))] lg:h-11 lg:w-11 items-center justify-center rounded-[calc(10*var(--u,1px))] lg:rounded-[10px] bg-[#730217]/[0.06] text-[#730217]/70">
          <SearchX className="h-[calc(20*var(--u,1px))] w-[calc(20*var(--u,1px))] lg:h-5 lg:w-5" />
        </span>

        <p className="text-[calc(13.5*var(--u,1px))] lg:text-sm font-semibold tracking-[-0.01em] text-[#0F172A]">
          {language === 'en' ? 'No results found' : 'Hasil tidak ditemukan'}
        </p>

        <p className="mt-[calc(4*var(--u,1px))] lg:mt-1 max-w-[calc(260*var(--u,1px))] lg:max-w-[280px] text-[calc(12*var(--u,1px))] lg:text-xs leading-[1.4] text-[#64748B]">
          {trimmedQuery
            ? language === 'en'
              ? `No matching data for "${trimmedQuery}". Try another keyword.`
              : `Tidak ada data yang cocok untuk "${trimmedQuery}". Coba kata kunci lain.`
            : language === 'en'
              ? 'Try adjusting your search keyword or filter.'
              : 'Coba ubah kata kunci pencarian atau filter Anda.'}
        </p>
      </div>
    );
  }

  return (
    <div className={`mykas-search-results-reveal ${className}`}>{children}</div>
  );
};
