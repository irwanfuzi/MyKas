import React from 'react';
import { AlertCircle, CheckCircle2, RotateCcw } from 'lucide-react';
import { useAppLanguage } from '../../lib/language';
import { triggerHaptic } from '../../lib/context';
import type { LongProcessStatus } from '../../hooks/useLongProcess';
import {
  HelpfulMascotAnimator,
  type HelpfulMascotLayeredAssets,
} from './HelpfulMascotAnimator';

export interface MascotProcessLoaderProps {
  /** Status proses saat ini */
  status: LongProcessStatus;
  /** Judul proses, misal: "Sedang Menyiapkan Laporan" */
  title: string;
  /** Deskripsi proses */
  description: string;
  /**
   * Persentase aktual (0–100) dari proses nyata.
   * Biarkan null/undefined jika persentase aktual tidak tersedia (mode indeterminate).
   */
  progress?: number | null;
  /** Informasi langkah proses di bawah progress bar */
  processInfo?: string;
  /** Tampilkan tombol Batalkan jika proses dapat dibatalkan */
  cancellable?: boolean;
  onCancel?: () => void;
  /** Konfigurasi Success State */
  successTitle?: string;
  successDescription?: string;
  onSuccessAction?: () => void;
  successActionLabel?: string;
  /** Konfigurasi Error State */
  errorTitle?: string;
  errorMessage?: string | null;
  onRetry?: () => void;
  onClose?: () => void;
  /** Latar: putih (#FFFFFF) atau light gray (#FAFAFA) */
  surface?: 'white' | 'light';
  /** Mode tampilan: overlay modal atau inline card di dalam halaman */
  variant?: 'overlay' | 'inline';
  /** Path kustom aset maskot HELPFUL */
  mascotSrc?: string;
  /** Opsional: aset berlapis */
  layeredAssets?: HelpfulMascotLayeredAssets;
  className?: string;
}

/**
 * Reusable Illustrated Long Process Loader resmi MyKas (personality: HELPFUL).
 * Digunakan untuk sinkronisasi data, ekspor/impor laporan, dan pemrosesan data besar.
 */
