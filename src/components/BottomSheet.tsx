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
const SHEET_EXIT_DURATION_MS = 380;
const SHEET_SNAP_BACK_MS = 320;
const SHEET_UNMOUNT_DELAY_MS = 420;
const SHEET_BEZIER: CubicBezierTuple = [0.22, 0.61, 0.36, 1];
const SHEET_EASING = 'cubic-bezier(0.22, 0.61, 0.36, 1)';

const DISMISS_THRESHOLD_PX = 96;
const DISMISS_VELOCITY_PX_MS = 0.55;

const BACKDROP_RGB: readonly [number, number, number] = [15, 23, 42]; // #0F172A
const BACKDROP_ALPHA = 0.45;
const STATUS_BAR_IPC_THROTTLE_MS = 40;

let activeSheetThemeCount = 0;
let currentDimFactor = 0;
let themeAnimRafId = 0;
let lastAppliedThemeHex: string | null = null;
let lastIpcEmitAt = 0;
let savedThemeState: {
  metaContent: string | null;
  baseRgb: [number, number, number] | null;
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

function normalizeHex(hex: string | null): string | null {
  if (!hex) return null;
  const trimmed = hex.trim();
  return trimmed ? trimmed.toLowerCase() : null;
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
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const win = window as unknown as {
    MyKasNative?: {
      syncSystemBars?: (statusHex: string, darkTheme: boolean) => void;
    };
    Capacitor?: {
      Plugins?: {
        StatusBar?: {
          setBackgroundColor?: (opts: { color: string }) => Promise<void>;
        };
      };
    };
  };

  const isDark =
    document.documentElement.classList.contains('dark') ||
    document.documentElement.dataset.theme === 'dark';

  try {
    win.MyKasNative?.syncSystemBars?.(color, isDark);
  } catch {
    // Abaikan jika bridge native tidak tersedia
  }

  void win.Capacitor?.Plugins?.StatusBar?.setBackgroundColor?.({ color })?.catch?.(
    () => {}
  );
}

function cancelStatusBarAnimation(): void {
  if (themeAnimRafId) {
    cancelAnimationFrame(themeAnimRafId);
    themeAnimRafId = 0;
  }
}

/**
 * Deteksi jika App.tsx / halaman mengubah meta theme-color saat sheet terbuka atau sedang menutup.
 * Mengembalikan true jika route/warna berubah saat sheet sudah tidak aktif (harus batalkan restore lama).
 */
function syncExternalBaseThemeIfChanged(): boolean {
  if (typeof document === 'undefined') return false;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const currentMeta = metaTheme?.getAttribute('content') ?? null;

  if (
    currentMeta &&
    lastAppliedThemeHex &&
    normalizeHex(currentMeta) !== normalizeHex(lastAppliedThemeHex)
  ) {
    if (activeSheetThemeCount === 0) {
      cancelStatusBarAnimation();
      savedThemeState = null;
      currentDimFactor = 0;
      lastAppliedThemeHex = currentMeta;
      lastIpcEmitAt = 0;
      return true;
    }

    savedThemeState = {
      metaContent: currentMeta,
      baseRgb: parseHexToRgb(currentMeta)
    };
    lastAppliedThemeHex = currentMeta;
  }

  return false;
}

function applyStatusBarDimFactor(factor: number, force = false): void {
  if (typeof document === 'undefined') return;
  if (syncExternalBaseThemeIfChanged()) return;
  if (!savedThemeState?.baseRgb) return;

  const nextFactor = clamp01(factor);
  currentDimFactor = nextFactor;

  const now = performance.now();
  if (!force && now - lastIpcEmitAt < STATUS_BAR_IPC_THROTTLE_MS) {
    return;
  }

  const hex = blendRgbWithBackdrop(savedThemeState.baseRgb, nextFactor);
  if (!force && normalizeHex(hex) === normalizeHex(lastAppliedThemeHex)) return;
  lastAppliedThemeHex = hex;
  lastIpcEmitAt = now;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  metaTheme?.setAttribute('content', hex);
  setNativeStatusBarColor(hex);
}

function restoreSavedStatusBarTheme(): void {
  if (typeof document === 'undefined' || !savedThemeState) return;
  if (syncExternalBaseThemeIfChanged()) return;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (savedThemeState.metaContent !== null) {
    metaTheme?.setAttribute('content', savedThemeState.metaContent);
    setNativeStatusBarColor(savedThemeState.metaContent);
  }
  lastAppliedThemeHex = savedThemeState.metaContent;
  lastIpcEmitAt = 0;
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
  if (syncExternalBaseThemeIfChanged()) return;

  const clampedTarget = clamp01(targetFactor);

  if (durationMs <= 0 || typeof window === 'undefined') {
    applyStatusBarDimFactor(clampedTarget, true);
    onDone?.();
    return;
  }

  const startFactor = currentDimFactor;
  if (Math.abs(clampedTarget - startFactor) < 0.001) {
    applyStatusBarDimFactor(clampedTarget, true);
    onDone?.();
    return;
  }

  const startTime = performance.now();
  const step = (now: number) => {
    if (syncExternalBaseThemeIfChanged()) {
      themeAnimRafId = 0;
      return;
    }

    const rawProgress = clamp01((now - startTime) / durationMs);
    const eased = evalCubicBezier(rawProgress, bezier);
    const nextVal = startFactor + (clampedTarget - startFactor) * eased;

    if (rawProgress < 1) {
      applyStatusBarDimFactor(nextVal, false);
      themeAnimRafId = requestAnimationFrame(step);
    } else {
      themeAnimRafId = 0;
      applyStatusBarDimFactor(clampedTarget, true);
      onDone?.();
    }
  };

  themeAnimRafId = requestAnimationFrame(step);
}

function acquireStatusBarSlot(): void {
  if (typeof document === 'undefined') return;
  cancelStatusBarAnimation();
  syncExternalBaseThemeIfChanged();

  if (activeSheetThemeCount === 0 && !savedThemeState) {
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    const currentMeta = metaTheme?.getAttribute('content') ?? null;
    savedThemeState = {
      metaContent: currentMeta,
      baseRgb: currentMeta ? parseHexToRgb(currentMeta) : null
    };
    currentDimFactor = 0;
    lastAppliedThemeHex = currentMeta;
    lastIpcEmitAt = 0;
  }
  activeSheetThemeCount += 1;
}

function releaseStatusBarSlot(exitDurationMs: number): void {
  if (typeof document === 'undefined') return;
  activeSheetThemeCount = Math.max(0, activeSheetThemeCount - 1);
  if (activeSheetThemeCount === 0) {
    if (syncExternalBaseThemeIfChanged()) return;

    animateStatusBarTo(0, exitDurationMs, SHEET_BEZIER, () => {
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

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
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

  // Pulihkan segera jika komponen di-unmount mendadak saat masih terbuka
  useEffect(() => {
    return () => {
      if (hasThemeSlotRef.current) {
        hasThemeSlotRef.current = false;
        releaseStatusBarSlot(0);
      }
    };
  }, []);

  // Sinkronisasi mount, animasi masuk (RAF ganda), warna status bar, dan unmount +40ms
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let unmountTimer: ReturnType<typeof setTimeout> | null = null;

    if (open) {
      if (!hasThemeSlotRef.current) {
        hasThemeSlotRef.current = true;
        acquireStatusBarSlot();
      }
      setRendered(true);
      dragYRef.current = 0;
      canDragRef.current = false;
      touchStartYRef.current = null;

      if (prefersReducedMotion) {
        setVisible(true);
        animateStatusBarTo(1, 0, SHEET_BEZIER);
      } else {
        raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => {
            setVisible(true);
            animateStatusBarTo(1, SHEET_ENTER_DURATION_MS, SHEET_BEZIER);
          });
        });
      }
    } else {
      setVisible(false);
      if (hasThemeSlotRef.current) {
        hasThemeSlotRef.current = false;
        releaseStatusBarSlot(prefersReducedMotion ? 0 : SHEET_EXIT_DURATION_MS);
      }

      if (prefersReducedMotion) {
        setRendered(false);
        dragYRef.current = 0;
      } else {
        unmountTimer = setTimeout(() => {
          setRendered(false);
          dragYRef.current = 0;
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
    return Boolean(
      target.closest(
        'input, textarea, select, button, [data-no-sheet-drag="true"], [data-sheet-scroll="true"]'
      )
    );
  };

  const applySnapBackToDom = useCallback(() => {
    const snapTransition = prefersReducedMotion
      ? 'none'
      : `transform ${SHEET_SNAP_BACK_MS}ms ${SHEET_EASING}`;
    const backdropSnapTransition = prefersReducedMotion
      ? 'none'
      : `opacity ${SHEET_SNAP_BACK_MS}ms ${SHEET_EASING}`;

    if (sheetRef.current) {
      sheetRef.current.style.transition = snapTransition;
      sheetRef.current.style.transform = 'translate3d(0, 0, 0)';
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = backdropSnapTransition;
      backdropRef.current.style.opacity = '1';
    }
  }, [prefersReducedMotion]);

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

    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none';
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = 'none';
    }
  };

  // Update langsung di GPU compositor (0 React re-render selama menarik sheet)
  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!canDragRef.current || touchStartYRef.current === null) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    const nextY = delta > 0 ? delta : 0;
    dragYRef.current = nextY;

    const nextOpacity = Math.max(0, 1 - nextY / 380);
    if (sheetRef.current) {
      sheetRef.current.style.transform = `translate3d(0, ${nextY}px, 0)`;
    }
    if (backdropRef.current) {
      backdropRef.current.style.opacity = String(nextOpacity);
    }

    if (hasThemeSlotRef.current) {
      cancelStatusBarAnimation();
      applyStatusBarDimFactor(nextOpacity, false);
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

    if (finalY > DISMISS_THRESHOLD_PX || velocity > DISMISS_VELOCITY_PX_MS) {
      const exitTransition = prefersReducedMotion
        ? 'none'
        : `transform ${SHEET_EXIT_DURATION_MS}ms ${SHEET_EASING}`;
      const backdropExitTransition = prefersReducedMotion
        ? 'none'
        : `opacity ${SHEET_EXIT_DURATION_MS}ms ${SHEET_EASING}`;

      if (sheetRef.current) {
        sheetRef.current.style.transition = exitTransition;
      }
      if (backdropRef.current) {
        backdropRef.current.style.transition = backdropExitTransition;
      }
      requestDismiss();
    } else {
      applySnapBackToDom();
      if (hasThemeSlotRef.current) {
        animateStatusBarTo(
          1,
          prefersReducedMotion ? 0 : SHEET_SNAP_BACK_MS,
          SHEET_BEZIER
        );
      }
    }
  };

  const handleTouchCancel = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    canDragRef.current = false;
    touchStartYRef.current = null;
    dragYRef.current = 0;
    applySnapBackToDom();
    if (hasThemeSlotRef.current && open) {
      animateStatusBarTo(
        1,
        prefersReducedMotion ? 0 : SHEET_SNAP_BACK_MS,
        SHEET_BEZIER
      );
    }
  };

  if (!rendered || typeof document === 'undefined') return null;

  const translateStyle = visible
    ? 'translate3d(0, 0, 0)'
    : 'translate3d(0, 100%, 0)';

  const transitionStyle = prefersReducedMotion
    ? 'none'
    : visible
      ? `transform ${SHEET_ENTER_DURATION_MS}ms ${SHEET_EASING}`
      : `transform ${SHEET_EXIT_DURATION_MS}ms ${SHEET_EASING}`;

  const backdropTransitionStyle = prefersReducedMotion
    ? 'none'
    : visible
      ? `opacity ${SHEET_ENTER_DURATION_MS}ms ${SHEET_EASING}`
      : `opacity ${SHEET_EXIT_DURATION_MS}ms ${SHEET_EASING}`;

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
        ref={backdropRef}
        onClick={requestDismiss}
        style={{
          opacity: visible ? 1 : 0,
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
          paddingBottom: 'calc(16 * var(--u) + var(--sab))',
          contain: 'layout style paint'
        }}
        className="will-change-transform backface-hidden relative z-10 w-full max-w-[680px] bg-white rounded-t-[calc(14*var(--u))] shadow-[0_-8px_28px_rgba(15,23,42,0.10)] flex flex-col overflow-hidden"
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
                  className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] text-[#64748B] hover:text-[#730217] active:bg-[#730217]/10 active:text-[#730217] flex items-center justify-center shrink-0 transition-[transform,color,background-color] duration-[240ms] ease-[cubic-bezier(0.22,0.61,0.36,1)] active:scale-90"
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
