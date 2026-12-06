import React from 'react';
import '../../styles/skeleton-shimmer.css';

/* -------------------------------------------------------------------------- */
/* Helper Wrapper: Pertahankan data valid saat refresh, cegah layout shift     */
/* -------------------------------------------------------------------------- */

export interface SkeletonSectionProps {
  /** True saat data sedang dimuat */
  isLoading: boolean;
  /**
   * True jika data sebelumnya sudah tersedia dan masih valid.
   * Jika true, data lama tetap ditampilkan selama refresh (tidak diganti skeleton).
   */
  hasData?: boolean;
  /** Komponen skeleton yang ditampilkan saat loading awal (belum ada data) */
  fallback: React.ReactNode;
  /** Konten aktual */
  children: React.ReactNode;
  className?: string;
}

export const SkeletonSection: React.FC<SkeletonSectionProps> = ({
  isLoading,
  hasData = false,
  fallback,
  children,
  className = '',
}) => {
  if (isLoading && !hasData) {
    return (
      <div aria-busy="true" aria-live="polite" className={className}>
        {fallback}
      </div>
    );
  }

  return <div className={`mykas-skeleton-reveal ${className}`}>{children}</div>;
};

/* -------------------------------------------------------------------------- */
/* 1. SkeletonText                                                             */
/* -------------------------------------------------------------------------- */

