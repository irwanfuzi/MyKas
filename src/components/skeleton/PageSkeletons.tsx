import React from 'react';
import {
  SkeletonAvatar,
  SkeletonBalance,
  SkeletonButton,
  SkeletonCard,
  SkeletonChart,
  SkeletonList,
  SkeletonTable,
  SkeletonText,
  SkeletonTitle,
} from './SkeletonPrimitives';

/* -------------------------------------------------------------------------- */
/* 1. DASHBOARD SKELETON                                                       */
/* Total Saldo, Rincian Wallet, Ringkasan Pemasukan/Pengeluaran, Grafik, Tx    */
/* -------------------------------------------------------------------------- */

export const DashboardSkeleton: React.FC = () => {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat ringkasan beranda"
      className="space-y-[calc(24*var(--sk-u))] lg:space-y-6"
    >
      {/* Total Saldo + Ringkasan Pemasukan & Pengeluaran */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-[calc(12*var(--sk-u))] lg:gap-5">
        <div className="lg:col-span-7">
          <SkeletonBalance showSummaryRow />
        </div>
        <div className="lg:col-span-5 hidden lg:block">
          <SkeletonChart variant="bar" className="h-full" />
        </div>
      </div>

      {/* Rincian Wallet (Carousel horizontal di Mobile, Grid di Desktop) */}
      <section className="space-y-[calc(12*var(--sk-u))] lg:space-y-3">
        <div className="flex items-center justify-between">
          <SkeletonTitle width="132px" size="sm" />
          <SkeletonText width="72px" size="xs" />
        </div>

        <div className="flex gap-[calc(10*var(--sk-u))] overflow-hidden lg:grid lg:grid-cols-3 lg:gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <SkeletonCard
              key={idx}
              className="w-[calc(154*var(--sk-u))] shrink-0 lg:w-auto"
            >
              <div className="space-y-[calc(10*var(--sk-u))] lg:space-y-2.5">
                <SkeletonAvatar size="sm" shape="rounded" />
                <SkeletonText width="64%" size="xs" />
                <SkeletonTitle width="86%" size="sm" />
              </div>
            </SkeletonCard>
          ))}
        </div>
      </section>

      {/* Grafik Keuangan (Mobile) */}
      <section className="space-y-[calc(12*var(--sk-u))] lg:hidden">
        <SkeletonTitle width="140px" size="sm" />
        <SkeletonChart variant="bar" />
      </section>

      {/* Daftar Transaksi Terbaru */}
      <section className="space-y-[calc(12*var(--sk-u))] lg:space-y-3">
        <div className="flex items-center justify-between">
          <SkeletonTitle width="152px" size="sm" />
          <SkeletonText width="68px" size="xs" />
        </div>
        <SkeletonList count={4} variant="transaction" />
      </section>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. WALLET SKELETON                                                          */
/* Kartu Saldo, Rincian Wallet, Informasi Saldo                                */
/* -------------------------------------------------------------------------- */

export const WalletSkeleton: React.FC = () => {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat data wallet"
      className="space-y-[calc(24*var(--sk-u))] lg:space-y-6"
    >
      {/* Kartu Saldo Utama */}
      <SkeletonBalance showSummaryRow={false} />

      {/* Informasi Saldo & Aksi */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-[calc(10*var(--sk-u))] lg:gap-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <SkeletonCard key={idx}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-[calc(11*var(--sk-u))] lg:gap-3 flex-1 min-w-0">
                <SkeletonAvatar size="md" shape="rounded" />
                <div className="flex-1 space-y-[calc(6*var(--sk-u))] lg:space-y-1.5">
                  <SkeletonText width="58%" size="md" />
                  <SkeletonTitle width="78%" size="sm" />
                </div>
              </div>
              <SkeletonButton width="34px" size="sm" />
            </div>
          </SkeletonCard>
        ))}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. TRANSAKSI SKELETON                                                       */
/* Filter, Pencarian, Kategori Transaksi, Daftar Transaksi                     */
/* -------------------------------------------------------------------------- */

