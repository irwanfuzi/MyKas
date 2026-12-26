import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Delete, Fingerprint, Lock, ShieldAlert } from 'lucide-react';
import { isImagePredecoded } from '../../lib/imagePreload';
import { useAppLanguage } from '../../lib/language';
import {
  readContextPreference,
  triggerHaptic,
  writeContextPreference
} from '../../lib/context';
import BottomSheet from '../../components/BottomSheet';

export interface LockScreenProps {
  onUnlock: () => void;
}

interface MyKasNativeWindow extends Window {
  MyKasNative?: {
    syncSystemBars?: (statusHex: string, darkTheme: boolean) => void;
  };
  __mykasSyncBars?: () => void;
}

const PIN_LENGTH = 6;
const MAX_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;
const MYKAS_ICON_URL = '/images/mykas/logo/logo_mykas.png';
const KEYPAD_KEYS = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'BIO',
  '0',
  'DEL'
] as const;

const KEYPAD_BASE_BTN_CLS =
  'w-[min(calc(72*var(--u)),21vw)] h-[min(calc(72*var(--u)),21vw)] rounded-full flex items-center justify-center touch-manipulation [-webkit-tap-highlight-color:transparent] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform';

function syncLockStatusBarMaroon(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  let metaTheme = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]'
  );
  if (!metaTheme) {
    metaTheme = document.createElement('meta');
    metaTheme.setAttribute('name', 'theme-color');
    document.head.appendChild(metaTheme);
  }
  metaTheme.setAttribute('content', '#730217');
  document.documentElement.style.backgroundColor = '#730217';
  document.body.style.backgroundColor = '#730217';

  try {
    const nativeWin = window as MyKasNativeWindow;
    if (typeof nativeWin.MyKasNative?.syncSystemBars === 'function') {
      nativeWin.MyKasNative.syncSystemBars('#730217', false);
    } else if (typeof nativeWin.__mykasSyncBars === 'function') {
      nativeWin.__mykasSyncBars();
    }
  } catch {
    // Abaikan jika bukan di wrapper native
  }
}

