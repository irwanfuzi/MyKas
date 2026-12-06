import React from "react";
import "../../styles/mykas-ptr.css";

export const BerandaSkeleton: React.FC = () => {
  return (
    <div
      aria-busy="true"
      aria-label="Loading MyKas dashboard"
      className="pb-[calc(92*var(--u))] select-none"
    >
      {/* Lanjutan blok header maroon + Kartu Total Saldo (Borderless 10px) */}
      <div className="bg-[#730217] px-[calc(16*var(--u))] pb-[calc(20*var(--u))] pt-[calc(8*var(--u))]">
        <div className="rounded-[calc(10*var(--u))] bg-[#FFFFFF] p-[calc(16*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <div className="mykas-skeleton-block h-[calc(12*var(--u))] w-[calc(92*var(--u))] rounded-[calc(6*var(--u))]" />
            <div className="mykas-skeleton-block h-[calc(20*var(--u))] w-[calc(20*var(--u))] rounded-full" />
          </div>

          <div className="mykas-skeleton-block mt-[calc(10*var(--u))] h-[calc(28*var(--u))] w-[calc(180*var(--u))] rounded-[calc(8*var(--u))]" />

          <div className="mt-[calc(16*var(--u))] grid grid-cols-2 gap-[calc(12*var(--u))]">
            <div className="rounded-[calc(8*var(--u))] bg-[#FAFAFA] p-[calc(10*var(--u))]">
              <div className="mykas-skeleton-block h-[calc(10*var(--u))] w-[calc(68*var(--u))] rounded-[calc(4*var(--u))]" />
              <div className="mykas-skeleton-block mt-[calc(6*var(--u))] h-[calc(16*var(--u))] w-[calc(104*var(--u))] rounded-[calc(6*var(--u))]" />
            </div>
            <div className="rounded-[calc(8*var(--u))] bg-[#FAFAFA] p-[calc(10*var(--u))]">
              <div className="mykas-skeleton-block h-[calc(10*var(--u))] w-[calc(72*var(--u))] rounded-[calc(4*var(--u))]" />
              <div className="mykas-skeleton-block mt-[calc(6*var(--u))] h-[calc(16*var(--u))] w-[calc(96*var(--u))] rounded-[calc(6*var(--u))]" />
            </div>
          </div>
        </div>
      </div>

      {/* Area Kanvas #FAFAFA — Vertical Rhythm 24*var(--u) */}
      <div className="space-y-[calc(24*var(--u))] bg-[#FAFAFA] pt-[calc(20*var(--u))]">
        {/* Section 1: Rincian Wallet (Carousel horizontal sejajar margin 16*var(--u)) */}
        <section>
          <div className="mb-[calc(12*var(--u))] flex items-center justify-between px-[calc(16*var(--u))]">
            <div className="mykas-skeleton-block h-[calc(15*var(--u))] w-[calc(112*var(--u))] rounded-[calc(6*var(--u))]" />
            <div className="mykas-skeleton-block h-[calc(12*var(--u))] w-[calc(64*var(--u))] rounded-[calc(6*var(--u))]" />
          </div>

          <div className="flex gap-[calc(12*var(--u))] overflow-hidden px-[calc(16*var(--u))]">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="w-[calc(148*var(--u))] shrink-0 rounded-[calc(10*var(--u))] bg-[#FFFFFF] p-[calc(14*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]"
              >
                <div className="mykas-skeleton-block h-[calc(28*var(--u))] w-[calc(28*var(--u))] rounded-[calc(8*var(--u))]" />
                <div className="mykas-skeleton-block mt-[calc(12*var(--u))] h-[calc(11*var(--u))] w-[calc(78*var(--u))] rounded-[calc(4*var(--u))]" />
                <div className="mykas-skeleton-block mt-[calc(6*var(--u))] h-[calc(16*var(--u))] w-[calc(108*var(--u))] rounded-[calc(6*var(--u))]" />
              </div>
            ))}
          </div>
        </section>

        {/* Section 2: Aksi Cepat */}
        <section className="px-[calc(16*var(--u))]">
          <div className="mb-[calc(12*var(--u))] flex items-center justify-between">
            <div className="mykas-skeleton-block h-[calc(15*var(--u))] w-[calc(90*var(--u))] rounded-[calc(6*var(--u))]" />
            <div className="mykas-skeleton-block h-[calc(12*var(--u))] w-[calc(52*var(--u))] rounded-[calc(6*var(--u))]" />
          </div>

          <div className="grid grid-cols-4 gap-[calc(10*var(--u))] rounded-[calc(10*var(--u))] bg-[#FFFFFF] p-[calc(14*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="flex flex-col items-center">
                <div className="mykas-skeleton-block h-[calc(40*var(--u))] w-[calc(40*var(--u))] rounded-[calc(8*var(--u))]" />
                <div className="mykas-skeleton-block mt-[calc(8*var(--u))] h-[calc(10*var(--u))] w-[calc(46*var(--u))] rounded-[calc(4*var(--u))]" />
              </div>
            ))}
          </div>
        </section>

        {/* Section 3: Blok Ilustrasi / Insight Banner (Ikut di-skeleton penuh) */}
        <section className="px-[calc(16*var(--u))]">
          <div className="flex items-center justify-between gap-[calc(14*var(--u))] rounded-[calc(10*var(--u))] bg-[#FFFFFF] p-[calc(16*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            <div className="flex-1 space-y-[calc(8*var(--u))]">
              <div className="mykas-skeleton-block h-[calc(14*var(--u))] w-[80%] rounded-[calc(6*var(--u))]" />
              <div className="mykas-skeleton-block h-[calc(11*var(--u))] w-[95%] rounded-[calc(4*var(--u))]" />
              <div className="mykas-skeleton-block h-[calc(11*var(--u))] w-[65%] rounded-[calc(4*var(--u))]" />
            </div>
            {/* Placeholder Ilustrasi */}
            <div className="mykas-skeleton-block h-[calc(64*var(--u))] w-[calc(64*var(--u))] shrink-0 rounded-[calc(10*var(--u))]" />
          </div>
        </section>

        {/* Section 4: Transaksi Terbaru (termasuk area ilustrasi empty state jika kosong) */}
        <section className="px-[calc(16*var(--u))]">
          <div className="mb-[calc(12*var(--u))] flex items-center justify-between">
            <div className="mykas-skeleton-block h-[calc(15*var(--u))] w-[calc(132*var(--u))] rounded-[calc(6*var(--u))]" />
            <div className="mykas-skeleton-block h-[calc(12*var(--u))] w-[calc(70*var(--u))] rounded-[calc(6*var(--u))]" />
          </div>

          <div className="space-y-[calc(12*var(--u))] rounded-[calc(10*var(--u))] bg-[#FFFFFF] p-[calc(14*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="flex items-center justify-between gap-[calc(12*var(--u))]"
              >
                <div className="flex items-center gap-[calc(12*var(--u))]">
                  <div className="mykas-skeleton-block h-[calc(38*var(--u))] w-[calc(38*var(--u))] shrink-0 rounded-[calc(8*var(--u))]" />
                  <div>
                    <div className="mykas-skeleton-block h-[calc(13*var(--u))] w-[calc(118*var(--u))] rounded-[calc(5*var(--u))]" />
                    <div className="mykas-skeleton-block mt-[calc(6*var(--u))] h-[calc(10*var(--u))] w-[calc(76*var(--u))] rounded-[calc(4*var(--u))]" />
                  </div>
                </div>
                <div className="mykas-skeleton-block h-[calc(14*var(--u))] w-[calc(82*var(--u))] rounded-[calc(5*var(--u))]" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
