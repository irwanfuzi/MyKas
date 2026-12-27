import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Delete,
  Eye,
  EyeOff,
  Fingerprint,
  Lock
} from 'lucide-react';
import { useScreenBack } from '../../lib/back';
import { verifyCurrentAccountPassword } from '../../lib/firebase';
import { isImagePredecoded } from '../../lib/imagePreload';
import { useAppLanguage } from '../../lib/language';
import {
  readContextPreference,
  triggerHaptic,
  writeContextPreference
} from '../../lib/context';

export interface LockScreenProps {
  onUnlock: () => void;
}

type ForgotPinStep =
  | 'none'
  | 'verify-password'
  | 'create-pin'
  | 'confirm-pin'
  | 'success';

interface MyKasNativeWindow extends Window {
  MyKasNative?: {
    syncSystemBars?: (statusHex: string, darkTheme: boolean) => void;
    authenticateBiometric?: (
      title?: string,
      subtitle?: string,
      negativeButtonText?: string
    ) => Promise<boolean> | boolean | void;
  };
  __mykasSyncBars?: () => void;
  __mykasOnBiometricResult?: (success: boolean, errorMsg?: string) => void;
}

const PIN_LENGTH = 6;
const MAX_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;
const UNLOCK_FADE_DELAY_MS = 320;
const UNLOCK_COMPLETE_DELAY_MS = 480;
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