export const LockScreen: React.FC<LockScreenProps> = ({ onUnlock }) => {
  const { language, t } = useAppLanguage();
  const isId = language === 'id';

  const [pinInput, setPinInput] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [infoMessage, setInfoMessage] = useState<string>('');
  const [failedAttempts, setFailedAttempts] = useState<number>(0);
  const [cooldownLeft, setCooldownLeft] = useState<number>(0);
  const [forgotSheetOpen, setForgotSheetOpen] = useState<boolean>(false);
  const [logoError, setLogoError] = useState<boolean>(false);
  const [isShaking, setIsShaking] = useState<boolean>(false);

  const biometricEnabled = readContextPreference<boolean>(
    'biometric_lock_enabled',
    false
  );

  const verifyTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    syncLockStatusBarMaroon();
    const rafId = window.requestAnimationFrame(syncLockStatusBarMaroon);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    return () => {
      if (verifyTimerRef.current !== null) {
        window.clearTimeout(verifyTimerRef.current);
      }
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  // Hitung mundur bila terlalu banyak percobaan gagal
  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  const triggerErrorShake = () => {
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
    }
    setIsShaking(false);
    window.requestAnimationFrame(() => {
      setIsShaking(true);
      shakeTimerRef.current = window.setTimeout(() => {
        setIsShaking(false);
        shakeTimerRef.current = null;
      }, 420);
    });
  };

  const verifyPin = (candidate: string) => {
    const savedPin = readContextPreference<string>('app_pin_code', '123456');

    if (candidate === savedPin) {
      triggerHaptic([12, 30, 15]);
      setErrorMessage('');
      setInfoMessage('');
      setFailedAttempts(0);
      setPinInput('');
      onUnlock();
      return;
    }

    const nextAttempts = failedAttempts + 1;
    setFailedAttempts(nextAttempts);
    setPinInput('');
    setInfoMessage('');
    triggerErrorShake();

    if (nextAttempts >= MAX_ATTEMPTS) {
      triggerHaptic([40, 50, 40]);
      setCooldownLeft(COOLDOWN_SECONDS);
      setErrorMessage(
        isId
          ? `Terlalu banyak percobaan. Tunggu ${COOLDOWN_SECONDS} detik.`
          : `Too many failed attempts. Wait ${COOLDOWN_SECONDS} seconds.`
      );
    } else {
      triggerHaptic([28, 40, 28]);
      setErrorMessage(t.lock.wrongPin);
    }
  };

  const handleDigitPress = (digit: string) => {
    if (cooldownLeft > 0 || pinInput.length >= PIN_LENGTH) return;
    triggerHaptic(10);
    setErrorMessage('');
    setInfoMessage('');
    const next = pinInput + digit;
    setPinInput(next);

    if (next.length === PIN_LENGTH) {
      if (verifyTimerRef.current !== null) {
        window.clearTimeout(verifyTimerRef.current);
      }
      verifyTimerRef.current = window.setTimeout(() => {
        verifyTimerRef.current = null;
        verifyPin(next);
      }, 110);
    }
  };

  const handleBackspace = () => {
    if (cooldownLeft > 0 || pinInput.length === 0) return;
    if (verifyTimerRef.current !== null) {
      window.clearTimeout(verifyTimerRef.current);
      verifyTimerRef.current = null;
    }
    triggerHaptic(8);
    setErrorMessage('');
    setPinInput((prev) => prev.slice(0, -1));
  };

  const handleBiometricUnlock = () => {
    if (cooldownLeft > 0) return;
    triggerHaptic([12, 24, 12]);
    if (biometricEnabled) {
      setErrorMessage('');
      setInfoMessage('');
      setFailedAttempts(0);
      setPinInput('');
      onUnlock();
    } else {
      setInfoMessage(
        isId
          ? 'Aktifkan Biometrik di Profil → Keamanan terlebih dahulu.'
          : 'Enable Biometric in Profile → Security first.'
      );
    }
  };

  const handleResetPinToDefault = () => {
    if (verifyTimerRef.current !== null) {
      window.clearTimeout(verifyTimerRef.current);
      verifyTimerRef.current = null;
    }
    triggerHaptic([14, 30, 14]);
    writeContextPreference<string>('app_pin_code', '123456');
    setForgotSheetOpen(false);
    setFailedAttempts(0);
    setCooldownLeft(0);
    setPinInput('');
    setErrorMessage('');
    setInfoMessage(
      isId
        ? 'PIN telah diatur ulang ke default: 123456'
        : 'PIN has been reset to default: 123456'
    );
  };

  const showBrandLogo = !logoError && isImagePredecoded(MYKAS_ICON_URL);

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative min-h-dvh w-full bg-[#730217] text-white flex justify-center select-none overscroll-y-none overflow-hidden"
    >
      <style>{`
        @keyframes mkPinShake {
          0%, 100% { transform: translate3d(0, 0, 0); }
          18% { transform: translate3d(-9px, 0, 0); }
          36% { transform: translate3d(8px, 0, 0); }
          54% { transform: translate3d(-6px, 0, 0); }
          72% { transform: translate3d(4px, 0, 0); }
          88% { transform: translate3d(-2px, 0, 0); }
        }
        @keyframes mkSheetRise {
          from { transform: translate3d(0, 22px, 0); opacity: 0.92; }
          to { transform: translate3d(0, 0, 0); opacity: 1; }
        }
        .mk-pin-shake {
          animation: mkPinShake 400ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
        }
        .mk-sheet-rise {
          animation: mkSheetRise 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .mk-pin-shake, .mk-sheet-rise { animation: none; }
        }
      `}</style>

      {/* Top Bleed Maroon Anti Garis Putih Status Bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217]"
      />

      <div className="relative w-full max-w-[680px] min-h-dvh flex flex-col">
        {/* Bagian Atas Maroon Bersih Tanpa Aksen */}
        <div
          style={{ paddingTop: 'calc(16 * var(--u) + var(--sat))' }}
          className="flex-1 flex flex-col items-center justify-between px-[calc(24*var(--u))] pb-[calc(14*var(--u))]"
        >
          {/* Brand MyKas di Paling Atas */}
          <div className="flex items-center justify-center gap-[calc(7*var(--u))] pt-[calc(2*var(--u))]">
            {showBrandLogo && (
              <img
                src={MYKAS_ICON_URL}
                alt="MyKas"
                draggable={false}
                decoding="sync"
                onError={() => setLogoError(true)}
                className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] object-contain pointer-events-none brightness-0 invert"
              />
            )}
            <span className="text-[calc(17*var(--u))] font-bold text-white tracking-[-0.02em]">
              {t.appName}
            </span>
          </div>

          {/* Konten Tengah Area Maroon: Gembok + Judul + Dots PIN dengan Spacing Native */}
          <div className="w-full flex flex-col items-center text-center my-auto py-[calc(12*var(--u))]">
            <div className="w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-full bg-white/[0.15] text-white flex items-center justify-center mb-[calc(20*var(--u))]">
              <Lock
                className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                strokeWidth={2.2}
              />
            </div>

            <h1 className="text-[calc(20*var(--u))] font-bold tracking-[-0.02em] text-white leading-tight">
              {isId ? 'Masukkan PIN' : 'Enter PIN'}
            </h1>

            {/* 6 Dots Indikator PIN + Animasi Shake & Spring Pop */}
            <div
              className={`flex items-center justify-center gap-[calc(16*var(--u))] mt-[calc(22*var(--u))] mb-[calc(14*var(--u))] will-change-transform ${
                isShaking ? 'mk-pin-shake' : ''
              }`}
            >
              {Array.from({ length: PIN_LENGTH }).map((_, index) => {
                const filled = index < pinInput.length;
                const hasError = Boolean(errorMessage);
                return (
                  <span
                    key={index}
                    style={{
                      transform: filled ? 'scale(1.16)' : 'scale(1)',
                      transition:
                        'transform 240ms cubic-bezier(0.34, 1.56, 0.64, 1), background-color 180ms ease-out, border-color 180ms ease-out'
                    }}
                    className={`w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))] rounded-full will-change-transform ${
                      filled
                        ? 'bg-white'
                        : hasError
                          ? 'border-[1.75px] border-[#FCA5A5] bg-transparent'
                          : 'border-[1.75px] border-white/85 bg-transparent'
                    }`}
                  />
                );
              })}
            </div>

            {/* Pesan Status / Error */}
            <div className="min-h-[calc(20*var(--u))] flex items-center justify-center">
              {cooldownLeft > 0 ? (
                <p className="text-[calc(12*var(--u))] font-semibold text-[#FDE68A] tabular-nums">
                  {isId
                    ? `Coba lagi dalam ${cooldownLeft} detik`
                    : `Try again in ${cooldownLeft} seconds`}
                </p>
              ) : errorMessage ? (
                <p className="text-[calc(12*var(--u))] font-semibold text-[#FECACA]">
                  {errorMessage}
                </p>
              ) : infoMessage ? (
                <p className="text-[calc(12*var(--u))] font-medium text-white/95 tabular-nums">
                  {infoMessage}
                </p>
              ) : null}
            </div>
          </div>

          {/* Tautan Kecil Lupa PIN di Atas Kanvas Putih */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setForgotSheetOpen(true);
            }}
            className="text-[calc(12*var(--u))] font-medium text-white/85 active:text-white py-[calc(4*var(--u))] px-[calc(12*var(--u))] rounded-full touch-manipulation [-webkit-tap-highlight-color:transparent] transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 active:opacity-75"
          >
            {t.lock.forgotPin}
          </button>
        </div>

        {/* Bagian Bawah: Kanvas Putih Melengkung + Keypad Numerik Responsif di Zona Jempol */}
        <div
          style={{ paddingBottom: 'calc(24 * var(--u) + var(--sab))' }}
          className="mk-sheet-rise bg-white text-[#0F172A] rounded-t-[calc(28*var(--u))] px-[calc(20*var(--u))] pt-[calc(22*var(--u))] flex flex-col items-center will-change-transform"
        >
          <div className="w-full max-w-[calc(300*var(--u))] grid grid-cols-3 gap-x-[calc(18*var(--u))] gap-y-[calc(12*var(--u))] place-items-center">
            {KEYPAD_KEYS.map((key) => {
              if (key === 'BIO') {
                return (
                  <button
                    key="BIO"
                    type="button"
                    disabled={cooldownLeft > 0}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleBiometricUnlock();
                    }}
                    aria-label={isId ? 'Gunakan Biometrik' : 'Use Biometric'}
                    className={`${KEYPAD_BASE_BTN_CLS} text-[#730217] disabled:opacity-35 active:scale-[0.88] active:bg-[#730217]/[0.08]`}
                  >
                    <Fingerprint
                      className="w-[calc(28*var(--u))] h-[calc(28*var(--u))]"
                      strokeWidth={1.9}
                    />
                  </button>
                );
              }

              if (key === 'DEL') {
                return (
                  <button
                    key="DEL"
                    type="button"
                    disabled={cooldownLeft > 0 || pinInput.length === 0}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleBackspace();
                    }}
                    aria-label={isId ? 'Hapus digit' : 'Delete digit'}
                    className={`${KEYPAD_BASE_BTN_CLS} text-[#0F172A] disabled:opacity-35 active:scale-[0.88] active:bg-[#F1F5F9]`}
                  >
                    <Delete
                      className="w-[calc(26*var(--u))] h-[calc(26*var(--u))]"
                      strokeWidth={1.9}
                    />
                  </button>
                );
              }

              return (
                <button
                  key={key}
                  type="button"
                  disabled={cooldownLeft > 0}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleDigitPress(key);
                  }}
                  className={`${KEYPAD_BASE_BTN_CLS} bg-[#F3F4F6] active:bg-[#E2E8F0] text-[calc(25*var(--u))] font-semibold text-[#0F172A] tabular-nums disabled:opacity-40 active:scale-[0.91]`}
                >
                  {key}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Sheet Konfirmasi Reset PIN */}
      <BottomSheet
        open={forgotSheetOpen}
        onClose={() => setForgotSheetOpen(false)}
        title={isId ? 'Atur Ulang PIN MyKas?' : 'Reset MyKas PIN?'}
        subtitle={
          isId
            ? 'PIN kunci pada konteks tampilan ini akan dikembalikan ke 123456.'
            : 'The lock PIN on this display context will be restored to 123456.'
        }
      >
        <div className="space-y-[calc(14*var(--u))]">
          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#F28C0F]/15 text-[#B45309] flex items-start gap-[calc(10*var(--u))] text-[calc(12*var(--u))]">
            <ShieldAlert className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] shrink-0 mt-[calc(1*var(--u))]" />
            <p>
              {isId
                ? 'Segera ubah kembali PIN Anda di menu Profil → PIN Keamanan setelah berhasil masuk.'
                : 'Change your PIN back immediately in Profile → Security PIN after unlocking.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setForgotSheetOpen(false);
              }}
              className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13*var(--u))] font-semibold transition-[transform,background-color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={handleResetPinToDefault}
              className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold transition-[transform,background-color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
            >
              {isId ? 'Reset ke 123456' : 'Reset to 123456'}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};

export default LockScreen;
