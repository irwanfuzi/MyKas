import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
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

const SHEET_TRANSITION_MS = 420;
const UNMOUNT_BUFFER_MS = 40; // Total 460ms (+40ms lebih lambat dari transisi agar tidak terpotong)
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
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number>(0);
  const canDragRef = useRef<boolean>(false);

  // Sinkronisasi mount, animasi masuk (RAF ganda), dan unmount +40ms
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let unmountTimer: ReturnType<typeof setTimeout> | null = null;

    if (open) {
      setRendered(true);
      setDragY(0);
      setIsDragging(false);
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setVisible(true);
        });
      });
    } else {
      setVisible(false);
      unmountTimer = setTimeout(() => {
        setRendered(false);
        setDragY(0);
        setIsDragging(false);
      }, SHEET_TRANSITION_MS + UNMOUNT_BUFFER_MS);
    }

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (unmountTimer) clearTimeout(unmountTimer);
    };
  }, [open]);

  // Kunci scroll body saat Bottom Sheet terbuka
  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [rendered]);

  const requestDismiss = useCallback(() => {
    triggerHaptic(8);
    onClose();
  }, [onClose]);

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

  if (!rendered) return null;

  const translateStyle = visible
    ? `translate3d(0, ${dragY}px, 0)`
    : 'translate3d(0, 100%, 0)';

  const transitionStyle = isDragging
    ? 'none'
    : visible
      ? 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)'
      : 'transform 420ms cubic-bezier(0.32, 0.72, 0, 1)';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Bottom Sheet'}
    >
      {/* Backdrop */}
      <div
        onClick={requestDismiss}
        style={{
          opacity: visible ? Math.max(0, 1 - dragY / 380) : 0,
          transition: isDragging
            ? 'none'
            : 'opacity 420ms cubic-bezier(0.16, 1, 0.3, 1)'
        }}
        className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]"
      />

      {/* Panel Sheet */}
      <div
        ref={sheetRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform: translateStyle,
          transition: transitionStyle,
          height: fixedHeight ? heightValue : undefined,
          maxHeight: fixedHeight ? heightValue : '88dvh',
          paddingBottom: 'calc(16 * var(--u) + var(--sab))'
        }}
        className="gpu-layer relative z-10 w-full max-w-[680px] bg-white rounded-t-[calc(24*var(--u))] border-t border-[#E2E8F0] flex flex-col overflow-hidden"
      >
        {/* Drag Handle Pill */}
        <div className="w-full pt-[calc(10*var(--u))] pb-[calc(6*var(--u))] flex justify-center shrink-0 cursor-grab active:cursor-grabbing">
          <span className="w-[calc(40*var(--u))] h-[calc(4*var(--u))] rounded-full bg-[#CBD5E1]" />
        </div>

        {/* Header */}
        {(title || showCloseButton || headerExtra) && (
          <div className="px-[calc(20*var(--u))] pt-[calc(4*var(--u))] pb-[calc(12*var(--u))] border-b border-[#F1F5F9] shrink-0">
            <div className="flex items-start justify-between gap-[calc(12*var(--u))]">
              <div className="min-w-0 flex-1">
                {title && (
                  <h2 className="text-[calc(17*var(--u))] font-bold text-[#0F172A] leading-snug truncate">
                    {title}
                  </h2>
                )}
                {subtitle && (
                  <p className="text-[calc(12.5*var(--u))] text-[#64748B] mt-[calc(2*var(--u))] leading-normal">
                    {subtitle}
                  </p>
                )}
              </div>

              {showCloseButton && (
                <button
                  type="button"
                  onClick={requestDismiss}
                  aria-label="Close"
                  className="w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded-full bg-[#F2F2F2] text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-200 active:scale-90"
                >
                  <X className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]" />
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
          className="flex-1 overflow-y-auto overscroll-contain px-[calc(20*var(--u))] py-[calc(14*var(--u))]"
        >
          {children}
        </div>

        {/* Optional Sticky Footer */}
        {footer && (
          <div className="px-[calc(20*var(--u))] pt-[calc(12*var(--u))] border-t border-[#F1F5F9] bg-white shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export default BottomSheet;
