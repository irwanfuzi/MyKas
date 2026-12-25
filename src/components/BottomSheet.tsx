import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackAction } from '../lib/back';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  ariaLabel?: string;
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

type CubicBezierTuple = readonly [number, number, number, number];

const SHEET_ENTER_DURATION_MS = 420;
const SHEET_EXIT_DURATION_MS = 400;
const SHEET_UNMOUNT_DELAY_MS = 440;
const SHEET_ENTER_BEZIER: CubicBezierTuple = [0.22, 1, 0.36, 1];
const SHEET_EXIT_BEZIER: CubicBezierTuple = [0.32, 0.72, 0, 1];
const SHEET_ENTER_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const SHEET_EXIT_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

const DISMISS_THRESHOLD_PX = 96;
const DISMISS_VELOCITY_PX_MS = 0.55;

const BACKDROP_RGB: readonly [number, number, number] = [15, 23, 42]; // #0F172A
const BACKDROP_ALPHA = 0.45;

let activeSheetThemeCount = 0;
let currentDimFactor = 0;
let themeAnimRafId = 0;
let lastAppliedThemeHex: string | null = null;
let savedThemeState: {
  metaContent: string | null;
  baseRgb: [number, number, number] | null;
  htmlBg: string;
  bodyBg: string;
} | null = null;

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function evalCubicBezier(t: number, bezier: CubicBezierTuple): number {
  const x = clamp01(t);
  if (x === 0 || x === 1) return x;
  const [x1, y1, x2, y2] = bezier;
  const calc = (u: number, p1: number, p2: number) =>
    ((1 - 3 * p2 + 3 * p1) * u + (3 * p2 - 6 * p1)) * u * u + 3 * p1 * u;
  const slope = (u: number, p1: number, p2: number) =>
    3 * (1 - 3 * p2 + 3 * p1) * u * u + 2 * (3 * p2 - 6 * p1) * u + 3 * p1;

  let u = x;
  for (let i = 0; i < 5; i++) {
    const err = calc(u, x1, x2) - x;
    const d = slope(u, x1, x2);
    if (Math.abs(d) < 1e-6) break;
    u = clamp01(u - err / d);
  }
  return clamp01(calc(u, y1, y2));
}

function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)
      ? null
      : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)
      ? null
      : [r, g, b];
  }
  return null;
}

