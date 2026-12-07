import React, { useRef, useState } from 'react';
import { triggerHaptic } from '../lib/context';

const PTR_MAX_PULL = 128;
const PTR_DAMPING = 165;
const PTR_THRESHOLD = 56;
const PTR_HOLD_HEIGHT = 54;

export interface MkPullToRefreshRenderState {
  isRefreshing: boolean;
  isPulling: boolean;
}

export interface MkPullToRefreshProps {
  onRefresh?: () => Promise<void> | void;
  children:
    | React.ReactNode
    | ((state: MkPullToRefreshRenderState) => React.ReactNode);
  className?: string;
}

export const MkPullToRefresh: React.FC<MkPullToRefreshProps> = ({
  onRefresh,
  children,
  className = ''
}) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const touchStartYRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const thresholdReachedRef = useRef(false);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isRefreshing || e.touches.length !== 1) return;
    if (typeof window !== 'undefined' && window.scrollY > 2) return;
    touchStartYRef.current = e.touches[0].clientY;
    touchStartXRef.current = e.touches[0].clientX;
    thresholdReachedRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      isRefreshing ||
      touchStartYRef.current === null ||
      touchStartXRef.current === null
    ) {
      return;
    }

    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    const dy = currentY - touchStartYRef.current;
    const dx = Math.abs(currentX - touchStartXRef.current);

    if (!isPulling && !thresholdReachedRef.current && dx > dy) {
      return;
    }

    // Jika didorong balik ke atas hingga 0 atau mulai scroll, kembalikan posisi ke 0
    // tetapi JANGAN reset thresholdReachedRef agar refresh tetap berjalan saat jari dilepas
    if ((typeof window !== 'undefined' && window.scrollY > 2) || dy <= 0) {
      if (pullDistance > 0 || isPulling) {
        setPullDistance(0);
        setIsPulling(false);
      }
      return;
    }

    const damped = PTR_MAX_PULL * (1 - Math.exp(-dy / PTR_DAMPING));
    setIsPulling(true);
    setPullDistance(damped);

    if (damped >= PTR_THRESHOLD && !thresholdReachedRef.current) {
      thresholdReachedRef.current = true;
      triggerHaptic(12);
    }
  };

  const handleTouchEnd = async () => {
    const shouldRefresh = thresholdReachedRef.current;

    touchStartYRef.current = null;
    touchStartXRef.current = null;
    thresholdReachedRef.current = false;
    setIsPulling(false);

    // Refresh tetap berjalan saat tangan dilepas jika sebelumnya sudah melewati ambang tarik
    if (shouldRefresh && !isRefreshing) {
      setIsRefreshing(true);
      setPullDistance(PTR_HOLD_HEIGHT);
      triggerHaptic([10, 20]);

      const minDelay = new Promise((resolve) => setTimeout(resolve, 850));
      try {
        await Promise.all([Promise.resolve(onRefresh?.()), minDelay]);
      } finally {
        setIsRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  };

  const pullProgress = Math.min(1, pullDistance / PTR_THRESHOLD);
  const ringCircumference = 2 * Math.PI * 15;
  const ringDashOffset = ringCircumference * (1 - pullProgress * 0.85);
  const isIndicatorVisible = isPulling || isRefreshing || pullDistance > 0;
  const indicatorOffsetY = isIndicatorVisible
    ? Math.max(6, pullDistance * 0.34 - 4)
    : -12;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`relative ${className}`}
    >
      {/* Konten Utama */}
      <div
        style={{
          transform: `translate3d(0, ${pullDistance}px, 0)`,
          transition: isPulling
            ? 'none'
            : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="relative z-10 will-change-transform"
      >
        {typeof children === 'function'
          ? children({ isRefreshing, isPulling })
          : children}
      </div>

      {/* Indikator Custom Pull-to-Refresh Maskot MyKas (Selalu di Depan Konten, Tanpa Teks) */}
      <div
        aria-hidden={!isIndicatorVisible}
        style={{
          opacity: isRefreshing ? 1 : Math.min(1, pullProgress * 1.15),
          transform: `translate3d(0, ${indicatorOffsetY}px, 0) scale(${
            isRefreshing ? 1 : 0.76 + pullProgress * 0.24
          })`,
          transition: isPulling
            ? 'none'
            : 'opacity 300ms cubic-bezier(0.22, 1, 0.36, 1), transform 420ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="absolute inset-x-0 top-0 z-30 flex items-center justify-center pointer-events-none will-change-transform"
      >
        <div className="relative w-[calc(40*var(--u))] h-[calc(40*var(--u))] rounded-full bg-white shadow-[0_2px_10px_rgba(15,23,42,0.10)] flex items-center justify-center">
          <svg
            viewBox="0 0 36 36"
            className={`absolute inset-0 w-full h-full -rotate-90 ${
              isRefreshing ? 'animate-spin' : ''
            }`}
            aria-hidden="true"
          >
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke="rgba(115,2,23,0.12)"
              strokeWidth="2.2"
            />
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke={isRefreshing ? '#F28C0F' : '#730217'}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={
                isRefreshing ? ringCircumference * 0.32 : ringDashOffset
              }
            />
          </svg>
          <img
            src="/images/mykas/mascot/mascot-head.png"
            alt=""
            draggable={false}
            className={`w-[calc(25*var(--u))] h-[calc(25*var(--u))] object-contain pointer-events-none ${
              isRefreshing ? 'animate-mk-breathe' : ''
            }`}
          />
        </div>
      </div>
    </div>
  );
};

export default MkPullToRefresh;
