import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  UserRound,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useBackAction } from '../../lib/back';
import {
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import {
  LANGUAGE_OPTIONS,
  useAppLanguage
} from '../../lib/language';
import { triggerHaptic } from '../../lib/context';
import {
  isFirebaseConfigured,
  loginWithEmail,
  registerWithEmail,
  requestPasswordReset
} from '../../lib/firebase';

export type AuthMode = 'login' | 'register';

export interface LoginPageProps {
  /** Opsional: izinkan masuk sebagai mode lokal/demo jika pengguna belum ingin login cloud */
  onContinueOfflineDemo?: () => void;
}

const MYKAS_ICON_URL = '/images/mykas/logo/logo_mykas.png';

function mapFirebaseAuthError(code: string, lang: 'id' | 'en'): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return lang === 'id'
        ? 'Email atau kata sandi tidak sesuai.'
        : 'Email or password is incorrect.';
    case 'auth/email-already-in-use':
      return lang === 'id'
        ? 'Email ini sudah terdaftar. Silakan masuk.'
        : 'This email is already registered. Please sign in.';
    case 'auth/weak-password':
      return lang === 'id'
        ? 'Kata sandi minimal 6 karakter.'
        : 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return lang === 'id'
        ? 'Format alamat email tidak valid.'
        : 'Invalid email address format.';
    case 'auth/too-many-requests':
      return lang === 'id'
        ? 'Terlalu banyak percobaan. Coba beberapa saat lagi.'
        : 'Too many attempts. Please try again shortly.';
    case 'auth/network-request-failed':
      return lang === 'id'
        ? 'Koneksi internet terputus. Periksa jaringan Anda.'
        : 'Network connection failed. Check your internet.';
    default:
      return lang === 'id'
        ? 'Gagal memproses autentikasi. Silakan coba lagi.'
        : 'Authentication failed. Please try again.';
  }
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onContinueOfflineDemo
}) => {
  const { language, setLanguage, t } = useAppLanguage();

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isFieldFocused, setIsFieldFocused] = useState(false);

  // Bottom Sheet Pemilih Bahasa & Lupa Kata Sandi (back handling otomatis via BottomSheet -> useBackAction)
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [resetSheetOpen, setResetSheetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [isResetInputFocused, setIsResetInputFocused] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [logoError, setLogoError] = useState(false);
  const [failedFlags, setFailedFlags] = useState<Record<string, boolean>>({});
  const [, setAssetsTick] = useState(0);

  const formContainerRef = useRef<HTMLFormElement | null>(null);
  const resetInputRef = useRef<HTMLInputElement | null>(null);

  // Sinkronkan status bar & latar atas ke #730217 agar menyatu dengan Hero Header
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', '#730217');
    }
    document.documentElement.style.backgroundColor = '#730217';
    document.body.style.backgroundColor = '#730217';

    return () => {
      if (metaTheme) {
        metaTheme.setAttribute('content', '#FAFAFA');
      }
      document.documentElement.style.backgroundColor = '#FAFAFA';
      document.body.style.backgroundColor = '#FAFAFA';
    };
  }, []);

  // Pastikan aset logo & bendera ter-decode halus tanpa garis tepi <img>
  useEffect(() => {
    let active = true;
    const urls = [
      MYKAS_ICON_URL,
      ...LANGUAGE_OPTIONS.map((opt) => opt.flagSrc)
    ];
    urls.forEach((url) => {
      if (!isImagePredecoded(url)) {
        void preloadAndDecodeImage(url).then(() => {
          if (active) setAssetsTick((n) => n + 1);
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const blurActiveField = useCallback(() => {
    triggerHaptic(8);
    resetInputRef.current?.blur();
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
    setIsFieldFocused(false);
    setIsResetInputFocused(false);
  }, []);

  const switchMode = useCallback((nextMode: AuthMode) => {
    setMode((prev) => {
      if (prev === nextMode) return prev;
      triggerHaptic(10);
      setErrorMessage('');
      return nextMode;
    });
  }, []);

  const backToLoginMode = useCallback(() => {
    switchMode('login');
  }, [switchMode]);

  // Prioritas 1 Back Handler:
  // 1) Lepas fokus input (tutup keyboard) lebih dulu jika aktif
  // 2) Saat di tab Daftar Baru, swipe-back kembali ke tab Masuk dulu
  useBackAction(
    (isFieldFocused && !languageSheetOpen && !resetSheetOpen) ||
      (resetSheetOpen && isResetInputFocused),
    blurActiveField
  );

  useBackAction(
    mode === 'register' && !isFieldFocused && !languageSheetOpen && !resetSheetOpen,
    backToLoginMode
  );

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const isPasswordValid = password.length >= 6;
  const cleanUsername = username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');

  const isFormValid =
    mode === 'login'
      ? isEmailValid && isPasswordValid
      : fullName.trim().length >= 2 &&
        cleanUsername.length >= 3 &&
        isEmailValid &&
        isPasswordValid;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || submitting) {
      triggerHaptic([24, 34, 24]);
      return;
    }

    triggerHaptic(12);
    setSubmitting(true);
    setErrorMessage('');

    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
      } else {
        await registerWithEmail({
          fullName,
          username: cleanUsername,
          email,
          password
        });
      }
      triggerHaptic([12, 28, 16]);
    } catch (err: unknown) {
      triggerHaptic([30, 40, 30]);
      const firebaseErr = err as { code?: string; message?: string };
      if (firebaseErr?.code) {
        setErrorMessage(mapFirebaseAuthError(firebaseErr.code, language));
      } else {
        setErrorMessage(
          firebaseErr?.message ||
            (language === 'id'
              ? 'Terjadi kesalahan saat masuk.'
              : 'An error occurred while signing in.')
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = resetEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail) || resetSubmitting) {
      triggerHaptic([24, 34, 24]);
      return;
    }

    triggerHaptic(10);
    setResetSubmitting(true);
    setResetFeedback(null);

    try {
      await requestPasswordReset(targetEmail);
      triggerHaptic([12, 25, 12]);
      setResetFeedback({
        type: 'success',
        message:
          language === 'id'
            ? `Tautan atur ulang kata sandi telah dikirim ke ${targetEmail}.`
            : `Password reset link has been sent to ${targetEmail}.`
      });
    } catch (err: unknown) {
      triggerHaptic([30, 40, 30]);
      const firebaseErr = err as { code?: string };
      setResetFeedback({
        type: 'error',
        message: mapFirebaseAuthError(firebaseErr?.code || '', language)
      });
    } finally {
      setResetSubmitting(false);
    }
  };

  const activeFlagSrc =
    language === 'id'
      ? '/images/mykas/bahasa/bahasa-indonesia.png'
      : '/images/mykas/bahasa/bahasa-inggris.png';
  const showHeaderLogo = !logoError && isImagePredecoded(MYKAS_ICON_URL);
  const showHeaderFlag =
    !failedFlags[activeFlagSrc] && isImagePredecoded(activeFlagSrc);

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative min-h-dvh w-full bg-[#FAFAFA] text-[#0F172A] flex justify-center select-none overscroll-y-none"
    >
      {/* Top Bleed Maroon Solid Anti Garis Putih Status Bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none"
      />

      <div
        style={{
          paddingBottom: 'calc(24 * var(--u) + var(--sab))'
        }}
        className="w-full max-w-[680px] flex flex-col justify-between"
      >
        <div>
          {/* 1. Hero Header Solid Primary Maroon (#730217) — Overlap 2px Anti Sub-Pixel Seam */}
          <header
            style={{ paddingTop: 'calc(16 * var(--u) + var(--sat) + 2px)' }}
            className="bg-[#730217] text-white -mt-[2px] px-[calc(20*var(--u))] pb-[calc(62*var(--u))]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-[calc(8*var(--u))]">
                {showHeaderLogo && (
                  <img
                    src={MYKAS_ICON_URL}
                    alt="MyKas"
                    draggable={false}
                    decoding="async"
                    onError={() => setLogoError(true)}
                    className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-[calc(7*var(--u))] object-contain bg-white/15 p-[calc(2*var(--u))] pointer-events-none"
                  />
                )}
                <span className="text-[calc(18*var(--u))] font-bold tracking-[-0.015em]">
                  {t.appName}
                </span>
              </div>

              {/* Pemilih Bahasa Cepat */}
              <button
                type="button"
                onClick={() => {
                  if (isFieldFocused) blurActiveField();
                  triggerHaptic(8);
                  setLanguageSheetOpen(true);
                }}
                className="h-[calc(30*var(--u))] px-[calc(10*var(--u))] rounded-[calc(8*var(--u))] bg-white/15 text-white flex items-center gap-[calc(6*var(--u))] text-[calc(11.5*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
              >
                {showHeaderFlag && (
                  <img
                    src={activeFlagSrc}
                    alt={language.toUpperCase()}
                    draggable={false}
                    decoding="async"
                    onError={() =>
                      setFailedFlags((prev) => ({
                        ...prev,
                        [activeFlagSrc]: true
                      }))
                    }
                    className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] rounded-full object-cover pointer-events-none"
                  />
                )}
                <span>{language.toUpperCase()}</span>
              </button>
            </div>

            <div className="mt-[calc(18*var(--u))]">
              <h1 className="text-[calc(21*var(--u))] font-semibold tracking-[-0.02em] leading-snug">
                {mode === 'login'
                  ? language === 'id'
                    ? 'Selamat Datang Kembali'
                    : 'Welcome Back'
                  : language === 'id'
                    ? 'Buat Akun MyKas'
                    : 'Create MyKas Account'}
              </h1>
              <p className="text-[calc(12.5*var(--u))] font-normal text-white/85 mt-[calc(3*var(--u))] leading-relaxed">
                {mode === 'login'
                  ? language === 'id'
                    ? 'Masuk untuk menyinkronkan saldo, anggaran, dan catatan keuanganmu.'
                    : 'Sign in to sync your balances, budgets, and financial records.'
                  : language === 'id'
                    ? 'Mulai kelola pemasukan, pengeluaran, dan dompet pribadimu dengan rapi.'
                    : 'Start organizing your income, expenses, and personal wallets cleanly.'}
              </p>
            </div>
          </header>

          {/* 2. Kartu Formulir Autentikasi Semi-Rounded & Borderless */}
          <main className="px-[calc(16*var(--u))] -mt-[calc(42*var(--u))]">
            <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(18*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] space-y-[calc(14*var(--u))]">
              {/* Segmented Switch Masuk / Daftar */}
              <div className="p-[calc(4*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] grid grid-cols-2 gap-[calc(4*var(--u))]">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`h-[calc(36*var(--u))] rounded-[calc(6*var(--u))] text-[calc(12.5*var(--u))] font-semibold transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
                    mode === 'login'
                      ? 'bg-[#730217] text-white'
                      : 'text-[#64748B]'
                  }`}
                >
                  {language === 'id' ? 'Masuk' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`h-[calc(36*var(--u))] rounded-[calc(6*var(--u))] text-[calc(12.5*var(--u))] font-semibold transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
                    mode === 'register'
                      ? 'bg-[#730217] text-white'
                      : 'text-[#64748B]'
                  }`}
                >
                  {language === 'id' ? 'Daftar Baru' : 'Create Account'}
                </button>
              </div>

              {/* Peringatan jika env Firebase belum diisi */}
              {!isFirebaseConfigured && (
                <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#F28C0F]/15 text-[#B45309] flex items-start gap-[calc(8*var(--u))] text-[calc(12*var(--u))]">
                  <AlertCircle className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] shrink-0 mt-[calc(1*var(--u))]" />
                  <p>
                    {language === 'id'
                      ? 'Konfigurasi Firebase belum terdeteksi di environment variables.'
                      : 'Firebase configuration was not detected in environment variables.'}
                  </p>
                </div>
              )}

              {/* Form Input */}
              <form
                ref={formContainerRef}
                onFocusCapture={() => setIsFieldFocused(true)}
                onBlurCapture={(e) => {
                  const nextTarget = e.relatedTarget as Node | null;
                  if (
                    !nextTarget ||
                    !formContainerRef.current?.contains(nextTarget)
                  ) {
                    setIsFieldFocused(false);
                  }
                }}
                onSubmit={handleSubmit}
                className="space-y-[calc(12*var(--u))]"
              >
                {mode === 'register' && (
                  <>
                    {/* Nama Lengkap */}
                    <div className="space-y-[calc(5*var(--u))]">
                      <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                        {language === 'id' ? 'Nama Lengkap' : 'Full Name'}
                      </label>
                      <div className="flex items-center gap-[calc(10*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
                        <UserRound className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] text-[#64748B] shrink-0" />
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={
                            language === 'id'
                              ? 'Contoh: Budi Santoso'
                              : 'e.g. Budi Santoso'
                          }
                          className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
                        />
                        {fullName.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic(8);
                              setFullName('');
                            }}
                            aria-label={
                              language === 'id' ? 'Hapus teks' : 'Clear text'
                            }
                            className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                          >
                            <X
                              className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]"
                              strokeWidth={2.4}
                            />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Username */}
                    <div className="space-y-[calc(5*var(--u))]">
                      <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                        Username
                      </label>
                      <div className="flex items-center gap-[calc(10*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
                        <AtSign className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] text-[#64748B] shrink-0" />
                        <input
                          type="text"
                          value={username}
                          onChange={(e) =>
                            setUsername(
                              e.target.value
                                .toLowerCase()
                                .replace(/[^a-z0-9._]/g, '')
                            )
                          }
                          placeholder="budisantoso"
                          className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
                        />
                        {username.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic(8);
                              setUsername('');
                            }}
                            aria-label={
                              language === 'id' ? 'Hapus teks' : 'Clear text'
                            }
                            className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                          >
                            <X
                              className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]"
                              strokeWidth={2.4}
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* Email */}
                <div className="space-y-[calc(5*var(--u))]">
                  <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                    Email
                  </label>
                  <div className="flex items-center gap-[calc(10*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
                    <Mail className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] text-[#64748B] shrink-0" />
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setErrorMessage('');
                        setEmail(e.target.value);
                      }}
                      placeholder="nama@email.com"
                      className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
                    />
                    {email.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(8);
                          setErrorMessage('');
                          setEmail('');
                        }}
                        aria-label={
                          language === 'id' ? 'Hapus email' : 'Clear email'
                        }
                        className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
                      >
                        <X
                          className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]"
                          strokeWidth={2.4}
                        />
                      </button>
                    )}
                  </div>
                </div>

                {/* Kata Sandi */}
                <div className="space-y-[calc(5*var(--u))]">
                  <div className="flex items-center justify-between">
                    <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
                      {language === 'id' ? 'Kata Sandi' : 'Password'}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isFieldFocused) blurActiveField();
                          triggerHaptic(8);
                          setResetEmail(email);
                          setResetFeedback(null);
                          setIsResetInputFocused(false);
                          setResetSheetOpen(true);
                        }}
                        className="text-[calc(11.5*var(--u))] font-semibold text-[#730217] transition-opacity duration-[240ms] active:opacity-65"
                      >
                        {language === 'id'
                          ? 'Lupa Kata Sandi?'
                          : 'Forgot Password?'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-[calc(10*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
                    <Lock className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] text-[#64748B] shrink-0" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        mode === 'login' ? 'current-password' : 'new-password'
                      }
                      value={password}
                      onChange={(e) => {
                        setErrorMessage('');
                        setPassword(e.target.value);
                      }}
                      placeholder={
                        language === 'id'
                          ? 'Minimal 6 karakter'
                          : 'Minimum 6 characters'
                      }
                      className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setShowPassword((prev) => !prev);
                      }}
                      aria-label={
                        showPassword
                          ? language === 'id'
                            ? 'Sembunyikan sandi'
                            : 'Hide password'
                          : language === 'id'
                            ? 'Tampilkan sandi'
                            : 'Show password'
                      }
                      className="relative w-[calc(26*var(--u))] h-[calc(26*var(--u))] flex items-center justify-center text-[#64748B] shrink-0 transition-transform duration-[240ms] active:scale-90"
                    >
                      <Eye
                        className={`absolute w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          showPassword
                            ? 'opacity-0 scale-75 -rotate-12'
                            : 'opacity-100 scale-100 rotate-0'
                        }`}
                      />
                      <EyeOff
                        className={`absolute w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          showPassword
                            ? 'opacity-100 scale-100 rotate-0'
                            : 'opacity-0 scale-75 rotate-12'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Pesan Error Autentikasi */}
                {errorMessage && (
                  <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 text-[#BF0B2C] flex items-center gap-[calc(8*var(--u))] text-[calc(12*var(--u))] font-medium">
                    <AlertCircle className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Tombol Submit Utama */}
                <button
                  type="submit"
                  disabled={!isFormValid || submitting || !isFirebaseConfigured}
                  className={`w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] text-[calc(14*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] mt-[calc(4*var(--u))] ${
                    isFormValid && !submitting && isFirebaseConfigured
                      ? 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.98]'
                      : 'bg-[#CBD5E1] text-white cursor-not-allowed'
                  }`}
                >
                  <span>
                    {submitting
                      ? t.common.loading
                      : mode === 'login'
                        ? language === 'id'
                          ? 'Masuk ke MyKas'
                          : 'Sign In to MyKas'
                        : language === 'id'
                          ? 'Daftar & Mulai'
                          : 'Register & Start'}
                  </span>
                  {!submitting && (
                    <ArrowRight className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                  )}
                </button>
              </form>

              {/* Opsi Lanjut Mode Lokal Tanpa Login */}
              {onContinueOfflineDemo && (
                <div className="pt-[calc(4*var(--u))] text-center">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onContinueOfflineDemo();
                    }}
                    className="text-[calc(12.5*var(--u))] font-semibold text-[#64748B] active:text-[#730217] py-[calc(6*var(--u))] transition-colors duration-[240ms]"
                  >
                    {language === 'id'
                      ? 'Lanjutkan tanpa akun (Mode Lokal)'
                      : 'Continue without account (Local Mode)'}
                  </button>
                </div>
              )}
            </section>
          </main>
        </div>

        <footer className="text-center text-[calc(11.5*var(--u))] text-[#94A3B8] pt-[calc(24*var(--u))]">
          {t.appName} • {t.tagline}
        </footer>
      </div>

      {/* Bottom Sheet Pemilih Bahasa — Inset Grouped 1 Kartu Utuh Tanpa Celah */}
      <BottomSheet
        open={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}
        title={t.profil.selectLanguage}
      >
        <div className="pb-[calc(4*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] divide-y divide-[#E2E8F0]/60">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.code;
              const showOptionFlag =
                !failedFlags[opt.flagSrc] && isImagePredecoded(opt.flagSrc);

              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    setLanguage(opt.code);
                    setLanguageSheetOpen(false);
                  }}
                  className={`w-full px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:opacity-80 ${
                    active ? 'bg-[#F1F5F9]' : 'bg-[#FAFAFA]'
                  }`}
                >
                  <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
                    {showOptionFlag && (
                      <img
                        src={opt.flagSrc}
                        alt={opt.label}
                        draggable={false}
                        decoding="async"
                        onError={() =>
                          setFailedFlags((prev) => ({
                            ...prev,
                            [opt.flagSrc]: true
                          }))
                        }
                        className="w-[calc(26*var(--u))] h-[calc(26*var(--u))] rounded-full object-cover shrink-0 pointer-events-none"
                      />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-[calc(13.5*var(--u))] font-semibold leading-snug ${
                          active ? 'text-[#730217]' : 'text-[#0F172A]'
                        }`}
                      >
                        {opt.label}
                      </p>
                      <p className="text-[calc(11.5*var(--u))] text-[#64748B] leading-tight mt-[calc(1*var(--u))]">
                        {opt.nativeLabel}
                      </p>
                    </div>
                  </div>

                  {active && (
                    <span className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-[#730217] text-white flex items-center justify-center shrink-0">
                      <Check
                        className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
                        strokeWidth={2.6}
                      />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </BottomSheet>

      {/* Bottom Sheet Reset Kata Sandi */}
      <BottomSheet
        open={resetSheetOpen}
        onClose={() => {
          setIsResetInputFocused(false);
          setResetSheetOpen(false);
        }}
        title={
          language === 'id' ? 'Atur Ulang Kata Sandi' : 'Reset Password'
        }
        subtitle={
          language === 'id'
            ? 'Masukkan email akun MyKas Anda untuk menerima tautan pemulihan.'
            : 'Enter your MyKas account email to receive a recovery link.'
        }
      >
        <form onSubmit={handlePasswordReset} className="space-y-[calc(14*var(--u))]">
          <div className="flex items-center gap-[calc(10*var(--u))] px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms]">
            <KeyRound className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] text-[#64748B] shrink-0" />
            <input
              ref={resetInputRef}
              type="email"
              value={resetEmail}
              onFocus={() => setIsResetInputFocused(true)}
              onBlur={() => setIsResetInputFocused(false)}
              onChange={(e) => {
                setResetFeedback(null);
                setResetEmail(e.target.value);
              }}
              placeholder="nama@email.com"
              className="w-full bg-transparent text-[calc(13.5*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:outline-none select-text"
            />
            {resetEmail.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setResetFeedback(null);
                  setResetEmail('');
                }}
                aria-label={
                  language === 'id' ? 'Hapus email' : 'Clear email'
                }
                className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-[calc(6*var(--u))] bg-white active:bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
              >
                <X
                  className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]"
                  strokeWidth={2.4}
                />
              </button>
            )}
          </div>

          {resetFeedback && (
            <div
              className={`p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] flex items-start gap-[calc(8*var(--u))] text-[calc(12*var(--u))] font-medium ${
                resetFeedback.type === 'success'
                  ? 'bg-[#059669]/12 text-[#059669]'
                  : 'bg-[#BF0B2C]/10 text-[#BF0B2C]'
              }`}
            >
              {resetFeedback.type === 'success' ? (
                <CheckCircle2 className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] shrink-0 mt-[calc(1*var(--u))]" />
              ) : (
                <AlertCircle className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] shrink-0 mt-[calc(1*var(--u))]" />
              )}
              <span>{resetFeedback.message}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setIsResetInputFocused(false);
                setResetSheetOpen(false);
              }}
              className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13*var(--u))] font-semibold transition-[transform,background-color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
            >
              {t.common.cancel}
            </button>

            <button
              type="submit"
              disabled={resetSubmitting}
              className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold disabled:opacity-50 transition-[transform,background-color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
            >
              {resetSubmitting
                ? t.common.loading
                : language === 'id'
                  ? 'Kirim Tautan'
                  : 'Send Link'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};

export default LoginPage;
