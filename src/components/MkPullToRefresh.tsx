import React, { useCallback, useRef, useState } from "react";
import { useAppLanguage } from "../lib/language";
import "../styles/mykas-ptr.css";

interface MyKasPullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  isRefreshing: boolean;
  children: React.ReactNode;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
}

const MAX_PULL_PX = 84;
const THRESHOLD_PX = 52;
const DAMPING = 110;
const REFRESH_HOLD_PX = 44;

export const MyKasPullToRefresh: React.FC<MyKasPullToRefreshProps> = ({
  onRefresh,
  isRefreshing,
  children,
  scrollContainerRef,
}) => {
  const { language } = useAppLanguage();
  const internalScrollRef = useRef<HTMLDivElement | null>(null);
  const containerRef = scrollContainerRef ?? internalScrollRef;

  const startYRef = useRef<number | null>(null);
  const isPullingRef = useRef<boolean>(false);

  const [pullOffset, setPullOffset] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const progress = Math.min(pullOffset / THRESHOLD_PX, 1);
  const isReadyToRelease = pullOffset >= THRESHOLD_PX;

  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (isRefreshing) return;
      const el = containerRef.current;
      if (!el || el.scrollTop > 0) return;

      startYRef.current = e.touches[0].clientY;
      isPullingRef.current = true;
      setIsDragging(true);
    },
    [containerRef, isRefreshing]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (!isPullingRef.current || startYRef.current === null || isRefreshing) {
        return;
      }

      const el = containerRef.current;
      if (!el || el.scrollTop > 0) {
        isPullingRef.current = false;
        setIsDragging(false);
        setPullOffset(0);
        return;
      }

      const deltaY = e.touches[0].clientY - startYRef.current;
      if (deltaY <= 0) {
        setPullOffset(0);
        return;
      }

      // Kurva rubber-band eksponensial (tanpa haptic getar)
      const damped = MAX_PULL_PX * (1 - Math.exp(-deltaY / DAMPING));
      setPullOffset(damped);
    },
    [containerRef, isRefreshing]
  );

  const handleTouchEnd = useCallback(async () => {
    if (!isPullingRef.current) return;

    isPullingRef.current = false;
    startYRef.current = null;
    setIsDragging(false);

    if (pullOffset >= THRESHOLD_PX && !isRefreshing) {
      setPullOffset(REFRESH_HOLD_PX);
      try {
        await onRefresh();
      } finally {
        setPullOffset(0);
      }
    } else {
      setPullOffset(0);
    }
  }, [isRefreshing, onRefresh, pullOffset]);

  const activeOffset = isRefreshing ? REFRESH_HOLD_PX : pullOffset;

  const statusText = isRefreshing
    ? language === "en"
      ? "Updating MyKas data..."
      : "Memperbarui data MyKas..."
    : isReadyToRelease
      ? language === "en"
        ? "Release to refresh"
        : "Lepaskan untuk memperbarui"
      : language === "en"
        ? "Pull to refresh"
        : "Tarik untuk memperbarui";

  const indicatorOpacity = isRefreshing
    ? 1
    : Math.min(Math.max((pullOffset - 8) / 28, 0), 1);

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onContextMenu={(e) => e.preventDefault()}
      className="relative flex-1 overflow-y-auto overscroll-y-none mykas-no-scrollbar select-none"
    >
      {/* Header Elastic Bar — Opsi 1 (Menyatu dengan #730217 + Warm Amber #F28C0F) */}
      <div
        aria-live="polite"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col items-center justify-center bg-[#730217] px-[calc(16*var(--u))]"
        style={{
          height: `${REFRESH_HOLD_PX}px`,
          opacity: indicatorOpacity,
          transform: `translate3d(0, ${Math.min(activeOffset - REFRESH_HOLD_PX, 0)}px, 0)`,
          transition: isDragging
            ? "none"
            : "transform 400ms cubic-bezier(0.16, 1, 0.3, 1), opacity 280ms cubic-bezier(0.16, 1, 0.3, 1)",
        }}
      >
        <span className="font-['Inter'] text-[calc(11*var(--u))] font-medium tracking-[-0.01em] text-white/90">
          {statusText}
        </span>

        <div className="relative mt-[calc(6*var(--u))] h-[calc(3*var(--u))] w-[calc(128*var(--u))] overflow-hidden rounded-full bg-white/15">
          {isRefreshing ? (
            <div className="mykas-elastic-bar-loading h-full w-full rounded-full bg-[#F28C0F]" />
          ) : (
            <div
              className="h-full w-full origin-center rounded-full bg-[#F28C0F]"
              style={{
                transform: `scaleX(${Math.max(progress, 0.08)})`,
                transition: isDragging
                  ? "none"
                  : "transform 320ms cubic-bezier(0.16, 1, 0.3, 1)",
              }}
            />
          )}
        </div>
      </div>

      {/* Konten utama bergeser GPU-only via translate3d */}
      <div
        style={{
          transform: `translate3d(0, ${activeOffset}px, 0)`,
          transition: isDragging
            ? "none"
            : "transform 400ms cubic-bezier(0.16, 1, 0.3, 1)",
          willChange: "transform",
        }}
      >
        {children}
      </div>
    </div>
  );
};

export const MkPullToRefresh = MyKasPullToRefresh;
export default MyKasPullToRefresh;
