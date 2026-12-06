import React, { useEffect, useState } from 'react';

export interface MascotLayeredAssets {
  bodySrc: string;
  headSrc?: string;
  eyesSrc?: string;
  wavingArmSrc?: string;
}

export interface FriendlyMascotAnimatorProps {
  /**
   * Path aset PNG/WebP master mascot resmi MyKas.
   * Default: '/images/mykas/mascot/mykas-mascot-friendly.png'
   */
  src?: string;
  /**
   * Opsional: hanya diisi jika tersedia aset berlapis (body, head, eyes, waving arm)
   * untuk mengaktifkan animasi kedip mata dan lambaian tangan secara independen.
   */
  layeredAssets?: MascotLayeredAssets;
  alt?: string;
  className?: string;
}

const DEFAULT_MASCOT_SRC = '/images/mykas/mascot/mykas-mascot-friendly.png';

/**
 * Komponen presentasi khusus animasi maskot MyKas (personality: FRIENDLY).
 * Terpisah sepenuhnya dari business logic inisialisasi aplikasi.
 */
export const FriendlyMascotAnimator: React.FC<FriendlyMascotAnimatorProps> = ({
  src = DEFAULT_MASCOT_SRC,
  layeredAssets,
  alt = 'Maskot resmi MyKas menyapa dengan ramah',
  className = '',
}) => {
  const [isBlinking, setIsBlinking] = useState(false);

  // Natural Blinking (150ms, interval acak 3–5 detik) hanya aktif bila aset mata terpisah tersedia
  useEffect(() => {
    if (!layeredAssets?.eyesSrc) return;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotionQuery.matches) return;

    let blinkStartTimer: number | undefined;
    let blinkEndTimer: number | undefined;

    const scheduleNextBlink = () => {
      const nextIntervalMs = 3000 + Math.floor(Math.random() * 2001);
      blinkStartTimer = window.setTimeout(() => {
        setIsBlinking(true);
        blinkEndTimer = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleNextBlink();
        }, 150);
      }, nextIntervalMs);
    };

    scheduleNextBlink();

    return () => {
      if (blinkStartTimer !== undefined) window.clearTimeout(blinkStartTimer);
      if (blinkEndTimer !== undefined) window.clearTimeout(blinkEndTimer);
    };
  }, [layeredAssets?.eyesSrc]);

  const preventContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  return (
    <div
      className={`relative flex items-center justify-center select-none ${className}`}
      style={{
        width: 'clamp(156px, min(calc(210 * var(--u, 1px)), 52vw, 29dvh), 240px)',
        height: 'clamp(156px, min(calc(210 * var(--u, 1px)), 52vw, 29dvh), 240px)',
      }}
      onContextMenu={preventContextMenu}
    >
      {/* Layer 1: Soft Bounce saat animasi dimulai */}
      <div className="mykas-mascot-bounce relative flex h-full w-full items-center justify-center">
        {/* Layer 2: Gentle Floating (8px, 2.400ms, ease-in-out) */}
        <div className="mykas-mascot-float relative flex h-full w-full items-center justify-center">
          {layeredAssets ? (
            /* Mode Aset Berlapis (jika tersedia rig/layer terpisah) */
            <div className="relative h-full w-full">
              <img
                src={layeredAssets.bodySrc}
                alt={alt}
                draggable={false}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain [-webkit-user-drag:none]"
              />

              {layeredAssets.wavingArmSrc && (
                <img
                  src={layeredAssets.wavingArmSrc}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  loading="eager"
                  decoding="async"
                  className="mykas-mascot-arm-wave pointer-events-none absolute inset-0 h-full w-full object-contain [-webkit-user-drag:none]"
                />
              )}

              {layeredAssets.headSrc && (
                <div className="mykas-mascot-tilt pointer-events-none absolute inset-0 h-full w-full">
                  <img
                    src={layeredAssets.headSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    loading="eager"
                    decoding="async"
                    className="h-full w-full object-contain [-webkit-user-drag:none]"
                  />

                  {layeredAssets.eyesSrc && (
                    <img
                      src={layeredAssets.eyesSrc}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      loading="eager"
                      decoding="async"
                      className={`mykas-mascot-eyes pointer-events-none absolute inset-0 h-full w-full object-contain [-webkit-user-drag:none] ${
                        isBlinking ? 'mykas-mascot-eyes--blinking' : ''
                      }`}
                    />
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Mode PNG Statis Tunggal: transformasi halus pada seluruh karakter */
            <div className="mykas-mascot-tilt flex h-full w-full items-center justify-center">
              <img
                src={src}
                alt={alt}
                width={240}
                height={240}
                draggable={false}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="pointer-events-none h-full w-full object-contain [-webkit-user-drag:none]"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