function blendRgbWithBackdrop(
  baseRgb: [number, number, number],
  factor: number
): string {
  const alpha = BACKDROP_ALPHA * clamp01(factor);
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  const r = baseRgb[0] * (1 - alpha) + BACKDROP_RGB[0] * alpha;
  const g = baseRgb[1] * (1 - alpha) + BACKDROP_RGB[1] * alpha;
  const b = baseRgb[2] * (1 - alpha) + BACKDROP_RGB[2] * alpha;
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function setNativeStatusBarColor(color: string): void {
  if (typeof window === 'undefined') return;
  const cap = (
    window as unknown as {
      Capacitor?: {
        Plugins?: {
          StatusBar?: {
            setBackgroundColor?: (opts: { color: string }) => Promise<void>;
          };
        };
      };
    }
  ).Capacitor;
  void cap?.Plugins?.StatusBar?.setBackgroundColor?.({ color })?.catch?.(
    () => {}
  );
}

function cancelStatusBarAnimation(): void {
  if (themeAnimRafId) {
    cancelAnimationFrame(themeAnimRafId);
    themeAnimRafId = 0;
  }
}

function applyStatusBarDimFactor(factor: number): void {
  if (typeof document === 'undefined' || !savedThemeState?.baseRgb) return;
  const nextFactor = clamp01(factor);
  currentDimFactor = nextFactor;
  const hex = blendRgbWithBackdrop(savedThemeState.baseRgb, nextFactor);
  if (hex === lastAppliedThemeHex) return;
  lastAppliedThemeHex = hex;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  metaTheme?.setAttribute('content', hex);
  document.documentElement.style.backgroundColor = hex;
  document.body.style.backgroundColor = hex;
  setNativeStatusBarColor(hex);
}

function restoreSavedStatusBarTheme(): void {
  if (typeof document === 'undefined' || !savedThemeState) return;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (savedThemeState.metaContent !== null) {
    metaTheme?.setAttribute('content', savedThemeState.metaContent);
    setNativeStatusBarColor(savedThemeState.metaContent);
  }
  document.documentElement.style.backgroundColor = savedThemeState.htmlBg;
  document.body.style.backgroundColor = savedThemeState.bodyBg;
  lastAppliedThemeHex = savedThemeState.metaContent;
  currentDimFactor = 0;
  savedThemeState = null;
}

function animateStatusBarTo(
  targetFactor: number,
  durationMs: number,
  bezier: CubicBezierTuple,
  onDone?: () => void
): void {
  cancelStatusBarAnimation();
  const clampedTarget = clamp01(targetFactor);

  if (durationMs <= 0 || typeof window === 'undefined') {
    applyStatusBarDimFactor(clampedTarget);
    onDone?.();
    return;
  }

  const startFactor = currentDimFactor;
  if (Math.abs(clampedTarget - startFactor) < 0.001) {
    applyStatusBarDimFactor(clampedTarget);
    onDone?.();
    return;
  }

  const startTime = performance.now();
  const step = (now: number) => {
    const rawProgress = clamp01((now - startTime) / durationMs);
    const eased = evalCubicBezier(rawProgress, bezier);
    applyStatusBarDimFactor(startFactor + (clampedTarget - startFactor) * eased);

    if (rawProgress < 1) {
      themeAnimRafId = requestAnimationFrame(step);
    } else {
      themeAnimRafId = 0;
      applyStatusBarDimFactor(clampedTarget);
      onDone?.();
    }
  };

  themeAnimRafId = requestAnimationFrame(step);
}

function acquireStatusBarSlot(): void {
  if (typeof document === 'undefined') return;
  if (activeSheetThemeCount === 0 && !savedThemeState) {
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    const currentMeta = metaTheme?.getAttribute('content') ?? null;
    savedThemeState = {
      metaContent: currentMeta,
      baseRgb: currentMeta ? parseHexToRgb(currentMeta) : null,
      htmlBg: document.documentElement.style.backgroundColor,
      bodyBg: document.body.style.backgroundColor
    };
    currentDimFactor = 0;
    lastAppliedThemeHex = currentMeta;
  }
  activeSheetThemeCount += 1;
}

function releaseStatusBarSlot(exitDurationMs: number): void {
  if (typeof document === 'undefined') return;
  activeSheetThemeCount = Math.max(0, activeSheetThemeCount - 1);
  if (activeSheetThemeCount === 0) {
    animateStatusBarTo(0, exitDurationMs, SHEET_EXIT_BEZIER, () => {
      if (activeSheetThemeCount === 0) {
        restoreSavedStatusBarTheme();
      }
    });
  }
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  ariaLabel,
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
  const dragYRef = useRef<number>(0);
  const hasThemeSlotRef = useRef<boolean>(false);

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

  // Sinkronisasi slot warna status bar saat buka/tutup (animasi menyatu dengan backdrop)
  useEffect(() => {
    if (open) {
      if (!hasThemeSlotRef.current) {
        hasThemeSlotRef.current = true;
        acquireStatusBarSlot();
      }
    } else if (hasThemeSlotRef.current) {
      hasThemeSlotRef.current = false;
      releaseStatusBarSlot(prefersReducedMotion ? 0 : SHEET_EXIT_DURATION_MS);
    }
  }, [open, prefersReducedMotion]);

  // Pulihkan segera jika komponen di-unmount mendadak saat masih terbuka
  useEffect(() => {
    return () => {
      if (hasThemeSlotRef.current) {
        hasThemeSlotRef.current = false;
        releaseStatusBarSlot(0);
      }
    };
  }, []);

  // Mulai animasi gelap status bar tepat di frame yang sama dengan animasi masuk backdrop
  useEffect(() => {
    if (!visible || !hasThemeSlotRef.current) return;
    animateStatusBarTo(
      1,
      prefersReducedMotion ? 0 : SHEET_ENTER_DURATION_MS,
      SHEET_ENTER_BEZIER
    );
  }, [visible, prefersReducedMotion]);

  // Sinkronisasi mount, animasi masuk (RAF ganda), dan unmount +40ms
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let unmountTimer: ReturnType<typeof setTimeout> | null = null;

    if (open) {
      setRendered(true);
      dragYRef.current = 0;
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
        dragYRef.current = 0;
        setDragY(0);
        setIsDragging(false);
      } else {
        unmountTimer = setTimeout(() => {
          setRendered(false);
          dragYRef.current = 0;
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
    if (
      target.closest(
        'input, textarea, select, button, [data-no-sheet-drag="true"], [data-sheet-scroll="true"]'
      )
    ) {
      return true;
    }
    return false;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.touches.length !== 1) return;
    if (isExcludedFromDrag(e.target)) {
      canDragRef.current = false;
      return;
    }
    canDragRef.current = true;
    touchStartYRef.current = e.touches[0].clientY;
    touchStartTimeRef.current = performance.now();
    dragYRef.current = 0;
    setDragY(0);
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!canDragRef.current || touchStartYRef.current === null) return;
    const currentY = e.touches[0].clientY;
    const delta = currentY - touchStartYRef.current;

    // Cegah sheet ikut ketarik ke atas saat delta < 0
    const nextY = delta > 0 ? delta : 0;
    dragYRef.current = nextY;
    setDragY(nextY);

    if (hasThemeSlotRef.current) {
      cancelStatusBarAnimation();
      applyStatusBarDimFactor(Math.max(0, 1 - nextY / 380));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!canDragRef.current || touchStartYRef.current === null) return;
    const finalY = dragYRef.current;
    const elapsed = Math.max(1, performance.now() - touchStartTimeRef.current);
    const velocity = finalY / elapsed;

    canDragRef.current = false;
    touchStartYRef.current = null;
    dragYRef.current = 0;
    setIsDragging(false);

    if (finalY > DISMISS_THRESHOLD_PX || velocity > DISMISS_VELOCITY_PX_MS) {
      setDragY(0);
      requestDismiss();
    } else {
      setDragY(0);
      if (hasThemeSlotRef.current) {
        animateStatusBarTo(
          1,
          prefersReducedMotion ? 0 : SHEET_ENTER_DURATION_MS,
          SHEET_ENTER_BEZIER
        );
      }
    }
  };

  const handleTouchCancel = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    canDragRef.current = false;
    touchStartYRef.current = null;
    dragYRef.current = 0;
    setIsDragging(false);
    setDragY(0);
    if (hasThemeSlotRef.current && open) {
      animateStatusBarTo(
        1,
        prefersReducedMotion ? 0 : SHEET_ENTER_DURATION_MS,
        SHEET_ENTER_BEZIER
      );
    }
  };

  if (!rendered || typeof document === 'undefined') return null;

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

  const resolvedAriaLabel =
    typeof title === 'string' && title.trim()
      ? title
      : ariaLabel || 'Bottom Sheet';

  return createPortal(
    <div
      onContextMenu={(e) => e.preventDefault()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onTouchCancel={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[90] flex items-end justify-center select-none"
      role="dialog"
      aria-modal="true"
      aria-label={resolvedAriaLabel}
    >
      {/* Backdrop Flat & GPU-Only */}
      <div
        onClick={requestDismiss}
        style={{
          opacity: visible ? Math.max(0, 1 - dragY / 380) : 0,
          transition: backdropTransitionStyle
        }}
        className="absolute inset-0 bg-[#0F172A]/45 will-change-[opacity]"
      />

      {/* Panel Sheet — Semi-Rounded & Borderless */}
      <div
        ref={sheetRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        style={{
          transform: translateStyle,
          transition: transitionStyle,
          height: fixedHeight ? heightValue : undefined,
          maxHeight: fixedHeight ? heightValue : '88dvh',
          paddingBottom: 'calc(16 * var(--u) + var(--sab))'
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
            <div className="flex items-center justify-between gap-[calc(12*var(--u))]">
              <div className="min-w-0 flex-1">
                {typeof title === 'string' ? (
                  <h2 className="text-[calc(16*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] leading-tight truncate">
                    {title}
                  </h2>
                ) : (
                  title
                )}
              </div>

              {showCloseButton && (
                <button
                  type="button"
                  onClick={requestDismiss}
                  aria-label={language === 'id' ? 'Tutup' : 'Close'}
                  className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#64748B] hover:text-[#730217] active:bg-[#730217]/10 active:text-[#730217] flex items-center justify-center shrink-0 transition-[transform,color,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                >
                  <X className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]" />
                </button>
              )}
            </div>

            {subtitle && (
              <p className="text-[calc(12*var(--u))] text-[#64748B] mt-[calc(3*var(--u))] leading-normal">
                {subtitle}
              </p>
            )}

            {headerExtra && (
              <div className="mt-[calc(12*var(--u))]">{headerExtra}</div>
            )}
          </div>
        )}

        {/* Scrollable Content Area */}
        <div
          data-sheet-scroll="true"
          className={`${
            fixedHeight ? 'flex-1' : 'flex-auto'
          } min-h-0 overflow-y-auto overscroll-contain px-[calc(18*var(--u))] py-[calc(14*var(--u))]`}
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
    </div>,
    document.body
  );
};

export default BottomSheet;