export const TransaksiSkeleton: React.FC = () => {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat daftar transaksi"
      className="space-y-[calc(16*var(--sk-u))] lg:space-y-5"
    >
      {/* Pencarian & Filter */}
      <div className="flex flex-col sm:flex-row gap-[calc(10*var(--sk-u))] lg:gap-3">
        <SkeletonButton fullWidth size="lg" className="sm:flex-1" />
        <div className="flex items-center gap-[calc(8*var(--sk-u))] lg:gap-2">
          <SkeletonButton width="88px" size="md" />
          <SkeletonButton width="96px" size="md" />
        </div>
      </div>

      {/* Kategori Transaksi */}
      <div className="flex items-center gap-[calc(8*var(--sk-u))] lg:gap-2 overflow-hidden">
        {Array.from({ length: 4 }).map((_, idx) => (
          <SkeletonButton key={idx} width="82px" size="sm" />
        ))}
      </div>

      {/* Daftar Transaksi (List di Mobile, Table di Desktop) */}
      <div className="lg:hidden">
        <SkeletonList count={6} variant="transaction" />
      </div>
      <div className="hidden lg:block">
        <SkeletonTable rows={6} columns={4} />
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. FINANCIAL GOALS SKELETON                                                 */
/* Kartu Target, Progress Bar, Jumlah Terkumpul, Daftar Financial Goals        */
/* -------------------------------------------------------------------------- */

export const FinancialGoalsSkeleton: React.FC = () => {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat target keuangan"
      className="space-y-[calc(24*var(--sk-u))] lg:space-y-6"
    >
      {/* Ringkasan Target & Jumlah Terkumpul */}
      <SkeletonCard>
        <div className="space-y-[calc(12*var(--sk-u))] lg:space-y-3">
          <div className="flex items-center justify-between gap-3">
            <SkeletonText width="118px" size="xs" />
            <SkeletonButton width="88px" size="sm" />
          </div>
          <SkeletonTitle width="56%" size="lg" />
          <div className="mykas-skeleton h-[calc(8*var(--sk-u))] lg:h-2 w-full rounded-full" />
          <div className="flex items-center justify-between">
            <SkeletonText width="96px" size="xs" />
            <SkeletonText width="82px" size="xs" />
          </div>
        </div>
      </SkeletonCard>

      {/* Daftar Financial Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[calc(10*var(--sk-u))] lg:gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <SkeletonCard key={idx}>
            <div className="space-y-[calc(10*var(--sk-u))] lg:space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-[calc(10*var(--sk-u))] lg:gap-3 flex-1 min-w-0">
                  <SkeletonAvatar size="md" shape="rounded" />
                  <div className="flex-1 space-y-[calc(5*var(--sk-u))] lg:space-y-1.5">
                    <SkeletonText width="62%" size="md" />
                    <SkeletonText width="40%" size="xs" />
                  </div>
                </div>
                <SkeletonText width="42px" size="sm" />
              </div>

              <div className="mykas-skeleton h-[calc(6*var(--sk-u))] lg:h-1.5 w-full rounded-full" />

              <div className="flex items-center justify-between">
                <SkeletonText width="88px" size="xs" />
                <SkeletonText width="84px" size="xs" />
              </div>
            </div>
          </SkeletonCard>
        ))}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. STATISTIK SKELETON                                                       */
/* Grafik, Ringkasan Statistik, Kategori Pengeluaran                           */
/* -------------------------------------------------------------------------- */

export const StatistikSkeleton: React.FC = () => {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat statistik keuangan"
      className="space-y-[calc(24*var(--sk-u))] lg:space-y-6"
    >
      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-[calc(10*var(--sk-u))] lg:gap-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <SkeletonCard
            key={idx}
            className={idx === 2 ? 'col-span-2 lg:col-span-1' : ''}
          >
            <div className="space-y-[calc(8*var(--sk-u))] lg:space-y-2">
              <SkeletonText width="64%" size="xs" />
              <SkeletonTitle width="82%" size="md" />
            </div>
          </SkeletonCard>
        ))}
      </div>

      {/* Grafik Utama & Donut Kategori */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[calc(16*var(--sk-u))] lg:gap-5">
        <SkeletonChart variant="bar" />
        <SkeletonChart variant="donut" />
      </div>

      {/* Kategori Pengeluaran */}
      <section className="space-y-[calc(12*var(--sk-u))] lg:space-y-3">
        <SkeletonTitle width="164px" size="sm" />
        <SkeletonList count={4} variant="transaction" />
      </section>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. PROFIL SKELETON                                                          */
/* Avatar, Nama & Informasi Pengguna, Daftar Pengaturan                        */
/* -------------------------------------------------------------------------- */

export const ProfilSkeleton: React.FC = () => {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat profil pengguna"
      className="space-y-[calc(24*var(--sk-u))] lg:space-y-6"
    >
      {/* Avatar */}
      <div className="flex flex-col items-center py-[calc(8*var(--sk-u))] lg:py-2">
        <SkeletonAvatar size="profile" shape="circle" />
      </div>

      {/* Kartu Data Pribadi & Informasi Pengguna */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[calc(16*var(--sk-u))] lg:gap-5">
        <SkeletonCard>
          <div className="space-y-[calc(14*var(--sk-u))] lg:space-y-4">
            <SkeletonTitle width="42%" size="sm" />
            <div className="space-y-[calc(10*var(--sk-u))] lg:space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="space-y-[calc(6*var(--sk-u))] lg:space-y-1.5"
                >
                  <SkeletonText width="84px" size="xs" />
                  <SkeletonButton fullWidth size="lg" />
                </div>
              ))}
            </div>
          </div>
        </SkeletonCard>

        {/* Daftar Pengaturan */}
        <SkeletonList count={5} variant="setting" />
      </div>
    </div>
  );
};
