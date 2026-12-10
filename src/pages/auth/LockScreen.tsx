import React, { useEffect, useRef, useState } from 'react';
import { Delete, Lock, RotateCcw, ShieldAlert } from 'lucide-react';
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

const PIN_LENGTH = 6;
const MAX_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;
const MYKAS_ICON_URL = '/images/mykas/logo/logo_mykas.png';

export const LockScreen: React.FC<LockScreenProps> = ({ onUnlock }) => {
  const { language, t } = useAppLanguage();

  const [pinInput, setPinInput] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [infoMessage, setInfoMessage] = useState<string>('');
  const [failedAttempts, setFailedAttempts] = useState<number>(0);
  const [cooldownLeft, setCooldownLeft] = useState<number>(0);
  const [forgotSheetOpen, setForgotSheetOpen] = useState<boolean>(false);
  const [logoError, setLogoError] = useState<boolean>(false);

  const verifyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (verifyTimerRef.current !== null) {
        window.clearTimeout(verifyTimerRef.current);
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

    if (nextAttempts >= MAX_ATTEMPTS) {
      triggerHaptic([40, 50, 40]);
      setCooldownLeft(COOLDOWN_SECONDS);
      setErrorMessage(
        language === 'id'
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
      }, 120);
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
      language === 'id'
        ? 'PIN telah diatur ulang ke default: 123456'
        : 'PIN has been reset to default: 123456'
    );
  };

  const keypadKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'DEL'];
  const showBrandLogo = !logoError && isImagePredecoded(MYKAS_ICON_URL);

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="min-h-dvh w-full bg-[#FAFAFA] text-[#0F172A] flex justify-center select-none overscroll-y-none"
    >
      <div
        style={{
          paddingTop: 'calc(32 * var(--u) + var(--sat))',
          paddingBottom: 'calc(28 * var(--u) + var(--sab))'
        }}
        className="w-full max-w-[680px] px-[calc(24*var(--u))] flex flex-col items-center justify-between"
      >
        {/* Bagian Atas: Brand, Ikon Gembok & Dot Indikator */}
        <div className="w-full flex flex-col items-center text-center pt-[calc(12*var(--u))]">
          <div className="flex items-center gap-[calc(8*var(--u))] mb-[calc(24*var(--u))]">
            {showBrandLogo && (
              <img
                src={MYKAS_ICON_URL}
                alt="MyKas"
                draggable={false}
                decoding="async"
                onError={() => setLogoError(true)}
                className="w-[calc(26*var(--u))] h-[calc(26*var(--u))] rounded-[calc(7*var(--u))] object-contain pointer-events-none"
              />
            )}
            <span className="text-[calc(17*var(--u))] font-bold text-[#730217] tracking-[-0.015em]">
              {t.appName}
            </span>
          </div>

          <div className="w-[calc(58*var(--u))] h-[calc(58*var(--u))] rounded-[calc(10*var(--u))] bg-[#730217]/10 text-[#730217] flex items-center justify-center mb-[calc(16*var(--u))]">
            <Lock
              className="w-[calc(26*var(--u))] h-[calc(26*var(--u))]"
              strokeWidth={2.2}
            />
          </div>

          <h1 className="text-[calc(19*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
            {t.lock.title}
          </h1>
          <p className="text-[calc(12.5*var(--u))] font-normal text-[#64748B] mt-[calc(4*var(--u))] max-w-[calc(280*var(--u))]">
            {t.lock.subtitle}
          </p>

          {/* 6 Dots Indikator PIN */}
          <div className="flex items-center justify-center gap-[calc(14*var(--u))] my-[calc(28*var(--u))]">
            {Array.from({ length: PIN_LENGTH }).map((_, index) => {
              const filled = index < pinInput.length;
              const hasError = Boolean(errorMessage);
              return (
                <span
                  key={index}
                  className={`w-[calc(13*var(--u))] h-[calc(13*var(--u))] rounded-full transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    filled
                      ? 'bg-[#730217] scale-[1.15]'
                      : hasError
                        ? 'bg-[#BF0B2C]/35'
                        : 'bg-[#CBD5E1]'
                  }`}
                />
              );
            })}
          </div>

          {/* Pesan Status / Error */}
          <div className="min-h-[calc(22*var(--u))] flex items-center justify-center">
            {cooldownLeft > 0 ? (
              <p className="text-[calc(12*var(--u))] font-semibold text-[#BF0B2C] tabular-nums">
                {language === 'id'
                  ? `Coba lagi dalam ${cooldownLeft} detik`
                  : `Try again in ${cooldownLeft} seconds`}
              </p>
            ) : errorMessage ? (
              <p className="text-[calc(12*var(--u))] font-semibold text-[#BF0B2C]">
                {errorMessage}
              </p>
            ) : infoMessage ? (
              <p className="text-[calc(12*var(--u))] font-semibold text-[#059669] tabular-nums">
                {infoMessage}
              </p>
            ) : (
              <p className="text-[calc(11.5*var(--u))] text-[#94A3B8] tabular-nums">
                {language === 'id'
                  ? 'PIN default awal: 123456'
                  : 'Initial default PIN: 123456'}
              </p>
            )}
          </div>
        </div>

        {/* Bagian Bawah: Keypad Numerik */}
        <div className="w-full max-w-[calc(296*var(--u))] space-y-[calc(16*var(--u))]">
          <div className="grid grid-cols-3 gap-[calc(10*var(--u))]">
            {keypadKeys.map((key, idx) => {
              if (key === '') {
                return <div key={`empty-${idx}`} />;
              }

              if (key === 'DEL') {
                return (
                  <button
                    key="DEL"
                    type="button"
                    disabled={cooldownLeft > 0 || pinInput.length === 0}
                    onClick={handleBackspace}
                    aria-label={language === 'id' ? 'Hapus digit' : 'Delete digit'}
                    className="h-[calc(56*var(--u))] rounded-[calc(10*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#0F172A] flex items-center justify-center disabled:opacity-40 transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94] active:bg-[#730217]/[0.06]"
                  >
                    <Delete className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]" />
                  </button>
                );
              }

              return (
                <button
                  key={key}
                  type="button"
                  disabled={cooldownLeft > 0}
                  onClick={() => handleDigitPress(key)}
                  className="h-[calc(56*var(--u))] rounded-[calc(10*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[calc(20*var(--u))] font-semibold text-[#0F172A] tabular-nums flex items-center justify-center disabled:opacity-40 transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94] active:bg-[#730217]/[0.06]"
                >
                  {key}
                </button>
              );
            })}
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setForgotSheetOpen(true);
              }}
              className="inline-flex items-center gap-[calc(5*var(--u))] text-[calc(12.5*var(--u))] font-semibold text-[#730217] py-[calc(6*var(--u))] px-[calc(12*var(--u))] rounded-[calc(8*var(--u))] transition-opacity duration-[240ms] active:opacity-65"
            >
              <RotateCcw className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" />
              <span>{t.lock.forgotPin}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Sheet Konfirmasi Reset PIN */}
      <BottomSheet
        open={forgotSheetOpen}
        onClose={() => setForgotSheetOpen(false)}
        title={language === 'id' ? 'Atur Ulang PIN MyKas?' : 'Reset MyKas PIN?'}
        subtitle={
          language === 'id'
            ? 'PIN kunci pada konteks tampilan ini akan dikembalikan ke 123456.'
            : 'The lock PIN on this display context will be restored to 123456.'
        }
      >
        <div className="space-y-[calc(14*var(--u))]">
          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#F28C0F]/15 text-[#B45309] flex items-start gap-[calc(10*var(--u))] text-[calc(12*var(--u))]">
            <ShieldAlert className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] shrink-0 mt-[calc(1*var(--u))]" />
            <p>
              {language === 'id'
                ? 'Segera ubah kembali PIN Anda di menu Profil → Keamanan & Kunci PIN setelah berhasil masuk.'
                : 'Change your PIN back immediately in Profile → Security & PIN Lock after unlocking.'}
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
              {language === 'id' ? 'Reset ke 123456' : 'Reset to 123456'}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};

export default LockScreen;