const RESET_KEYPAD_KEYS = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '',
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

  const biometricEnabled = readContextPreference<boolean>(
    'biometric_lock_enabled',
    false
  );

  const [biometricChecking, setBiometricChecking] = useState<boolean>(false);
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false);
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [infoMessage, setInfoMessage] = useState<string>('');
  const [failedAttempts, setFailedAttempts] = useState<number>(0);
  const [cooldownLeft, setCooldownLeft] = useState<number>(0);
  const [logoError, setLogoError] = useState<boolean>(false);
  const [isShaking, setIsShaking] = useState<boolean>(false);

  // Alur Lupa PIN (Verifikasi Kata Sandi -> Buat PIN Baru -> Konfirmasi PIN Baru -> Sukses)
  const [forgotStep, setForgotStep] = useState<ForgotPinStep>('none');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [verifyingPassword, setVerifyingPassword] = useState<boolean>(false);
  const [passwordError, setPasswordError] = useState<string>('');
  const [resetPinInput, setResetPinInput] = useState<string>('');
  const [firstNewPin, setFirstNewPin] = useState<string>('');
  const [resetPinError, setResetPinError] = useState<string>('');
  const [isResetShaking, setIsResetShaking] = useState<boolean>(false);

  const verifyTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const resetShakeTimerRef = useRef<number | null>(null);
  const unlockFadeTimerRef = useRef<number | null>(null);
  const unlockDoneTimerRef = useRef<number | null>(null);
  const biometricCheckingRef = useRef<boolean>(false);
  const isUnlockingRef = useRef<boolean>(false);
  const userChosePinRef = useRef<boolean>(false);
  const autoBioTriggeredRef = useRef<boolean>(false);

  useLayoutEffect(() => {
    syncLockStatusBarMaroon();
    const rafId = window.requestAnimationFrame(syncLockStatusBarMaroon);
    return () => window.cancelAnimationFrame(rafId);
  }, [forgotStep]);

  useEffect(() => {
    return () => {
      if (verifyTimerRef.current !== null) {
        window.clearTimeout(verifyTimerRef.current);
      }
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      if (resetShakeTimerRef.current !== null) {
        window.clearTimeout(resetShakeTimerRef.current);
      }
      if (unlockFadeTimerRef.current !== null) {
        window.clearTimeout(unlockFadeTimerRef.current);
      }
      if (unlockDoneTimerRef.current !== null) {
        window.clearTimeout(unlockDoneTimerRef.current);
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

  const completeUnlockWithTransition = useCallback(() => {
    if (isUnlockingRef.current) return;
    isUnlockingRef.current = true;
    userChosePinRef.current = false;

    triggerHaptic([12, 28, 14]);
    setErrorMessage('');
    setInfoMessage('');
    setFailedAttempts(0);
    setPinInput('');
    setIsUnlocking(true);

    unlockFadeTimerRef.current = window.setTimeout(() => {
      unlockFadeTimerRef.current = null;
      setIsFadingOut(true);
    }, UNLOCK_FADE_DELAY_MS);

    unlockDoneTimerRef.current = window.setTimeout(() => {
      unlockDoneTimerRef.current = null;
      onUnlock();
    }, UNLOCK_COMPLETE_DELAY_MS);
  }, [onUnlock]);

  // Callback global untuk hasil Android BiometricPrompt (@JavascriptInterface)
  useEffect(() => {
    const nativeWin = window as MyKasNativeWindow;
    nativeWin.__mykasOnBiometricResult = (
      success: boolean,
      errorMsg?: string
    ) => {
      biometricCheckingRef.current = false;
      setBiometricChecking(false);

      if (success) {
        completeUnlockWithTransition();
      } else {
        // Pengguna memilih "Gunakan PIN" atau menutup dialog -> biarkan fokus ke keypad PIN
        userChosePinRef.current = true;
        if (errorMsg) {
          triggerHaptic([24, 32, 24]);
          setInfoMessage(errorMsg);
        }
      }
    };

    return () => {
      delete nativeWin.__mykasOnBiometricResult;
    };
  }, [completeUnlockWithTransition]);

  const triggerNativeBiometricPrompt = useCallback(
    async (isManualTap: boolean) => {
      if (
        cooldownLeft > 0 ||
        biometricCheckingRef.current ||
        isUnlockingRef.current
      ) {
        return;
      }

      if (!biometricEnabled) {
        if (isManualTap) {
          triggerHaptic(8);
          setInfoMessage(
            isId
              ? 'Aktifkan Biometrik di Profil → Keamanan terlebih dahulu.'
              : 'Enable Biometric in Profile → Security first.'
          );
        }
        return;
      }

      const nativeWin = window as MyKasNativeWindow;
      if (typeof nativeWin.MyKasNative?.authenticateBiometric !== 'function') {
        if (isManualTap) {
          triggerHaptic(8);
          setInfoMessage(
            isId
              ? 'Biometrik hanya tersedia di aplikasi Android.'
              : 'Biometrics are only available in the Android app.'
          );
        }
        return;
      }

      if (isManualTap) {
        userChosePinRef.current = false;
      }

      const title = isId ? 'Login Biometrik MyKas' : 'MyKas Biometric Login';
      const subtitle = '';
      const negativeBtn = isId ? 'Gunakan PIN' : 'Use PIN';

      biometricCheckingRef.current = true;
      setBiometricChecking(true);
      setErrorMessage('');
      setInfoMessage('');

      try {
        const result = await Promise.resolve(
          nativeWin.MyKasNative.authenticateBiometric(
            title,
            subtitle,
            negativeBtn
          )
        );
        if (typeof result === 'boolean') {
          biometricCheckingRef.current = false;
          setBiometricChecking(false);
          if (result) {
            completeUnlockWithTransition();
          } else {
            userChosePinRef.current = true;
            triggerHaptic([24, 32, 24]);
          }
        }
      } catch {
        biometricCheckingRef.current = false;
        setBiometricChecking(false);
        userChosePinRef.current = true;
        triggerHaptic([24, 32, 24]);
      }
    },
    [biometricEnabled, completeUnlockWithTransition, cooldownLeft, isId]
  );

  // Langsung tampilkan BiometricPrompt asli Android sebagai login utama saat layar kunci terbuka
  useEffect(() => {
    if (
      !biometricEnabled ||
      forgotStep !== 'none' ||
      autoBioTriggeredRef.current
    ) {
      return;
    }
    autoBioTriggeredRef.current = true;
    const rafId = window.requestAnimationFrame(() => {
      void triggerNativeBiometricPrompt(false);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [biometricEnabled, forgotStep, triggerNativeBiometricPrompt]);

  // Munculkan ulang BiometricPrompt saat aplikasi kembali aktif (resume) jika user belum memilih PIN
  useEffect(() => {
    if (!biometricEnabled || forgotStep !== 'none') return;
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        !userChosePinRef.current &&
        !biometricCheckingRef.current &&
        !isUnlockingRef.current
      ) {
        void triggerNativeBiometricPrompt(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [biometricEnabled, forgotStep, triggerNativeBiometricPrompt]);

  const closeForgotFlow = useCallback(() => {
    setForgotStep('none');
    setPasswordInput('');
    setShowPassword(false);
    setPasswordError('');
    setVerifyingPassword(false);
    setResetPinInput('');
    setFirstNewPin('');
    setResetPinError('');
    setIsResetShaking(false);
  }, []);

  const handleForgotBack = useCallback(() => {
    triggerHaptic(8);
    if (forgotStep === 'confirm-pin') {
      setForgotStep('create-pin');
      setResetPinInput('');
      setFirstNewPin('');
      setResetPinError('');
      return;
    }
    if (forgotStep === 'create-pin') {
      setForgotStep('verify-password');
      setResetPinInput('');
      setFirstNewPin('');
      setResetPinError('');
      return;
    }
    closeForgotFlow();
  }, [forgotStep, closeForgotFlow]);

  useScreenBack(forgotStep !== 'none', handleForgotBack);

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

  const triggerResetErrorShake = () => {
    if (resetShakeTimerRef.current !== null) {
      window.clearTimeout(resetShakeTimerRef.current);
    }
    setIsResetShaking(false);
    window.requestAnimationFrame(() => {
      setIsResetShaking(true);
      resetShakeTimerRef.current = window.setTimeout(() => {
        setIsResetShaking(false);
        resetShakeTimerRef.current = null;
      }, 420);
    });
  };

  const verifyPin = (candidate: string) => {
    const savedPin = readContextPreference<string>('app_pin_code', '123456');

    if (candidate === savedPin) {
      completeUnlockWithTransition();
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
    if (
      cooldownLeft > 0 ||
      isUnlockingRef.current ||
      pinInput.length >= PIN_LENGTH
    ) {
      return;
    }
    userChosePinRef.current = true;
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
    if (cooldownLeft > 0 || isUnlockingRef.current || pinInput.length === 0) {
      return;
    }
    if (verifyTimerRef.current !== null) {
      window.clearTimeout(verifyTimerRef.current);
      verifyTimerRef.current = null;
    }
    triggerHaptic(8);
    setErrorMessage('');
    setPinInput((prev) => prev.slice(0, -1));
  };

  const handleOpenForgotPin = () => {
    if (isUnlockingRef.current) return;
    triggerHaptic(8);
    userChosePinRef.current = true;
    setPasswordInput('');
    setShowPassword(false);
    setPasswordError('');
    setResetPinInput('');
    setFirstNewPin('');
    setResetPinError('');
    setForgotStep('verify-password');
  };

  const handleVerifyAccountPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPassword = passwordInput.trim();
    if (!cleanPassword || verifyingPassword) return;

    setVerifyingPassword(true);
    setPasswordError('');

    try {
      await verifyCurrentAccountPassword(cleanPassword);
      triggerHaptic([10, 22, 10]);
      setPasswordInput('');
      setResetPinInput('');
      setFirstNewPin('');
      setResetPinError('');
      setForgotStep('create-pin');
    } catch (err) {
      triggerHaptic([25, 35, 25]);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const name =
        typeof err === 'object' && err !== null && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';

      if (name === 'NoCloudAccountError') {
        setPasswordError(
          isId
            ? 'Akun cloud tidak aktif pada perangkat ini.'
            : 'No active cloud account on this device.'
        );
      } else if (
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/invalid-login-credentials'
      ) {
        setPasswordError(
          isId
            ? 'Kata sandi salah. Silakan periksa kembali.'
            : 'Incorrect password. Please try again.'
        );
      } else if (code === 'auth/too-many-requests') {
        setPasswordError(
          isId
            ? 'Terlalu banyak percobaan. Coba beberapa saat lagi.'
            : 'Too many attempts. Please try again later.'
        );
      } else if (code === 'auth/network-request-failed') {
        setPasswordError(
          isId
            ? 'Koneksi internet bermasalah. Periksa jaringan Anda.'
            : 'Network error. Please check your connection.'
        );
      } else {
        setPasswordError(
          isId
            ? 'Verifikasi gagal. Silakan coba lagi.'
            : 'Verification failed. Please try again.'
        );
      }
    } finally {
      setVerifyingPassword(false);
    }
  };

  const handleResetPinDigit = (digit: string) => {
    if (resetPinInput.length >= PIN_LENGTH) return;
    triggerHaptic(10);
    setResetPinError('');
    const next = `${resetPinInput}${digit}`;
    setResetPinInput(next);

    if (next.length < PIN_LENGTH) return;

    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      if (forgotStep === 'create-pin') {
        setFirstNewPin(next);
        setResetPinInput('');
        setForgotStep('confirm-pin');
        return;
      }

      if (forgotStep === 'confirm-pin') {
        if (next === firstNewPin) {
          triggerHaptic([12, 28, 14]);
          writeContextPreference<string>('app_pin_code', next);
          writeContextPreference<boolean>('pin_lock_enabled', true);
          setFailedAttempts(0);
          setCooldownLeft(0);
          setPinInput('');
          setErrorMessage('');
          setInfoMessage('');
          setResetPinInput('');
          setFirstNewPin('');
          setResetPinError('');
          setForgotStep('success');
        } else {
          triggerHaptic([25, 35, 25]);
          triggerResetErrorShake();
          setResetPinError(
            isId
              ? 'Konfirmasi PIN tidak cocok. Ulangi lagi.'
              : 'PIN confirmation does not match. Try again.'
          );
          setResetPinInput('');
        }
      }
    }, 110);
  };

  const handleResetPinBackspace = () => {
    if (resetPinInput.length === 0) return;
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    triggerHaptic(8);
    setResetPinError('');
    setResetPinInput((prev) => prev.slice(0, -1));
  };

  const showBrandLogo = !logoError && isImagePredecoded(MYKAS_ICON_URL);

  // ================= LAYAR ALUR LUPA PIN (FULL-SCREEN) =================
  if (forgotStep !== 'none') {
    const isPasswordStep = forgotStep === 'verify-password';
    const isConfirmStep = forgotStep === 'confirm-pin';
    const isSuccessStep = forgotStep === 'success';

    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="relative min-h-dvh w-full bg-white flex justify-center select-none overscroll-y-none overflow-x-clip"
      >
        <style>{`
          @keyframes mkResetPinShake {
            0%, 100% { transform: translate3d(0, 0, 0); }
            18% { transform: translate3d(-9px, 0, 0); }
            36% { transform: translate3d(8px, 0, 0); }
            54% { transform: translate3d(-6px, 0, 0); }
            72% { transform: translate3d(4px, 0, 0); }
            88% { transform: translate3d(-2px, 0, 0); }
          }
          @keyframes mkStepFade {
            from { transform: translate3d(0, 8px, 0); opacity: 0; }
            to { transform: translate3d(0, 0, 0); opacity: 1; }
          }
          .mk-reset-pin-shake {
            animation: mkResetPinShake 400ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
          }
          .mk-step-fade {
            animation: mkStepFade 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          @media (prefers-reduced-motion: reduce) {
            .mk-reset-pin-shake, .mk-step-fade { animation: none; }
          }
        `}</style>

        {/* Top Bleed Maroon Anti Garis Putih Status Bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217]"
        />

        <div className="w-full max-w-[680px] min-h-dvh flex flex-col">
          {/* Header Maroon Seragam */}
          <header
            style={{ paddingTop: 'calc(14 * var(--u) + var(--sat))' }}
            className="shrink-0 bg-[#730217] text-white px-[calc(16*var(--u))] pb-[calc(14*var(--u))]"
          >
            <div className="flex items-center gap-[calc(12*var(--u))] h-[calc(32*var(--u))]">
              <button
                type="button"
                onClick={handleForgotBack}
                aria-label={isId ? 'Kembali' : 'Back'}
                className="w-[calc(32*var(--u))] h-[calc(32*var(--u))] -ml-[calc(4*var(--u))] rounded-full active:bg-white/15 flex items-center justify-center text-white shrink-0 transition-transform duration-200 active:scale-90"
              >
                <ArrowLeft
                  className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                  strokeWidth={2.2}
                />
              </button>
              <h1 className="text-[calc(19*var(--u))] font-bold tracking-[-0.02em] leading-none truncate text-white">
                {isPasswordStep
                  ? isId
                    ? 'Lupa PIN'
                    : 'Forgot PIN'
                  : isId
                    ? 'Atur Ulang PIN'
                    : 'Reset PIN'}
              </h1>
            </div>
          </header>

          {/* Kanvas Putih Melengkung Anti Subpixel Leak */}
          <div className="relative flex-1 flex flex-col -mt-[1px] pt-[1px] bg-white">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[calc(26*var(--u))] bg-[#730217]"
            />

            {isPasswordStep ? (
              /* Tahap 1: Verifikasi Kata Sandi Akun */
              <div
                style={{ paddingBottom: 'calc(24 * var(--u) + var(--sab))' }}
                className="relative flex-1 bg-white rounded-t-[calc(24*var(--u))] px-[calc(22*var(--u))] pt-[calc(32*var(--u))] flex flex-col items-center"
              >
                <div className="w-[calc(64*var(--u))] h-[calc(64*var(--u))] rounded-full bg-[#730217]/[0.08] text-[#730217] flex items-center justify-center">
                  <Lock
                    className="w-[calc(26*var(--u))] h-[calc(26*var(--u))]"
                    strokeWidth={2.1}
                  />
                </div>

                <h2 className="mt-[calc(18*var(--u))] text-[calc(20*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] text-center">
                  {isId ? 'Atur Ulang PIN' : 'Reset PIN'}
                </h2>
                <p className="mt-[calc(6*var(--u))] text-[calc(13.5*var(--u))] text-[#64748B] text-center leading-relaxed max-w-[calc(280*var(--u))]">
                  {isId
                    ? 'Masukkan kata sandi akun Anda untuk memverifikasi identitas.'
                    : 'Enter your account password to verify your identity.'}
                </p>

                <form
                  onSubmit={(e) => void handleVerifyAccountPassword(e)}
                  className="mt-[calc(28*var(--u))] w-full space-y-[calc(16*var(--u))]"
                >
                  <div className="space-y-[calc(7*var(--u))]">
                    <label
                      htmlFor="mk-forgot-pin-password"
                      className="block text-[calc(13*var(--u))] font-semibold text-[#0F172A]"
                    >
                      {isId ? 'Kata Sandi' : 'Password'}
                    </label>

                    <div
                      className={`h-[calc(46*var(--u))] px-[calc(14*var(--u))] rounded-[calc(12*var(--u))] bg-[#FAFAFA] border transition-colors duration-200 flex items-center gap-[calc(10*var(--u))] ${
                        passwordError
                          ? 'border-[#BF0B2C]'
                          : 'border-[#CBD5E1] focus-within:border-[#730217] focus-within:bg-white'
                      }`}
                    >
                      <Lock
                        className="w-[calc(18*var(--u))] h-[calc(18*var(--u))] text-[#64748B] shrink-0"
                        strokeWidth={1.9}
                      />
                      <input
                        id="mk-forgot-pin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordError('');
                          setPasswordInput(e.target.value);
                        }}
                        placeholder={
                          isId ? 'Masukkan kata sandi' : 'Enter password'
                        }
                        className="w-full bg-transparent text-[calc(14*var(--u))] font-medium text-[#0F172A] placeholder:text-[#94A3B8] outline-none select-text"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(6);
                          setShowPassword((prev) => !prev);
                        }}
                        aria-label={
                          showPassword
                            ? isId
                              ? 'Sembunyikan kata sandi'
                              : 'Hide password'
                            : isId
                              ? 'Tampilkan kata sandi'
                              : 'Show password'
                        }
                        className="p-[calc(4*var(--u))] -mr-[calc(4*var(--u))] text-[#64748B] active:text-[#0F172A] shrink-0"
                      >
                        {showPassword ? (
                          <Eye className="w-[calc(18.5*var(--u))] h-[calc(18.5*var(--u))]" />
                        ) : (
                          <EyeOff className="w-[calc(18.5*var(--u))] h-[calc(18.5*var(--u))]" />
                        )}
                      </button>
                    </div>

                    {passwordError && (
                      <p className="text-[calc(12*var(--u))] font-medium text-[#BF0B2C]">
                        {passwordError}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={!passwordInput.trim() || verifyingPassword}
                    className="w-full h-[calc(46*var(--u))] rounded-[calc(12*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14.5*var(--u))] font-semibold disabled:bg-[#CBD5E1] disabled:cursor-not-allowed transition-[transform,background-color] duration-200 active:scale-[0.985]"
                  >
                    {verifyingPassword
                      ? isId
                        ? 'Memverifikasi...'
                        : 'Verifying...'
                      : isId
                        ? 'Lanjutkan'
                        : 'Continue'}
                  </button>
                </form>
              </div>
            ) : isSuccessStep ? (
              /* Tahap 4: PIN Berhasil Diperbarui */
              <div
                style={{ paddingBottom: 'calc(24 * var(--u) + var(--sab))' }}
                className="relative flex-1 bg-white rounded-t-[calc(24*var(--u))] px-[calc(22*var(--u))] pt-[calc(24*var(--u))] flex flex-col justify-between"
              >
                <div className="mk-step-fade flex-1 flex flex-col items-center justify-center text-center -mt-[calc(28*var(--u))]">
                  <div className="w-[calc(88*var(--u))] h-[calc(88*var(--u))] rounded-full bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center">
                    <Check
                      className="w-[calc(42*var(--u))] h-[calc(42*var(--u))]"
                      strokeWidth={3}
                    />
                  </div>

                  <h2 className="mt-[calc(22*var(--u))] text-[calc(21*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A]">
                    {isId ? 'PIN Berhasil Diperbarui' : 'PIN Updated Successfully'}
                  </h2>

                  <p className="mt-[calc(8*var(--u))] text-[calc(13.5*var(--u))] text-[#64748B] leading-relaxed max-w-[calc(270*var(--u))]">
                    {isId
                      ? 'PIN keamanan Anda telah diperbarui dan siap digunakan.'
                      : 'Your security PIN has been updated and is ready to use.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    closeForgotFlow();
                  }}
                  className="w-full h-[calc(46*var(--u))] rounded-[calc(12*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14.5*var(--u))] font-semibold touch-manipulation [-webkit-tap-highlight-color:transparent] transition-[transform,background-color] duration-200 active:scale-[0.985]"
                >
                  {isId ? 'Selesai' : 'Done'}
                </button>
              </div>
            ) : (
              /* Tahap 2 & 3: Buat PIN Baru -> Konfirmasi PIN Baru (Tata Letak Native) */
              <div
                style={{ paddingBottom: 'calc(24 * var(--u) + var(--sab))' }}
                className="relative flex-1 bg-white rounded-t-[calc(24*var(--u))] px-[calc(20*var(--u))] pt-[calc(16*var(--u))] flex flex-col items-center justify-between"
              >
                <div
                  key={forgotStep}
                  className="mk-step-fade flex-1 w-full flex flex-col items-center justify-center text-center py-[calc(12*var(--u))]"
                >
                  <div className="w-[calc(58*var(--u))] h-[calc(58*var(--u))] rounded-full bg-[#730217]/[0.08] text-[#730217] flex items-center justify-center mb-[calc(20*var(--u))]">
                    <Lock
                      className="w-[calc(24*var(--u))] h-[calc(24*var(--u))]"
                      strokeWidth={2.1}
                    />
                  </div>

                  <h2 className="text-[calc(20*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] leading-tight">
                    {isConfirmStep
                      ? isId
                        ? 'Konfirmasi PIN Baru'
                        : 'Confirm New PIN'
                      : isId
                        ? 'Buat PIN Baru'
                        : 'Create New PIN'}
                  </h2>

                  {/* 6 Dots Indikator PIN */}
                  <div
                    className={`mt-[calc(24*var(--u))] flex items-center justify-center gap-[calc(16*var(--u))] will-change-transform ${
                      isResetShaking ? 'mk-reset-pin-shake' : ''
                    }`}
                  >
                    {Array.from({ length: PIN_LENGTH }).map((_, idx) => {
                      const isFilled = idx < resetPinInput.length;
                      const hasError = Boolean(resetPinError);

                      return (
                        <span
                          key={idx}
                          style={{
                            transform: isFilled ? 'scale(1.16)' : 'scale(1)',
                            transition:
                              'transform 240ms cubic-bezier(0.34, 1.56, 0.64, 1), background-color 180ms ease-out, border-color 180ms ease-out'
                          }}
                          className={`w-[calc(13*var(--u))] h-[calc(13*var(--u))] rounded-full will-change-transform ${
                            isFilled
                              ? 'bg-[#730217]'
                              : hasError
                                ? 'border-[1.75px] border-[#BF0B2C] bg-transparent'
                                : 'border-[1.75px] border-[#CBD5E1] bg-transparent'
                          }`}
                        />
                      );
                    })}
                  </div>

                  {/* Slot Pesan Error Tetap (Anti Lompat Layout) */}
                  <div className="min-h-[calc(22*var(--u))] mt-[calc(14*var(--u))] flex items-center justify-center">
                    {resetPinError && (
                      <p className="text-[calc(12.5*var(--u))] font-medium text-[#BF0B2C] text-center">
                        {resetPinError}
                      </p>
                    )}
                  </div>
                </div>

                {/* Keypad Numerik Bulat Responsif di Zona Jempol */}
                <div className="shrink-0 w-full max-w-[calc(300*var(--u))] grid grid-cols-3 gap-x-[calc(18*var(--u))] gap-y-[calc(12*var(--u))] place-items-center pt-[calc(8*var(--u))]">
                  {RESET_KEYPAD_KEYS.map((key, idx) => {
                    if (key === '') {
                      return <div key={`empty-${idx}`} />;
                    }

                    if (key === 'DEL') {
                      return (
                        <button
                          key="DEL"
                          type="button"
                          disabled={resetPinInput.length === 0}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            handleResetPinBackspace();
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
                        onPointerDown={(e) => {
                          e.preventDefault();
                          handleResetPinDigit(key);
                        }}
                        className={`${KEYPAD_BASE_BTN_CLS} bg-[#F3F4F6] active:bg-[#E2E8F0] text-[calc(25*var(--u))] font-semibold text-[#0F172A] tabular-nums active:scale-[0.91]`}
                      >
                        {key}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ================= LAYAR UTAMA MASUKKAN PIN (BIOMETRIK UTAMA VIA ANDROID BiometricPrompt) =================
  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      style={{
        opacity: isFadingOut ? 0 : 1,
        transform: isFadingOut ? 'scale(1.015)' : 'scale(1)',
        transition:
          'opacity 170ms cubic-bezier(0.22, 1, 0.36, 1), transform 170ms cubic-bezier(0.22, 1, 0.36, 1)'
      }}
      className="relative min-h-dvh w-full bg-[#730217] text-white flex justify-center select-none overscroll-y-none overflow-hidden will-change-[transform,opacity]"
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
        @keyframes mkUnlockDot {
          0%, 80%, 100% { transform: scale(0.7); opacity: 0.35; }
          40% { transform: scale(1.15); opacity: 1; }
        }
        .mk-pin-shake {
          animation: mkPinShake 400ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
        }
        .mk-sheet-rise {
          animation: mkSheetRise 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .mk-unlock-dot {
          animation: mkUnlockDot 900ms cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .mk-pin-shake, .mk-sheet-rise, .mk-unlock-dot { animation: none; }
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

          {/* Konten Tengah Area Maroon: Gembok/Spinner + Judul + Dots PIN/Loading */}
          <div className="w-full flex flex-col items-center text-center my-auto py-[calc(12*var(--u))]">
            <div className="w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-full bg-white/[0.15] text-white flex items-center justify-center mb-[calc(20*var(--u))]">
              {isUnlocking ? (
                <span
                  aria-hidden="true"
                  className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-full border-[2.5px] border-white/30 border-t-white animate-spin"
                />
              ) : (
                <Lock
                  className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                  strokeWidth={2.2}
                />
              )}
            </div>

            <h1 className="text-[calc(20*var(--u))] font-bold tracking-[-0.02em] text-white leading-tight">
              {isUnlocking
                ? isId
                  ? 'Membuka MyKas...'
                  : 'Unlocking MyKas...'
                : isId
                  ? 'Masukkan PIN'
                  : 'Enter PIN'}
            </h1>

            {isUnlocking ? (
              /* 3 Dots Loading Halus Saat Transisi Masuk Beranda */
              <div
                aria-label={isId ? 'Memuat' : 'Loading'}
                className="flex items-center justify-center gap-[calc(9*var(--u))] mt-[calc(22*var(--u))] mb-[calc(14*var(--u))] h-[calc(12.5*var(--u))]"
              >
                {[0, 140, 280].map((delay) => (
                  <span
                    key={delay}
                    style={{ animationDelay: `${delay}ms` }}
                    className="mk-unlock-dot w-[calc(8.5*var(--u))] h-[calc(8.5*var(--u))] rounded-full bg-white will-change-[transform,opacity]"
                  />
                ))}
              </div>
            ) : (
              /* 6 Dots Indikator PIN + Animasi Shake & Spring Pop */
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
            )}

            {/* Pesan Status / Error */}
            <div className="min-h-[calc(20*var(--u))] flex items-center justify-center">
              {!isUnlocking &&
                (cooldownLeft > 0 ? (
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
                ) : null)}
            </div>
          </div>

          {/* Tautan Kecil Lupa PIN di Atas Kanvas Putih */}
          <button
            type="button"
            disabled={isUnlocking}
            onClick={handleOpenForgotPin}
            className={`text-[calc(12*var(--u))] font-medium text-white/85 active:text-white py-[calc(4*var(--u))] px-[calc(12*var(--u))] rounded-full touch-manipulation [-webkit-tap-highlight-color:transparent] transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 active:opacity-75 ${
              isUnlocking ? 'opacity-0 pointer-events-none' : ''
            }`}
          >
            {t.lock.forgotPin}
          </button>
        </div>

        {/* Bagian Bawah: Kanvas Putih Melengkung + Keypad Numerik Responsif di Zona Jempol */}
        <div
          style={{
            paddingBottom: 'calc(24 * var(--u) + var(--sab))',
            opacity: isUnlocking ? 0.35 : 1,
            transform: isUnlocking ? 'translate3d(0, 14px, 0)' : 'translate3d(0, 0, 0)',
            transition:
              'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
          className={`mk-sheet-rise bg-white text-[#0F172A] rounded-t-[calc(28*var(--u))] px-[calc(20*var(--u))] pt-[calc(22*var(--u))] flex flex-col items-center will-change-[transform,opacity] ${
            isUnlocking ? 'pointer-events-none' : ''
          }`}
        >
          <div className="w-full max-w-[calc(300*var(--u))] grid grid-cols-3 gap-x-[calc(18*var(--u))] gap-y-[calc(12*var(--u))] place-items-center">
            {KEYPAD_KEYS.map((key) => {
              if (key === 'BIO') {
                return (
                  <button
                    key="BIO"
                    type="button"
                    disabled={cooldownLeft > 0 || biometricChecking || isUnlocking}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      void triggerNativeBiometricPrompt(true);
                    }}
                    aria-label={isId ? 'Login Biometrik MyKas' : 'MyKas Biometric Login'}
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
                    disabled={cooldownLeft > 0 || isUnlocking || pinInput.length === 0}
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
                  disabled={cooldownLeft > 0 || isUnlocking}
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
    </div>
  );
};

export default LockScreen;
