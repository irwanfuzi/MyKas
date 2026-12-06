import React, { useEffect, useState } from 'react';
import '../../styles/mascot-process-loader.css';

export interface HelpfulMascotLayeredAssets {
  bodySrc: string;
  headSrc?: string;
  eyesSrc?: string;
  clipboardSrc?: string;
  pointingArmSrc?: string;
}

export interface HelpfulMascotAnimatorProps {
  /** Path aset master mascot HELPFUL resmi MyKas */
  src?: string;
  /** Opsional: aset berlapis untuk animasi mata, clipboard, dan tangan independen */
  layeredAssets?: HelpfulMascotLayeredAssets;
  alt?: string;
  /** Hentikan animasi gerak saat proses tidak lagi berjalan */
  paused?: boolean;
  className?: string;
}

const DEFAULT_HELPFUL_MASCOT_SRC =
  '/images/mykas/mascot/mykas-mascot-helpful.png';

/**
 * Komponen animasi khusus maskot MyKas personality HELPFUL.
 * Terpisah sepenuhnya dari state proses dan business logic.
 */
export const HelpfulMascotAnimator: React.FC<HelpfulMascotAnimatorProps> = ({
  src = DEFAULT_HELPFUL_MASCOT_SRC,
  layeredAssets,
  alt = 'Maskot resmi MyKas sedang memeriksa checklist pada clipboard',
  paused = false,
  className = '',
}) => {
  const [isBlinking, setIsBlinking] = useState(false);

  // B. Natural Blinking: 150ms, interval 3–5 detik (aktif pada aset mata berlapis)
  useEffect(() => {
    if (paused || !layeredAssets?.eyesSrc) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) return;

    let blinkStartTimer: number | undefined;
    let blinkEndTimer: number | undefined;

    const scheduleBlink = () => {
      const intervalMs = 3000 + Math.floor(Math.random() * 2001);
      blinkStartTimer = window.setTimeout(() => {
        setIsBlinking(true);
        blinkEndTimer = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 150);
      }, intervalMs);
    };

    scheduleBlink();

    return () => {
      if (blinkStartTimer !== undefined) window.clearTimeout(blinkStartTimer);
      if (blinkEndTimer !== undefined) window.clearTimeout(blinkEndTimer);
    };
  }, [paused, layeredAssets?.eyesSrc]);

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      style={{
        width: 'clamp(144px, min(calc(188 * var(--u, 1px)), 46vw, 25dvh), 216px)',
        height:
          'clamp(144px, min(calc(188 * var(--u, 1px)), 46vw, 25dvh), 216px)',
      }}
      className={`relative flex items-center justify-center select-none ${className}`}
    >
      {/* A. Gentle Floating (6px, 2.400ms) */}
      <div
        className={`relative flex h-full w-full items-center justify-center ${
          paused ? '' : 'mykas-helpful-float'
        }`}
      >
        {layeredAssets ? (
          <div className="relative h-full w-full">
            <img
              src={layeredAssets.bodySrc}
              alt={alt}
              draggable={false}
              decoding="async"
              className="pointer-events-none absolute inset-0 h-full w-full object-contain [-webkit-user-drag:none]"
            />

            {layeredAssets.clipboardSrc && (
              <img
                src={layeredAssets.clipboardSrc}
                alt=""
                aria-hidden="true"
                draggable={false}
                decoding="async"
                className={`pointer-events-none absolute inset-0 h-full w-full object-contain [-webkit-user-drag:none] ${
                  paused ? '' : 'mykas-helpful-clipboard'
                }`}
              />
            )}

            {layeredAssets.pointingArmSrc && (
              <img
                src={layeredAssets.pointingArmSrc}
                alt=""
                aria-hidden="true"
                draggable={false}
                decoding="async"
                className={`pointer-events-none absolute inset-0 h-full w-full object-contain [-webkit-user-drag:none] ${
                  paused ? '' : 'mykas-helpful-pointer'
                }`}
              />
            )}

            {layeredAssets.headSrc && (
              <div
                className={`pointer-events-none absolute inset-0 h-full w-full ${
                  paused ? '' : 'mykas-helpful-head'
                }`}
              >
                <img
                  src={layeredAssets.headSrc}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  decoding="async"
                  className="h-full w-full object-contain [-webkit-user-drag:none]"
                />

                {layeredAssets.eyesSrc && (
                  <img
                    src={layeredAssets.eyesSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    decoding="async"
                    className={`mykas-helpful-eyes pointer-events-none absolute inset-0 h-full w-full object-contain [-webkit-user-drag:none] ${
                      isBlinking ? 'mykas-helpful-eyes--blinking' : ''
                    }`}
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          /* Mode PNG Statis Tunggal: transformasi halus pada seluruh karakter */
          <div
            className={`flex h-full w-full items-center justify-center ${
              paused ? '' : 'mykas-helpful-head'
            }`}
          >
            <img
              src={src}
              alt={alt}
              width={216}
              height={216}
              draggable={false}
              decoding="async"
              className="pointer-events-none h-full w-full object-contain [-webkit-user-drag:none]"
            />
          </div>
        )}
      </div>
    </div>
  );
};
