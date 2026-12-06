import React, { useRef, useState } from 'react';
import { useAppLanguage } from '../lib/language';
import { triggerHaptic } from '../lib/context';

const PTR_MAX_PULL = 88;
const PTR_DAMPING = 130;
const PTR_THRESHOLD = 52;
const PTR_HOLD_HEIGHT = 60;

export interface MkPullToRefreshProps {
  onRefresh?: () => Promise<void> | void;
  children: React.ReactNode;
  className?: string;
}

export const MkPullToRefresh: React.FC<MkPullToRefreshProps> = ({
  onRefresh,
  children,
  className = ''
}) => {
  const { language } = useAppLanguage();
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

    if (
      (typeof window !== 'undefined' && window.scrollY > 2) ||
      dy <= 0 ||
      (!isPulling && dx > dy)
    ) {
      if (isPulling) {
        setIsPulling(false);
        setPullDistance(0);
      }
      return;
    }

    const damped = PTR_MAX_PULL * (1 - Math.exp(-dy / PTR_DAMPING));
    setIsPulling(true);
    setPullDistance(damped);

    if (damped >= PTR_THRESHOLD && !thresholdReachedRef.current) {
      thresholdReachedRef.current = true;
      triggerHaptic(12);
    } else if (damped < PTR_THRESHOLD && thresholdReachedRef.current) {
      thresholdReachedRef.current = false;
    }
  };

  const handleTouchEnd = async () => {
    if (!isPulling) {
      touchStartYRef.current = null;
      touchStartXRef.current = null;
      return;
    }

    touchStartYRef.current = null;
    touchStartXRef.current = null;
    setIsPulling(false);

    if (pullDistance >= PTR_THRESHOLD && !isRefreshing) {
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

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`relative ${className}`}
    >
      {/* Indikator Custom Pull-to-Refresh Beridentitas MyKas */}
      <div
        aria-live="polite"
        style={{
          opacity: isRefreshing ? 1 : Math.min(1, pullProgress * 1.15),
          transform: `translate3d(0, ${Math.max(0, pullDistance * 0.18 - 6)}px, 0) scale(${
            isRefreshing ? 1 : 0.78 + pullProgress * 0.22
          })`,
          transition: isPulling
            ? 'none'
            : 'opacity 300ms cubic-bezier(0.22, 1, 0.36, 1), transform 420ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="absolute inset-x-0 top-0 z-10 flex flex-col items-center justify-center pointer-events-none"
      >
        <div className="relative w-[calc(38*var(--u))] h-[calc(38*var(--u))] rounded-full bg-white shadow-[0_2px_10px_rgba(15,23,42,0.08)] flex items-center justify-center">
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
            src="/images/mykas/logo/logo_mykas.png"
            alt=""
            draggable={false}
            className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] object-contain pointer-events-none ${
              isRefreshing ? 'animate-mk-breathe' : ''
            }`}
          />
        </div>
        <span className="mt-[calc(4*var(--u))] text-[calc(10*var(--u))] font-medium text-[#64748B] tracking-[-0.01em]">
          {isRefreshing
            ? language === 'id'
              ? 'Menyinkronkan MyKas...'
              : 'Syncing MyKas...'
            : pullDistance >= PTR_THRESHOLD
              ? language === 'id'
                ? 'Lepas untuk memperbarui'
                : 'Release to refresh'
              : language === 'id'
                ? 'Tarik untuk memperbarui'
                : 'Pull to refresh'}
        </span>
      </div>

      {/* Konten Utama */}
      <div
        style={{
          transform: `translate3d(0, ${pullDistance}px, 0)`,
          transition: isPulling
            ? 'none'
            : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="will-change-transform"
      >
        {children}
      </div>
    </div>
  );
};

export default MkPullToRefresh;
