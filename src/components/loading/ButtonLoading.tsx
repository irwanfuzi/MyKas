import React from 'react';
import { useAppLanguage } from '../../lib/language';
import { triggerHaptic } from '../../lib/context';
import '../../styles/button-loading.css';

export type ButtonLoadingVariant =
  | 'primary'
  | 'danger'
  | 'white'
  | 'outline'
  | 'tonal';

export type ButtonLoadingSize = 'sm' | 'md' | 'lg';

export type ButtonLoadingPreset =
  | 'saving'
  | 'updating'
  | 'processing'
  | 'sending'
  | 'deleting';

/* -------------------------------------------------------------------------- */
/* 1. ButtonSpinner — Primitif spinner 16–18px untuk disisipkan ke tombol ada  */
/* -------------------------------------------------------------------------- */

export interface ButtonSpinnerProps {
  /** 'white' untuk tombol Burgundy/solid, 'burgundy' (#730217) untuk tombol putih/outline */
  tone?: 'white' | 'burgundy';
  /** Ukuran spinner: sm = 16px, md = 17px, lg = 18px */
  size?: ButtonLoadingSize;
  className?: string;
}

export const ButtonSpinner: React.FC<ButtonSpinnerProps> = ({
  tone = 'white',
  size = 'md',
  className = '',
}) => {
  const dimensionClass =
    size === 'sm'
      ? 'w-[16px] h-[16px]'
      : size === 'lg'
        ? 'w-[18px] h-[18px]'
        : 'w-[17px] h-[17px]';

  const toneClass =
    tone === 'burgundy'
      ? 'mykas-btn-spinner--burgundy'
      : 'mykas-btn-spinner--white';

  return (
    <span
      aria-hidden="true"
      className={`mykas-btn-spinner ${dimensionClass} ${toneClass} ${className}`}
    />
  );
};

/* -------------------------------------------------------------------------- */
/* 2. ButtonLoading — Reusable Action Button dengan Anti-Layout-Shift          */
/* -------------------------------------------------------------------------- */

const PRESET_LABELS: Record<ButtonLoadingPreset, { id: string; en: string }> = {
  saving: { id: 'Menyimpan...', en: 'Saving...' },
  updating: { id: 'Memperbarui...', en: 'Updating...' },
  processing: { id: 'Memproses...', en: 'Processing...' },
  sending: { id: 'Mengirim...', en: 'Sending...' },
  deleting: { id: 'Menghapus...', en: 'Deleting...' },
};

export interface ButtonLoadingProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Status loading dari proses asynchronous yang sudah ada */
  isLoading?: boolean;
  /** Variasi visual tombol sesuai standar MyKas */
  variant?: ButtonLoadingVariant;
  /** Ukuran tombol */
  size?: ButtonLoadingSize;
  /** Teks khusus saat loading (misal: "Menyimpan...", "Memperbarui...") */
  loadingText?: string;
  /** Preset teks loading dwibahasa jika loadingText tidak diisi manual */
  loadingPreset?: ButtonLoadingPreset;
  /** Lebar penuh mengikuti wadah */
  fullWidth?: boolean;
  /** Ikon opsional di kiri label saat idle */
  leftIcon?: React.ReactNode;
  /** Aktifkan haptic feedback ringan saat ditekan */
  haptic?: boolean;
}

export const ButtonLoading: React.FC<ButtonLoadingProps> = ({
  isLoading = false,
  variant = 'primary',
  size = 'lg',
  loadingText,
  loadingPreset,
  fullWidth = false,
  leftIcon,
  haptic = true,
  disabled,
  type = 'button',
  onClick,
  children,
  className = '',
  ...rest
}) => {
  const { language } = useAppLanguage();
  const isDisabled = Boolean(disabled || isLoading);

  const spinnerTone: 'white' | 'burgundy' =
    variant === 'primary' || variant === 'danger' ? 'white' : 'burgundy';

  const resolvedLoadingText =
    loadingText ??
    (loadingPreset ? PRESET_LABELS[loadingPreset][language] : undefined);

  const variantClasses: Record<ButtonLoadingVariant, string> = {
    primary: 'bg-[#730217] active:bg-[#BF0B2C] text-white',
    danger: 'bg-[#BF0B2C] active:bg-[#990923] text-white',
    white:
      'bg-[#FFFFFF] text-[#730217] shadow-[0_1px_4px_rgba(15,23,42,0.05)]',
    outline:
      'bg-transparent border border-[#730217] text-[#730217] active:bg-[#730217]/[0.05]',
    tonal: 'bg-[#FAFAFA] text-[#0F172A] active:bg-[#F1F5F9]',
  };

  const sizeClasses: Record<ButtonLoadingSize, string> = {
    sm: 'h-[calc(36*var(--u,1px))] lg:h-9 px-[calc(12*var(--u,1px))] lg:px-3.5 text-[calc(12*var(--u,1px))] lg:text-xs',
    md: 'h-[calc(40*var(--u,1px))] lg:h-10 px-[calc(16*var(--u,1px))] lg:px-4 text-[calc(13*var(--u,1px))] lg:text-sm',
    lg: 'h-[calc(44*var(--u,1px))] lg:h-11 px-[calc(18*var(--u,1px))] lg:px-5 text-[calc(13.5*var(--u,1px))] lg:text-sm',
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      e.preventDefault();
      return;
    }
    if (haptic) {
      triggerHaptic(10);
    }
    onClick?.(e);
  };

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={isLoading}
      aria-disabled={isDisabled}
      onClick={handleClick}
      className={`inline-grid place-items-center rounded-[calc(8*var(--u,1px))] lg:rounded-[8px] font-['Inter',sans-serif] font-semibold tracking-[-0.01em] select-none transition-[transform,opacity,background-color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        fullWidth ? 'w-full' : ''
      } ${variantClasses[variant]} ${sizeClasses[size]} ${
        isDisabled
          ? 'cursor-not-allowed opacity-75'
          : 'cursor-pointer active:scale-[0.98]'
      } ${className}`}
      {...rest}
    >
      {/* Layer Idle: tetap menempati grid cell agar lebar & tinggi tombol tidak berubah */}
      <span
        aria-hidden={isLoading}
        className={`col-start-1 row-start-1 inline-flex items-center justify-center gap-[calc(6*var(--u,1px))] lg:gap-2 whitespace-nowrap transition-opacity duration-[180ms] ${
          isLoading ? 'opacity-0 invisible' : 'opacity-100 visible'
        }`}
      >
        {leftIcon}
        <span>{children}</span>
      </span>

      {/* Layer Loading: berada di grid cell yang sama, bebas layout shift */}
      <span
        aria-hidden={!isLoading}
        className={`col-start-1 row-start-1 inline-flex items-center justify-center gap-[calc(8*var(--u,1px))] lg:gap-2 whitespace-nowrap transition-opacity duration-[180ms] ${
          isLoading ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'
        }`}
      >
        <ButtonSpinner tone={spinnerTone} size={size} />
        {resolvedLoadingText && <span>{resolvedLoadingText}</span>}
      </span>
    </button>
  );
};
