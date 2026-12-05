import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronRight,
  Cloud,
  Edit3,
  Globe,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  RotateCw,
  ShieldCheck,
  Trash2,
  UserRound
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { LANGUAGE_OPTIONS, useAppLanguage } from '../../lib/language';
import {
  readContextPreference,
  triggerHaptic,
  useDisplayContext,
  writeContextPreference
} from '../../lib/context';

export interface UserProfileData {
  fullName: string;
  username: string;
  email: string;
  memberId: string;
  avatarDataUrl: string | null;
}

export interface ProfilPageProps {
  profileData: UserProfileData;
  isCloudAuthenticated: boolean;
  onSaveProfile: (updates: {
    fullName: string;
    username: string;
    avatarUrl?: string | null;
  }) => Promise<void>;
  onLockNow: () => void;
  onLogout?: () => Promise<void>;
  onRequestLogin?: () => void;
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

export const ProfilPage: React.FC<ProfilPageProps> = ({
  profileData,
  isCloudAuthenticated,
  onSaveProfile,
  onLockNow,
  onLogout,
  onRequestLogin,
  onOverlayOpenChange
}) => {
  const { language, setLanguage, t } = useAppLanguage();
  const { context } = useDisplayContext();

  const [pinEnabled, setPinEnabled] = useState<boolean>(() =>
    readContextPreference<boolean>('pin_lock_enabled', false)
  );

  // State Overlay / Bottom Sheets
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [draftName, setDraftName] = useState(profileData.fullName);
  const [draftUsername, setDraftUsername] = useState(profileData.username);
  const [savingProfile, setSavingProfile] = useState(false);

  const [avatarSheetOpen, setAvatarSheetOpen] = useState(false);
  const [avatarRotation, setAvatarRotation] = useState<number>(0);
  const [confirmDeleteAvatarOpen, setConfirmDeleteAvatarOpen] = useState(false);

  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [pinSheetOpen, setPinSheetOpen] = useState(false);
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinSheetError, setPinSheetError] = useState('');