export const MascotProcessLoader: React.FC<MascotProcessLoaderProps> = ({
  status,
  title,
  description,
  progress = null,
  processInfo,
  cancellable = false,
  onCancel,
  successTitle,
  successDescription,
  onSuccessAction,
  successActionLabel,
  errorTitle,
  errorMessage,
  onRetry,
  onClose,
  surface = 'white',
  variant = 'overlay',
  mascotSrc = '/images/mykas/mascot/mykas-mascot-helpful.png',
  layeredAssets,
  className = '',
}) => {
  const { language } = useAppLanguage();

  if (status === 'idle' || status === 'cancelled') {
    return null;
  }

  const hasActualProgress =
    typeof progress === 'number' && Number.isFinite(progress);
  const clampedProgress = hasActualProgress
    ? Math.max(0, Math.min(100, Math.round(progress)))
    : null;

  const surfaceBgClass =
    surface === 'light' ? 'bg-[#FAFAFA]' : 'bg-[#FFFFFF]';

  const content = (
    <div
      role="status"
      aria-live="polite"
      aria-busy={status === 'running'}
      onContextMenu={(e) => e.preventDefault()}
      className={`w-full max-w-[calc(360*var(--u,1px))] lg:max-w-[420px] rounded-[calc(10*var(--u,1px))] lg:rounded-[10px] ${surfaceBgClass} px-[calc(22*var(--u,1px))] py-[calc(26*var(--u,1px))] lg:px-7 lg:py-8 text-center font-['Inter',sans-serif] select-none ${
        variant === 'inline'
          ? 'mx-auto shadow-[0_1px_4px_rgba(15,23,42,0.03)]'
          : ''
      } ${className}`}
    >
      {status === 'running' && (
        <div className="flex flex-col items-center">
          {/* 1. Ilustrasi full-body robot (HELPFUL) */}
          <HelpfulMascotAnimator
            src={mascotSrc}
            layeredAssets={layeredAssets}
            alt={title}
            className="mb-[calc(16*var(--u,1px))] lg:mb-4"
          />

          {/* 2. Judul proses */}
          <h2 className="text-[calc(18*var(--u,1px))] lg:text-lg leading-[1.25] font-bold tracking-[-0.02em] text-[#0F172A]">
            {title}
          </h2>

          {/* 3. Deskripsi proses */}
          <p className="mt-[calc(6*var(--u,1px))] lg:mt-1.5 max-w-[calc(290*var(--u,1px))] lg:max-w-[320px] text-[calc(12.5*var(--u,1px))] lg:text-sm leading-[1.45] text-[#64748B]">
            {description}
          </p>

          {/* 4. Linear progress bar (#730217 di atas track #F2F2F2) */}
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clampedProgress ?? undefined}
            className="relative mt-[calc(20*var(--u,1px))] lg:mt-5 h-[calc(6*var(--u,1px))] min-h-[6px] w-full overflow-hidden rounded-full bg-[#F2F2F2]"
          >
            {clampedProgress !== null ? (
              <div
                className="h-full w-full origin-left rounded-full bg-[#730217] transition-transform duration-300 ease-out"
                style={{
                  transform: `scale3d(${clampedProgress / 100}, 1, 1)`,
                }}
              />
            ) : (
              <div className="mykas-process-bar-indeterminate h-full w-full rounded-full bg-[#730217]" />
            )}
          </div>

          {/* 5. Persentase aktual jika tersedia (tidak pernah menampilkan angka palsu) */}
          {clampedProgress !== null && (
            <p className="mt-[calc(8*var(--u,1px))] lg:mt-2 text-[calc(13*var(--u,1px))] lg:text-sm font-bold tracking-[-0.02em] text-[#730217] [font-variant-numeric:tabular-nums]">
              {clampedProgress}%
            </p>
          )}

          {/* 6. Informasi proses */}
          {processInfo && (
            <p className="mt-[calc(6*var(--u,1px))] lg:mt-1.5 text-[calc(11.5*var(--u,1px))] lg:text-xs leading-[1.35] font-medium text-[#64748B]">
              {processInfo}
            </p>
          )}

          {/* Tombol Batalkan (hanya jika proses dapat dibatalkan) */}
          {cancellable && onCancel && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onCancel();
              }}
              className="mt-[calc(20*var(--u,1px))] lg:mt-5 h-[calc(40*var(--u,1px))] lg:h-10 px-[calc(20*var(--u,1px))] lg:px-5 rounded-[calc(8*var(--u,1px))] lg:rounded-[8px] bg-[#FAFAFA] text-[calc(12.5*var(--u,1px))] lg:text-sm font-semibold text-[#0F172A] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
            >
              {language === 'en' ? 'Cancel' : 'Batalkan'}
            </button>
          )}
        </div>
      )}

      {status === 'success' && (
        <div className="flex flex-col items-center py-[calc(8*var(--u,1px))] lg:py-2">
          <span className="mb-[calc(14*var(--u,1px))] lg:mb-3.5 flex h-[calc(52*var(--u,1px))] w-[calc(52*var(--u,1px))] lg:h-14 lg:w-14 items-center justify-center rounded-full bg-[#059669]/10 text-[#059669]">
            <CheckCircle2 className="h-[calc(28*var(--u,1px))] w-[calc(28*var(--u,1px))] lg:h-7 lg:w-7" />
          </span>

          <h2 className="text-[calc(17.5*var(--u,1px))] lg:text-lg font-bold tracking-[-0.02em] text-[#0F172A]">
            {successTitle ??
              (language === 'en' ? 'Process Completed' : 'Proses Selesai')}
          </h2>

          <p className="mt-[calc(6*var(--u,1px))] lg:mt-1.5 max-w-[calc(280*var(--u,1px))] text-[calc(12.5*var(--u,1px))] lg:text-sm leading-[1.45] text-[#64748B]">
            {successDescription ??
              (language === 'en'
                ? 'Your data has been processed successfully.'
                : 'Seluruh data berhasil diproses dengan baik.')}
          </p>

          {(onSuccessAction || onClose) && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                (onSuccessAction ?? onClose)?.();
              }}
              className="mt-[calc(20*var(--u,1px))] lg:mt-5 h-[calc(44*var(--u,1px))] lg:h-11 w-full rounded-[calc(8*var(--u,1px))] lg:rounded-[8px] bg-[#730217] active:bg-[#BF0B2C] text-[calc(13.5*var(--u,1px))] lg:text-sm font-semibold text-white transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
            >
              {successActionLabel ?? (language === 'en' ? 'Done' : 'Selesai')}
            </button>
          )}
        </div>
      )}

      {status === 'error' && (
        <div className="flex flex-col items-center py-[calc(8*var(--u,1px))] lg:py-2">
          <span className="mb-[calc(14*var(--u,1px))] lg:mb-3.5 flex h-[calc(52*var(--u,1px))] w-[calc(52*var(--u,1px))] lg:h-14 lg:w-14 items-center justify-center rounded-full bg-[#BF0B2C]/10 text-[#BF0B2C]">
            <AlertCircle className="h-[calc(28*var(--u,1px))] w-[calc(28*var(--u,1px))] lg:h-7 lg:w-7" />
          </span>

          <h2 className="text-[calc(17.5*var(--u,1px))] lg:text-lg font-bold tracking-[-0.02em] text-[#0F172A]">
            {errorTitle ??
              (language === 'en' ? 'Process Failed' : 'Proses Gagal')}
          </h2>

          <p className="mt-[calc(6*var(--u,1px))] lg:mt-1.5 max-w-[calc(280*var(--u,1px))] text-[calc(12.5*var(--u,1px))] lg:text-sm leading-[1.45] text-[#64748B]">
            {errorMessage ??
              (language === 'en'
                ? 'Something went wrong while processing your request.'
                : 'Terjadi kendala saat memproses permintaan Anda.')}
          </p>

          <div className="mt-[calc(20*var(--u,1px))] lg:mt-5 flex w-full items-center gap-[calc(8*var(--u,1px))] lg:gap-2.5">
            {onClose && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onClose();
                }}
                className="flex-1 h-[calc(44*var(--u,1px))] lg:h-11 rounded-[calc(8*var(--u,1px))] lg:rounded-[8px] bg-[#FAFAFA] text-[calc(13*var(--u,1px))] lg:text-sm font-semibold text-[#0F172A] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
              >
                {language === 'en' ? 'Close' : 'Tutup'}
              </button>
            )}

            {onRetry && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(12);
                  onRetry();
                }}
                className="flex-1 h-[calc(44*var(--u,1px))] lg:h-11 rounded-[calc(8*var(--u,1px))] lg:rounded-[8px] bg-[#730217] active:bg-[#BF0B2C] text-[calc(13*var(--u,1px))] lg:text-sm font-semibold text-white inline-flex items-center justify-center gap-[calc(6*var(--u,1px))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
              >
                <RotateCcw className="h-[calc(15*var(--u,1px))] w-[calc(15*var(--u,1px))] lg:h-4 lg:w-4" />
                <span>{language === 'en' ? 'Try Again' : 'Coba Lagi'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (variant === 'inline') {
    return content;
  }

  return (
    <div
      style={{
        paddingTop:
          'max(env(safe-area-inset-top, 0px), calc(20 * var(--u, 1px)))',
        paddingBottom:
          'max(env(safe-area-inset-bottom, 0px), calc(20 * var(--u, 1px)))',
      }}
      className={`fixed inset-0 z-[9990] flex min-h-[100dvh] w-full items-center justify-center ${surfaceBgClass} px-[calc(20*var(--u,1px))]`}
    >
      {content}
    </div>
  );
};
