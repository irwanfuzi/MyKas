import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  UserRound
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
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

  // Bottom Sheet Pemilih Bahasa & Lupa Kata Sandi
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [resetSheetOpen, setResetSheetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const switchMode = (nextMode: AuthMode) => {
    if (nextMode === mode) return;
    triggerHaptic(10);
    setMode(nextMode);
    setErrorMessage('');
  };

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

  return (
    <div className="min-h-dvh w-full bg-[#F2F2F2] text-[#0F172A] flex justify-center">
      <div
        style={{
          paddingBottom: 'calc(24 * var(--u) + var(--sab))'
        }}
        className="w-full max-w-[680px] flex flex-col justify-between"
      >
        <div>
          {/* 1. Hero Header Biru (#276BF2) Menyatu */}
          <header
            style={{ paddingTop: 'calc(16 * var(--u) + var(--sat))' }}
            className="bg-[#276BF2] text-white px-[calc(20*var(--u))] pb-[calc(64*var(--u))] rounded-b-[calc(28*var(--u))]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-[calc(8*var(--u))]">
                <img
                  src="/images/mykas/logo/logo_mykas.png"
                  alt="MyKas"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-[calc(30*var(--u))] h-[calc(30*var(--u))] rounded-[calc(9*var(--u))] object-contain bg-white/15 p-[calc(2*var(--u))]"
                />
                <span className="text-[calc(19*var(--u))] font-bold tracking-tight">
                  {t.appName}
                </span>
              </div>

              {/* Pemilih Bahasa Cepat */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setLanguageSheetOpen(true);
                }}
                className="h-[calc(32*var(--u))] px-[calc(10*var(--u))] rounded-full bg-white/15 text-white flex items-center gap-[calc(6*var(--u))] text-[calc(12*var(--u))] font-semibold transition-transform active:scale-95"
              >
                <img
                  src={
                    language === 'id'
                      ? '/images/mykas/bahasa/bahasa-indonesia.png'
                      : '/images/mykas/bahasa/bahasa-inggris.png'
                  }
                  alt={language.toUpperCase()}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] rounded-full object-cover"
                />
                <span>{language.toUpperCase()}</span>
              </button>
            </div>

            <div className="mt-[calc(20*var(--u))]">
              <h1 className="text-[calc(23*var(--u))] font-bold leading-snug">
                {mode === 'login'
                  ? language === 'id'
                    ? 'Selamat Datang Kembali'
                    : 'Welcome Back'
                  : language === 'id'
                    ? 'Buat Akun MyKas'
                    : 'Create MyKas Account'}
              </h1>
              <p className="text-[calc(13*var(--u))] text-white/85 mt-[calc(4*var(--u))] leading-relaxed">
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

          {/* 2. Kartu Formulir Autentikasi Mengambang */}
          <main className="px-[calc(16*var(--u))] -mt-[calc(44*var(--u))]">
            <section className="animate-mk-enter bg-white rounded-[calc(22*var(--u))] p-[calc(20*var(--u))] border border-[#E2E8F0] space-y-[calc(16*var(--u))]">
              {/* Segmented Switch Masuk / Daftar */}
              <div className="p-[calc(4*var(--u))] rounded-[calc(14*var(--u))] bg-[#F2F2F2] grid grid-cols-2 gap-[calc(4*var(--u))]">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`h-[calc(38*var(--u))] rounded-[calc(11*var(--u))] text-[calc(13*var(--u))] font-bold transition-colors ${
                    mode === 'login'
                      ? 'bg-[#276BF2] text-white'
                      : 'text-[#64748B]'
                  }`}
                >
                  {language === 'id' ? 'Masuk' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`h-[calc(38*var(--u))] rounded-[calc(11*var(--u))] text-[calc(13*var(--u))] font-bold transition-colors ${
                    mode === 'register'
                      ? 'bg-[#276BF2] text-white'
                      : 'text-[#64748B]'
                  }`}
                >
                  {language === 'id' ? 'Daftar Baru' : 'Create Account'}
                </button>
              </div>

              {/* Peringatan jika env Firebase belum diisi */}
              {!isFirebaseConfigured && (
                <div className="p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] bg-[#F29F05]/15 text-[#B45309] flex items-start gap-[calc(8*var(--u))] text-[calc(12*var(--u))]">
                  <AlertCircle className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] shrink-0 mt-[calc(1*var(--u))]" />
                  <p>
                    {language === 'id'
                      ? 'Konfigurasi Firebase belum terdeteksi di environment variables.'
                      : 'Firebase configuration was not detected in environment variables.'}
                  </p>
                </div>
              )}

              {/* Form Input */}
              <form onSubmit={handleSubmit} className="space-y-[calc(13*var(--u))]">
                {mode === 'register' && (
                  <>
                    {/* Nama Lengkap */}
                    <div className="space-y-[calc(5*var(--u))]">
                      <label className="block text-[calc(12*var(--u))] font-semibold text-[#64748B]">
                        {language === 'id' ? 'Nama Lengkap' : 'Full Name'}
                      </label>
                      <div className="flex items-center gap-[calc(10*var(--u))] px-[calc(12*var(--u))] h-[calc(46*var(--u))] rounded-[calc(13*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2] transition-colors">
                        <UserRound className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B] shrink-0" />
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={
                            language === 'id'
                              ? 'Contoh: Budi Santoso'
                              : 'e.g. Budi Santoso'
                          }
                          className="w-full bg-transparent text-[calc(14*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
                        />
                      </div>
                    </div>

                    {/* Username */}
                    <div className="space-y-[calc(5*var(--u))]">
                      <label className="block text-[calc(12*var(--u))] font-semibold text-[#64748B]">
                        Username
                      </label>
                      <div className="flex items-center gap-[calc(10*var(--u))] px-[calc(12*var(--u))] h-[calc(46*var(--u))] rounded-[calc(13*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2] transition-colors">
                        <AtSign className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B] shrink-0" />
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
                          className="w-full bg-transparent text-[calc(14*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* Email */}
                <div className="space-y-[calc(5*var(--u))]">
                  <label className="block text-[calc(12*var(--u))] font-semibold text-[#64748B]">
                    Email
                  </label>
                  <div className="flex items-center gap-[calc(10*var(--u))] px-[calc(12*var(--u))] h-[calc(46*var(--u))] rounded-[calc(13*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2] transition-colors">
                    <Mail className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B] shrink-0" />
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setErrorMessage('');
                        setEmail(e.target.value);
                      }}
                      placeholder="nama@email.com"
                      className="w-full bg-transparent text-[calc(14*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
                    />
                  </div>
                </div>

                {/* Kata Sandi */}
                <div className="space-y-[calc(5*var(--u))]">
                  <div className="flex items-center justify-between">
                    <label className="block text-[calc(12*var(--u))] font-semibold text-[#64748B]">
                      {language === 'id' ? 'Kata Sandi' : 'Password'}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(8);
                          setResetEmail(email);
                          setResetFeedback(null);
                          setResetSheetOpen(true);
                        }}
                        className="text-[calc(12*var(--u))] font-semibold text-[#276BF2] transition-opacity active:opacity-70"
                      >
                        {language === 'id'
                          ? 'Lupa Kata Sandi?'
                          : 'Forgot Password?'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-[calc(10*var(--u))] px-[calc(12*var(--u))] h-[calc(46*var(--u))] rounded-[calc(13*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2] transition-colors">
                    <Lock className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B] shrink-0" />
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
                      className="w-full bg-transparent text-[calc(14*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setShowPassword((prev) => !prev);
                      }}
                      aria-label={
                        showPassword
                          ? 'Sembunyikan sandi'
                          : 'Tampilkan sandi'
                      }
                      className="p-[calc(4*var(--u))] text-[#64748B]"
                    >
                      {showPassword ? (
                        <EyeOff className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                      ) : (
                        <Eye className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Pesan Error Autentikasi */}
                {errorMessage && (
                  <div className="p-[calc(11*var(--u))] rounded-[calc(12*var(--u))] bg-[#E11D48]/10 text-[#E11D48] flex items-center gap-[calc(8*var(--u))] text-[calc(12.5*var(--u))] font-medium">
                    <AlertCircle className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Tombol Submit Utama */}
                <button
                  type="submit"
                  disabled={!isFormValid || submitting || !isFirebaseConfigured}
                  className={`w-full h-[calc(48*var(--u))] rounded-[calc(14*var(--u))] text-[calc(14.5*var(--u))] font-bold flex items-center justify-center gap-[calc(8*var(--u))] transition-all duration-200 mt-[calc(4*var(--u))] ${
                    isFormValid && !submitting && isFirebaseConfigured
                      ? 'bg-[#276BF2] text-white active:scale-[0.98]'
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
                    <ArrowRight className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]" />
                  )}
                </button>
              </form>

              {/* Opsi Lanjut Mode Lokal Tanpa Login */}
              {onContinueOfflineDemo && (
                <div className="pt-[calc(4*var(--u))] border-t border-[#F1F5F9] text-center">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onContinueOfflineDemo();
                    }}
                    className="text-[calc(13*var(--u))] font-semibold text-[#64748B] hover:text-[#276BF2] py-[calc(6*var(--u))] transition-colors"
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

        <footer className="text-center text-[calc(11.5*var(--u))] text-[#94A3B8] pt-[calc(20*var(--u))]">
          {t.appName} • {t.tagline}
        </footer>
      </div>

      {/* Bottom Sheet Pemilih Bahasa */}
      <BottomSheet
        open={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}
        title={t.profil.selectLanguage}
      >
        <div className="space-y-[calc(10*var(--u))]">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => {
                  triggerHaptic(12);
                  setLanguage(opt.code);
                  setLanguageSheetOpen(false);
                }}
                className={`w-full p-[calc(14*var(--u))] rounded-[calc(14*var(--u))] border flex items-center justify-between transition-transform active:scale-[0.99] ${
                  active
                    ? 'border-[#276BF2] bg-[#276BF2]/[0.05]'
                    : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <div className="flex items-center gap-[calc(12*var(--u))]">
                  <img
                    src={opt.flagSrc}
                    alt={opt.label}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-full object-cover border border-[#E2E8F0]"
                  />
                  <div className="text-left">
                    <p className="text-[calc(14*var(--u))] font-semibold text-[#0F172A]">
                      {opt.label}
                    </p>
                    <p className="text-[calc(12*var(--u))] text-[#64748B]">
                      {opt.nativeLabel}
                    </p>
                  </div>
                </div>

                <span
                  className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full border-2 flex items-center justify-center ${
                    active ? 'border-[#276BF2]' : 'border-[#CBD5E1]'
                  }`}
                >
                  {active && (
                    <span className="w-[calc(10*var(--u))] h-[calc(10*var(--u))] rounded-full bg-[#276BF2]" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {/* Bottom Sheet Reset Kata Sandi */}
      <BottomSheet
        open={resetSheetOpen}
        onClose={() => setResetSheetOpen(false)}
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
          <div className="flex items-center gap-[calc(10*var(--u))] px-[calc(12*var(--u))] h-[calc(46*var(--u))] rounded-[calc(13*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2]">
            <KeyRound className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B] shrink-0" />
            <input
              type="email"
              value={resetEmail}
              onChange={(e) => {
                setResetFeedback(null);
                setResetEmail(e.target.value);
              }}
              placeholder="nama@email.com"
              className="w-full bg-transparent text-[calc(14*var(--u))] text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>

          {resetFeedback && (
            <div
              className={`p-[calc(12*var(--u))] rounded-[calc(12*var(--u))] flex items-start gap-[calc(8*var(--u))] text-[calc(12.5*var(--u))] font-medium ${
                resetFeedback.type === 'success'
                  ? 'bg-[#059669]/12 text-[#059669]'
                  : 'bg-[#E11D48]/10 text-[#E11D48]'
              }`}
            >
              {resetFeedback.type === 'success' ? (
                <CheckCircle2 className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] shrink-0 mt-[calc(1*var(--u))]" />
              ) : (
                <AlertCircle className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] shrink-0 mt-[calc(1*var(--u))]" />
              )}
              <span>{resetFeedback.message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={resetSubmitting}
            className="w-full h-[calc(46*var(--u))] rounded-[calc(14*var(--u))] bg-[#276BF2] text-white text-[calc(14*var(--u))] font-semibold transition-transform active:scale-[0.98]"
          >
            {resetSubmitting
              ? t.common.loading
              : language === 'id'
                ? 'Kirim Tautan Pemulihan'
                : 'Send Recovery Link'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export default LoginPage;