  const [logoutSheetOpen, setLogoutSheetOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftName(profileData.fullName);
    setDraftUsername(profileData.username);
  }, [profileData.fullName, profileData.username]);

  const openSheet = (id: string, opener: () => void, closer: () => void) => {
    triggerHaptic(10);
    opener();
    onOverlayOpenChange?.(id, true, closer);
  };

  const closeSheet = (id: string, closer: () => void) => {
    closer();
    onOverlayOpenChange?.(id, false, closer);
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        triggerHaptic([10, 25, 10]);
        setAvatarRotation(0);
        await onSaveProfile({
          fullName: profileData.fullName,
          username: profileData.username,
          avatarUrl: reader.result
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRotateAvatar = () => {
    if (!profileData.avatarDataUrl) return;
    triggerHaptic(10);
    const nextDeg = (avatarRotation + 90) % 360;
    setAvatarRotation(nextDeg);

    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement('canvas');
      const size = 280;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.translate(size / 2, size / 2);
      ctx.rotate((90 * Math.PI) / 180);
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      const rotatedUrl = canvas.toDataURL('image/jpeg', 0.85);
      await onSaveProfile({
        fullName: profileData.fullName,
        username: profileData.username,
        avatarUrl: rotatedUrl
      });
    };
    img.src = profileData.avatarDataUrl;
  };

  const handleSaveProfileForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    const cleanUsername = draftUsername
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, '');
    if (cleanName.length < 2 || cleanUsername.length < 3 || savingProfile) {
      triggerHaptic([25, 35, 25]);
      return;
    }

    setSavingProfile(true);
    try {
      await onSaveProfile({
        fullName: cleanName,
        username: cleanUsername
      });
      triggerHaptic([12, 25, 12]);
      closeSheet('profil-edit-sheet', () => setEditProfileOpen(false));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTogglePinLock = () => {
    const next = !pinEnabled;
    triggerHaptic(12);
    setPinEnabled(next);
    writeContextPreference('pin_lock_enabled', next);
    if (next && !readContextPreference<string>('app_pin_code', '')) {
      writeContextPreference('app_pin_code', '123456');
    }
  };

  const handleSaveNewPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(newPinInput)) {
      triggerHaptic([25, 35, 25]);
      setPinSheetError(
        language === 'id'
          ? 'PIN wajib terdiri dari 6 angka'
          : 'PIN must be 6 digits'
      );
      return;
    }
    if (newPinInput !== confirmPinInput) {
      triggerHaptic([25, 35, 25]);
      setPinSheetError(
        language === 'id'
          ? 'Konfirmasi PIN tidak cocok'
          : 'PIN confirmation does not match'
      );
      return;
    }

    triggerHaptic([12, 30, 15]);
    writeContextPreference('app_pin_code', newPinInput);
    writeContextPreference('pin_lock_enabled', true);
    setPinEnabled(true);
    setNewPinInput('');
    setConfirmPinInput('');
    setPinSheetError('');
    closeSheet('profil-pin-sheet', () => setPinSheetOpen(false));
  };

  const handleConfirmLogout = async () => {
    if (!onLogout || loggingOut) return;
    setLoggingOut(true);
    try {
      triggerHaptic([12, 25, 12]);
      await onLogout();
      closeSheet('profil-logout-sheet', () => setLogoutSheetOpen(false));
    } finally {
      setLoggingOut(false);
    }
  };

  const activeLangOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language) || LANGUAGE_OPTIONS[0];

  const isProfileDraftValid =
    draftName.trim().length >= 2 &&
    draftUsername.trim().replace(/[^a-zA-Z0-9._]/g, '').length >= 3;

  return (
    <div className="space-y-[calc(16*var(--u))] pb-[calc(12*var(--u))]">
      {/* 1. Area Avatar Utama (120 * var(--u)) — Bebas Duplikasi Teks di Bawah Avatar */}
      <section className="flex flex-col items-center pt-[calc(6*var(--u))]">
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              openSheet(
                'profil-avatar-sheet',
                () => setAvatarSheetOpen(true),
                () => setAvatarSheetOpen(false)
              )
            }
            aria-label={
              language === 'id' ? 'Atur foto profil' : 'Manage profile photo'
            }
            className="w-[calc(120*var(--u))] h-[calc(120*var(--u))] rounded-full bg-white border-2 border-[#E5E7EB] overflow-hidden flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
          >
            {profileData.avatarDataUrl ? (
              <img
                src={profileData.avatarDataUrl}
                alt={profileData.fullName}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-[#730217]/10 text-[#730217] flex items-center justify-center">
                <UserRound
                  className="w-[calc(52*var(--u))] h-[calc(52*var(--u))]"
                  strokeWidth={1.8}
                />
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              openSheet(
                'profil-avatar-sheet',
                () => setAvatarSheetOpen(true),
                () => setAvatarSheetOpen(false)
              )
            }
            aria-label={language === 'id' ? 'Ubah foto' : 'Change photo'}
            className="absolute bottom-[calc(2*var(--u))] right-[calc(2*var(--u))] w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-[#730217] active:bg-[#BF0B2C] text-white border-2 border-[#F2F2F2] flex items-center justify-center transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
          >
            <Camera className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]" />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarFileChange}
            className="hidden"
          />
        </div>
      </section>

      {/* 2. Kartu Data Pribadi */}
      <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(15*var(--u))] border border-[#E5E7EB] space-y-[calc(11*var(--u))]">
        <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
          <div className="flex items-center gap-[calc(8*var(--u))] min-w-0">
            <h2 className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] truncate">
              {t.profil.personalData}
            </h2>
            <span
              className={`inline-flex items-center gap-[calc(4*var(--u))] px-[calc(7.5*var(--u))] py-[calc(2*var(--u))] rounded-[calc(6*var(--u))] text-[calc(10*var(--u))] font-semibold shrink-0 ${
                isCloudAuthenticated
                  ? 'bg-[#059669]/10 text-[#059669]'
                  : 'bg-[#F28C0F]/15 text-[#B45309]'
              }`}
            >
              <Cloud className="w-[calc(11*var(--u))] h-[calc(11*var(--u))]" />
              <span>
                {isCloudAuthenticated
                  ? 'Cloud Sync'
                  : language === 'id'
                    ? 'Mode Lokal'
                    : 'Local Mode'}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              openSheet(
                'profil-edit-sheet',
                () => {
                  setDraftName(profileData.fullName);
                  setDraftUsername(profileData.username);
                  setEditProfileOpen(true);
                },
                () => setEditProfileOpen(false)
              )
            }
            className="inline-flex items-center gap-[calc(5*var(--u))] px-[calc(9.5*var(--u))] py-[calc(5*var(--u))] rounded-[calc(6*var(--u))] bg-[#730217]/10 text-[#730217] text-[calc(11.5*var(--u))] font-semibold shrink-0 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
          >
            <Edit3 className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]" />
            <span>{t.common.edit}</span>
          </button>
        </div>

        <div className="space-y-[calc(8*var(--u))]">
          <div className="p-[calc(11.5*var(--u))] rounded-[calc(8*var(--u))] border border-[#E5E7EB] bg-white">
            <p className="text-[calc(10.5*var(--u))] font-medium text-[#64748B]">
              {language === 'id' ? 'Nama Lengkap' : 'Full Name'}
            </p>
            <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] mt-[calc(2*var(--u))]">
              {profileData.fullName}
            </p>
          </div>

          <div className="p-[calc(11.5*var(--u))] rounded-[calc(8*var(--u))] border border-[#E5E7EB] bg-white">
            <p className="text-[calc(10.5*var(--u))] font-medium text-[#64748B]">
              Username
            </p>
            <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] mt-[calc(2*var(--u))]">
              @{profileData.username}
            </p>
          </div>

          <div className="p-[calc(11.5*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] flex items-center justify-between gap-[calc(10*var(--u))]">
            <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
              <Mail className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))] text-[#64748B] shrink-0" />
              <div className="min-w-0">
                <p className="text-[calc(10.5*var(--u))] font-medium text-[#64748B]">
                  Email
                </p>
                <p className="text-[calc(13*var(--u))] font-semibold text-[#475569] truncate">
                  {profileData.email}
                </p>
              </div>
            </div>
            <Lock
              aria-label="Read-only"
              className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] text-[#94A3B8] shrink-0"
            />
          </div>

          <div className="p-[calc(11.5*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] flex items-center justify-between gap-[calc(10*var(--u))]">
            <div className="min-w-0">
              <p className="text-[calc(10.5*var(--u))] font-medium text-[#64748B]">
                {language === 'id' ? 'ID Akun MyKas' : 'MyKas Account ID'}
              </p>
              <p className="text-[calc(13*var(--u))] font-semibold text-[#475569] mt-[calc(1*var(--u))]">
                {profileData.memberId}
              </p>
            </div>
            <Lock
              aria-label="Read-only"
              className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] text-[#94A3B8] shrink-0"
            />
          </div>
        </div>
      </section>

      {/* 3. Kartu Preferensi Tampilan */}
      <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(15*var(--u))] border border-[#E5E7EB] space-y-[calc(11*var(--u))]">
        <div className="flex items-center justify-between">
          <h2 className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
            {t.profil.preferences}
          </h2>
          <span className="px-[calc(7.5*var(--u))] py-[calc(2*var(--u))] rounded-[calc(6*var(--u))] bg-[#F2F2F2] text-[#64748B] text-[calc(10*var(--u))] font-semibold">
            {context}
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            openSheet(
              'profil-language-sheet',
              () => setLanguageSheetOpen(true),
              () => setLanguageSheetOpen(false)
            )
          }
          className="w-full p-[calc(11.5*var(--u))] rounded-[calc(8*var(--u))] border border-[#E5E7EB] flex items-center justify-between transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
        >
          <div className="flex items-center gap-[calc(10*var(--u))]">
            <span className="w-[calc(35*var(--u))] h-[calc(35*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217]/10 text-[#730217] flex items-center justify-center">
              <Globe className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
            </span>
            <div className="text-left">
              <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A]">
                {t.profil.language}
              </p>
              <p className="text-[calc(11.5*var(--u))] text-[#64748B]">
                {activeLangOption.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-[calc(8*var(--u))]">
            <img
              src={activeLangOption.flagSrc}
              alt={activeLangOption.label}
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-full object-cover border border-[#E5E7EB]"
            />
            <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8]" />
          </div>
        </button>
      </section>

      {/* 4. Kartu Keamanan & Akun */}
      <section className="bg-white rounded-[calc(10*var(--u))] p-[calc(15*var(--u))] border border-[#E5E7EB] space-y-[calc(10*var(--u))]">
        <h2 className="text-[calc(14.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A]">
          {t.profil.security}
        </h2>

        <div className="p-[calc(11.5*var(--u))] rounded-[calc(8*var(--u))] border border-[#E5E7EB] flex items-center justify-between gap-[calc(12*var(--u))]">
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            <span className="w-[calc(35*var(--u))] h-[calc(35*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217]/10 text-[#730217] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
            </span>
            <div className="min-w-0">
              <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A]">
                {language === 'id' ? 'Kunci PIN Aplikasi' : 'App PIN Lock'}
              </p>
              <p className="text-[calc(11*var(--u))] text-[#64748B] truncate">
                {pinEnabled
                  ? language === 'id'
                    ? 'Aktif saat membuka MyKas'
                    : 'Active when opening MyKas'
                  : language === 'id'
                    ? 'Nonaktif'
                    : 'Disabled'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={pinEnabled}
            onClick={handleTogglePinLock}
            className={`w-[calc(46*var(--u))] h-[calc(26*var(--u))] rounded-full p-[calc(3*var(--u))] transition-colors duration-[240ms] shrink-0 ${
              pinEnabled ? 'bg-[#730217]' : 'bg-[#CBD5E1]'
            }`}
          >
            <span
              style={{
                transform: pinEnabled
                  ? 'translate3d(calc(20 * var(--u)), 0, 0)'
                  : 'translate3d(0, 0, 0)',
                transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)'
              }}
              className="block w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-white"
            />
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            openSheet(
              'profil-pin-sheet',
              () => {
                setNewPinInput('');
                setConfirmPinInput('');
                setPinSheetError('');
                setPinSheetOpen(true);
              },
              () => setPinSheetOpen(false)
            )
          }
          className="w-full p-[calc(11.5*var(--u))] rounded-[calc(8*var(--u))] border border-[#E5E7EB] flex items-center justify-between transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
        >
          <div className="flex items-center gap-[calc(10*var(--u))]">
            <span className="w-[calc(35*var(--u))] h-[calc(35*var(--u))] rounded-[calc(8*var(--u))] bg-[#F28C0F]/15 text-[#D97706] flex items-center justify-center">
              <KeyRound className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
            </span>
            <span className="text-[calc(13*var(--u))] font-semibold text-[#0F172A]">
              {language === 'id'
                ? 'Ubah Kode PIN (6 Digit)'
                : 'Change 6-Digit PIN'}
            </span>
          </div>
          <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8]" />
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(14);
            onLockNow();
          }}
          className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
        >
          <Lock className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]" />
          <span>{t.profil.lockApp}</span>
        </button>

        {isCloudAuthenticated && onLogout ? (
          <button
            type="button"
            onClick={() =>
              openSheet(
                'profil-logout-sheet',
                () => setLogoutSheetOpen(true),
                () => setLogoutSheetOpen(false)
              )
            }
            className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 text-[#BF0B2C] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
          >
            <LogOut className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]" />
            <span>
              {language === 'id' ? 'Keluar dari Akun' : 'Sign Out'}
            </span>
          </button>
        ) : (
          onRequestLogin && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                onRequestLogin();
              }}
              className="w-full h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] text-[#730217] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
            >
              <LogIn className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]" />
              <span>
                {language === 'id'
                  ? 'Masuk untuk Sinkronisasi Cloud'
                  : 'Sign In for Cloud Sync'}
              </span>
            </button>
          )
        )}
      </section>

      {/* Bottom Sheet Kelola Foto Profil */}
      <BottomSheet
        open={avatarSheetOpen}
        onClose={() =>
          closeSheet('profil-avatar-sheet', () => {
            setAvatarSheetOpen(false);
            setConfirmDeleteAvatarOpen(false);
          })
        }
        title={language === 'id' ? 'Foto Profil MyKas' : 'MyKas Profile Photo'}
      >
        <div className="space-y-[calc(8*var(--u))]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              fileInputRef.current?.click();
              closeSheet('profil-avatar-sheet', () =>
                setAvatarSheetOpen(false)
              );
            }}
            className="w-full p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
          >
            <Camera className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
            <span>
              {language === 'id' ? 'Pilih Foto dari Galeri' : 'Choose Photo'}
            </span>
          </button>

          {profileData.avatarDataUrl && (
            <>
              <button
                type="button"
                onClick={handleRotateAvatar}
                className="w-full p-[calc(12.5*var(--u))] rounded-[calc(8*var(--u))] border border-[#E5E7EB] bg-white text-[#0F172A] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
              >
                <RotateCw className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] text-[#730217]" />
                <span>
                  {language === 'id'
                    ? `Putar Foto 90° (${avatarRotation}°)`
                    : `Rotate Photo 90° (${avatarRotation}°)`}
                </span>
              </button>

              {!confirmDeleteAvatarOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setConfirmDeleteAvatarOpen(true);
                  }}
                  className="w-full p-[calc(12.5*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 text-[#BF0B2C] text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
                >
                  <Trash2 className="w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))]" />
                  <span>
                    {language === 'id' ? 'Hapus Foto Profil' : 'Remove Photo'}
                  </span>
                </button>
              ) : (
                <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 space-y-[calc(10*var(--u))]">
                  <p className="text-[calc(12*var(--u))] font-semibold text-[#BF0B2C] text-center">
                    {language === 'id'
                      ? 'Yakin ingin menghapus foto profil?'
                      : 'Are you sure you want to remove your photo?'}
                  </p>
                  <div className="flex gap-[calc(8*var(--u))]">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAvatarOpen(false)}
                      className="flex-1 h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] bg-white text-[#0F172A] text-[calc(12.5*var(--u))] font-semibold transition-transform duration-[240ms] active:scale-[0.97]"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        triggerHaptic([15, 25, 15]);
                        await onSaveProfile({
                          fullName: profileData.fullName,
                          username: profileData.username,
                          avatarUrl: null
                        });
                        setConfirmDeleteAvatarOpen(false);
                        closeSheet('profil-avatar-sheet', () =>
                          setAvatarSheetOpen(false)
                        );
                      }}
                      className="flex-1 h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold transition-transform duration-[240ms] active:scale-[0.97]"
                    >
                      {t.common.delete}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </BottomSheet>

      {/* Bottom Sheet Edit Data Pribadi */}
      <BottomSheet
        open={editProfileOpen}
        onClose={() =>
          closeSheet('profil-edit-sheet', () => setEditProfileOpen(false))
        }
        title={language === 'id' ? 'Ubah Data Pribadi' : 'Edit Personal Info'}
      >
        <form
          onSubmit={handleSaveProfileForm}
          className="space-y-[calc(12*var(--u))]"
        >
          <div className="space-y-[calc(5*var(--u))]">
            <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              {language === 'id' ? 'Nama Lengkap' : 'Full Name'}
            </label>
            <div className="px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms] flex items-center">
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full bg-transparent text-[calc(13.5*var(--u))] font-medium text-[#0F172A]"
              />
            </div>
          </div>

          <div className="space-y-[calc(5*var(--u))]">
            <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              Username
            </label>
            <div className="px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms] flex items-center gap-[calc(4*var(--u))]">
              <span className="text-[#64748B] font-semibold">@</span>
              <input
                type="text"
                value={draftUsername}
                onChange={(e) => setDraftUsername(e.target.value)}
                className="w-full bg-transparent text-[calc(13.5*var(--u))] font-medium text-[#0F172A]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!isProfileDraftValid || savingProfile}
            className={`w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13.5*var(--u))] font-semibold transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isProfileDraftValid && !savingProfile
                ? 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.98]'
                : 'bg-[#CBD5E1] text-white cursor-not-allowed'
            }`}
          >
            {savingProfile ? t.common.loading : t.common.save}
          </button>
        </form>
      </BottomSheet>

      {/* Bottom Sheet Pemilih Bahasa */}
      <BottomSheet
        open={languageSheetOpen}
        onClose={() =>
          closeSheet('profil-language-sheet', () =>
            setLanguageSheetOpen(false)
          )
        }
        title={t.profil.selectLanguage}
      >
        <div className="space-y-[calc(8*var(--u))]">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => {
                  triggerHaptic(12);
                  setLanguage(opt.code);
                  closeSheet('profil-language-sheet', () =>
                    setLanguageSheetOpen(false)
                  );
                }}
                className={`w-full p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] border flex items-center justify-between transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] ${
                  active
                    ? 'border-[#730217] bg-[#730217]/[0.05]'
                    : 'border-[#E5E7EB] bg-white'
                }`}
              >
                <div className="flex items-center gap-[calc(12*var(--u))]">
                  <img
                    src={opt.flagSrc}
                    alt={opt.label}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-[calc(26*var(--u))] h-[calc(26*var(--u))] rounded-full object-cover border border-[#E5E7EB]"
                  />
                  <div className="text-left">
                    <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                      {opt.label}
                    </p>
                    <p className="text-[calc(11.5*var(--u))] text-[#64748B]">
                      {opt.nativeLabel}
                    </p>
                  </div>
                </div>

                {active && (
                  <Check className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#730217]" />
                )}
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {/* Bottom Sheet Ubah Kode PIN */}
      <BottomSheet
        open={pinSheetOpen}
        onClose={() =>
          closeSheet('profil-pin-sheet', () => setPinSheetOpen(false))
        }
        title={
          language === 'id' ? 'Atur Kode PIN Baru' : 'Set New Security PIN'
        }
      >
        <form
          onSubmit={handleSaveNewPin}
          className="space-y-[calc(12*var(--u))]"
        >
          <div className="space-y-[calc(5*var(--u))]">
            <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              {language === 'id' ? 'PIN Baru (6 Angka)' : 'New PIN (6 Digits)'}
            </label>
            <div className="px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms] flex items-center">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPinInput}
                onChange={(e) => {
                  setPinSheetError('');
                  setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                }}
                placeholder="••••••"
                className="w-full bg-transparent text-[calc(16*var(--u))] font-bold tracking-[0.3em] text-[#0F172A]"
              />
            </div>
          </div>

          <div className="space-y-[calc(5*var(--u))]">
            <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B]">
              {language === 'id' ? 'Ulangi PIN Baru' : 'Confirm New PIN'}
            </label>
            <div className="px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#730217] focus-within:bg-white transition-colors duration-[240ms] flex items-center">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmPinInput}
                onChange={(e) => {
                  setPinSheetError('');
                  setConfirmPinInput(
                    e.target.value.replace(/\D/g, '').slice(0, 6)
                  );
                }}
                placeholder="••••••"
                className="w-full bg-transparent text-[calc(16*var(--u))] font-bold tracking-[0.3em] text-[#0F172A]"
              />
            </div>
          </div>

          {pinSheetError && (
            <p className="text-[calc(12*var(--u))] font-medium text-[#BF0B2C]">
              {pinSheetError}
            </p>
          )}

          <button
            type="submit"
            className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13.5*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
          >
            {t.common.save}
          </button>
        </form>
      </BottomSheet>

      {/* Bottom Sheet Konfirmasi Keluar Akun */}
      <BottomSheet
        open={logoutSheetOpen}
        onClose={() =>
          closeSheet('profil-logout-sheet', () => setLogoutSheetOpen(false))
        }
        title={language === 'id' ? 'Keluar dari Akun?' : 'Sign Out of Account?'}
        subtitle={
          language === 'id'
            ? 'Data keuangan Anda tetap tersimpan aman di cloud Firebase.'
            : 'Your financial data remains safely stored in Firebase cloud.'
        }
      >
        <div className="flex items-center gap-[calc(8*var(--u))]">
          <button
            type="button"
            onClick={() =>
              closeSheet('profil-logout-sheet', () =>
                setLogoutSheetOpen(false)
              )
            }
            className="flex-1 h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#F2F2F2] text-[#0F172A] text-[calc(13*var(--u))] font-semibold transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleConfirmLogout}
            className="flex-1 h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold disabled:opacity-50 transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
          >
            {loggingOut
              ? t.common.loading
              : language === 'id'
                ? 'Keluar'
                : 'Sign Out'}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};

export default ProfilPage;
