import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useBackAction } from '../lib/back';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  /**
   * Wajib true untuk Bottom Sheet yang memiliki kolom pencarian (Suggestion Search)
   * agar tinggi panel terkunci stabil dan tidak melompat saat hasil menyusut.
   */
  fixedHeight?: boolean;
  /** Tinggi custom saat fixedHeight aktif, default '78dvh' */
  heightValue?: string;
  showCloseButton?: boolean;
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const SHEET_ENTER_DURATION_MS = 420;
const SHEET_EXIT_DURATION_MS = 400;
const SHEET_UNMOUNT_DELAY_MS = 440;
const SHEET_ENTER_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const SHEET_EXIT_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

const DISMISS_THRESHOLD_PX = 96;
const DISMISS_VELOCITY_PX_MS = 0.55;

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  fixedHeight = false,
  heightValue = '78dvh',
  showCloseButton = true,
  headerExtra,
  footer,
  children
}) => {
  const { language } = useAppLanguage();

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(
    () => {
      if (
        typeof window === 'undefined' ||
        typeof window.matchMedia !== 'function'
      ) {
        return false;
      }
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  );

  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number>(0);
  const canDragRef = useRef<boolean>(false);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };

    setPrefersReducedMotion(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // Daftarkan ke Global Back Handler (Prioritas 1: tutup Bottom Sheet dulu sebelum pindah layar)
  useBackAction(open, onClose);

  // Sinkronisasi mount, animasi masuk (RAF ganda), dan unmount +40ms
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let unmountTimer: ReturnType<typeof setTimeout> | null = null;

    if (open) {
      setRendered(true);
      setDragY(0);
      setIsDragging(false);

      if (prefersReducedMotion) {
        setVisible(true);
      } else {
        raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => {
            setVisible(true);
          });
        });
      }
    } else {
      setVisible(false);

      if (prefersReducedMotion) {
        setRendered(false);
        setDragY(0);
        setIsDragging(false);
      } else {
        unmountTimer = setTimeout(() => {
          setRendered(false);
          setDragY(0);
          setIsDragging(false);
        }, SHEET_UNMOUNT_DELAY_MS);
      }
    }

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (unmountTimer) clearTimeout(unmountTimer);
    };
  }, [open, prefersReducedMotion]);

  const requestDismiss = useCallback(() => {
    triggerHaptic(8);
    onClose();
  }, [onClose]);

  // Kunci scroll body dan dukung tombol Escape saat Bottom Sheet terbuka
  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        requestDismiss();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [rendered, requestDismiss]);

  const isExcludedFromDrag = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    // Kecualikan input, textarea, dan area daftar scroll dari gestur drag-to-dismiss
    if (
      target.closest(
        'input, textarea, select, [data-no-sheet-drag="true"]'
      )
    ) {
      return true;
    }
    const scrollContainer = target.closest('[data-sheet-scroll="true"]');
    if (scrollContainer && scrollContainer.scrollTop > 2) {
      return true;
    }
    return false;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    if (isExcludedFromDrag(e.target)) {
      canDragRef.current = false;
      return;
    }
    canDragRef.current = true;
    touchStartYRef.current = e.touches[0].clientY;
    touchStartTimeRef.current = performance.now();
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!canDragRef.current || touchStartYRef.current === null) return;
    const currentY = e.touches[0].clientY;
    const delta = currentY - touchStartYRef.current;

    if (delta >= 0) {
      // Tarik ke bawah langsung mengikuti jari (1:1)
      setDragY(delta);
    } else {
      // Tarik ke atas menggunakan kurva rubber-band eksponensial: max * (1 - Math.exp(-delta / damping))
      const absDelta = Math.abs(delta);
      const rubberBand = -26 * (1 - Math.exp(-absDelta / 90));
      setDragY(rubberBand);
    }
  };

  const handleTouchEnd = () => {
    if (!canDragRef.current || touchStartYRef.current === null) return;
    const elapsed = Math.max(1, performance.now() - touchStartTimeRef.current);
    const velocity = dragY / elapsed;

    canDragRef.current = false;
    touchStartYRef.current = null;
    setIsDragging(false);

    if (dragY > DISMISS_THRESHOLD_PX || velocity > DISMISS_VELOCITY_PX_MS) {
      requestDismiss();
    } else {
      setDragY(0);
    }
  };

  const handleTouchCancel = () => {
    canDragRef.current = false;
    touchStartYRef.current = null;
    setIsDragging(false);
    setDragY(0);
  };

  if (!rendered) return null;

  const upwardCompensation = dragY < 0 ? Math.abs(dragY) : 0;

  const translateStyle = visible
    ? `translate3d(0, ${dragY}px, 0)`
    : 'translate3d(0, 100%, 0)';

  const transitionStyle =
    isDragging || prefersReducedMotion
      ? 'none'
      : visible
        ? `transform ${SHEET_ENTER_DURATION_MS}ms ${SHEET_ENTER_EASING}`
        : `transform ${SHEET_EXIT_DURATION_MS}ms ${SHEET_EXIT_EASING}`;

  const backdropTransitionStyle =
    isDragging || prefersReducedMotion
      ? 'none'
      : visible
        ? `opacity ${SHEET_ENTER_DURATION_MS}ms ${SHEET_ENTER_EASING}`
        : `opacity ${SHEET_EXIT_DURATION_MS}ms ${SHEET_EXIT_EASING}`;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-50 flex items-end justify-center select-none"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Bottom Sheet'}
    >
      {/* Backdrop Flat & GPU-Only */}
      <div
        onClick={requestDismiss}
        style={{
          opacity: visible ? Math.max(0, 1 - Math.max(0, dragY) / 380) : 0,
          transition: backdropTransitionStyle
        }}
        className="fixed inset-0 bg-[#0F172A]/45 will-change-[opacity]"
      />

      {/* Panel Sheet — Semi-Rounded, Borderless & Anti Celah Bawah Saat Ditarik ke Atas */}
      <div
        ref={sheetRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        style={{
          transform: translateStyle,
          transition: transitionStyle,
          height: fixedHeight
            ? `calc(${heightValue} + ${upwardCompensation}px)`
            : undefined,
          maxHeight: fixedHeight
            ? `calc(${heightValue} + ${upwardCompensation}px)`
            : `calc(88dvh + ${upwardCompensation}px)`,
          paddingBottom: `calc(16 * var(--u) + var(--sab) + ${upwardCompensation}px)`
        }}
        className="will-change-transform relative z-10 w-full max-w-[680px] bg-white rounded-t-[calc(14*var(--u))] shadow-[0_-8px_28px_rgba(15,23,42,0.10)] flex flex-col overflow-hidden"
      >
        {/* Drag Handle Pill */}
        <div className="w-full pt-[calc(10*var(--u))] pb-[calc(6*var(--u))] flex justify-center shrink-0 cursor-grab active:cursor-grabbing select-none">
          <span className="w-[calc(38*var(--u))] h-[calc(4*var(--u))] rounded-full bg-[#CBD5E1]" />
        </div>

        {/* Header */}
        {(title || showCloseButton || headerExtra) && (
          <div className="px-[calc(18*var(--u))] pt-[calc(4*var(--u))] pb-[calc(12*var(--u))] border-b border-[#F1F5F9] shrink-0">
            <div className="flex items-start justify-between gap-[calc(12*var(--u))]">
              <div className="min-w-0 flex-1">
                {title && (
                  <h2 className="text-[calc(16*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] leading-snug truncate">
                    {title}
                  </h2>
                )}
                {subtitle && (
                  <p className="text-[calc(12*var(--u))] text-[#64748B] mt-[calc(2*var(--u))] leading-normal">
                    {subtitle}
                  </p>
                )}
              </div>

              {showCloseButton && (
                <button
                  type="button"
                  onClick={requestDismiss}
                  aria-label={language === 'id' ? 'Tutup' : 'Close'}
                  className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#64748B] hover:text-[#730217] active:bg-[#730217]/10 active:text-[#730217] flex items-center justify-center shrink-0 transition-[transform,colors] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                >
                  <X className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]" />
                </button>
              )}
            </div>

            {headerExtra && (
              <div className="mt-[calc(12*var(--u))]">{headerExtra}</div>
            )}
          </div>
        )}

        {/* Scrollable Content Area */}
        <div
          data-sheet-scroll="true"
          className="flex-1 overflow-y-auto overscroll-contain px-[calc(18*var(--u))] py-[calc(14*var(--u))]"
        >
          {children}
        </div>

        {/* Optional Sticky Footer */}
        {footer && (
          <div className="px-[calc(18*var(--u))] pt-[calc(12*var(--u))] border-t border-[#F1F5F9] bg-white shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export default BottomSheet;
