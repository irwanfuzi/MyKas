import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  Check,
  ChevronRight,
  Database,
  Fingerprint,
  Globe,
  HelpCircle,
  Info,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  MonitorSmartphone,
  Palette,
  RefreshCw,
  RotateCw,
  Trash2,
  UserRound,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useBackAction } from '../../lib/back';
import {
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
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
  /** @deprecated Ditangani otomatis oleh Global Back Handler (src/lib/back.ts) via BottomSheet */
  onOverlayOpenChange?: (
    overlayId: string,
    isOpen: boolean,
    closeFn: () => void
  ) => void;
}

const APP_FALLBACK_VERSION = '1.0.0';

interface ToggleSwitchProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onToggle,
  ariaLabel
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={onToggle}
    className={`w-[calc(42*var(--u))] h-[calc(24*var(--u))] rounded-full p-[calc(2.5*var(--u))] transition-colors duration-[240ms] shrink-0 ${
      checked ? 'bg-[#730217]' : 'bg-[#CBD5E1] dark:bg-[#334155]'
    }`}
  >
    <span
      style={{
        transform: checked
          ? 'translate3d(calc(18 * var(--u)), 0, 0)'
          : 'translate3d(0, 0, 0)',
        transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)'
      }}
      className="block w-[calc(19*var(--u))] h-[calc(19*var(--u))] rounded-full bg-white"
    />
  </button>
);

interface MenuRowProps {
  icon: React.ReactNode;
  label: string;
  rightText?: string;
  rightNode?: React.ReactNode;
  showChevron?: boolean;
  danger?: boolean;
  onClick?: () => void;
}

