import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronRight,
  Edit3,
  Globe,
  KeyRound,
  Lock,
  Mail,
  RotateCw,
  ShieldCheck,
  Trash2,
  UserRound
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import {
  LANGUAGE_OPTIONS,
  useAppLanguage
} from '../../lib/language';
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
  onLockNow: () => void;
  onProfileUpdated?: (profile: UserProfileData) => void;
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const DEFAULT_PROFILE: UserProfileData = {
  fullName: 'Budi Santoso',
  username: 'budisantoso',
  email: 'budi.santoso@mykas.id',
  memberId: 'MK-2026-0841',
  avatarDataUrl: null
};

export const ProfilPage: React.FC<ProfilPageProps> = ({
  onLockNow,
  onProfileUpdated,
  onOverlayOpenChange
}) => {
  const { language, setLanguage, t } = useAppLanguage();
  const { context } = useDisplayContext();

  const [profile, setProfile] = useState<UserProfileData>(() =>
    readContextPreference<UserProfileData>('user_profile_data', DEFAULT_PROFILE)
  );

  // Pengaturan keamanan per konteks tampilan
  const [pinEnabled, setPinEnabled] = useState<boolean>(() =>
    readContextPreference<boolean>('pin_lock_enabled', false)
  );

  // State Overlay / Bottom Sheets
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [draftName, setDraftName] = useState(profile.fullName);
  const [draftUsername, setDraftUsername] = useState(profile.username);

  const [avatarSheetOpen, setAvatarSheetOpen] = useState(false);
  const [avatarRotation, setAvatarRotation] = useState<number>(0);
  const [confirmDeleteAvatarOpen, setConfirmDeleteAvatarOpen] = useState(false);

  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [pinSheetOpen, setPinSheetOpen] = useState(false);
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinSheetError, setPinSheetError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openSheet = (id: string, opener: () => void, closer: () => void) => {
    triggerHaptic(10);
    opener();
    onOverlayOpenChange?.(id, true, closer);
  };

  const closeSheet = (id: string, closer: () => void) => {
    closer();
    onOverlayOpenChange?.(id, false, closer);
  };

  const persistProfile = (next: UserProfileData) => {
    setProfile(next);
    writeContextPreference('user_profile_data', next);
    onProfileUpdated?.(next);
  };

  // Upload & Rotate Avatar dengan Canvas 2D
  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        triggerHaptic([10, 25, 10]);
        setAvatarRotation(0);
        persistProfile({ ...profile, avatarDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRotateAvatar = () => {
    if (!profile.avatarDataUrl) return;
    triggerHaptic(10);
    const nextDeg = (avatarRotation + 90) % 360;
    setAvatarRotation(nextDeg);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const size = 320;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.translate(size / 2, size / 2);
      ctx.rotate((90 * Math.PI) / 180);
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      const rotatedUrl = canvas.toDataURL('image/jpeg', 0.9);
      persistProfile({ ...profile, avatarDataUrl: rotatedUrl });
    };
    img.src = profile.avatarDataUrl;
  };

  const handleSaveProfileForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    const cleanUsername = draftUsername.trim().toLowerCase().replace(/[^a-z0-9._]/g, '');
    if (cleanName.length < 2 || cleanUsername.length < 3) {
      triggerHaptic([25, 35, 25]);
      return;
    }
    triggerHaptic([12, 25, 12]);
    persistProfile({
      ...profile,
      fullName: cleanName,
      username: cleanUsername
    });
    closeSheet('profil-edit-sheet', () => setEditProfileOpen(false));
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
        language === 'id' ? 'PIN wajib terdiri dari 6 angka' : 'PIN must be 6 digits'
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

  const activeLangOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language) || LANGUAGE_OPTIONS[0];

  const isProfileDraftValid =
    draftName.trim().length >= 2 &&
    draftUsername.trim().replace(/[^a-zA-Z0-9._]/g, '').length >= 3;

  return (
    <div className="space-y-[calc(18*var(--u))] pb-[calc(12*var(--u))]">
      {/* 1. Area Avatar Utama (120 * var(--u)) — Bebas Duplikasi Teks Nama/Email di Bawah Avatar */}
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
            aria-label={language === 'id' ? 'Atur foto profil' : 'Manage profile photo'}
            className="w-[calc(120*var(--u))] h-[calc(120*var(--u))] rounded-full bg-white border-2 border-[#E2E8F0] overflow-hidden flex items-center justify-center transition-transform duration-200 active:scale-95"
          >
            {profile.avatarDataUrl ? (
              <img
                src={profile.avatarDataUrl}
                alt={profile.fullName}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-[#276BF2]/10 text-[#276BF2] flex items-center justify-center">
                <UserRound
                  className="w-[calc(52*var(--u))] h-[calc(52*var(--u))]"
                  strokeWidth={1.8}
                />
              </div>
            )}
          </button>

          {/* Ikon Kamera di Pojok Avatar */}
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
            className="absolute bottom-[calc(2*var(--u))] right-[calc(2*var(--u))] w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-[#276BF2] text-white border-2 border-[#F2F2F2] flex items-center justify-center transition-transform duration-200 active:scale-90"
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

      {/* 2. Kartu Data Pribadi (Law of Proximity: Terpisah dari Pengaturan Keamanan) */}
      <section className="bg-white rounded-[calc(20*var(--u))] p-[calc(16*var(--u))] border border-[#E2E8F0] space-y-[calc(12*var(--u))]">
        <div className="flex items-center justify-between">
          <h2 className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
            {t.profil.personalData}
          </h2>
          <button
            type="button"
            onClick={() =>
              openSheet(
                'profil-edit-sheet',
                () => {
                  setDraftName(profile.fullName);
                  setDraftUsername(profile.username);
                  setEditProfileOpen(true);
                },
                () => setEditProfileOpen(false)
              )
            }
            className="inline-flex items-center gap-[calc(5*var(--u))] px-[calc(10*var(--u))] py-[calc(5*var(--u))] rounded-full bg-[#276BF2]/10 text-[#276BF2] text-[calc(12*var(--u))] font-semibold transition-transform active:scale-95"
          >
            <Edit3 className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" />
            <span>{t.common.edit}</span>
          </button>
        </div>

        <div className="space-y-[calc(10*var(--u))]">
          {/* Nama Lengkap */}
          <div className="p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] border border-[#E2E8F0] bg-white">
            <p className="text-[calc(11*var(--u))] text-[#64748B]">
              {language === 'id' ? 'Nama Lengkap' : 'Full Name'}
            </p>
            <p className="text-[calc(14*var(--u))] font-semibold text-[#0F172A] mt-[calc(2*var(--u))]">
              {profile.fullName}
            </p>
          </div>

          {/* Username */}
          <div className="p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] border border-[#E2E8F0] bg-white">
            <p className="text-[calc(11*var(--u))] text-[#64748B]">Username</p>
            <p className="text-[calc(14*var(--u))] font-semibold text-[#0F172A] mt-[calc(2*var(--u))]">
              @{profile.username}
            </p>
          </div>

          {/* Read-Only: Email Terverifikasi (#F2F2F2 + Ikon Gembok) */}
          <div className="p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] bg-[#F2F2F2] flex items-center justify-between gap-[calc(10*var(--u))]">
            <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
              <Mail className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#64748B] shrink-0" />
              <div className="min-w-0">
                <p className="text-[calc(11*var(--u))] text-[#64748B]">Email</p>
                <p className="text-[calc(13.5*var(--u))] font-semibold text-[#475569] truncate">
                  {profile.email}
                </p>
              </div>
            </div>
            <Lock
              aria-label="Read-only"
              className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#94A3B8] shrink-0"
            />
          </div>

          {/* Read-Only: ID Akun MyKas (#F2F2F2 + Ikon Gembok) */}
          <div className="p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] bg-[#F2F2F2] flex items-center justify-between gap-[calc(10*var(--u))]">
            <div className="min-w-0">
              <p className="text-[calc(11*var(--u))] text-[#64748B]">
                {language === 'id' ? 'ID Akun MyKas' : 'MyKas Account ID'}
              </p>
              <p className="text-[calc(13.5*var(--u))] font-semibold text-[#475569] mt-[calc(1*var(--u))]">
                {profile.memberId}
              </p>
            </div>
            <Lock
              aria-label="Read-only"
              className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#94A3B8] shrink-0"
            />
          </div>
        </div>
      </section>

      {/* 3. Kartu Preferensi Tampilan (Terisolasi per Konteks Tampilan) */}
      <section className="bg-white rounded-[calc(20*var(--u))] p-[calc(16*var(--u))] border border-[#E2E8F0] space-y-[calc(12*var(--u))]">
        <div className="flex items-center justify-between">
          <h2 className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
            {t.profil.preferences}
          </h2>
          <span className="px-[calc(8*var(--u))] py-[calc(2*var(--u))] rounded-full bg-[#F2F2F2] text-[#64748B] text-[calc(10.5*var(--u))] font-semibold">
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
          className="w-full p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] border border-[#E2E8F0] flex items-center justify-between transition-transform active:scale-[0.99]"
        >
          <div className="flex items-center gap-[calc(10*var(--u))]">
            <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(10*var(--u))] bg-[#276BF2]/10 text-[#276BF2] flex items-center justify-center">
              <Globe className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]" />
            </span>
            <div className="text-left">
              <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                {t.profil.language}
              </p>
              <p className="text-[calc(12*var(--u))] text-[#64748B]">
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
              className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-full object-cover border border-[#E2E8F0]"
            />
            <ChevronRight className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B]" />
          </div>
        </button>
      </section>

      {/* 4. Kartu Keamanan & Kunci PIN */}
      <section className="bg-white rounded-[calc(20*var(--u))] p-[calc(16*var(--u))] border border-[#E2E8F0] space-y-[calc(12*var(--u))]">
        <h2 className="text-[calc(15*var(--u))] font-bold text-[#0F172A]">
          {t.profil.security}
        </h2>

        {/* Toggle Aktifkan Kunci PIN */}
        <div className="p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] border border-[#E2E8F0] flex items-center justify-between gap-[calc(12*var(--u))]">
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(10*var(--u))] bg-[#276BF2]/10 text-[#276BF2] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]" />
            </span>
            <div className="min-w-0">
              <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
                {language === 'id' ? 'Kunci PIN Aplikasi' : 'App PIN Lock'}
              </p>
              <p className="text-[calc(11.5*var(--u))] text-[#64748B] truncate">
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
            className={`w-[calc(48*var(--u))] h-[calc(28*var(--u))] rounded-full p-[calc(3*var(--u))] transition-colors duration-200 shrink-0 ${
              pinEnabled ? 'bg-[#276BF2]' : 'bg-[#CBD5E1]'
            }`}
          >
            <span
              style={{
                transform: pinEnabled
                  ? 'translate3d(calc(20 * var(--u)), 0, 0)'
                  : 'translate3d(0, 0, 0)',
                transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)'
              }}
              className="block w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-full bg-white"
            />
          </button>
        </div>

        {/* Tombol Ubah PIN */}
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
          className="w-full p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] border border-[#E2E8F0] flex items-center justify-between transition-transform active:scale-[0.99]"
        >
          <div className="flex items-center gap-[calc(10*var(--u))]">
            <span className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-[calc(10*var(--u))] bg-[#F29F05]/15 text-[#F29F05] flex items-center justify-center">
              <KeyRound className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]" />
            </span>
            <span className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A]">
              {language === 'id' ? 'Ubah Kode PIN (6 Digit)' : 'Change 6-Digit PIN'}
            </span>
          </div>
          <ChevronRight className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#64748B]" />
        </button>

        {/* Tombol Kunci Sekarang */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic(14);
            onLockNow();
          }}
          className="w-full h-[calc(44*var(--u))] rounded-[calc(14*var(--u))] bg-[#276BF2] text-white text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-transform active:scale-[0.98]"
        >
          <Lock className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]" />
          <span>{t.profil.lockApp}</span>
        </button>
      </section>

      {/* Bottom Sheet Kelola Foto Profil (Upload, Rotate 90°, & Konfirmasi Hapus) */}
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
        <div className="space-y-[calc(10*var(--u))]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              fileInputRef.current?.click();
              closeSheet('profil-avatar-sheet', () => setAvatarSheetOpen(false));
            }}
            className="w-full p-[calc(14*var(--u))] rounded-[calc(14*var(--u))] bg-[#276BF2] text-white text-[calc(14*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-transform active:scale-[0.98]"
          >
            <Camera className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]" />
            <span>
              {language === 'id' ? 'Pilih Foto dari Galeri' : 'Choose Photo'}
            </span>
          </button>

          {profile.avatarDataUrl && (
            <>
              <button
                type="button"
                onClick={handleRotateAvatar}
                className="w-full p-[calc(13*var(--u))] rounded-[calc(14*var(--u))] border border-[#E2E8F0] bg-white text-[#0F172A] text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-transform active:scale-[0.98]"
              >
                <RotateCw className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#276BF2]" />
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
                  className="w-full p-[calc(13*var(--u))] rounded-[calc(14*var(--u))] bg-[#E11D48]/10 text-[#E11D48] text-[calc(13.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-transform active:scale-[0.98]"
                >
                  <Trash2 className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                  <span>
                    {language === 'id' ? 'Hapus Foto Profil' : 'Remove Photo'}
                  </span>
                </button>
              ) : (
                <div className="p-[calc(12*var(--u))] rounded-[calc(14*var(--u))] bg-[#E11D48]/10 space-y-[calc(10*var(--u))]">
                  <p className="text-[calc(12.5*var(--u))] font-semibold text-[#E11D48] text-center">
                    {language === 'id'
                      ? 'Yakin ingin menghapus foto profil?'
                      : 'Are you sure you want to remove your photo?'}
                  </p>
                  <div className="flex gap-[calc(8*var(--u))]">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAvatarOpen(false)}
                      className="flex-1 h-[calc(38*var(--u))] rounded-[calc(10*var(--u))] bg-white text-[#0F172A] text-[calc(12.5*var(--u))] font-semibold"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic([15, 25, 15]);
                        persistProfile({ ...profile, avatarDataUrl: null });
                        setConfirmDeleteAvatarOpen(false);
                        closeSheet('profil-avatar-sheet', () =>
                          setAvatarSheetOpen(false)
                        );
                      }}
                      className="flex-1 h-[calc(38*var(--u))] rounded-[calc(10*var(--u))] bg-[#E11D48] text-white text-[calc(12.5*var(--u))] font-semibold"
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
        <form onSubmit={handleSaveProfileForm} className="space-y-[calc(14*var(--u))]">
          <div className="space-y-[calc(6*var(--u))]">
            <label className="block text-[calc(12*var(--u))] font-semibold text-[#64748B]">
              {language === 'id' ? 'Nama Lengkap' : 'Full Name'}
            </label>
            <div className="px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(12*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2] flex items-center">
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full bg-transparent text-[calc(14*var(--u))] font-medium text-[#0F172A]"
              />
            </div>
          </div>

          <div className="space-y-[calc(6*var(--u))]">
            <label className="block text-[calc(12*var(--u))] font-semibold text-[#64748B]">
              Username
            </label>
            <div className="px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(12*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2] flex items-center gap-[calc(4*var(--u))]">
              <span className="text-[#64748B] font-semibold">@</span>
              <input
                type="text"
                value={draftUsername}
                onChange={(e) => setDraftUsername(e.target.value)}
                className="w-full bg-transparent text-[calc(14*var(--u))] font-medium text-[#0F172A]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!isProfileDraftValid}
            className={`w-full h-[calc(46*var(--u))] rounded-[calc(14*var(--u))] text-[calc(14*var(--u))] font-semibold transition-transform ${
              isProfileDraftValid
                ? 'bg-[#276BF2] text-white active:scale-[0.98]'
                : 'bg-[#CBD5E1] text-white cursor-not-allowed'
            }`}
          >
            {t.common.save}
          </button>
        </form>
      </BottomSheet>

      {/* Bottom Sheet Pemilih Bahasa */}
      <BottomSheet
        open={languageSheetOpen}
        onClose={() =>
          closeSheet('profil-language-sheet', () => setLanguageSheetOpen(false))
        }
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
                  closeSheet('profil-language-sheet', () =>
                    setLanguageSheetOpen(false)
                  );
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

                {active && (
                  <Check className="w-[calc(18*var(--u))] h-[calc(18*var(--u))] text-[#276BF2]" />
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
        <form onSubmit={handleSaveNewPin} className="space-y-[calc(14*var(--u))]">
          <div className="space-y-[calc(6*var(--u))]">
            <label className="block text-[calc(12*var(--u))] font-semibold text-[#64748B]">
              {language === 'id' ? 'PIN Baru (6 Angka)' : 'New PIN (6 Digits)'}
            </label>
            <div className="px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(12*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2] flex items-center">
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

          <div className="space-y-[calc(6*var(--u))]">
            <label className="block text-[calc(12*var(--u))] font-semibold text-[#64748B]">
              {language === 'id' ? 'Ulangi PIN Baru' : 'Confirm New PIN'}
            </label>
            <div className="px-[calc(12*var(--u))] h-[calc(44*var(--u))] rounded-[calc(12*var(--u))] bg-[#F2F2F2] border border-transparent focus-within:border-[#276BF2] flex items-center">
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
            <p className="text-[calc(12*var(--u))] font-medium text-[#E11D48]">
              {pinSheetError}
            </p>
          )}

          <button
            type="submit"
            className="w-full h-[calc(46*var(--u))] rounded-[calc(14*var(--u))] bg-[#276BF2] text-white text-[calc(14*var(--u))] font-semibold transition-transform active:scale-[0.98]"
          >
            {t.common.save}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export default ProfilPage;