export interface SkeletonTextProps {
  lines?: number;
  width?: string;
  lastLineWidth?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const SkeletonText: React.FC<SkeletonTextProps> = ({
  lines = 1,
  width = '100%',
  lastLineWidth = '68%',
  size = 'sm',
  className = '',
}) => {
  const heightClass =
    size === 'xs'
      ? 'h-[calc(10*var(--sk-u))] lg:h-[10px]'
      : size === 'md'
        ? 'h-[calc(14*var(--sk-u))] lg:h-[14px]'
        : 'h-[calc(12*var(--sk-u))] lg:h-[12px]';

  if (lines <= 1) {
    return (
      <div
        aria-hidden="true"
        style={{ width }}
        className={`mykas-skeleton rounded-[calc(6*var(--sk-u))] lg:rounded-[6px] ${heightClass} ${className}`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex flex-col gap-[calc(8*var(--sk-u))] lg:gap-2 ${className}`}
    >
      {Array.from({ length: lines }).map((_, idx) => {
        const isLast = idx === lines - 1;
        return (
          <div
            key={idx}
            style={{ width: isLast ? lastLineWidth : width }}
            className={`mykas-skeleton rounded-[calc(6*var(--sk-u))] lg:rounded-[6px] ${heightClass}`}
          />
        );
      })}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. SkeletonTitle                                                            */
/* -------------------------------------------------------------------------- */

export interface SkeletonTitleProps {
  width?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const SkeletonTitle: React.FC<SkeletonTitleProps> = ({
  width = '46%',
  size = 'md',
  className = '',
}) => {
  const heightClass =
    size === 'sm'
      ? 'h-[calc(15*var(--sk-u))] lg:h-[16px]'
      : size === 'lg'
        ? 'h-[calc(24*var(--sk-u))] lg:h-[26px]'
        : 'h-[calc(18*var(--sk-u))] lg:h-[20px]';

  return (
    <div
      aria-hidden="true"
      style={{ width }}
      className={`mykas-skeleton rounded-[calc(6*var(--sk-u))] lg:rounded-[6px] ${heightClass} ${className}`}
    />
  );
};

/* -------------------------------------------------------------------------- */
/* 3. SkeletonAvatar                                                           */
/* -------------------------------------------------------------------------- */

export interface SkeletonAvatarProps {
  size?: 'sm' | 'md' | 'lg' | 'profile';
  shape?: 'circle' | 'rounded';
  className?: string;
}

export const SkeletonAvatar: React.FC<SkeletonAvatarProps> = ({
  size = 'md',
  shape = 'circle',
  className = '',
}) => {
  const sizeClass =
    size === 'sm'
      ? 'w-[calc(32*var(--sk-u))] h-[calc(32*var(--sk-u))] lg:w-8 lg:h-8'
      : size === 'lg'
        ? 'w-[calc(56*var(--sk-u))] h-[calc(56*var(--sk-u))] lg:w-14 lg:h-14'
        : size === 'profile'
          ? 'w-[calc(120*var(--sk-u))] h-[calc(120*var(--sk-u))] lg:w-[112px] lg:h-[112px]'
          : 'w-[calc(40*var(--sk-u))] h-[calc(40*var(--sk-u))] lg:w-10 lg:h-10';

  const shapeClass =
    shape === 'circle'
      ? 'rounded-full'
      : 'rounded-[calc(8*var(--sk-u))] lg:rounded-[8px]';

  return (
    <div
      aria-hidden="true"
      className={`mykas-skeleton shrink-0 ${sizeClass} ${shapeClass} ${className}`}
    />
  );
};

/* -------------------------------------------------------------------------- */
/* 4. SkeletonCard                                                             */
/* -------------------------------------------------------------------------- */

export interface SkeletonCardProps {
  children?: React.ReactNode;
  className?: string;
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({
  children,
  className = '',
}) => {
  return (
    <div
      aria-hidden="true"
      className={`bg-[#FFFFFF] rounded-[calc(10*var(--sk-u))] lg:rounded-[10px] shadow-[0_1px_4px_rgba(15,23,42,0.03)] p-[calc(16*var(--sk-u))] lg:p-5 ${className}`}
    >
      {children ?? (
        <div className="space-y-[calc(12*var(--sk-u))] lg:space-y-3">
          <SkeletonTitle width="42%" size="sm" />
          <SkeletonText lines={2} />
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. SkeletonBalance                                                          */
/* -------------------------------------------------------------------------- */

export interface SkeletonBalanceProps {
  showSummaryRow?: boolean;
  className?: string;
}

export const SkeletonBalance: React.FC<SkeletonBalanceProps> = ({
  showSummaryRow = true,
  className = '',
}) => {
  return (
    <SkeletonCard className={className}>
      <div className="space-y-[calc(10*var(--sk-u))] lg:space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <SkeletonText width="96px" size="xs" />
          <SkeletonAvatar size="sm" shape="rounded" />
        </div>

        <SkeletonTitle width="62%" size="lg" />

        {showSummaryRow && (
          <div className="grid grid-cols-2 gap-[calc(10*var(--sk-u))] lg:gap-3 pt-[calc(8*var(--sk-u))] lg:pt-2">
            <div className="rounded-[calc(8*var(--sk-u))] lg:rounded-[8px] bg-[#FAFAFA] p-[calc(10*var(--sk-u))] lg:p-3 space-y-[calc(6*var(--sk-u))] lg:space-y-1.5">
              <SkeletonText width="64px" size="xs" />
              <SkeletonTitle width="82%" size="sm" />
            </div>
            <div className="rounded-[calc(8*var(--sk-u))] lg:rounded-[8px] bg-[#FAFAFA] p-[calc(10*var(--sk-u))] lg:p-3 space-y-[calc(6*var(--sk-u))] lg:space-y-1.5">
              <SkeletonText width="74px" size="xs" />
              <SkeletonTitle width="78%" size="sm" />
            </div>
          </div>
        )}
      </div>
    </SkeletonCard>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. SkeletonTransaction                                                      */
/* -------------------------------------------------------------------------- */

export interface SkeletonTransactionProps {
  showDivider?: boolean;
  className?: string;
}

export const SkeletonTransaction: React.FC<SkeletonTransactionProps> = ({
  showDivider = false,
  className = '',
}) => {
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-between gap-[calc(12*var(--sk-u))] lg:gap-3 py-[calc(10*var(--sk-u))] lg:py-2.5 ${
        showDivider ? 'border-b border-[#F1F5F9]' : ''
      } ${className}`}
    >
      <div className="flex items-center gap-[calc(11*var(--sk-u))] lg:gap-3 min-w-0 flex-1">
        <SkeletonAvatar size="md" shape="rounded" />
        <div className="flex-1 min-w-0 space-y-[calc(6*var(--sk-u))] lg:space-y-1.5">
          <SkeletonText width="56%" size="md" />
          <SkeletonText width="36%" size="xs" />
        </div>
      </div>

      <div className="flex flex-col items-end gap-[calc(6*var(--sk-u))] lg:gap-1.5 shrink-0">
        <SkeletonText width="82px" size="md" />
        <SkeletonText width="48px" size="xs" />
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. SkeletonChart                                                            */
/* -------------------------------------------------------------------------- */

export interface SkeletonChartProps {
  variant?: 'bar' | 'donut';
  className?: string;
}

export const SkeletonChart: React.FC<SkeletonChartProps> = ({
  variant = 'bar',
  className = '',
}) => {
  const barHeights = ['46%', '72%', '58%', '88%', '64%', '78%', '52%'];

  return (
    <SkeletonCard className={className}>
      <div className="space-y-[calc(14*var(--sk-u))] lg:space-y-4">
        <div className="flex items-center justify-between gap-3">
          <SkeletonTitle width="44%" size="sm" />
          <SkeletonButton width="76px" size="sm" />
        </div>

        {variant === 'donut' ? (
          <div className="flex flex-col sm:flex-row items-center gap-[calc(16*var(--sk-u))] lg:gap-6 py-[calc(6*var(--sk-u))] lg:py-2">
            <div className="mykas-skeleton w-[calc(132*var(--sk-u))] h-[calc(132*var(--sk-u))] lg:w-[148px] lg:h-[148px] rounded-full shrink-0" />
            <div className="w-full flex-1 space-y-[calc(10*var(--sk-u))] lg:space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between gap-3">
                  <SkeletonText width="48%" size="sm" />
                  <SkeletonText width="26%" size="sm" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="h-[calc(148*var(--sk-u))] lg:h-[180px] flex items-end justify-between gap-[calc(8*var(--sk-u))] lg:gap-3 pt-[calc(8*var(--sk-u))] lg:pt-2">
            {barHeights.map((h, i) => (
              <div
                key={i}
                className="flex-1 h-full flex flex-col items-center justify-end gap-[calc(6*var(--sk-u))] lg:gap-2"
              >
                <div
                  style={{ height: h }}
                  className="mykas-skeleton w-full rounded-t-[calc(6*var(--sk-u))] lg:rounded-t-[6px]"
                />
                <SkeletonText width="70%" size="xs" />
              </div>
            ))}
          </div>
        )}
      </div>
    </SkeletonCard>
  );
};

/* -------------------------------------------------------------------------- */
/* 8. SkeletonList                                                             */
/* -------------------------------------------------------------------------- */

export interface SkeletonListProps {
  count?: number;
  variant?: 'transaction' | 'setting';
  wrapInCard?: boolean;
  className?: string;
}

export const SkeletonList: React.FC<SkeletonListProps> = ({
  count = 4,
  variant = 'transaction',
  wrapInCard = true,
  className = '',
}) => {
  const items = Array.from({ length: count }).map((_, idx) => {
    const isLast = idx === count - 1;

    if (variant === 'setting') {
      return (
        <div
          key={idx}
          className={`flex items-center justify-between gap-[calc(12*var(--sk-u))] lg:gap-3 py-[calc(12*var(--sk-u))] lg:py-3 ${
            !isLast ? 'border-b border-[#F1F5F9]' : ''
          }`}
        >
          <div className="flex items-center gap-[calc(12*var(--sk-u))] lg:gap-3 flex-1 min-w-0">
            <SkeletonAvatar size="sm" shape="rounded" />
            <div className="flex-1 space-y-[calc(5*var(--sk-u))] lg:space-y-1.5">
              <SkeletonText width="48%" size="md" />
              <SkeletonText width="32%" size="xs" />
            </div>
          </div>
          <SkeletonText width="24px" size="sm" />
        </div>
      );
    }

    return <SkeletonTransaction key={idx} showDivider={!isLast} />;
  });

  if (!wrapInCard) {
    return (
      <div aria-hidden="true" className={className}>
        {items}
      </div>
    );
  }

  return (
    <SkeletonCard className={`py-[calc(6*var(--sk-u))] lg:py-2 ${className}`}>
      {items}
    </SkeletonCard>
  );
};

/* -------------------------------------------------------------------------- */
/* 9. SkeletonButton                                                           */
/* -------------------------------------------------------------------------- */

export interface SkeletonButtonProps {
  width?: string;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  className?: string;
}

export const SkeletonButton: React.FC<SkeletonButtonProps> = ({
  width = '112px',
  size = 'md',
  fullWidth = false,
  className = '',
}) => {
  const heightClass =
    size === 'sm'
      ? 'h-[calc(32*var(--sk-u))] lg:h-8'
      : size === 'lg'
        ? 'h-[calc(44*var(--sk-u))] lg:h-11'
        : 'h-[calc(38*var(--sk-u))] lg:h-9';

  return (
    <div
      aria-hidden="true"
      style={{ width: fullWidth ? '100%' : width }}
      className={`mykas-skeleton rounded-[calc(8*var(--sk-u))] lg:rounded-[8px] shrink-0 ${heightClass} ${className}`}
    />
  );
};

/* -------------------------------------------------------------------------- */
/* 10. SkeletonTable                                                           */
/* -------------------------------------------------------------------------- */

export interface SkeletonTableProps {
  rows?: number;
  columns?: number;
  className?: string;
}

export const SkeletonTable: React.FC<SkeletonTableProps> = ({
  rows = 5,
  columns = 4,
  className = '',
}) => {
  return (
    <SkeletonCard className={`p-0 overflow-hidden ${className}`}>
      <div className="w-full overflow-x-auto">
        <div className="min-w-[420px]">
          {/* Header Row */}
          <div
            style={{
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            }}
            className="grid gap-3 bg-[#FAFAFA] px-[calc(14*var(--sk-u))] py-[calc(11*var(--sk-u))] lg:px-5 lg:py-3 border-b border-[#F1F5F9]"
          >
            {Array.from({ length: columns }).map((_, colIdx) => (
              <SkeletonText
                key={colIdx}
                width={colIdx === 0 ? '68%' : '54%'}
                size="xs"
              />
            ))}
          </div>

          {/* Body Rows */}
          {Array.from({ length: rows }).map((_, rowIdx) => (
            <div
              key={rowIdx}
              style={{
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              }}
              className={`grid gap-3 px-[calc(14*var(--sk-u))] py-[calc(12*var(--sk-u))] lg:px-5 lg:py-3.5 ${
                rowIdx !== rows - 1 ? 'border-b border-[#F1F5F9]' : ''
              }`}
            >
              {Array.from({ length: columns }).map((_, colIdx) => (
                <SkeletonText
                  key={colIdx}
                  width={colIdx === 0 ? '82%' : colIdx === columns - 1 ? '60%' : '70%'}
                  size="sm"
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </SkeletonCard>
  );
};