const MenuRow: React.FC<MenuRowProps> = ({
  icon,
  label,
  rightText,
  rightNode,
  showChevron = true,
  danger = false,
  onClick
}) => {
  const content = (
    <>
      <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
        <span
          className={`shrink-0 flex items-center justify-center ${
            danger
              ? 'text-[#BF0B2C] dark:text-[#F87171]'
              : 'text-[#730217] dark:text-[#F87171]'
          }`}
        >
          {icon}
        </span>
        <span
          className={`text-[calc(14*var(--u))] tracking-[-0.01em] truncate ${
            danger
              ? 'text-[#BF0B2C] dark:text-[#F87171] font-semibold'
              : 'text-[#0F172A] dark:text-[#F8FAFC] font-medium'
          }`}
        >
          {label}
        </span>
      </div>

      <div className="flex items-center gap-[calc(5*var(--u))] shrink-0">
        {rightText && (
          <span className="text-[calc(13*var(--u))] font-normal text-[#64748B] dark:text-[#94A3B8]">
            {rightText}
          </span>
        )}
        {rightNode}
        {showChevron && !rightNode && (
          <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] dark:text-[#64748B]" />
        )}
      </div>
    </>
  );

  if (!onClick) {
    return (
      <div className="w-full px-[calc(14*var(--u))] min-h-[calc(44*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-[calc(14*var(--u))] min-h-[calc(44*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[200ms] active:bg-[#FAFAFA] dark:active:bg-[#1E293B]"
    >
      {content}
    </button>
  );
};

interface MenuGroupProps {
  title: string;
  children: React.ReactNode;
}

const MenuGroup: React.FC<MenuGroupProps> = ({ title, children }) => (
  <section className="space-y-[calc(5*var(--u))]">
    <h2 className="px-[calc(4*var(--u))] text-[calc(12.5*var(--u))] font-medium tracking-[-0.005em] text-[#64748B] dark:text-[#94A3B8]">
      {title}
    </h2>
    <div className="bg-white dark:bg-[#161E2E] rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] dark:shadow-none divide-y divide-[#F1F5F9] dark:divide-[#1E293B] overflow-hidden">
      {children}
    </div>
  </section>
);

export const ProfilPage: React.FC<ProfilPageProps> = ({
  profileData,
  isCloudAuthenticated,
  onSaveProfile,
  onLockNow,
  onLogout,
  onRequestLogin
}) => {
  const { language, setLanguage, t } = useAppLanguage();
  const { context } = useDisplayContext();
  const isId = language === 'id';

  // Preferensi terisolasi per konteks tampilan (Mobile + PWA)
  const [pinEnabled, setPinEnabled] = useState<boolean>(() =>
    readContextPreference<boolean>('pin_lock_enabled', false)
  );
  const [biometricEnabled, setBiometricEnabled] = useState<boolean>(() =>
    readContextPreference<boolean>('biometric_lock_enabled', false)
  );
  const [darkModeEnabled, setDarkModeEnabled] = useState<boolean>(() =>
    readContextPreference<boolean>('dark_mode_enabled', false)
  );
  const [dailyReminderEnabled, setDailyReminderEnabled] = useState<boolean>(() =>
    readContextPreference<boolean>('notif_daily_reminder', true)
  );
  const [budgetAlertEnabled, setBudgetAlertEnabled] = useState<boolean>(() =>
    readContextPreference<boolean>('notif_budget_alert', true)
  );

  // Sheet states
  const [personalDataOpen, setPersonalDataOpen] = useState(false);
  const [draftName, setDraftName] = useState(profileData.fullName);
  const [draftUsername, setDraftUsername] = useState(profileData.username);
  const [savingProfile, setSavingProfile] = useState(false);
  const [isEditInputFocused, setIsEditInputFocused] = useState(false);
  const [avatarRotation, setAvatarRotation] = useState<number>(0);
  const [confirmDeleteAvatarOpen, setConfirmDeleteAvatarOpen] = useState(false);

  const [pinSheetOpen, setPinSheetOpen] = useState(false);
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinSheetError, setPinSheetError] = useState('');
  const [isPinInputFocused, setIsPinInputFocused] = useState(false);

  const [passwordSheetOpen, setPasswordSheetOpen] = useState(false);
  const [passwordResetSent, setPasswordResetSent] = useState(false);

  const [devicesSheetOpen, setDevicesSheetOpen] = useState(false);
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [notificationSheetOpen, setNotificationSheetOpen] = useState(false);

  const [helpSheetOpen, setHelpSheetOpen] = useState(false);
  const [feedbackSheetOpen, setFeedbackSheetOpen] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [isFeedbackFocused, setIsFeedbackFocused] = useState(false);

  const [storageSheetOpen, setStorageSheetOpen] = useState(false);
  const [backupSuccess, setBackupSuccess] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const [updateSheetOpen, setUpdateSheetOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [appVersion, setAppVersion] = useState(APP_FALLBACK_VERSION);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);

  const [aboutSheetOpen, setAboutSheetOpen] = useState(false);
  const [logoutSheetOpen, setLogoutSheetOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [failedFlags, setFailedFlags] = useState<Record<string, boolean>>({});
  const [, setFlagDecodeTick] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editFormRef = useRef<HTMLFormElement | null>(null);
  const pinFormRef = useRef<HTMLFormElement | null>(null);
  const feedbackFormRef = useRef<HTMLFormElement | null>(null);

  // Pre-decode bendera bahasa agar bebas artefak
  useEffect(() => {
    let active = true;
    LANGUAGE_OPTIONS.forEach((opt) => {
      if (!isImagePredecoded(opt.flagSrc)) {
        void preloadAndDecodeImage(opt.flagSrc).then(() => {
          if (active) setFlagDecodeTick((n) => n + 1);
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Sinkronisasi kelas tema per konteks
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', darkModeEnabled);
      document.documentElement.dataset.theme = darkModeEnabled
        ? 'dark'
        : 'light';
    }
  }, [darkModeEnabled]);

  const blurActiveInput = useCallback(() => {
    triggerHaptic(8);
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
    setIsEditInputFocused(false);
    setIsPinInputFocused(false);
    setIsFeedbackFocused(false);
  }, []);

  // Prioritas 1: Tutup keyboard / lepas fokus input dulu
  useBackAction(
    (personalDataOpen && isEditInputFocused) ||
      (pinSheetOpen && isPinInputFocused) ||
      (feedbackSheetOpen && isFeedbackFocused),
    blurActiveInput
  );

  // Prioritas 2: Batalkan konfirmasi inline sebelum menutup sheet
  useBackAction(
    personalDataOpen && confirmDeleteAvatarOpen,
    useCallback(() => setConfirmDeleteAvatarOpen(false), [])
  );
  useBackAction(
    storageSheetOpen && confirmResetOpen,
    useCallback(() => setConfirmResetOpen(false), [])
  );

  useEffect(() => {
    setDraftName(profileData.fullName);
    setDraftUsername(profileData.username);
  }, [profileData.fullName, profileData.username]);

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

    if (isEditInputFocused) blurActiveInput();
    setSavingProfile(true);
    try {
      await onSaveProfile({
        fullName: cleanName,
        username: cleanUsername
      });
      triggerHaptic([12, 25, 12]);
      setPersonalDataOpen(false);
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
        isId ? 'PIN wajib terdiri dari 6 angka' : 'PIN must be 6 digits'
      );
      return;
    }
    if (newPinInput !== confirmPinInput) {
      triggerHaptic([25, 35, 25]);
      setPinSheetError(
        isId ? 'Konfirmasi PIN tidak cocok' : 'PIN confirmation does not match'
      );
      return;
    }

    if (isPinInputFocused) blurActiveInput();
    triggerHaptic([12, 30, 15]);
    writeContextPreference('app_pin_code', newPinInput);
    writeContextPreference('pin_lock_enabled', true);
    setPinEnabled(true);
    setNewPinInput('');
    setConfirmPinInput('');
    setPinSheetError('');
    setPinSheetOpen(false);
  };

  const handleToggleBiometric = () => {
    const next = !biometricEnabled;
    triggerHaptic(12);
    setBiometricEnabled(next);
    writeContextPreference('biometric_lock_enabled', next);
  };

  const handleToggleDarkMode = () => {
    const next = !darkModeEnabled;
    triggerHaptic(12);
    setDarkModeEnabled(next);
    writeContextPreference('dark_mode_enabled', next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('mykas:theme-change', {
          detail: { context, darkMode: next }
        })
      );
    }
  };

  const handleDownloadBackup = () => {
    triggerHaptic([12, 24, 12]);
    const payload = {
      app: 'MyKas',
      exportedAt: new Date().toISOString(),
      context,
      profile: {
        fullName: profileData.fullName,
        username: profileData.username,
        email: profileData.email,
        memberId: profileData.memberId
      },
      preferences: {
        language,
        pinEnabled,
        biometricEnabled,
        darkModeEnabled,
        dailyReminderEnabled,
        budgetAlertEnabled
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MyKas-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setBackupSuccess(true);
  };

  const handleCheckUpdate = async () => {
    triggerHaptic(10);
    setCheckingUpdate(true);
    try {
      const res = await fetch('/version.json', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { version?: string };
        if (data?.version) {
          setLatestVersion(data.version);
          setAppVersion(data.version);
        } else {
          setLatestVersion(appVersion);
        }
      } else {
        setLatestVersion(appVersion);
      }
    } catch {
      setLatestVersion(appVersion);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleConfirmLogout = async () => {
    if (!onLogout || loggingOut) return;
    setLoggingOut(true);
    try {
      triggerHaptic([12, 25, 12]);
      await onLogout();
      setLogoutSheetOpen(false);
    } finally {
      setLoggingOut(false);
    }
  };

  const activeLangOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language) || LANGUAGE_OPTIONS[0];
  const activeLanguageDisplay =
    language === 'id' ? 'Indonesia' : activeLangOption.label;

  const isProfileDraftValid =
    draftName.trim().length >= 2 &&
    draftUsername.trim().replace(/[^a-zA-Z0-9._]/g, '').length >= 3;

  const iconClass = 'w-[calc(18*var(--u))] h-[calc(18*var(--u))]';

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="space-y-[calc(14*var(--u))] pb-[calc(16*var(--u))] select-none"
    >
      {/* Hidden input foto profil */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleAvatarFileChange}
        className="hidden"
      />

      {/* 1. Kartu Identitas Pengguna (1 Pintu ke Data Pribadi) */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic(10);
          setDraftName(profileData.fullName);
          setDraftUsername(profileData.username);
          setConfirmDeleteAvatarOpen(false);
          setIsEditInputFocused(false);
          setPersonalDataOpen(true);
        }}
        className="w-full bg-white dark:bg-[#161E2E] rounded-[calc(10*var(--u))] p-[calc(12*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] dark:shadow-none flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
      >
        <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
          <div className="w-[calc(48*var(--u))] h-[calc(48*var(--u))] rounded-full bg-[#730217]/10 dark:bg-[#730217]/25 text-[#730217] dark:text-[#F87171] overflow-hidden flex items-center justify-center shrink-0">
            {profileData.avatarDataUrl ? (
              <img
                src={profileData.avatarDataUrl}
                alt={profileData.fullName}
                decoding="sync"
                draggable={false}
                className="w-full h-full object-cover pointer-events-none"
              />
            ) : (
              <UserRound
                className="w-[calc(23*var(--u))] h-[calc(23*var(--u))]"
                strokeWidth={1.8}
              />
            )}
          </div>

          <div className="min-w-0">
            <p className="text-[calc(15.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] dark:text-[#F8FAFC] truncate">
              {profileData.fullName}
            </p>
            <p className="text-[calc(12.5*var(--u))] font-normal text-[#64748B] dark:text-[#94A3B8] truncate mt-[calc(1*var(--u))]">
              {profileData.email}
            </p>
          </div>
        </div>

        <ChevronRight className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#94A3B8] dark:text-[#64748B] shrink-0" />
      </button>

      {/* 2. Grup Keamanan */}
      <MenuGroup title={isId ? 'Keamanan' : 'Security'}>
        <MenuRow
          icon={<Lock className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'PIN Keamanan' : 'Security PIN'}
          rightText={
            pinEnabled
              ? isId
                ? 'Aktif'
                : 'Active'
              : isId
                ? 'Nonaktif'
                : 'Off'
          }
          onClick={() => {
            triggerHaptic(10);
            setNewPinInput('');
            setConfirmPinInput('');
            setPinSheetError('');
            setIsPinInputFocused(false);
            setPinSheetOpen(true);
          }}
        />

        <MenuRow
          icon={<Fingerprint className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Biometrik' : 'Biometric'}
          showChevron={false}
          rightNode={
            <ToggleSwitch
              checked={biometricEnabled}
              onToggle={handleToggleBiometric}
              ariaLabel={isId ? 'Biometrik' : 'Biometric'}
            />
          }
        />

        <MenuRow
          icon={<KeyRound className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Ubah Kata Sandi' : 'Change Password'}
          onClick={() => {
            triggerHaptic(10);
            setPasswordResetSent(false);
            setPasswordSheetOpen(true);
          }}
        />

        <MenuRow
          icon={<MonitorSmartphone className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Perangkat Terhubung' : 'Connected Devices'}
          onClick={() => {
            triggerHaptic(10);
            setDevicesSheetOpen(true);
          }}
        />
      </MenuGroup>

      {/* 3. Grup Preferensi */}
      <MenuGroup title={isId ? 'Preferensi' : 'Preferences'}>
        <MenuRow
          icon={<Globe className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Bahasa' : 'Language'}
          rightText={activeLanguageDisplay}
          onClick={() => {
            triggerHaptic(10);
            setLanguageSheetOpen(true);
          }}
        />

        <MenuRow
          icon={<Palette className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Mode Gelap' : 'Dark Mode'}
          showChevron={false}
          rightNode={
            <ToggleSwitch
              checked={darkModeEnabled}
              onToggle={handleToggleDarkMode}
              ariaLabel={isId ? 'Mode Gelap' : 'Dark Mode'}
            />
          }
        />

        <MenuRow
          icon={<Bell className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Notifikasi' : 'Notifications'}
          onClick={() => {
            triggerHaptic(10);
            setNotificationSheetOpen(true);
          }}
        />
      </MenuGroup>

      {/* 4. Grup Bantuan */}
      <MenuGroup title={isId ? 'Bantuan' : 'Help'}>
        <MenuRow
          icon={<HelpCircle className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Pusat Bantuan' : 'Help Center'}
          onClick={() => {
            triggerHaptic(10);
            setHelpSheetOpen(true);
          }}
        />

        <MenuRow
          icon={<MessageSquare className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Kirim Masukan' : 'Send Feedback'}
          onClick={() => {
            triggerHaptic(10);
            setFeedbackText('');
            setFeedbackSent(false);
            setIsFeedbackFocused(false);
            setFeedbackSheetOpen(true);
          }}
        />
      </MenuGroup>

      {/* 5. Grup Lainnya */}
      <MenuGroup title={isId ? 'Lainnya' : 'More'}>
        <MenuRow
          icon={<Database className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Penyimpanan Data' : 'Data Storage'}
          onClick={() => {
            triggerHaptic(10);
            setBackupSuccess(false);
            setConfirmResetOpen(false);
            setResetDone(false);
            setStorageSheetOpen(true);
          }}
        />

        <MenuRow
          icon={<RefreshCw className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Cek Pembaruan' : 'Check for Updates'}
          onClick={() => {
            setUpdateSheetOpen(true);
            void handleCheckUpdate();
          }}
        />

        <MenuRow
          icon={<Info className={iconClass} strokeWidth={1.8} />}
          label={isId ? 'Tentang MyKas' : 'About MyKas'}
          onClick={() => {
            triggerHaptic(10);
            setAboutSheetOpen(true);
          }}
        />

        {isCloudAuthenticated && onLogout ? (
          <MenuRow
            icon={<LogOut className={iconClass} strokeWidth={1.8} />}
            label={isId ? 'Keluar' : 'Sign Out'}
            danger
            showChevron={false}
            onClick={() => {
              triggerHaptic(10);
              setLogoutSheetOpen(true);
            }}
          />
        ) : (
          onRequestLogin && (
            <MenuRow
              icon={<LogIn className={iconClass} strokeWidth={1.8} />}
              label={isId ? 'Masuk Akun' : 'Sign In'}
              showChevron={false}
              onClick={() => {
                triggerHaptic(12);
                onRequestLogin();
              }}
            />
          )
        )}
      </MenuGroup>

      {/* 6. Versi Aplikasi */}
      <p className="text-center text-[calc(11.5*var(--u))] font-normal text-[#94A3B8] dark:text-[#64748B] pt-[calc(2*var(--u))]">
        MyKas v{appVersion}
      </p>

      {/* ================= BOTTOM SHEETS ================= */}

      {/* Sheet Data Pribadi & Foto Profil */}
      <BottomSheet
        open={personalDataOpen}
        onClose={() => {
          setIsEditInputFocused(false);
          setConfirmDeleteAvatarOpen(false);
          setPersonalDataOpen(false);
        }}
        title={t.profil.personalData}
      >
        <div className="space-y-[calc(14*var(--u))]">
          {/* Avatar & Aksi Foto */}
          <div className="flex flex-col items-center gap-[calc(10*var(--u))]">
            <div className="relative">
              <div className="w-[calc(84*var(--u))] h-[calc(84*var(--u))] rounded-full bg-[#730217]/10 dark:bg-[#730217]/25 text-[#730217] dark:text-[#F87171] overflow-hidden flex items-center justify-center">
                {profileData.avatarDataUrl ? (
                  <img
                    src={profileData.avatarDataUrl}
                    alt={profileData.fullName}
                    decoding="sync"
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                ) : (
                  <UserRound
                    className="w-[calc(38*var(--u))] h-[calc(38*var(--u))]"
                    strokeWidth={1.8}
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  fileInputRef.current?.click();
                }}
                aria-label={isId ? 'Ganti foto profil' : 'Change profile photo'}
                className="absolute bottom-0 right-0 w-[calc(28*var(--u))] h-[calc(28*var(--u))] rounded-full bg-[#730217] active:bg-[#BF0B2C] text-white border-2 border-white dark:border-[#161E2E] flex items-center justify-center transition-transform duration-[220ms] active:scale-90"
              >
                <Camera className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))]" />
              </button>
            </div>

            {profileData.avatarDataUrl && !confirmDeleteAvatarOpen && (
              <div className="flex items-center gap-[calc(8*var(--u))]">
                <button
                  type="button"
                  onClick={handleRotateAvatar}
                  className="px-[calc(10*var(--u))] py-[calc(5*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] text-[calc(11.5*var(--u))] font-semibold flex items-center gap-[calc(5*var(--u))] active:scale-95 transition-transform"
                >
                  <RotateCw className="w-[calc(13*var(--u))] h-[calc(13*var(--u))] text-[#730217] dark:text-[#F87171]" />
                  <span>{isId ? 'Putar 90°' : 'Rotate 90°'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setConfirmDeleteAvatarOpen(true);
                  }}
                  className="px-[calc(10*var(--u))] py-[calc(5*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 text-[#BF0B2C] dark:text-[#F87171] text-[calc(11.5*var(--u))] font-semibold flex items-center gap-[calc(5*var(--u))] active:scale-95 transition-transform"
                >
                  <Trash2 className="w-[calc(13*var(--u))] h-[calc(13*var(--u))]" />
                  <span>{isId ? 'Hapus Foto' : 'Remove'}</span>
                </button>
              </div>
            )}

            {confirmDeleteAvatarOpen && (
              <div className="w-full p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 space-y-[calc(8*var(--u))]">
                <p className="text-[calc(12*var(--u))] font-semibold text-[#BF0B2C] dark:text-[#F87171] text-center">
                  {isId
                    ? 'Yakin ingin menghapus foto profil?'
                    : 'Remove your profile photo?'}
                </p>
                <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setConfirmDeleteAvatarOpen(false);
                    }}
                    className="h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white dark:bg-[#161E2E] text-[#730217] dark:text-[#F87171] text-[calc(12*var(--u))] font-semibold active:scale-95 transition-transform"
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
                    }}
                    className="h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(12*var(--u))] font-semibold active:scale-95 transition-transform"
                  >
                    {t.common.delete}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Form Edit Nama & Username + Info Read-only */}
          <form
            ref={editFormRef}
            onFocusCapture={() => setIsEditInputFocused(true)}
            onBlurCapture={(e) => {
              const nextTarget = e.relatedTarget as Node | null;
              if (!nextTarget || !editFormRef.current?.contains(nextTarget)) {
                setIsEditInputFocused(false);
              }
            }}
            onSubmit={handleSaveProfileForm}
            className="space-y-[calc(10*var(--u))]"
          >
            <div className="space-y-[calc(4*var(--u))]">
              <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#94A3B8]">
                {isId ? 'Nama Lengkap' : 'Full Name'}
              </label>
              <div className="px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] border border-transparent focus-within:border-[#730217] focus-within:bg-white dark:focus-within:bg-[#0F172A] transition-colors duration-[240ms] flex items-center gap-[calc(8*var(--u))]">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="w-full bg-transparent text-[calc(13.5*var(--u))] font-medium text-[#0F172A] dark:text-[#F8FAFC] outline-none select-text"
                />
                {draftName.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setDraftName('');
                    }}
                    aria-label={isId ? 'Hapus nama' : 'Clear name'}
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-white dark:bg-[#334155] text-[#64748B] dark:text-[#CBD5E1] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                  >
                    <X className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]" />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-[calc(4*var(--u))]">
              <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#94A3B8]">
                Username
              </label>
              <div className="px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] border border-transparent focus-within:border-[#730217] focus-within:bg-white dark:focus-within:bg-[#0F172A] transition-colors duration-[240ms] flex items-center gap-[calc(6*var(--u))]">
                <span className="text-[#64748B] dark:text-[#94A3B8] font-semibold shrink-0">
                  @
                </span>
                <input
                  type="text"
                  value={draftUsername}
                  onChange={(e) =>
                    setDraftUsername(
                      e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, '')
                    )
                  }
                  className="w-full bg-transparent text-[calc(13.5*var(--u))] font-medium text-[#0F172A] dark:text-[#F8FAFC] outline-none select-text"
                />
                {draftUsername.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setDraftUsername('');
                    }}
                    aria-label={isId ? 'Hapus username' : 'Clear username'}
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-white dark:bg-[#334155] text-[#64748B] dark:text-[#CBD5E1] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                  >
                    <X className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]" />
                  </button>
                )}
              </div>
            </div>

            <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] flex items-center justify-between gap-[calc(10*var(--u))]">
              <div className="flex items-center gap-[calc(9*var(--u))] min-w-0">
                <Mail className="w-[calc(15*var(--u))] h-[calc(15*var(--u))] text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[calc(10.5*var(--u))] text-[#64748B] dark:text-[#94A3B8]">
                    Email
                  </p>
                  <p className="text-[calc(12.5*var(--u))] font-semibold text-[#475569] dark:text-[#CBD5E1] truncate">
                    {profileData.email}
                  </p>
                </div>
              </div>
              <Lock className="w-[calc(14*var(--u))] h-[calc(14*var(--u))] text-[#94A3B8] dark:text-[#64748B] shrink-0" />
            </div>

            <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] flex items-center justify-between gap-[calc(10*var(--u))]">
              <div className="min-w-0">
                <p className="text-[calc(10.5*var(--u))] text-[#64748B] dark:text-[#94A3B8]">
                  {isId ? 'ID Akun MyKas' : 'MyKas Account ID'}
                </p>
                <p className="text-[calc(12.5*var(--u))] font-semibold text-[#475569] dark:text-[#CBD5E1] tabular-nums">
                  {profileData.memberId}
                </p>
              </div>
              <Lock className="w-[calc(14*var(--u))] h-[calc(14*var(--u))] text-[#94A3B8] dark:text-[#64748B] shrink-0" />
            </div>

            <div className="grid grid-cols-2 gap-[calc(10*var(--u))] pt-[calc(4*var(--u))]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setIsEditInputFocused(false);
                  setPersonalDataOpen(false);
                }}
                className="h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white dark:bg-[#161E2E] text-[#730217] dark:text-[#F87171] text-[calc(13*var(--u))] font-semibold active:scale-[0.97] transition-transform"
              >
                {t.common.cancel}
              </button>

              <button
                type="submit"
                disabled={!isProfileDraftValid || savingProfile}
                className={`h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13*var(--u))] font-semibold transition-all ${
                  isProfileDraftValid && !savingProfile
                    ? 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.97]'
                    : 'bg-[#CBD5E1] dark:bg-[#334155] text-white cursor-not-allowed'
                }`}
              >
                {savingProfile ? t.common.loading : t.common.save}
              </button>
            </div>
          </form>
        </div>
      </BottomSheet>

      {/* Sheet PIN Keamanan (Aktifkan / Ubah PIN / Kunci Sekarang) */}
      <BottomSheet
        open={pinSheetOpen}
        onClose={() => {
          setIsPinInputFocused(false);
          setPinSheetOpen(false);
        }}
        title={isId ? 'PIN Keamanan' : 'Security PIN'}
      >
        <div className="space-y-[calc(14*var(--u))]">
          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] flex items-center justify-between gap-[calc(12*var(--u))]">
            <div>
              <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {isId ? 'Kunci PIN Aplikasi' : 'App PIN Lock'}
              </p>
              <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#94A3B8]">
                {isId
                  ? 'Minta 6 digit PIN saat membuka MyKas'
                  : 'Require 6-digit PIN when opening MyKas'}
              </p>
            </div>
            <ToggleSwitch
              checked={pinEnabled}
              onToggle={handleTogglePinLock}
              ariaLabel={isId ? 'Kunci PIN Aplikasi' : 'App PIN Lock'}
            />
          </div>

          <form
            ref={pinFormRef}
            onFocusCapture={() => setIsPinInputFocused(true)}
            onBlurCapture={(e) => {
              const nextTarget = e.relatedTarget as Node | null;
              if (!nextTarget || !pinFormRef.current?.contains(nextTarget)) {
                setIsPinInputFocused(false);
              }
            }}
            onSubmit={handleSaveNewPin}
            className="space-y-[calc(10*var(--u))]"
          >
            <div className="space-y-[calc(4*var(--u))]">
              <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#94A3B8]">
                {isId ? 'PIN Baru (6 Angka)' : 'New PIN (6 Digits)'}
              </label>
              <div className="px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] border border-transparent focus-within:border-[#730217] focus-within:bg-white dark:focus-within:bg-[#0F172A] transition-colors duration-[240ms] flex items-center gap-[calc(8*var(--u))]">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={newPinInput}
                  onChange={(e) => {
                    setPinSheetError('');
                    setNewPinInput(
                      e.target.value.replace(/\D/g, '').slice(0, 6)
                    );
                  }}
                  placeholder="••••••"
                  className="w-full bg-transparent text-[calc(16*var(--u))] font-bold tracking-[0.3em] text-[#0F172A] dark:text-[#F8FAFC] tabular-nums outline-none select-text"
                />
                {newPinInput.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setPinSheetError('');
                      setNewPinInput('');
                    }}
                    aria-label={isId ? 'Hapus PIN' : 'Clear PIN'}
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-white dark:bg-[#334155] text-[#64748B] dark:text-[#CBD5E1] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                  >
                    <X className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]" />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-[calc(4*var(--u))]">
              <label className="block text-[calc(11.5*var(--u))] font-medium text-[#64748B] dark:text-[#94A3B8]">
                {isId ? 'Ulangi PIN Baru' : 'Confirm New PIN'}
              </label>
              <div className="px-[calc(12*var(--u))] h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] border border-transparent focus-within:border-[#730217] focus-within:bg-white dark:focus-within:bg-[#0F172A] transition-colors duration-[240ms] flex items-center gap-[calc(8*var(--u))]">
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
                  className="w-full bg-transparent text-[calc(16*var(--u))] font-bold tracking-[0.3em] text-[#0F172A] dark:text-[#F8FAFC] tabular-nums outline-none select-text"
                />
                {confirmPinInput.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setPinSheetError('');
                      setConfirmPinInput('');
                    }}
                    aria-label={
                      isId ? 'Hapus konfirmasi PIN' : 'Clear PIN confirmation'
                    }
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] bg-white dark:bg-[#334155] text-[#64748B] dark:text-[#CBD5E1] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                  >
                    <X className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]" />
                  </button>
                )}
              </div>
            </div>

            {pinSheetError && (
              <p className="text-[calc(12*var(--u))] font-medium text-[#BF0B2C] dark:text-[#F87171]">
                {pinSheetError}
              </p>
            )}

            <button
              type="submit"
              className="w-full h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold active:scale-[0.98] transition-transform"
            >
              {isId ? 'Simpan PIN Baru' : 'Save New PIN'}
            </button>
          </form>

          {pinEnabled && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(14);
                setPinSheetOpen(false);
                onLockNow();
              }}
              className="w-full h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] text-[#730217] dark:text-[#F87171] text-[calc(12.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] active:scale-[0.98] transition-transform"
            >
              <Lock className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))]" />
              <span>{t.profil.lockApp}</span>
            </button>
          )}
        </div>
      </BottomSheet>

      {/* Sheet Ubah Kata Sandi */}
      <BottomSheet
        open={passwordSheetOpen}
        onClose={() => setPasswordSheetOpen(false)}
        title={isId ? 'Ubah Kata Sandi' : 'Change Password'}
      >
        <div className="space-y-[calc(12*var(--u))]">
          <p className="text-[calc(12.5*var(--u))] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
            {isCloudAuthenticated
              ? isId
                ? `Tautan pengaturan ulang kata sandi akan dikirim ke email terdaftar (${profileData.email}).`
                : `A password reset link will be sent to your registered email (${profileData.email}).`
              : isId
                ? 'Akun Anda saat ini menggunakan Mode Lokal. Masuk dengan akun cloud untuk mengatur kata sandi.'
                : 'Your account is currently in Local Mode. Sign in with a cloud account to manage your password.'}
          </p>

          {passwordResetSent && (
            <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#059669]/10 text-[#059669] text-[calc(12.5*var(--u))] font-medium">
              {isId
                ? 'Permintaan pengaturan ulang kata sandi telah dicatat. Periksa kotak masuk email Anda.'
                : 'Password reset request recorded. Please check your email inbox.'}
            </div>
          )}

          {isCloudAuthenticated ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic([12, 24, 12]);
                setPasswordResetSent(true);
              }}
              className="w-full h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold active:scale-[0.98] transition-transform"
            >
              {isId ? 'Kirim Tautan Ubah Sandi' : 'Send Password Reset Link'}
            </button>
          ) : (
            onRequestLogin && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(12);
                  setPasswordSheetOpen(false);
                  onRequestLogin();
                }}
                className="w-full h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold active:scale-[0.98] transition-transform"
              >
                {isId ? 'Masuk ke Akun Cloud' : 'Sign In to Cloud Account'}
              </button>
            )
          )}
        </div>
      </BottomSheet>

      {/* Sheet Perangkat Terhubung */}
      <BottomSheet
        open={devicesSheetOpen}
        onClose={() => setDevicesSheetOpen(false)}
        title={isId ? 'Perangkat Terhubung' : 'Connected Devices'}
      >
        <div className="space-y-[calc(10*var(--u))]">
          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] flex items-center justify-between gap-[calc(10*var(--u))]">
            <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
              <MonitorSmartphone className="w-[calc(19*var(--u))] h-[calc(19*var(--u))] text-[#730217] dark:text-[#F87171] shrink-0" />
              <div className="min-w-0">
                <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {isId ? 'Perangkat Saat Ini' : 'Current Device'}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#94A3B8] truncate">
                  {context.toUpperCase()} •{' '}
                  {isCloudAuthenticated
                    ? isId
                      ? 'Tersinkronisasi'
                      : 'Synced'
                    : isId
                      ? 'Penyimpanan Lokal'
                      : 'Local Storage'}
                </p>
              </div>
            </div>
            <span className="text-[calc(11*var(--u))] font-semibold text-[#059669] shrink-0">
              {isId ? 'Aktif' : 'Active'}
            </span>
          </div>
        </div>
      </BottomSheet>

      {/* Sheet Pemilih Bahasa */}
      <BottomSheet
        open={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}
        title={t.profil.selectLanguage}
      >
        <div className="pb-[calc(4*var(--u))]">
          <div className="rounded-[calc(10*var(--u))] overflow-hidden bg-[#FAFAFA] dark:bg-[#1E293B] divide-y divide-[#E2E8F0]/60 dark:divide-[#334155]/60">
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
                  className={`w-full px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[240ms] active:opacity-80 ${
                    active
                      ? 'bg-[#F1F5F9] dark:bg-[#334155]'
                      : 'bg-[#FAFAFA] dark:bg-[#1E293B]'
                  }`}
                >
                  <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
                    {showOptionFlag && (
                      <img
                        src={opt.flagSrc}
                        alt={opt.label}
                        draggable={false}
                        decoding="sync"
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
                          active
                            ? 'text-[#730217] dark:text-[#F87171]'
                            : 'text-[#0F172A] dark:text-[#F8FAFC]'
                        }`}
                      >
                        {opt.code === 'id' ? 'Indonesia' : opt.label}
                      </p>
                      <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#94A3B8] leading-tight mt-[calc(1*var(--u))]">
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

      {/* Sheet Pengaturan Notifikasi */}
      <BottomSheet
        open={notificationSheetOpen}
        onClose={() => setNotificationSheetOpen(false)}
        title={isId ? 'Pengaturan Notifikasi' : 'Notification Settings'}
      >
        <div className="space-y-[calc(8*var(--u))]">
          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] flex items-center justify-between gap-[calc(12*var(--u))]">
            <div>
              <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {isId ? 'Pengingat Catat Harian' : 'Daily Logging Reminder'}
              </p>
              <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#94A3B8]">
                {isId
                  ? 'Ingatkan untuk mencatat transaksi harian'
                  : 'Remind to log daily transactions'}
              </p>
            </div>
            <ToggleSwitch
              checked={dailyReminderEnabled}
              onToggle={() => {
                const next = !dailyReminderEnabled;
                triggerHaptic(12);
                setDailyReminderEnabled(next);
                writeContextPreference('notif_daily_reminder', next);
              }}
              ariaLabel={
                isId ? 'Pengingat Catat Harian' : 'Daily Logging Reminder'
              }
            />
          </div>

          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] flex items-center justify-between gap-[calc(12*var(--u))]">
            <div>
              <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {isId ? 'Peringatan Pos Rutin' : 'Routine Allocation Alerts'}
              </p>
              <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#94A3B8]">
                {isId
                  ? 'Beri tahu saat anggaran rutin mendekati batas'
                  : 'Notify when routine allocations near limit'}
              </p>
            </div>
            <ToggleSwitch
              checked={budgetAlertEnabled}
              onToggle={() => {
                const next = !budgetAlertEnabled;
                triggerHaptic(12);
                setBudgetAlertEnabled(next);
                writeContextPreference('notif_budget_alert', next);
              }}
              ariaLabel={
                isId ? 'Peringatan Pos Rutin' : 'Routine Allocation Alerts'
              }
            />
          </div>
        </div>
      </BottomSheet>

      {/* Sheet Pusat Bantuan */}
      <BottomSheet
        open={helpSheetOpen}
        onClose={() => setHelpSheetOpen(false)}
        title={isId ? 'Pusat Bantuan' : 'Help Center'}
      >
        <div className="space-y-[calc(8*var(--u))]">
          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] space-y-[calc(3*var(--u))]">
            <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {isId
                ? 'Bagaimana cara mencatat transaksi cepat?'
                : 'How do I log transactions quickly?'}
            </p>
            <p className="text-[calc(12*var(--u))] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {isId
                ? 'Ketuk tombol "+" merah di tengah bilah navigasi bawah untuk mencatat pemasukan, pengeluaran, atau transfer antar wallet.'
                : 'Tap the center maroon "+" button on the bottom bar to log income, expenses, or wallet transfers.'}
            </p>
          </div>

          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] space-y-[calc(3*var(--u))]">
            <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {isId
                ? 'Apakah data aman jika berganti perangkat?'
                : 'Is my data safe when switching devices?'}
            </p>
            <p className="text-[calc(12*var(--u))] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {isId
                ? 'Ya, data transaksi dan profil tersinkron otomatis ke akun cloud MyKas saat Anda masuk.'
                : 'Yes, your transactions and profile automatically sync to your MyKas cloud account when signed in.'}
            </p>
          </div>
        </div>
      </BottomSheet>

      {/* Sheet Kirim Masukan */}
      <BottomSheet
        open={feedbackSheetOpen}
        onClose={() => {
          setIsFeedbackFocused(false);
          setFeedbackSheetOpen(false);
        }}
        title={isId ? 'Kirim Masukan' : 'Send Feedback'}
      >
        {feedbackSent ? (
          <div className="space-y-[calc(12*var(--u))]">
            <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#059669]/10 text-[#059669] text-[calc(13*var(--u))] font-medium">
              {isId
                ? 'Terima kasih! Masukan Anda telah diterima untuk pengembangan MyKas.'
                : 'Thank you! Your feedback has been received to help improve MyKas.'}
            </div>
            <button
              type="button"
              onClick={() => setFeedbackSheetOpen(false)}
              className="w-full h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] text-white text-[calc(13*var(--u))] font-semibold"
            >
              {isId ? 'Selesai' : 'Done'}
            </button>
          </div>
        ) : (
          <form
            ref={feedbackFormRef}
            onFocusCapture={() => setIsFeedbackFocused(true)}
            onBlurCapture={(e) => {
              const nextTarget = e.relatedTarget as Node | null;
              if (!nextTarget || !feedbackFormRef.current?.contains(nextTarget)) {
                setIsFeedbackFocused(false);
              }
            }}
            onSubmit={(e) => {
              e.preventDefault();
              if (feedbackText.trim().length < 4) return;
              if (isFeedbackFocused) blurActiveInput();
              triggerHaptic([12, 24, 12]);
              setFeedbackSent(true);
            }}
            className="space-y-[calc(10*var(--u))]"
          >
            <textarea
              rows={4}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder={
                isId
                  ? 'Tulis saran fitur atau kendala yang Anda temui...'
                  : 'Write feature suggestions or issues you encountered...'
              }
              className="w-full p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] border border-transparent focus:border-[#730217] focus:bg-white dark:focus:bg-[#0F172A] text-[calc(13*var(--u))] text-[#0F172A] dark:text-[#F8FAFC] outline-none resize-none select-text"
            />
            <button
              type="submit"
              disabled={feedbackText.trim().length < 4}
              className={`w-full h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13*var(--u))] font-semibold transition-all ${
                feedbackText.trim().length >= 4
                  ? 'bg-[#730217] active:bg-[#BF0B2C] text-white'
                  : 'bg-[#CBD5E1] dark:bg-[#334155] text-white cursor-not-allowed'
              }`}
            >
              {isId ? 'Kirim Masukan' : 'Submit Feedback'}
            </button>
          </form>
        )}
      </BottomSheet>

      {/* Sheet Penyimpanan Data (Cadangan Data & Reset Data) */}
      <BottomSheet
        open={storageSheetOpen}
        onClose={() => {
          setConfirmResetOpen(false);
          setStorageSheetOpen(false);
        }}
        title={isId ? 'Penyimpanan Data' : 'Data Storage'}
      >
        <div className="space-y-[calc(10*var(--u))]">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="w-full p-[calc(12.5*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] flex items-center justify-between text-left active:scale-[0.985] transition-transform"
          >
            <div>
              <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {isId ? 'Cadangan Data' : 'Data Backup'}
              </p>
              <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#94A3B8]">
                {isId
                  ? 'Unduh salinan cadangan pengaturan & profil (.json)'
                  : 'Download a backup copy of settings & profile (.json)'}
              </p>
            </div>
            <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] dark:text-[#64748B] shrink-0" />
          </button>

          {backupSuccess && (
            <p className="text-[calc(12*var(--u))] font-medium text-[#059669] px-[calc(4*var(--u))]">
              {isId
                ? 'File cadangan berhasil diunduh.'
                : 'Backup file downloaded successfully.'}
            </p>
          )}

          {!confirmResetOpen ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setConfirmResetOpen(true);
              }}
              className="w-full p-[calc(12.5*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 flex items-center justify-between text-left active:scale-[0.985] transition-transform"
            >
              <div>
                <p className="text-[calc(13.5*var(--u))] font-semibold text-[#BF0B2C] dark:text-[#F87171]">
                  {isId ? 'Reset Data' : 'Reset Data'}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#BF0B2C]/80 dark:text-[#F87171]/80">
                  {isId
                    ? 'Kembalikan preferensi lokal perangkat ini ke awal'
                    : 'Reset local preferences on this device to default'}
                </p>
              </div>
              <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#BF0B2C] dark:text-[#F87171] shrink-0" />
            </button>
          ) : (
            <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 space-y-[calc(10*var(--u))]">
              <p className="text-[calc(12*var(--u))] font-semibold text-[#BF0B2C] dark:text-[#F87171] text-center">
                {isId
                  ? 'Yakin ingin mereset pengaturan lokal perangkat ini?'
                  : 'Are you sure you want to reset local settings?'}
              </p>
              <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setConfirmResetOpen(false);
                  }}
                  className="h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white dark:bg-[#161E2E] text-[#730217] dark:text-[#F87171] text-[calc(12.5*var(--u))] font-semibold active:scale-95 transition-transform"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic([15, 25, 15]);
                    writeContextPreference('pin_lock_enabled', false);
                    writeContextPreference('biometric_lock_enabled', false);
                    writeContextPreference('dark_mode_enabled', false);
                    writeContextPreference('notif_daily_reminder', true);
                    writeContextPreference('notif_budget_alert', true);
                    setPinEnabled(false);
                    setBiometricEnabled(false);
                    setDarkModeEnabled(false);
                    setDailyReminderEnabled(true);
                    setBudgetAlertEnabled(true);
                    setConfirmResetOpen(false);
                    setResetDone(true);
                  }}
                  className="h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold active:scale-95 transition-transform"
                >
                  {isId ? 'Reset' : 'Reset'}
                </button>
              </div>
            </div>
          )}

          {resetDone && (
            <p className="text-[calc(12*var(--u))] font-medium text-[#059669] px-[calc(4*var(--u))]">
              {isId
                ? 'Pengaturan lokal berhasil dikembalikan ke awal.'
                : 'Local settings have been restored to defaults.'}
            </p>
          )}
        </div>
      </BottomSheet>

      {/* Sheet Cek Pembaruan */}
      <BottomSheet
        open={updateSheetOpen}
        onClose={() => setUpdateSheetOpen(false)}
        title={isId ? 'Cek Pembaruan' : 'Check for Updates'}
      >
        <div className="space-y-[calc(12*var(--u))]">
          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] space-y-[calc(4*var(--u))]">
            <p className="text-[calc(13.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              MyKas v{latestVersion || appVersion}
            </p>
            <p className="text-[calc(12*var(--u))] text-[#64748B] dark:text-[#94A3B8]">
              {checkingUpdate
                ? isId
                  ? 'Memeriksa versi terbaru...'
                  : 'Checking for the latest version...'
                : isId
                  ? 'Aplikasi MyKas Anda sudah menggunakan versi terbaru.'
                  : 'Your MyKas app is up to date.'}
            </p>
          </div>

          <button
            type="button"
            disabled={checkingUpdate}
            onClick={() => void handleCheckUpdate()}
            className="w-full h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold disabled:opacity-60 active:scale-[0.98] transition-transform"
          >
            {checkingUpdate
              ? t.common.loading
              : isId
                ? 'Periksa Ulang'
                : 'Check Again'}
          </button>
        </div>
      </BottomSheet>

      {/* Sheet Tentang MyKas */}
      <BottomSheet
        open={aboutSheetOpen}
        onClose={() => setAboutSheetOpen(false)}
        title={isId ? 'Tentang MyKas' : 'About MyKas'}
      >
        <div className="space-y-[calc(10*var(--u))]">
          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] space-y-[calc(4*var(--u))]">
            <p className="text-[calc(14*var(--u))] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              MyKas v{appVersion}
            </p>
            <p className="text-[calc(12*var(--u))] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {isId
                ? 'Aplikasi pencatatan keuangan pribadi yang cepat, bersih, dan terintegrasi lintas perangkat.'
                : 'A fast, clean personal finance tracking app synced across your devices.'}
            </p>
          </div>

          <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] dark:bg-[#1E293B] space-y-[calc(4*var(--u))]">
            <p className="text-[calc(12.5*var(--u))] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {isId
                ? 'Privasi & Ketentuan Penggunaan'
                : 'Privacy & Terms of Use'}
            </p>
            <p className="text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {isId
                ? 'Seluruh catatan keuangan Anda bersifat pribadi, terlindungi oleh autentikasi akun, dan tidak pernah dibagikan kepada pihak ketiga.'
                : 'All of your financial records remain private, protected by account authentication, and are never shared with third parties.'}
            </p>
          </div>
        </div>
      </BottomSheet>

      {/* Sheet Konfirmasi Keluar Akun */}
      <BottomSheet
        open={logoutSheetOpen}
        onClose={() => setLogoutSheetOpen(false)}
        title={isId ? 'Keluar dari Akun?' : 'Sign Out of Account?'}
        subtitle={
          isId
            ? 'Data keuangan Anda tetap tersimpan aman di cloud Firebase.'
            : 'Your financial data remains safely stored in Firebase cloud.'
        }
      >
        <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setLogoutSheetOpen(false);
            }}
            className="h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white dark:bg-[#161E2E] text-[#730217] dark:text-[#F87171] text-[calc(13*var(--u))] font-semibold active:scale-[0.97] transition-transform"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleConfirmLogout}
            className="h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold disabled:opacity-50 active:scale-[0.97] transition-transform"
          >
            {loggingOut ? t.common.loading : isId ? 'Keluar' : 'Sign Out'}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};

export default ProfilPage;
