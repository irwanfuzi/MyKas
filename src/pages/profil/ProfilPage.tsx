import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Delete,
  Edit3,
  Fingerprint,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Info,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  MonitorSmartphone,
  Palette,
  Phone,
  RefreshCw,
  ShieldOff,
  Trash2,
  UserRound,
  Users,
  X
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import {
  pushBackGuardNow,
  useBackAction,
  useScreenBack
} from '../../lib/back';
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

export type UserGender = 'male' | 'female' | 'other';
type PinFlowStep = 'verify' | 'create' | 'confirm' | 'success';
type StackTransitionPhase =
  | 'closed'
  | 'enter-prep'
  | 'entering'
  | 'settled'
  | 'exit-prep'
  | 'exiting';

export interface UserProfileData {
  fullName: string;
  username: string;
  email: string;
  memberId: string;
  avatarDataUrl: string | null;
  phoneNumber?: string | null;
  birthDate?: string | null;
  gender?: UserGender | null;
}

export interface ProfilPageProps {
  profileData: UserProfileData;
  isCloudAuthenticated: boolean;
  onSaveProfile: (updates: {
    fullName: string;
    username: string;
    avatarUrl?: string | null;
    phoneNumber?: string | null;
    birthDate?: string | null;
    gender?: UserGender | null;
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
const PIN_LENGTH = 6;
const NAV_ENTER_MS = 400;
const NAV_EXIT_MS = 380;
const PIN_KEYPAD_KEYS = [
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

type NotifPrefKey =
  | 'notif_daily_reminder'
  | 'notif_budget_wallet'
  | 'notif_routine'
  | 'notif_goals_report'
  | 'notif_insight';

interface NotifPrefConfig {
  key: NotifPrefKey;
  title: { id: string; en: string };
  desc: { id: string; en: string };
}

const NOTIF_PREF_ITEMS: ReadonlyArray<NotifPrefConfig> = [
  {
    key: 'notif_daily_reminder',
    title: { id: 'Pengingat Catat Harian', en: 'Daily Logging Reminder' },
    desc: {
      id: 'Ingatkan pukul 17.00 jika hari ini belum mencatat',
      en: "Remind at 5:00 PM if you haven't logged today"
    }
  },
  {
    key: 'notif_budget_wallet',
    title: { id: 'Anggaran & Saldo Wallet', en: 'Budget & Wallet Balance' },
    desc: {
      id: 'Peringatan batas anggaran, laju belanja, & saldo menipis',
      en: 'Budget limits, spending pace, & low wallet alerts'
    }
  },
  {
    key: 'notif_routine',
    title: { id: 'Pos Rutin', en: 'Routine Items' },
    desc: {
      id: 'Pengingat Pos Rutin bulanan & pemakaian mendekati estimasi',
      en: 'Monthly routine reminders & near-estimate alerts'
    }
  },
  {
    key: 'notif_goals_report',
    title: {
      id: 'Target Goals & Laporan',
      en: 'Goals & Monthly Report'
    },
    desc: {
      id: 'Progres target, pengingat tenggat, & ringkasan bulanan',
      en: 'Goal milestones, deadline alerts, & monthly summary'
    }
  },
  {
    key: 'notif_insight',
    title: { id: 'Wawasan Keuangan', en: 'Financial Insights' },
    desc: {
      id: 'Lonjakan pengeluaran mingguan/bulanan & surplus arus kas',
      en: 'Weekly/monthly spending spikes & cash flow surplus'
    }
  }
];

const DEFAULT_NOTIF_PREFS: Record<NotifPrefKey, boolean> = {
  notif_daily_reminder: true,
  notif_budget_wallet: true,
  notif_routine: true,
  notif_goals_report: true,
  notif_insight: true
};

const GENDER_OPTIONS: ReadonlyArray<{
  value: UserGender;
  label: { id: string; en: string };
}> = [
  { value: 'male', label: { id: 'Laki-laki', en: 'Male' } },
  { value: 'female', label: { id: 'Perempuan', en: 'Female' } },
  { value: 'other', label: { id: 'Lainnya', en: 'Other' } }
];

const WEEKDAY_LABELS: Record<'id' | 'en', ReadonlyArray<string>> = {
  id: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
};

const MONTH_NAMES: Record<'id' | 'en', ReadonlyArray<string>> = {
  id: [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember'
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ]
};

const HEADER_BACK_BTN_CLS =
  'p-[calc(3*var(--u))] -ml-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0';

function formatNameTitleCase(raw: string): string {
  if (!raw) return '';
  return raw.replace(
    /(^|\s)([a-zÀ-ÖØ-öø-ÿ])/g,
    (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`
  );
}

function toDateISO(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseDateISO(
  dateISO: string
): { year: number; month: number; day: number } | null {
  if (!dateISO) return null;
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return null;
  return { year: y, month: m - 1, day: d };
}

function formatBirthDateDisplay(
  dateISO: string,
  lang: 'id' | 'en'
): string {
  const parsed = parseDateISO(dateISO);
  if (!parsed) return '';
  const dt = new Date(parsed.year, parsed.month, parsed.day);
  if (Number.isNaN(dt.getTime())) return dateISO;
  const monthShort = dt
    .toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', { month: 'short' })
    .replace('.', '')
    .slice(0, 3);
  const cleanMonth = monthShort
    ? `${monthShort.charAt(0).toUpperCase()}${monthShort.slice(1).toLowerCase()}`
    : '';
  return `${parsed.day} ${cleanMonth} ${parsed.year}`;
}

function compressAvatarDataUrl(rawDataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 360;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function readInitialNotifPrefs(): Record<NotifPrefKey, boolean> {
  const legacyBudgetAlert = readContextPreference<boolean>(
    'notif_budget_alert',
    true
  );
  return {
    notif_daily_reminder: readContextPreference<boolean>(
      'notif_daily_reminder',
      true
    ),
    notif_budget_wallet: readContextPreference<boolean>(
      'notif_budget_wallet',
      legacyBudgetAlert
    ),
    notif_routine: readContextPreference<boolean>(
      'notif_routine',
      legacyBudgetAlert
    ),
    notif_goals_report: readContextPreference<boolean>(
      'notif_goals_report',
      true
    ),
    notif_insight: readContextPreference<boolean>('notif_insight', true)
  };
}

function emitNotifPrefChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mykas:notif-pref-change'));
  }
}

/**
 * Helper transisi Native Stack (Double-rAF + Layout Flush GPU Transition) khusus Mobile + PWA
 * agar portal sub-halaman penuh di Profil (Edit Profil & PIN Keamanan) meluncur 60fps
 * tanpa frame drop, seragam dengan transisi sub-halaman di App.tsx.
 */
function useNativeStackTransition(open: boolean, enabled: boolean) {
  const [phase, setPhase] = useState<StackTransitionPhase>(
    open ? 'settled' : 'closed'
  );
  const phaseRef = useRef<StackTransitionPhase>(phase);
  phaseRef.current = phase;

  const panelRef = useRef<HTMLDivElement | null>(null);
  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearSchedulers = useCallback(() => {
    if (raf1Ref.current !== null) {
      window.cancelAnimationFrame(raf1Ref.current);
      raf1Ref.current = null;
    }
    if (raf2Ref.current !== null) {
      window.cancelAnimationFrame(raf2Ref.current);
      raf2Ref.current = null;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useLayoutEffect(() => {
    clearSchedulers();

    if (open) {
      if (!enabled) {
        setPhase('settled');
        return;
      }
      if (phaseRef.current === 'settled' || phaseRef.current === 'entering') {
        return;
      }

      setPhase('enter-prep');
      raf1Ref.current = window.requestAnimationFrame(() => {
        raf1Ref.current = null;
        void panelRef.current?.offsetWidth;
        raf2Ref.current = window.requestAnimationFrame(() => {
          raf2Ref.current = null;
          setPhase('entering');
          timerRef.current = window.setTimeout(() => {
            setPhase('settled');
            timerRef.current = null;
          }, NAV_ENTER_MS);
        });
      });
      return;
    }

    if (phaseRef.current === 'closed') return;

    if (!enabled) {
      setPhase('closed');
      return;
    }

    setPhase('exit-prep');
    raf1Ref.current = window.requestAnimationFrame(() => {
      raf1Ref.current = null;
      void panelRef.current?.offsetWidth;
      raf2Ref.current = window.requestAnimationFrame(() => {
        raf2Ref.current = null;
        setPhase('exiting');
        timerRef.current = window.setTimeout(() => {
          setPhase('closed');
          timerRef.current = null;
        }, NAV_EXIT_MS);
      });
    });
  }, [open, enabled, clearSchedulers]);

  useEffect(() => clearSchedulers, [clearSchedulers]);

  const isMounted = phase !== 'closed';
  const isExiting = phase === 'exit-prep' || phase === 'exiting';
  const showScrim =
    enabled &&
    (phase === 'enter-prep' ||
      phase === 'entering' ||
      phase === 'exit-prep' ||
      phase === 'exiting');

  const panelClass = !enabled
    ? ''
    : phase === 'entering'
      ? 'mk-nav-front-in'
      : phase === 'exiting'
        ? 'mk-nav-front-out pointer-events-none'
        : phase === 'exit-prep'
          ? 'pointer-events-none'
          : '';

  const panelStyle: React.CSSProperties | undefined = !enabled
    ? undefined
    : phase === 'enter-prep' || phase === 'exiting'
      ? {
          transform: 'translate3d(100%, 0, 0)',
          contain: 'layout style paint'
        }
      : phase === 'entering' || phase === 'exit-prep'
        ? {
            transform: 'translate3d(0, 0, 0)',
            contain: 'layout style paint'
          }
        : undefined;

  const scrimClass =
    phase === 'entering'
      ? 'mk-nav-scrim-in'
      : phase === 'exiting'
        ? 'mk-nav-scrim-out'
        : '';

  const scrimOpacity =
    phase === 'entering' || phase === 'exit-prep' ? 1 : 0;

  return {
    panelRef,
    isMounted,
    isExiting,
    showScrim,
    panelClass,
    panelStyle,
    scrimClass,
    scrimOpacity
  };
}

interface ToggleSwitchProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
  isDark?: boolean;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onToggle,
  ariaLabel,
  isDark = false
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={onToggle}
    className={`inline-flex items-center w-[calc(42*var(--u))] h-[calc(24*var(--u))] rounded-full p-[calc(2*var(--u))] transition-colors duration-[220ms] shrink-0 ${
      checked ? 'bg-[#730217]' : isDark ? 'bg-[#323540]' : 'bg-[#CBD5E1]/90'
    }`}
  >
    <span
      style={{
        transform: checked
          ? 'translate3d(calc(18 * var(--u)), 0, 0)'
          : 'translate3d(0, 0, 0)',
        transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)'
      }}
      className="block w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full bg-white shadow-[0_1px_2.5px_rgba(15,23,42,0.2)] will-change-transform"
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
  isDark?: boolean;
  onClick?: () => void;
}

const MenuRow: React.FC<MenuRowProps> = ({
  icon,
  label,
  rightText,
  rightNode,
  showChevron = true,
  danger = false,
  isDark = false,
  onClick
}) => {
  const iconColor = danger
    ? isDark
      ? 'text-[#F07178]'
      : 'text-[#BF0B2C]'
    : isDark
      ? 'text-[#B8BDC8]'
      : 'text-[#334155]';

  const labelColor = danger
    ? isDark
      ? 'text-[#F07178] font-semibold'
      : 'text-[#BF0B2C] font-semibold'
    : isDark
      ? 'text-[#E7E8EC] font-medium'
      : 'text-[#0F172A] font-medium';

  const content = (
    <>
      <div className="flex items-center gap-[calc(13*var(--u))] min-w-0">
        <span
          className={`w-[calc(22*var(--u))] shrink-0 flex items-center justify-center ${iconColor}`}
        >
          {icon}
        </span>
        <span
          className={`text-[calc(14*var(--u))] tracking-[-0.012em] truncate ${labelColor}`}
        >
          {label}
        </span>
      </div>

      <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
        {rightText && (
          <span
            className={`text-[calc(13*var(--u))] font-normal ${
              isDark ? 'text-[#8D94A3]' : 'text-[#64748B]'
            }`}
          >
            {rightText}
          </span>
        )}
        {rightNode}
        {showChevron && !rightNode && (
          <ChevronRight
            className={`w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))] ${
              isDark ? 'text-[#656B78]' : 'text-[#94A3B8]'
            }`}
            strokeWidth={1.9}
          />
        )}
      </div>
    </>
  );

  if (!onClick) {
    return (
      <div className="w-full px-[calc(14*var(--u))] min-h-[calc(46*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]">
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full px-[calc(14*var(--u))] min-h-[calc(46*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left transition-colors duration-[200ms] ${
        isDark ? 'active:bg-[#202229]' : 'active:bg-[#FAFAFA]'
      }`}
    >
      {content}
    </button>
  );
};

interface MenuGroupProps {
  title: string;
  isDark?: boolean;
  children: React.ReactNode;
}

const MenuGroup: React.FC<MenuGroupProps> = ({
  title,
  isDark = false,
  children
}) => (
  <section className="space-y-[calc(7*var(--u))]">
    <h2
      className={`px-[calc(2*var(--u))] text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] ${
        isDark ? 'text-[#8D94A3]' : 'text-[#64748B]'
      }`}
    >
      {title}
    </h2>
    <div
      className={`rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden divide-y ${
        isDark
          ? 'bg-[#191A20] divide-[#292B33]'
          : 'bg-white divide-[#F1F5F9]'
      }`}
    >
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

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsDesktopViewport(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isMobileTransitionEnabled =
    !isDesktopViewport &&
    context !== 'desktop-web' &&
    context !== 'mobile-desktop-mode';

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
  const [notifPrefs, setNotifPrefs] = useState<Record<NotifPrefKey, boolean>>(
    readInitialNotifPrefs
  );

  // Full-screen Edit Profil & WhatsApp-style Photo Viewer states
  const [editProfilOpen, setEditProfilOpen] = useState(false);
  const [draftName, setDraftName] = useState(() =>
    formatNameTitleCase(profileData.fullName)
  );
  const [draftPhone, setDraftPhone] = useState(profileData.phoneNumber || '');
  const [draftBirthDate, setDraftBirthDate] = useState(
    profileData.birthDate || ''
  );
  const [draftGender, setDraftGender] = useState<UserGender | ''>(
    profileData.gender || ''
  );
  const [avatarViewerOpen, setAvatarViewerOpen] = useState(false);
  const [avatarSheetOpen, setAvatarSheetOpen] = useState(false);
  const [confirmDeleteAvatarOpen, setConfirmDeleteAvatarOpen] = useState(false);
  const [deletingAvatar, setDeletingAvatar] = useState(false);
  const [birthDateSheetOpen, setBirthDateSheetOpen] = useState(false);
  const [calYear, setCalYear] = useState<number>(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState<number>(() => new Date().getMonth());
  const [calYearPickerOpen, setCalYearPickerOpen] = useState(false);
  const [genderSheetOpen, setGenderSheetOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState('');
  const [isEditInputFocused, setIsEditInputFocused] = useState(false);

  // Full-screen PIN Keamanan states (Verify -> Manage / Create -> Confirm -> Success)
  const [pinScreenOpen, setPinScreenOpen] = useState(false);
  const [pinStep, setPinStep] = useState<PinFlowStep>('create');
  const [pinIsChanging, setPinIsChanging] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [firstPinDraft, setFirstPinDraft] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinManageSheetOpen, setPinManageSheetOpen] = useState(false);

  // Transisi Native Stack (Double-rAF) untuk Edit Profil & PIN Keamanan
  const editStack = useNativeStackTransition(
    editProfilOpen,
    isMobileTransitionEnabled
  );
  const pinStack = useNativeStackTransition(
    pinScreenOpen,
    isMobileTransitionEnabled
  );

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
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const editFormRef = useRef<HTMLFormElement | null>(null);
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

  // Sinkronisasi atribut tema per konteks
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', darkModeEnabled);
      document.documentElement.dataset.theme = darkModeEnabled
        ? 'dark'
        : 'light';
    }
  }, [darkModeEnabled]);

  // Kunci scroll halaman belakang selama subpage penuh terbuka maupun sedang animasi tutup
  useEffect(() => {
    if (
      (!editStack.isMounted && !pinStack.isMounted) ||
      typeof document === 'undefined'
    ) {
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [editStack.isMounted, pinStack.isMounted]);

  const blurActiveInput = useCallback(() => {
    triggerHaptic(8);
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
    setIsEditInputFocused(false);
    setIsFeedbackFocused(false);
  }, []);

  const closeEditProfil = useCallback(() => {
    setIsEditInputFocused(false);
    setAvatarViewerOpen(false);
    setAvatarSheetOpen(false);
    setConfirmDeleteAvatarOpen(false);
    setBirthDateSheetOpen(false);
    setGenderSheetOpen(false);
    setProfileSaveError('');
    setEditProfilOpen(false);
  }, []);

  const closePinScreen = useCallback(() => {
    setPinManageSheetOpen(false);
    setPinInput('');
    setFirstPinDraft('');
    setPinError('');
    setPinScreenOpen(false);
  }, []);

  const handlePinScreenBack = useCallback(() => {
    if (pinStep === 'confirm') {
      triggerHaptic(8);
      setPinStep('create');
      setPinInput('');
      setFirstPinDraft('');
      setPinError('');
      return;
    }
    closePinScreen();
  }, [pinStep, closePinScreen]);

  // Prioritas 1: Tutup keyboard / lepas fokus input dulu
  useBackAction(
    (editProfilOpen && isEditInputFocused) ||
      (feedbackSheetOpen && isFeedbackFocused),
    blurActiveInput
  );

  // Prioritas 2: Batalkan konfirmasi inline atau tutup Full-Screen Photo Viewer
  useBackAction(
    avatarSheetOpen && confirmDeleteAvatarOpen,
    useCallback(() => setConfirmDeleteAvatarOpen(false), [])
  );
  useBackAction(
    avatarViewerOpen && !avatarSheetOpen,
    useCallback(() => setAvatarViewerOpen(false), [])
  );
  useBackAction(
    storageSheetOpen && confirmResetOpen,
    useCallback(() => setConfirmResetOpen(false), [])
  );

  // Prioritas 3 (Screen): Kembali dari layar penuh Edit Profil / PIN Keamanan
  useScreenBack(editProfilOpen, closeEditProfil);
  useScreenBack(pinScreenOpen && !pinManageSheetOpen, handlePinScreenBack);

  useEffect(() => {
    setDraftName(formatNameTitleCase(profileData.fullName));
    setDraftPhone(profileData.phoneNumber || '');
    setDraftBirthDate(profileData.birthDate || '');
    setDraftGender(profileData.gender || '');
  }, [
    profileData.fullName,
    profileData.phoneNumber,
    profileData.birthDate,
    profileData.gender
  ]);

  const handleOpenEditProfil = () => {
    triggerHaptic(10);
    setDraftName(formatNameTitleCase(profileData.fullName));
    setDraftPhone(profileData.phoneNumber || '');
    setDraftBirthDate(profileData.birthDate || '');
    setDraftGender(profileData.gender || '');
    setProfileSaveError('');
    setAvatarViewerOpen(false);
    setAvatarSheetOpen(false);
    setConfirmDeleteAvatarOpen(false);
    setIsEditInputFocused(false);
    pushBackGuardNow();
    setEditProfilOpen(true);
  };

  const handleOpenPinScreen = () => {
    triggerHaptic(10);
    setPinInput('');
    setFirstPinDraft('');
    setPinError('');
    setPinManageSheetOpen(false);
    setPinIsChanging(false);
    setPinStep(pinEnabled ? 'verify' : 'create');
    pushBackGuardNow();
    setPinScreenOpen(true);
  };

  const handlePinDigitPress = (digit: string) => {
    if (
      pinInput.length >= PIN_LENGTH ||
      pinManageSheetOpen ||
      pinStep === 'success'
    ) {
      return;
    }
    triggerHaptic(10);
    setPinError('');
    const nextVal = `${pinInput}${digit}`;
    setPinInput(nextVal);

    if (nextVal.length < PIN_LENGTH) return;

    window.setTimeout(() => {
      if (pinStep === 'verify') {
        const savedPin =
          readContextPreference<string>('app_pin_code', '') || '123456';
        if (nextVal === savedPin) {
          triggerHaptic([10, 22, 10]);
          setPinInput('');
          setPinManageSheetOpen(true);
        } else {
          triggerHaptic([25, 35, 25]);
          setPinError(
            isId
              ? 'PIN tidak sesuai. Silakan coba lagi.'
              : 'Incorrect PIN. Please try again.'
          );
          setPinInput('');
        }
        return;
      }

      if (pinStep === 'create') {
        setFirstPinDraft(nextVal);
        setPinInput('');
        setPinStep('confirm');
        return;
      }

      if (pinStep === 'confirm') {
        if (nextVal === firstPinDraft) {
          triggerHaptic([12, 28, 14]);
          writeContextPreference('app_pin_code', nextVal);
          writeContextPreference('pin_lock_enabled', true);
          setPinEnabled(true);
          setPinInput('');
          setFirstPinDraft('');
          setPinError('');
          setPinStep('success');
        } else {
          triggerHaptic([25, 35, 25]);
          setPinError(
            isId
              ? 'Konfirmasi PIN tidak cocok. Ulangi lagi.'
              : 'PIN confirmation does not match. Try again.'
          );
          setPinInput('');
        }
      }
    }, 110);
  };

  const handlePinBackspace = () => {
    if (
      pinInput.length === 0 ||
      pinManageSheetOpen ||
      pinStep === 'success'
    ) {
      return;
    }
    triggerHaptic(8);
    setPinError('');
    setPinInput((prev) => prev.slice(0, -1));
  };

  const handleOpenBirthDatePicker = () => {
    triggerHaptic(8);
    if (isEditInputFocused) blurActiveInput();
    const parsed = parseDateISO(draftBirthDate);
    if (parsed) {
      setCalYear(parsed.year);
      setCalMonth(parsed.month);
    } else {
      const now = new Date();
      setCalYear(now.getFullYear() - 25);
      setCalMonth(now.getMonth());
    }
    setCalYearPickerOpen(false);
    setBirthDateSheetOpen(true);
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        try {
          const compressed = await compressAvatarDataUrl(reader.result);
          triggerHaptic([10, 25, 10]);
          setAvatarSheetOpen(false);
          setProfileSaveError('');
          await onSaveProfile({
            fullName: formatNameTitleCase(profileData.fullName.trim()),
            username: profileData.username,
            avatarUrl: compressed
          });
        } catch {
          setProfileSaveError(
            isId
              ? 'Gagal memperbarui foto profil. Coba lagi.'
              : 'Failed to update profile photo. Please try again.'
          );
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDeleteAvatar = async () => {
    if (deletingAvatar) return;
    setDeletingAvatar(true);
    setProfileSaveError('');
    try {
      triggerHaptic([15, 25, 15]);
      await onSaveProfile({
        fullName: formatNameTitleCase(profileData.fullName.trim()),
        username: profileData.username,
        avatarUrl: null
      });
      setConfirmDeleteAvatarOpen(false);
      setAvatarSheetOpen(false);
      setAvatarViewerOpen(false);
    } catch {
      setProfileSaveError(
        isId
          ? 'Gagal menghapus foto profil. Periksa koneksi lalu coba lagi.'
          : 'Failed to remove profile photo. Check connection and try again.'
      );
      setConfirmDeleteAvatarOpen(false);
      setAvatarSheetOpen(false);
    } finally {
      setDeletingAvatar(false);
    }
  };

  const handleSaveProfileForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formatNameTitleCase(draftName.trim());
    if (cleanName.length < 2 || savingProfile) {
      triggerHaptic([25, 35, 25]);
      return;
    }

    if (isEditInputFocused) blurActiveInput();
    setSavingProfile(true);
    setProfileSaveError('');
    try {
      await onSaveProfile({
        fullName: cleanName,
        username: profileData.username,
        phoneNumber: draftPhone.trim() || null,
        birthDate: draftBirthDate.trim() || null,
        gender: draftGender || null
      });
      triggerHaptic([12, 25, 12]);
      setEditProfilOpen(false);
    } catch {
      triggerHaptic([25, 35, 25]);
      setProfileSaveError(
        isId
          ? 'Gagal menyimpan perubahan. Periksa koneksi lalu coba lagi.'
          : 'Failed to save changes. Check connection and try again.'
      );
    } finally {
      setSavingProfile(false);
    }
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

  const handleToggleNotifPref = (key: NotifPrefKey) => {
    const next = !notifPrefs[key];
    triggerHaptic(12);
    setNotifPrefs((prev) => ({ ...prev, [key]: next }));
    writeContextPreference(key, next);
    if (key === 'notif_routine') {
      writeContextPreference('notif_budget_alert', next);
    }
    emitNotifPrefChange();
  };

  const handleDownloadBackup = () => {
    triggerHaptic([12, 24, 12]);
    const payload = {
      app: 'MyKas',
      exportedAt: new Date().toISOString(),
      context,
      profile: {
        fullName: formatNameTitleCase(profileData.fullName),
        username: profileData.username,
        email: profileData.email,
        memberId: profileData.memberId,
        phoneNumber: profileData.phoneNumber ?? null,
        birthDate: profileData.birthDate ?? null,
        gender: profileData.gender ?? null
      },
      preferences: {
        language,
        pinEnabled,
        biometricEnabled,
        darkModeEnabled,
        notifications: notifPrefs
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

  // Kalender kustom MyKas (Tanggal Lahir)
  const todayISO = useMemo(() => {
    const now = new Date();
    return toDateISO(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const currentYearNow = useMemo(() => new Date().getFullYear(), []);
  const yearOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = currentYearNow; y >= 1945; y--) years.push(y);
    return years;
  }, [currentYearNow]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toDateISO(calYear, calMonth, d) });
    }
    return cells;
  }, [calYear, calMonth]);

  const stepCalendarMonth = (delta: number) => {
    triggerHaptic(6);
    const dt = new Date(calYear, calMonth + delta, 1);
    if (dt.getFullYear() > currentYearNow) return;
    setCalYear(dt.getFullYear());
    setCalMonth(dt.getMonth());
  };

  const activeLangOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language) || LANGUAGE_OPTIONS[0];
  const activeLanguageDisplay =
    language === 'id' ? 'Indonesia' : activeLangOption.label;

  const displayFullName = formatNameTitleCase(profileData.fullName);
  const isProfileDraftValid = draftName.trim().length >= 2;
  const activeGenderLabel =
    GENDER_OPTIONS.find((g) => g.value === draftGender)?.label[language] || '';
  const formattedBirthDate = formatBirthDateDisplay(draftBirthDate, language);

  const pinHeading =
    pinStep === 'verify'
      ? isId
        ? 'Masukkan PIN Keamanan'
        : 'Enter Security PIN'
      : pinStep === 'confirm'
        ? isId
          ? 'Konfirmasi PIN Keamanan'
          : 'Confirm Security PIN'
        : pinIsChanging
          ? isId
            ? 'Buat PIN Baru'
            : 'Create New PIN'
          : isId
            ? 'Buat PIN Keamanan'
            : 'Create Security PIN';

  const pinSubheading =
    pinStep === 'verify'
      ? isId
        ? 'Verifikasi PIN 6 digit Anda untuk mengubah atau menonaktifkan PIN.'
        : 'Verify your 6-digit PIN to change or disable PIN lock.'
      : pinStep === 'confirm'
        ? isId
          ? 'Masukkan kembali PIN 6 digit yang sama untuk memastikan.'
          : 'Re-enter the same 6-digit PIN to confirm.'
        : isId
          ? 'Gunakan PIN 6 digit untuk melindungi akses ke aplikasi MyKas.'
          : 'Use a 6-digit PIN to protect access to the MyKas app.';

  const isDark = darkModeEnabled;
  const iconClass = 'w-[calc(19*var(--u))] h-[calc(19*var(--u))]';
  const sheetCardClass = isDark ? 'bg-[#202229]' : 'bg-[#FAFAFA]';
  const sheetTitleClass = isDark ? 'text-[#E7E8EC]' : 'text-[#0F172A]';
  const sheetSubClass = isDark ? 'text-[#8D94A3]' : 'text-[#64748B]';
  const inputBoxClass = isDark
    ? 'bg-[#292B34] focus-within:bg-[#292B34]'
    : 'bg-[#FAFAFA] focus-within:bg-white';
  const clearBtnClass = isDark
    ? 'bg-[#323540] text-[#B8BDC8]'
    : 'bg-white text-[#64748B]';
  const outlineCancelClass = isDark
    ? 'border-[#E06A7D] bg-[#191A20] text-[#E06A7D]'
    : 'border-[#730217] bg-white text-[#730217]';
  const editFieldBoxClass = isDark
    ? 'bg-[#292B34] border-[#30333D] focus-within:border-[#E06A7D] text-[#E7E8EC]'
    : 'bg-white border-[#CBD5E1] focus-within:border-[#730217] text-[#0F172A]';
  const pinKeypadBtnClass = isDark
    ? 'h-[calc(56*var(--u))] rounded-[calc(10*var(--u))] bg-[#191A20] shadow-[0_1px_4px_rgba(0,0,0,0.22)] text-[#E7E8EC] flex items-center justify-center disabled:opacity-40 transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94] active:bg-[#323540]'
    : 'h-[calc(56*var(--u))] rounded-[calc(10*var(--u))] bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#0F172A] flex items-center justify-center disabled:opacity-40 transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94] active:bg-[#730217]/[0.06]';

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={`min-h-[calc(100dvh-110px)] flex flex-col select-none ${
        isDark ? 'bg-[#111216]' : 'bg-[#FAFAFA]'
      }`}
    >
      {/* Hidden inputs foto profil (Galeri & Kamera Langsung) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleAvatarFileChange}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleAvatarFileChange}
        className="hidden"
      />

      {/* 1. Hero Identitas Pengguna di Atas Latar Maroon (Menyatu dengan Header Profil) */}
      <section className="bg-[#730217] -mt-[2px] px-[calc(16*var(--u))] pt-[calc(12*var(--u)+2px)] pb-[calc(22*var(--u))] text-white">
        <button
          type="button"
          onClick={handleOpenEditProfil}
          className="w-full flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985]"
        >
          <div className="flex items-center gap-[calc(14*var(--u))] min-w-0">
            <div className="w-[calc(58*var(--u))] h-[calc(58*var(--u))] rounded-full overflow-hidden border-[2px] border-white/95 bg-white text-[#730217] flex items-center justify-center shrink-0">
              {profileData.avatarDataUrl ? (
                <img
                  src={profileData.avatarDataUrl}
                  alt={displayFullName}
                  decoding="sync"
                  draggable={false}
                  className="w-full h-full object-cover pointer-events-none"
                />
              ) : (
                <UserRound
                  className="w-[calc(28*var(--u))] h-[calc(28*var(--u))]"
                  strokeWidth={1.9}
                />
              )}
            </div>

            <div className="min-w-0">
              <p className="text-[calc(17*var(--u))] font-bold tracking-[-0.02em] text-white leading-tight truncate">
                {displayFullName}
              </p>
              <p className="text-[calc(12.5*var(--u))] font-normal text-white/85 truncate mt-[calc(3*var(--u))]">
                {profileData.email || `@${profileData.username}`}
              </p>
            </div>
          </div>

          <ChevronRight
            className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] text-white/90 shrink-0"
            strokeWidth={2.1}
          />
        </button>
      </section>

      {/* 2. Kanvas Melengkung dengan Kartu Non-Edge-to-Edge (Anti Subpixel Leak) */}
      <div className="relative flex-1 -mt-[1px] pt-[1px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[calc(28*var(--u))] bg-[#730217]"
        />
        <div
          className={`relative rounded-t-[calc(24*var(--u))] px-[calc(16*var(--u))] pt-[calc(18*var(--u))] pb-[calc(20*var(--u))] space-y-[calc(16*var(--u))] min-h-full ${
            isDark ? 'bg-[#111216]' : 'bg-[#FAFAFA]'
          }`}
        >
          {/* Grup Keamanan */}
          <MenuGroup title={isId ? 'Keamanan' : 'Security'} isDark={isDark}>
            <MenuRow
              isDark={isDark}
              icon={<Lock className={iconClass} strokeWidth={1.9} />}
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
              onClick={handleOpenPinScreen}
            />

            <MenuRow
              isDark={isDark}
              icon={<Fingerprint className={iconClass} strokeWidth={1.9} />}
              label={isId ? 'Biometrik' : 'Biometric'}
              showChevron={false}
              rightNode={
                <ToggleSwitch
                  isDark={isDark}
                  checked={biometricEnabled}
                  onToggle={handleToggleBiometric}
                  ariaLabel={isId ? 'Biometrik' : 'Biometric'}
                />
              }
            />

            <MenuRow
              isDark={isDark}
              icon={<KeyRound className={iconClass} strokeWidth={1.9} />}
              label={isId ? 'Ubah Kata Sandi' : 'Change Password'}
              onClick={() => {
                triggerHaptic(10);
                setPasswordResetSent(false);
                setPasswordSheetOpen(true);
              }}
            />

            <MenuRow
              isDark={isDark}
              icon={<MonitorSmartphone className={iconClass} strokeWidth={1.9} />}
              label={isId ? 'Perangkat Terhubung' : 'Connected Devices'}
              onClick={() => {
                triggerHaptic(10);
                setDevicesSheetOpen(true);
              }}
            />
          </MenuGroup>

          {/* Grup Preferensi */}
          <MenuGroup title={isId ? 'Preferensi' : 'Preferences'} isDark={isDark}>
            <MenuRow
              isDark={isDark}
              icon={<Globe className={iconClass} strokeWidth={1.9} />}
              label={isId ? 'Bahasa' : 'Language'}
              rightText={activeLanguageDisplay}
              onClick={() => {
                triggerHaptic(10);
                setLanguageSheetOpen(true);
              }}
            />

            <MenuRow
              isDark={isDark}
              icon={<Palette className={iconClass} strokeWidth={1.9} />}
              label={isId ? 'Mode Gelap' : 'Dark Mode'}
              showChevron={false}
              rightNode={
                <ToggleSwitch
                  isDark={isDark}
                  checked={darkModeEnabled}
                  onToggle={handleToggleDarkMode}
                  ariaLabel={isId ? 'Mode Gelap' : 'Dark Mode'}
                />
              }
            />

            <MenuRow
              isDark={isDark}
              icon={<Bell className={iconClass} strokeWidth={1.9} />}
              label={isId ? 'Notifikasi' : 'Notifications'}
              onClick={() => {
                triggerHaptic(10);
                setNotificationSheetOpen(true);
              }}
            />
          </MenuGroup>

          {/* Grup Bantuan */}
          <MenuGroup title={isId ? 'Bantuan' : 'Help'} isDark={isDark}>
            <MenuRow
              isDark={isDark}
              icon={<HelpCircle className={iconClass} strokeWidth={1.9} />}
              label={isId ? 'Pusat Bantuan' : 'Help Center'}
              onClick={() => {
                triggerHaptic(10);
                setHelpSheetOpen(true);
              }}
            />

            <MenuRow
              isDark={isDark}
              icon={<MessageSquare className={iconClass} strokeWidth={1.9} />}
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

          {/* Grup Lainnya */}
          <MenuGroup title={isId ? 'Lainnya' : 'More'} isDark={isDark}>
            <MenuRow
              isDark={isDark}
              icon={<Database className={iconClass} strokeWidth={1.9} />}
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
              isDark={isDark}
              icon={<RefreshCw className={iconClass} strokeWidth={1.9} />}
              label={isId ? 'Cek Pembaruan' : 'Check for Updates'}
              onClick={() => {
                setUpdateSheetOpen(true);
                void handleCheckUpdate();
              }}
            />

            <MenuRow
              isDark={isDark}
              icon={<Info className={iconClass} strokeWidth={1.9} />}
              label={isId ? 'Tentang MyKas' : 'About MyKas'}
              onClick={() => {
                triggerHaptic(10);
                setAboutSheetOpen(true);
              }}
            />

            {isCloudAuthenticated && onLogout ? (
              <MenuRow
                isDark={isDark}
                icon={<LogOut className={iconClass} strokeWidth={1.9} />}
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
                  isDark={isDark}
                  icon={<LogIn className={iconClass} strokeWidth={1.9} />}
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

          {/* Versi Aplikasi */}
          <p
            className={`text-center text-[calc(11.5*var(--u))] font-normal pt-[calc(2*var(--u))] ${
              isDark ? 'text-[#656B78]' : 'text-[#94A3B8]'
            }`}
          >
            MyKas v{appVersion}
          </p>
        </div>
      </div>

      {/* ================= FULL-SCREEN PIN KEAMANAN (PORTAL — NATIVE STACK) ================= */}
      {pinStack.isMounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {pinStack.showScrim && (
              <div
                aria-hidden="true"
                style={{ opacity: pinStack.scrimOpacity }}
                className={`fixed inset-0 z-[79] bg-black/22 pointer-events-none ${pinStack.scrimClass}`}
              />
            )}

            <div
              ref={pinStack.panelRef}
              onContextMenu={(e) => e.preventDefault()}
              aria-hidden={pinStack.isExiting}
              style={pinStack.panelStyle}
              className={`fixed inset-0 z-[80] flex justify-center overflow-x-clip select-none ${
                isDark
                  ? 'bg-[#111216]'
                  : pinStep === 'success'
                    ? 'bg-white'
                    : 'bg-[#FAFAFA]'
              } ${pinStack.panelClass}`}
            >
              <div className="w-full max-w-[680px] h-dvh flex flex-col overflow-hidden">
                {/* Header Maroon Seragam — Tombol Back Tanpa Wadah */}
                <header
                  style={{ paddingTop: 'calc(14 * var(--u) + var(--sat))' }}
                  className="shrink-0 bg-[#730217] text-white px-[calc(16*var(--u))] pb-[calc(14*var(--u))]"
                >
                  <div className="flex items-center gap-[calc(10*var(--u))] h-[calc(32*var(--u))]">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        handlePinScreenBack();
                      }}
                      aria-label={isId ? 'Kembali' : 'Back'}
                      className={HEADER_BACK_BTN_CLS}
                    >
                      <ArrowLeft
                        className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                        strokeWidth={2.2}
                      />
                    </button>
                    <h1 className="text-[calc(19*var(--u))] font-bold tracking-[-0.02em] leading-none truncate text-white">
                      {isId ? 'PIN Keamanan' : 'Security PIN'}
                    </h1>
                  </div>
                </header>

                {pinStep === 'success' ? (
                  /* Tampilan Berhasil Buat / Ubah PIN */
                  <div
                    style={{ paddingBottom: 'calc(22 * var(--u) + var(--sab))' }}
                    className={`flex-1 min-h-0 flex flex-col justify-between px-[calc(24*var(--u))] pt-[calc(24*var(--u))] ${
                      isDark ? 'bg-[#111216]' : 'bg-white'
                    }`}
                  >
                    <div className="flex-1 flex flex-col items-center justify-center text-center -mt-[calc(24*var(--u))]">
                      {/* Ilustrasi Perisai + Gembok Maroon + Centang Hijau + Kilau */}
                      <div className="relative w-[calc(118*var(--u))] h-[calc(118*var(--u))] flex items-center justify-center">
                        {/* Aksen 3 Garis Kilau di Kanan Atas */}
                        <svg
                          viewBox="0 0 32 32"
                          fill="none"
                          aria-hidden="true"
                          className="absolute -top-[calc(6*var(--u))] -right-[calc(4*var(--u))] w-[calc(30*var(--u))] h-[calc(30*var(--u))]"
                        >
                          <path
                            d="M7 11L10 3"
                            stroke={isDark ? '#E06A7D' : '#730217'}
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                          <path
                            d="M15 15L22 9"
                            stroke={isDark ? '#E06A7D' : '#730217'}
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                          <path
                            d="M19 22L28 20"
                            stroke={isDark ? '#E06A7D' : '#730217'}
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                        </svg>

                        <svg
                          viewBox="0 0 80 86"
                          fill="none"
                          aria-hidden="true"
                          className="w-[calc(104*var(--u))] h-[calc(104*var(--u))]"
                        >
                          <path
                            d="M40 4L10 16V40C10 59.5 23 75.5 40 82C57 75.5 70 59.5 70 40V16L40 4Z"
                            fill={isDark ? '#3B1720' : '#FBE9ED'}
                            stroke={isDark ? 'rgba(224,106,125,0.28)' : '#F5D4DC'}
                            strokeWidth="1.5"
                          />
                        </svg>

                        <Lock
                          className={`absolute w-[calc(44*var(--u))] h-[calc(44*var(--u))] ${
                            isDark ? 'text-[#E06A7D]' : 'text-[#730217]'
                          }`}
                          strokeWidth={2.2}
                        />

                        {/* Lencana Centang Hijau di Kanan Bawah */}
                        <span
                          className={`absolute bottom-[calc(8*var(--u))] right-[calc(6*var(--u))] w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-full bg-[#4CCB82] text-white border-[3px] flex items-center justify-center ${
                            isDark ? 'border-[#111216]' : 'border-white'
                          }`}
                        >
                          <Check
                            className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                            strokeWidth={3}
                          />
                        </span>
                      </div>

                      <h2
                        className={`mt-[calc(18*var(--u))] text-[calc(21*var(--u))] font-bold tracking-[-0.02em] ${sheetTitleClass}`}
                      >
                        {pinIsChanging
                          ? isId
                            ? 'PIN Berhasil Diubah'
                            : 'PIN Updated Successfully'
                          : isId
                            ? 'PIN Berhasil Diaktifkan'
                            : 'PIN Activated Successfully'}
                      </h2>

                      <p
                        className={`mt-[calc(8*var(--u))] text-[calc(13.5*var(--u))] leading-relaxed max-w-[calc(285*var(--u))] ${sheetSubClass}`}
                      >
                        {pinIsChanging
                          ? isId
                            ? 'PIN keamanan baru Anda telah tersimpan dan siap digunakan untuk melindungi akses ke MyKas.'
                            : 'Your new security PIN has been saved and is ready to protect access to MyKas.'
                          : isId
                            ? 'PIN keamanan Anda telah dibuat dan siap digunakan untuk melindungi akses ke MyKas.'
                            : 'Your security PIN has been created and is ready to protect access to MyKas.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        closePinScreen();
                      }}
                      className="w-full h-[calc(46*var(--u))] rounded-[calc(10*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-[transform,background-color] duration-[220ms] active:scale-[0.985]"
                    >
                      <Check
                        className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                        strokeWidth={2.6}
                      />
                      <span>{isId ? 'Selesai' : 'Done'}</span>
                    </button>
                  </div>
                ) : (
                  /* Konten Utama Input PIN & Keypad Numerik (Gaya LockScreen) */
                  <div
                    style={{ paddingBottom: 'calc(28 * var(--u) + var(--sab))' }}
                    className={`flex-1 min-h-0 flex flex-col items-center justify-between px-[calc(24*var(--u))] pt-[calc(28*var(--u))] ${
                      isDark ? 'bg-[#111216]' : 'bg-[#FAFAFA]'
                    }`}
                  >
                    {/* Bagian Atas: Perisai Gembok + Judul + 6 Kotak PIN */}
                    <div className="w-full flex flex-col items-center">
                      {/* Ikon Perisai + Gembok Maroon */}
                      <div className="relative w-[calc(92*var(--u))] h-[calc(92*var(--u))] flex items-center justify-center">
                        <svg
                          viewBox="0 0 80 86"
                          fill="none"
                          aria-hidden="true"
                          className="w-full h-full"
                        >
                          <path
                            d="M40 4L10 16V40C10 59.5 23 75.5 40 82C57 75.5 70 59.5 70 40V16L40 4Z"
                            fill={isDark ? '#3B1720' : '#FBE9ED'}
                            stroke={isDark ? 'rgba(224,106,125,0.28)' : '#F5D4DC'}
                            strokeWidth="1.5"
                          />
                        </svg>
                        <Lock
                          className={`absolute w-[calc(38*var(--u))] h-[calc(38*var(--u))] ${
                            isDark ? 'text-[#E06A7D]' : 'text-[#730217]'
                          }`}
                          strokeWidth={2.2}
                        />
                      </div>

                      <h2
                        className={`mt-[calc(12*var(--u))] text-[calc(20*var(--u))] font-bold tracking-[-0.02em] text-center ${sheetTitleClass}`}
                      >
                        {pinHeading}
                      </h2>
                      <p
                        className={`mt-[calc(6*var(--u))] text-[calc(13*var(--u))] text-center leading-relaxed max-w-[calc(280*var(--u))] ${sheetSubClass}`}
                      >
                        {pinSubheading}
                      </p>

                      {/* 6 Kotak Input PIN */}
                      <div className="mt-[calc(26*var(--u))] w-full max-w-[calc(336*var(--u))] grid grid-cols-6 gap-[calc(8*var(--u))]">
                        {Array.from({ length: PIN_LENGTH }).map((_, idx) => {
                          const isFilled = idx < pinInput.length;
                          const isActive = idx === pinInput.length;
                          const hasError = Boolean(pinError);

                          return (
                            <div
                              key={idx}
                              className={`aspect-square rounded-[calc(12*var(--u))] border-[1.75px] flex items-center justify-center transition-colors duration-200 ${
                                hasError
                                  ? isDark
                                    ? 'border-[#F07178] bg-[#191A20]'
                                    : 'border-[#BF0B2C] bg-white'
                                  : isActive
                                    ? isDark
                                      ? 'border-[#E06A7D] bg-[#191A20]'
                                      : 'border-[#730217] bg-white'
                                    : isDark
                                      ? 'border-[#30333D] bg-[#191A20]'
                                      : 'border-[#CBD5E1] bg-white'
                              }`}
                            >
                              {isFilled ? (
                                <span
                                  className={`w-[calc(12*var(--u))] h-[calc(12*var(--u))] rounded-full ${
                                    isDark ? 'bg-[#E7E8EC]' : 'bg-[#730217]'
                                  }`}
                                />
                              ) : isActive ? (
                                <span
                                  className={`w-[2px] h-[calc(22*var(--u))] rounded-full animate-pulse ${
                                    isDark ? 'bg-[#E06A7D]' : 'bg-[#730217]'
                                  }`}
                                />
                              ) : null}
                            </div>
                          );
                        })}
                      </div>

                      {/* Pesan Error */}
                      <div className="min-h-[calc(22*var(--u))] mt-[calc(10*var(--u))] flex items-center justify-center">
                        {pinError && (
                          <p className="text-[calc(12.5*var(--u))] font-medium text-[#BF0B2C] dark:text-[#F07178] text-center">
                            {pinError}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Keypad Numerik Seragam dengan LockScreen */}
                    <div className="w-full max-w-[calc(296*var(--u))]">
                      <div className="grid grid-cols-3 gap-[calc(10*var(--u))]">
                        {PIN_KEYPAD_KEYS.map((key, idx) => {
                          if (key === '') {
                            return <div key={`empty-${idx}`} />;
                          }

                          if (key === 'DEL') {
                            return (
                              <button
                                key="DEL"
                                type="button"
                                disabled={
                                  pinInput.length === 0 || pinManageSheetOpen
                                }
                                onClick={handlePinBackspace}
                                aria-label={isId ? 'Hapus digit' : 'Delete digit'}
                                className={pinKeypadBtnClass}
                              >
                                <Delete className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]" />
                              </button>
                            );
                          }

                          return (
                            <button
                              key={key}
                              type="button"
                              disabled={pinManageSheetOpen}
                              onClick={() => handlePinDigitPress(key)}
                              className={`${pinKeypadBtnClass} text-[calc(20*var(--u))] font-semibold tabular-nums`}
                            >
                              {key}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>,
          document.body
        )}

      {/* ================= FULL-SCREEN EDIT PROFIL (PORTAL — NATIVE STACK) ================= */}
      {editStack.isMounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {editStack.showScrim && (
              <div
                aria-hidden="true"
                style={{ opacity: editStack.scrimOpacity }}
                className={`fixed inset-0 z-[79] bg-black/22 pointer-events-none ${editStack.scrimClass}`}
              />
            )}

            <div
              ref={editStack.panelRef}
              onContextMenu={(e) => e.preventDefault()}
              aria-hidden={editStack.isExiting}
              style={editStack.panelStyle}
              className={`fixed inset-0 z-[80] flex justify-center overflow-x-clip select-none ${
                isDark ? 'bg-[#111216]' : 'bg-white'
              } ${editStack.panelClass}`}
            >
              <div className="w-full max-w-[680px] h-dvh flex flex-col overflow-hidden">
                {/* Header Maroon Seragam — Tombol Back Tanpa Wadah */}
                <header
                  style={{ paddingTop: 'calc(14 * var(--u) + var(--sat))' }}
                  className="shrink-0 bg-[#730217] text-white px-[calc(16*var(--u))] pb-[calc(14*var(--u))]"
                >
                  <div className="flex items-center gap-[calc(10*var(--u))] h-[calc(32*var(--u))]">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        closeEditProfil();
                      }}
                      aria-label={isId ? 'Kembali' : 'Back'}
                      className={HEADER_BACK_BTN_CLS}
                    >
                      <ArrowLeft
                        className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                        strokeWidth={2.2}
                      />
                    </button>
                    <h1 className="text-[calc(19*var(--u))] font-bold tracking-[-0.02em] leading-none truncate text-white">
                      {isId ? 'Edit Profil' : 'Edit Profile'}
                    </h1>
                  </div>
                </header>

                {/* Bahu Lengkungan Kanvas */}
                <div className="relative flex-1 min-h-0 flex flex-col -mt-[1px] pt-[1px]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-[calc(28*var(--u))] bg-[#730217]"
                  />

                  <form
                    ref={editFormRef}
                    onFocusCapture={() => setIsEditInputFocused(true)}
                    onBlurCapture={(e) => {
                      const nextTarget = e.relatedTarget as Node | null;
                      if (
                        !nextTarget ||
                        !editFormRef.current?.contains(nextTarget)
                      ) {
                        setIsEditInputFocused(false);
                      }
                    }}
                    onSubmit={handleSaveProfileForm}
                    className={`relative flex-1 min-h-0 flex flex-col rounded-t-[calc(24*var(--u))] overflow-hidden ${
                      isDark ? 'bg-[#111216]' : 'bg-white'
                    }`}
                  >
                    {/* Area Form Scrollable */}
                    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-[calc(18*var(--u))] pt-[calc(20*var(--u))] pb-[calc(16*var(--u))] space-y-[calc(18*var(--u))]">
                      {/* Avatar Bergaya Native WhatsApp */}
                      <div className="flex justify-center">
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic(10);
                              if (isEditInputFocused) blurActiveInput();
                              if (profileData.avatarDataUrl) {
                                setAvatarViewerOpen(true);
                              } else {
                                setConfirmDeleteAvatarOpen(false);
                                setAvatarSheetOpen(true);
                              }
                            }}
                            aria-label={
                              profileData.avatarDataUrl
                                ? isId
                                  ? 'Lihat foto profil'
                                  : 'View profile photo'
                                : isId
                                  ? 'Tambah foto profil'
                                  : 'Add profile photo'
                            }
                            className={`w-[calc(104*var(--u))] h-[calc(104*var(--u))] rounded-full overflow-hidden flex items-center justify-center transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
                              isDark
                                ? 'bg-[#3B1720] text-[#E06A7D]'
                                : 'bg-[#FDF2F5] text-[#730217]'
                            }`}
                          >
                            {profileData.avatarDataUrl ? (
                              <img
                                src={profileData.avatarDataUrl}
                                alt={displayFullName}
                                decoding="sync"
                                draggable={false}
                                className="w-full h-full object-cover pointer-events-none"
                              />
                            ) : (
                              <UserRound
                                className="w-[calc(46*var(--u))] h-[calc(46*var(--u))]"
                                strokeWidth={1.7}
                              />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic(10);
                              if (isEditInputFocused) blurActiveInput();
                              setConfirmDeleteAvatarOpen(false);
                              setAvatarSheetOpen(true);
                            }}
                            aria-label={
                              isId ? 'Ubah foto profil' : 'Change profile photo'
                            }
                            className={`absolute bottom-[calc(2*var(--u))] right-[calc(2*var(--u))] w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-[#730217] active:bg-[#BF0B2C] text-white border-[2.5px] flex items-center justify-center transition-transform duration-[220ms] active:scale-90 ${
                              isDark ? 'border-[#111216]' : 'border-white'
                            }`}
                          >
                            <Camera
                              className="w-[calc(16*var(--u))] h-[calc(16*var(--u))]"
                              strokeWidth={2.2}
                            />
                          </button>
                        </div>
                      </div>

                      {profileSaveError && (
                        <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 text-[#BF0B2C] dark:text-[#F07178] text-[calc(12.5*var(--u))] font-medium">
                          {profileSaveError}
                        </div>
                      )}

                      {/* Bagian 1: Informasi Akun */}
                      <section className="space-y-[calc(13*var(--u))]">
                        <h2
                          className={`text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] ${sheetSubClass}`}
                        >
                          {isId ? 'Informasi Akun' : 'Account Information'}
                        </h2>

                        {/* Nama Lengkap (Auto Kapital Awal Kata) */}
                        <div className="flex items-start gap-[calc(12*var(--u))]">
                          <UserRound
                            className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] mt-[calc(1*var(--u))] shrink-0 ${
                              isDark ? 'text-[#E06A7D]' : 'text-[#730217]'
                            }`}
                            strokeWidth={2}
                          />
                          <div className="flex-1 min-w-0 space-y-[calc(6*var(--u))]">
                            <label
                              htmlFor="mk-edit-fullname"
                              className={`block text-[calc(13.5*var(--u))] font-semibold leading-none ${sheetTitleClass}`}
                            >
                              {isId ? 'Nama Lengkap' : 'Full Name'}{' '}
                              <span className="text-[#BF0B2C] dark:text-[#F07178]">*</span>
                            </label>
                            <div
                              className={`h-[calc(44*var(--u))] px-[calc(13*var(--u))] rounded-[calc(10*var(--u))] border transition-colors duration-[220ms] flex items-center gap-[calc(8*var(--u))] ${editFieldBoxClass}`}
                            >
                              <input
                                id="mk-edit-fullname"
                                type="text"
                                autoCapitalize="words"
                                value={draftName}
                                onChange={(e) => {
                                  setProfileSaveError('');
                                  setDraftName(
                                    formatNameTitleCase(e.target.value)
                                  );
                                }}
                                placeholder={
                                  isId ? 'Masukkan nama lengkap' : 'Enter full name'
                                }
                                className={`w-full bg-transparent text-[calc(14*var(--u))] font-medium outline-none select-text ${sheetTitleClass}`}
                              />
                              {draftName.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic(8);
                                    setDraftName('');
                                  }}
                                  aria-label={isId ? 'Hapus nama' : 'Clear name'}
                                  className={`w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] flex items-center justify-center shrink-0 active:scale-90 transition-transform ${clearBtnClass}`}
                                >
                                  <X className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Email (Read-only) */}
                        <div className="flex items-start gap-[calc(12*var(--u))]">
                          <Mail
                            className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] mt-[calc(1*var(--u))] shrink-0 ${
                              isDark ? 'text-[#E06A7D]' : 'text-[#730217]'
                            }`}
                            strokeWidth={2}
                          />
                          <div className="flex-1 min-w-0 space-y-[calc(6*var(--u))]">
                            <span
                              className={`block text-[calc(13.5*var(--u))] font-semibold leading-none ${sheetTitleClass}`}
                            >
                              Email
                            </span>
                            <div
                              className={`h-[calc(44*var(--u))] px-[calc(13*var(--u))] rounded-[calc(10*var(--u))] flex items-center ${
                                isDark
                                  ? 'bg-[#202229] text-[#8D94A3]'
                                  : 'bg-[#EEF1F5] text-[#64748B]'
                              }`}
                            >
                              <span className="text-[calc(14*var(--u))] font-medium truncate">
                                {profileData.email || '-'}
                              </span>
                            </div>
                            <p
                              className={`flex items-center gap-[calc(6*var(--u))] text-[calc(11.5*var(--u))] leading-snug ${sheetSubClass}`}
                            >
                              <Info
                                className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] shrink-0"
                                strokeWidth={2}
                              />
                              <span>
                                {isId
                                  ? 'Email tidak dapat diubah di sini.'
                                  : 'Email cannot be changed here.'}
                              </span>
                            </p>
                          </div>
                        </div>
                      </section>

                      <div
                        className={`h-px ${
                          isDark ? 'bg-[#292B33]' : 'bg-[#F1F5F9]'
                        }`}
                      />

                      {/* Bagian 2: Informasi Tambahan */}
                      <section className="space-y-[calc(13*var(--u))]">
                        <h2
                          className={`text-[calc(13*var(--u))] font-semibold tracking-[-0.01em] ${sheetSubClass}`}
                        >
                          {isId
                            ? 'Informasi Tambahan'
                            : 'Additional Information'}
                        </h2>

                        {/* Nomor Telepon */}
                        <div className="flex items-start gap-[calc(12*var(--u))]">
                          <Phone
                            className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] mt-[calc(1*var(--u))] shrink-0 ${
                              isDark ? 'text-[#E06A7D]' : 'text-[#730217]'
                            }`}
                            strokeWidth={2}
                          />
                          <div className="flex-1 min-w-0 space-y-[calc(6*var(--u))]">
                            <label
                              htmlFor="mk-edit-phone"
                              className={`block text-[calc(13.5*var(--u))] font-semibold leading-none ${sheetTitleClass}`}
                            >
                              {isId ? 'Nomor Telepon' : 'Phone Number'}
                            </label>
                            <div
                              className={`h-[calc(44*var(--u))] px-[calc(13*var(--u))] rounded-[calc(10*var(--u))] border transition-colors duration-[220ms] flex items-center gap-[calc(8*var(--u))] ${editFieldBoxClass}`}
                            >
                              <input
                                id="mk-edit-phone"
                                type="tel"
                                inputMode="tel"
                                maxLength={20}
                                value={draftPhone}
                                onChange={(e) => {
                                  setProfileSaveError('');
                                  setDraftPhone(
                                    e.target.value.replace(/[^0-9+\-\s]/g, '')
                                  );
                                }}
                                placeholder="+62 812 3456 7890"
                                className={`w-full bg-transparent text-[calc(14*var(--u))] font-medium tabular-nums outline-none select-text ${sheetTitleClass}`}
                              />
                              {draftPhone.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic(8);
                                    setDraftPhone('');
                                  }}
                                  aria-label={
                                    isId ? 'Hapus nomor telepon' : 'Clear phone'
                                  }
                                  className={`w-[calc(22*var(--u))] h-[calc(22*var(--u))] rounded-[calc(6*var(--u))] flex items-center justify-center shrink-0 active:scale-90 transition-transform ${clearBtnClass}`}
                                >
                                  <X className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Tanggal Lahir (Kalender Kustom MyKas) */}
                        <div className="flex items-start gap-[calc(12*var(--u))]">
                          <Calendar
                            className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] mt-[calc(1*var(--u))] shrink-0 ${
                              isDark ? 'text-[#E06A7D]' : 'text-[#730217]'
                            }`}
                            strokeWidth={2}
                          />
                          <div className="flex-1 min-w-0 space-y-[calc(6*var(--u))]">
                            <span
                              className={`block text-[calc(13.5*var(--u))] font-semibold leading-none ${sheetTitleClass}`}
                            >
                              {isId ? 'Tanggal Lahir' : 'Date of Birth'}
                            </span>
                            <button
                              type="button"
                              onClick={handleOpenBirthDatePicker}
                              className={`w-full h-[calc(44*var(--u))] px-[calc(13*var(--u))] rounded-[calc(10*var(--u))] border transition-colors duration-[220ms] flex items-center justify-between gap-[calc(8*var(--u))] text-left ${editFieldBoxClass}`}
                            >
                              <span
                                className={`text-[calc(14*var(--u))] font-medium truncate ${
                                  formattedBirthDate
                                    ? sheetTitleClass
                                    : isDark
                                      ? 'text-[#8D94A3]'
                                      : 'text-[#94A3B8]'
                                }`}
                              >
                                {formattedBirthDate ||
                                  (isId
                                    ? 'Pilih tanggal lahir'
                                    : 'Select date of birth')}
                              </span>
                              <ChevronRight
                                className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#94A3B8] dark:text-[#656B78] shrink-0"
                                strokeWidth={2}
                              />
                            </button>
                          </div>
                        </div>

                        {/* Jenis Kelamin */}
                        <div className="flex items-start gap-[calc(12*var(--u))]">
                          <Users
                            className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] mt-[calc(1*var(--u))] shrink-0 ${
                              isDark ? 'text-[#E06A7D]' : 'text-[#730217]'
                            }`}
                            strokeWidth={2}
                          />
                          <div className="flex-1 min-w-0 space-y-[calc(6*var(--u))]">
                            <span
                              className={`block text-[calc(13.5*var(--u))] font-semibold leading-none ${sheetTitleClass}`}
                            >
                              {isId ? 'Jenis Kelamin' : 'Gender'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic(8);
                                if (isEditInputFocused) blurActiveInput();
                                setGenderSheetOpen(true);
                              }}
                              className={`w-full h-[calc(44*var(--u))] px-[calc(13*var(--u))] rounded-[calc(10*var(--u))] border transition-colors duration-[220ms] flex items-center justify-between gap-[calc(8*var(--u))] text-left ${editFieldBoxClass}`}
                            >
                              <span
                                className={`text-[calc(14*var(--u))] font-medium truncate ${
                                  activeGenderLabel
                                    ? sheetTitleClass
                                    : isDark
                                      ? 'text-[#8D94A3]'
                                      : 'text-[#94A3B8]'
                                }`}
                              >
                                {activeGenderLabel ||
                                  (isId
                                    ? 'Pilih jenis kelamin'
                                    : 'Select gender')}
                              </span>
                              <ChevronDown
                                className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] text-[#94A3B8] dark:text-[#656B78] shrink-0"
                                strokeWidth={2}
                              />
                            </button>
                          </div>
                        </div>
                      </section>
                    </div>

                    {/* Footer Tombol Simpan Perubahan */}
                    <div
                      style={{
                        paddingBottom: 'calc(16 * var(--u) + var(--sab))'
                      }}
                      className={`shrink-0 px-[calc(18*var(--u))] pt-[calc(10*var(--u))] ${
                        isDark ? 'bg-[#111216]' : 'bg-white'
                      }`}
                    >
                      <button
                        type="submit"
                        disabled={!isProfileDraftValid || savingProfile}
                        className={`w-full h-[calc(46*var(--u))] rounded-[calc(10*var(--u))] text-[calc(14.5*var(--u))] font-semibold flex items-center justify-center gap-[calc(8*var(--u))] transition-[transform,background-color] duration-[220ms] ${
                          isProfileDraftValid && !savingProfile
                            ? 'bg-[#730217] active:bg-[#BF0B2C] text-white active:scale-[0.985]'
                            : isDark
                              ? 'bg-[#323540] text-[#656B78] cursor-not-allowed'
                              : 'bg-[#CBD5E1] text-white cursor-not-allowed'
                        }`}
                      >
                        <Check
                          className="w-[calc(18*var(--u))] h-[calc(18*var(--u))]"
                          strokeWidth={2.6}
                        />
                        <span>
                          {savingProfile
                            ? t.common.loading
                            : isId
                              ? 'Simpan Perubahan'
                              : 'Save Changes'}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </>,
          document.body
        )}

      {/* ================= FULL-SCREEN PHOTO VIEWER (WHATSAPP-STYLE) ================= */}
      {avatarViewerOpen &&
        profileData.avatarDataUrl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onContextMenu={(e) => e.preventDefault()}
            className="fixed inset-0 z-[85] bg-black flex flex-col select-none"
          >
            {/* Top Bar Viewer — Tombol Back Tanpa Wadah */}
            <header
              style={{ paddingTop: 'calc(14 * var(--u) + var(--sat))' }}
              className="shrink-0 px-[calc(16*var(--u))] pb-[calc(14*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-white"
            >
              <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setAvatarViewerOpen(false);
                  }}
                  aria-label={isId ? 'Kembali' : 'Back'}
                  className={HEADER_BACK_BTN_CLS}
                >
                  <ArrowLeft
                    className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                    strokeWidth={2.2}
                  />
                </button>
                <span className="text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] truncate">
                  {isId ? 'Foto Profil' : 'Profile Photo'}
                </span>
              </div>

              <div className="flex items-center gap-[calc(4*var(--u))] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setConfirmDeleteAvatarOpen(false);
                    setAvatarSheetOpen(true);
                  }}
                  aria-label={isId ? 'Ubah foto profil' : 'Edit profile photo'}
                  className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-full active:bg-white/15 flex items-center justify-center transition-transform active:scale-90"
                >
                  <Edit3
                    className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                    strokeWidth={2}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setConfirmDeleteAvatarOpen(true);
                    setAvatarSheetOpen(true);
                  }}
                  aria-label={isId ? 'Hapus foto profil' : 'Delete profile photo'}
                  className="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-full active:bg-white/15 flex items-center justify-center transition-transform active:scale-90"
                >
                  <Trash2
                    className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]"
                    strokeWidth={2}
                  />
                </button>
              </div>
            </header>

            {/* Foto Besar di Tengah */}
            <div
              onClick={() => setAvatarViewerOpen(false)}
              className="flex-1 min-h-0 flex items-center justify-center p-[calc(12*var(--u))]"
            >
              <img
                src={profileData.avatarDataUrl}
                alt={displayFullName}
                decoding="sync"
                draggable={false}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[440px] aspect-square object-contain pointer-events-auto"
              />
            </div>
          </div>,
          document.body
        )}

      {/* ================= BOTTOM SHEETS ================= */}

      {/* Sheet Kelola PIN Keamanan (Muncul Setelah Verifikasi PIN Berhasil) */}
      <BottomSheet
        open={pinManageSheetOpen}
        onClose={() => {
          setPinManageSheetOpen(false);
          closePinScreen();
        }}
        title={isId ? 'Kelola PIN Keamanan' : 'Manage Security PIN'}
      >
        <div className="space-y-[calc(8*var(--u))] pb-[calc(4*var(--u))]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setPinManageSheetOpen(false);
              setPinIsChanging(true);
              setPinStep('create');
              setPinInput('');
              setFirstPinDraft('');
              setPinError('');
            }}
            className={`w-full px-[calc(14*var(--u))] py-[calc(12.5*var(--u))] rounded-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left active:scale-[0.985] transition-transform ${sheetCardClass}`}
          >
            <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
              <KeyRound
                className={`w-[calc(18*var(--u))] h-[calc(18*var(--u))] shrink-0 ${
                  isDark ? 'text-[#E06A7D]' : 'text-[#730217]'
                }`}
                strokeWidth={2}
              />
              <span
                className={`text-[calc(13.5*var(--u))] font-semibold ${sheetTitleClass}`}
              >
                {isId ? 'Ubah PIN Keamanan' : 'Change Security PIN'}
              </span>
            </div>
            <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] dark:text-[#656B78] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(14);
              setPinManageSheetOpen(false);
              closePinScreen();
              onLockNow();
            }}
            className={`w-full px-[calc(14*var(--u))] py-[calc(12.5*var(--u))] rounded-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] text-left active:scale-[0.985] transition-transform ${sheetCardClass}`}
          >
            <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
              <Lock
                className={`w-[calc(18*var(--u))] h-[calc(18*var(--u))] shrink-0 ${
                  isDark ? 'text-[#E06A7D]' : 'text-[#730217]'
                }`}
                strokeWidth={2}
              />
              <span
                className={`text-[calc(13.5*var(--u))] font-semibold ${sheetTitleClass}`}
              >
                {t.profil.lockApp}
              </span>
            </div>
            <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] dark:text-[#656B78] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic([12, 24, 12]);
              writeContextPreference('pin_lock_enabled', false);
              setPinEnabled(false);
              setPinManageSheetOpen(false);
              closePinScreen();
            }}
            className="w-full px-[calc(14*var(--u))] py-[calc(12.5*var(--u))] rounded-[calc(10*var(--u))] bg-[#BF0B2C]/10 dark:bg-[#3B1720] flex items-center justify-between gap-[calc(10*var(--u))] text-left active:scale-[0.985] transition-transform"
          >
            <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
              <ShieldOff
                className="w-[calc(18*var(--u))] h-[calc(18*var(--u))] text-[#BF0B2C] dark:text-[#F07178] shrink-0"
                strokeWidth={2}
              />
              <span className="text-[calc(13.5*var(--u))] font-semibold text-[#BF0B2C] dark:text-[#F07178]">
                {isId ? 'Nonaktifkan PIN Keamanan' : 'Disable Security PIN'}
              </span>
            </div>
          </button>
        </div>
      </BottomSheet>

      {/* Sheet Aksi Foto Profil (Bergaya Native WhatsApp — Kamera, Galeri, Hapus) */}
      <BottomSheet
        open={avatarSheetOpen}
        onClose={() => {
          setConfirmDeleteAvatarOpen(false);
          setAvatarSheetOpen(false);
        }}
        title={isId ? 'Foto Profil' : 'Profile Photo'}
      >
        <div className="pb-[calc(6*var(--u))]">
          {confirmDeleteAvatarOpen ? (
            <div className="p-[calc(12*var(--u))] rounded-[calc(10*var(--u))] bg-[#BF0B2C]/10 dark:bg-[#3B1720] space-y-[calc(10*var(--u))]">
              <p className="text-[calc(13*var(--u))] font-semibold text-[#BF0B2C] dark:text-[#F07178] text-center">
                {isId
                  ? 'Yakin ingin menghapus foto profil?'
                  : 'Remove your profile photo?'}
              </p>
              <div className="grid grid-cols-2 gap-[calc(8*var(--u))]">
                <button
                  type="button"
                  disabled={deletingAvatar}
                  onClick={() => {
                    triggerHaptic(8);
                    setConfirmDeleteAvatarOpen(false);
                  }}
                  className={`h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] border text-[calc(13*var(--u))] font-semibold active:scale-95 transition-transform disabled:opacity-50 ${outlineCancelClass}`}
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  disabled={deletingAvatar}
                  onClick={() => void handleDeleteAvatar()}
                  className="h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold active:scale-95 transition-transform disabled:opacity-60"
                >
                  {deletingAvatar ? t.common.loading : t.common.delete}
                </button>
              </div>
            </div>
          ) : (
            <div
              className={`grid gap-[calc(12*var(--u))] pt-[calc(4*var(--u))] ${
                profileData.avatarDataUrl ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {/* Kamera */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  cameraInputRef.current?.click();
                }}
                className="flex flex-col items-center gap-[calc(8*var(--u))] active:scale-95 transition-transform"
              >
                <span
                  className={`w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-full border flex items-center justify-center ${
                    isDark
                      ? 'border-[#30333D] bg-[#202229] text-[#E06A7D]'
                      : 'border-[#E2E8F0] bg-[#FAFAFA] text-[#730217]'
                  }`}
                >
                  <Camera
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                    strokeWidth={1.9}
                  />
                </span>
                <span
                  className={`text-[calc(12*var(--u))] font-medium leading-tight text-center ${sheetTitleClass}`}
                >
                  {isId ? 'Kamera' : 'Camera'}
                </span>
              </button>

              {/* Galeri */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  fileInputRef.current?.click();
                }}
                className="flex flex-col items-center gap-[calc(8*var(--u))] active:scale-95 transition-transform"
              >
                <span
                  className={`w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-full border flex items-center justify-center ${
                    isDark
                      ? 'border-[#30333D] bg-[#202229] text-[#E06A7D]'
                      : 'border-[#E2E8F0] bg-[#FAFAFA] text-[#730217]'
                  }`}
                >
                  <ImageIcon
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                    strokeWidth={1.9}
                  />
                </span>
                <span
                  className={`text-[calc(12*var(--u))] font-medium leading-tight text-center ${sheetTitleClass}`}
                >
                  {isId ? 'Galeri' : 'Gallery'}
                </span>
              </button>

              {/* Hapus */}
              {profileData.avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setConfirmDeleteAvatarOpen(true);
                  }}
                  className="flex flex-col items-center gap-[calc(8*var(--u))] active:scale-95 transition-transform"
                >
                  <span className="w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-full border border-[#BF0B2C]/25 dark:border-[#F07178]/25 bg-[#BF0B2C]/10 dark:bg-[#3B1720] text-[#BF0B2C] dark:text-[#F07178] flex items-center justify-center">
                    <Trash2
                      className="w-[calc(21*var(--u))] h-[calc(21*var(--u))]"
                      strokeWidth={1.9}
                    />
                  </span>
                  <span className="text-[calc(12*var(--u))] font-medium leading-tight text-center text-[#BF0B2C] dark:text-[#F07178]">
                    {isId ? 'Hapus' : 'Delete'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Sheet Kalender Kustom MyKas (Tanggal Lahir) */}
      <BottomSheet
        open={birthDateSheetOpen}
        onClose={() => {
          setCalYearPickerOpen(false);
          setBirthDateSheetOpen(false);
        }}
        title={isId ? 'Pilih Tanggal Lahir' : 'Select Date of Birth'}
      >
        <div className="space-y-[calc(12*var(--u))] pb-[calc(4*var(--u))]">
          {/* Header Bulan & Pemilih Tahun Cepat */}
          <div className="flex items-center justify-between gap-[calc(8*var(--u))]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setCalYearPickerOpen((prev) => !prev);
              }}
              className={`h-[calc(34*var(--u))] px-[calc(11*var(--u))] rounded-[calc(8*var(--u))] flex items-center gap-[calc(6*var(--u))] text-[calc(13.5*var(--u))] font-bold transition-colors active:scale-95 ${
                calYearPickerOpen
                  ? 'bg-[#730217] text-white'
                  : isDark
                    ? 'bg-[#3B1720] text-[#E06A7D]'
                    : 'bg-[#FDF2F5] text-[#730217]'
              }`}
            >
              <span>
                {MONTH_NAMES[language][calMonth]} {calYear}
              </span>
              <ChevronDown
                className={`w-[calc(15*var(--u))] h-[calc(15*var(--u))] transition-transform duration-200 ${
                  calYearPickerOpen ? 'rotate-180' : ''
                }`}
                strokeWidth={2.3}
              />
            </button>

            {!calYearPickerOpen && (
              <div className="flex items-center gap-[calc(6*var(--u))]">
                <button
                  type="button"
                  onClick={() => stepCalendarMonth(-1)}
                  aria-label={isId ? 'Bulan sebelumnya' : 'Previous month'}
                  className={`w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-center active:scale-90 transition-transform ${sheetCardClass} ${sheetTitleClass}`}
                >
                  <ChevronLeft className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                </button>
                <button
                  type="button"
                  onClick={() => stepCalendarMonth(1)}
                  aria-label={isId ? 'Bulan berikutnya' : 'Next month'}
                  className={`w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-center active:scale-90 transition-transform ${sheetCardClass} ${sheetTitleClass}`}
                >
                  <ChevronRight className="w-[calc(17*var(--u))] h-[calc(17*var(--u))]" />
                </button>
              </div>
            )}
          </div>

          {calYearPickerOpen ? (
            <div className="grid grid-cols-4 gap-[calc(6*var(--u))] max-h-[calc(232*var(--u))] overflow-y-auto pr-[calc(2*var(--u))]">
              {yearOptions.map((yr) => {
                const isSelectedYear = yr === calYear;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setCalYear(yr);
                      setCalYearPickerOpen(false);
                    }}
                    className={`h-[calc(36*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13*var(--u))] font-semibold tabular-nums transition-colors active:scale-95 ${
                      isSelectedYear
                        ? 'bg-[#730217] text-white'
                        : isDark
                          ? 'bg-[#202229] text-[#E7E8EC]'
                          : 'bg-[#FAFAFA] text-[#0F172A]'
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-[calc(6*var(--u))]">
              <div className="grid grid-cols-7 text-center">
                {WEEKDAY_LABELS[language].map((wd) => (
                  <span
                    key={wd}
                    className={`py-[calc(4*var(--u))] text-[calc(11*var(--u))] font-semibold ${sheetSubClass}`}
                  >
                    {wd}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-[calc(4*var(--u))] text-center">
                {calendarCells.map((cell, idx) => {
                  if (!cell) {
                    return <span key={`empty-${idx}`} />;
                  }
                  const isFuture = cell.iso > todayISO;
                  const isSelected = cell.iso === draftBirthDate;
                  const isToday = cell.iso === todayISO;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={isFuture}
                      onClick={() => {
                        triggerHaptic(10);
                        setProfileSaveError('');
                        setDraftBirthDate(cell.iso);
                        setBirthDateSheetOpen(false);
                      }}
                      className={`mx-auto w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full text-[calc(13*var(--u))] tabular-nums flex items-center justify-center transition-[transform,background-color] duration-150 ${
                        isFuture
                          ? isDark
                            ? 'text-[#656B78] cursor-not-allowed'
                            : 'text-[#CBD5E1] cursor-not-allowed'
                          : isSelected
                            ? 'bg-[#730217] text-white font-bold'
                            : isToday
                              ? isDark
                                ? 'bg-[#3B1720] text-[#E06A7D] font-bold active:scale-90'
                                : 'bg-[#FCECEF] text-[#730217] font-bold active:scale-90'
                              : `${sheetTitleClass} font-medium active:bg-[#F1F5F9] dark:active:bg-[#323540] active:scale-90`
                      }`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {draftBirthDate && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setDraftBirthDate('');
                setBirthDateSheetOpen(false);
              }}
              className={`w-full h-[calc(40*var(--u))] rounded-[calc(8*var(--u))] text-[calc(12.5*var(--u))] font-semibold active:scale-[0.98] transition-transform ${sheetCardClass} text-[#BF0B2C] dark:text-[#F07178]`}
            >
              {isId ? 'Hapus Tanggal Lahir' : 'Clear Date of Birth'}
            </button>
          )}
        </div>
      </BottomSheet>

      {/* Sheet Pilih Jenis Kelamin */}
      <BottomSheet
        open={genderSheetOpen}
        onClose={() => setGenderSheetOpen(false)}
        title={isId ? 'Pilih Jenis Kelamin' : 'Select Gender'}
      >
        <div className="pb-[calc(4*var(--u))]">
          <div
            className={`rounded-[calc(10*var(--u))] overflow-hidden divide-y ${
              isDark
                ? 'bg-[#202229] divide-[#292B33]'
                : 'bg-[#FAFAFA] divide-[#E2E8F0]/60'
            }`}
          >
            {GENDER_OPTIONS.map((opt) => {
              const active = draftGender === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setProfileSaveError('');
                    setDraftGender(opt.value);
                    setGenderSheetOpen(false);
                  }}
                  className={`w-full px-[calc(14*var(--u))] py-[calc(13*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-colors ${
                    active
                      ? isDark
                        ? 'bg-[#3B1720]'
                        : 'bg-[#FCECEF]'
                      : isDark
                        ? 'bg-[#202229] active:bg-[#292B34]'
                        : 'bg-[#FAFAFA] active:bg-[#F1F5F9]'
                  }`}
                >
                  <span
                    className={`text-[calc(14*var(--u))] leading-snug ${sheetTitleClass} ${
                      active ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {opt.label[language]}
                  </span>
                  <span
                    className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      active
                        ? 'bg-[#730217] text-white'
                        : isDark
                          ? 'border-[1.75px] border-[#656B78]'
                          : 'border-[1.75px] border-[#CBD5E1]'
                    }`}
                  >
                    {active && (
                      <Check
                        className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
                        strokeWidth={2.8}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </BottomSheet>

      {/* Sheet Ubah Kata Sandi */}
      <BottomSheet
        open={passwordSheetOpen}
        onClose={() => setPasswordSheetOpen(false)}
        title={isId ? 'Ubah Kata Sandi' : 'Change Password'}
      >
        <div className="space-y-[calc(12*var(--u))]">
          <p
            className={`text-[calc(12.5*var(--u))] leading-relaxed ${sheetSubClass}`}
          >
            {isCloudAuthenticated
              ? isId
                ? `Tautan pengaturan ulang kata sandi akan dikirim ke email terdaftar (${profileData.email}).`
                : `A password reset link will be sent to your registered email (${profileData.email}).`
              : isId
                ? 'Akun Anda saat ini menggunakan Mode Lokal. Masuk dengan akun cloud untuk mengatur kata sandi.'
                : 'Your account is currently in Local Mode. Sign in with a cloud account to manage your password.'}
          </p>

          {passwordResetSent && (
            <div className="p-[calc(11*var(--u))] rounded-[calc(8*var(--u))] bg-[#059669]/10 text-[#059669] dark:text-[#4CCB82] text-[calc(12.5*var(--u))] font-medium">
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
          <div
            className={`p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))] ${sheetCardClass}`}
          >
            <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
              <MonitorSmartphone
                className={`w-[calc(19*var(--u))] h-[calc(19*var(--u))] shrink-0 ${
                  isDark ? 'text-[#E06A7D]' : 'text-[#730217]'
                }`}
              />
              <div className="min-w-0">
                <p
                  className={`text-[calc(13*var(--u))] font-semibold truncate ${sheetTitleClass}`}
                >
                  {isId ? 'Perangkat Saat Ini' : 'Current Device'}
                </p>
                <p
                  className={`text-[calc(11.5*var(--u))] truncate ${sheetSubClass}`}
                >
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
            <span className="text-[calc(11*var(--u))] font-semibold text-[#059669] dark:text-[#4CCB82] shrink-0">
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
          <div
            className={`rounded-[calc(10*var(--u))] overflow-hidden divide-y ${
              isDark
                ? 'bg-[#202229] divide-[#292B33]'
                : 'bg-[#FAFAFA] divide-[#E2E8F0]/60'
            }`}
          >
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
                  className={`w-full px-[calc(14*var(--u))] py-[calc(12*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))] text-left transition-colors ${
                    active
                      ? isDark
                        ? 'bg-[#3B1720]'
                        : 'bg-[#FCECEF]'
                      : isDark
                        ? 'bg-[#202229] active:bg-[#292B34]'
                        : 'bg-[#FAFAFA] active:bg-[#F1F5F9]'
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
                        className={`text-[calc(14*var(--u))] leading-snug ${sheetTitleClass} ${
                          active ? 'font-bold' : 'font-medium'
                        }`}
                      >
                        {opt.code === 'id' ? 'Indonesia' : opt.label}
                      </p>
                      <p
                        className={`text-[calc(11.5*var(--u))] leading-tight mt-[calc(1*var(--u))] ${sheetSubClass}`}
                      >
                        {opt.nativeLabel}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`w-[calc(20*var(--u))] h-[calc(20*var(--u))] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      active
                        ? 'bg-[#730217] text-white'
                        : isDark
                          ? 'border-[1.75px] border-[#656B78]'
                          : 'border-[1.75px] border-[#CBD5E1]'
                    }`}
                  >
                    {active && (
                      <Check
                        className="w-[calc(12.5*var(--u))] h-[calc(12.5*var(--u))]"
                        strokeWidth={2.8}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </BottomSheet>

      {/* Sheet Pengaturan Notifikasi (5 Toggle Utama) */}
      <BottomSheet
        open={notificationSheetOpen}
        onClose={() => setNotificationSheetOpen(false)}
        title={isId ? 'Pengaturan Notifikasi' : 'Notification Settings'}
      >
        <div
          className={`rounded-[calc(10*var(--u))] overflow-hidden divide-y ${
            isDark
              ? 'bg-[#202229] divide-[#292B33]'
              : 'bg-[#FAFAFA] divide-[#E2E8F0]/70'
          }`}
        >
          {NOTIF_PREF_ITEMS.map((item) => (
            <div
              key={item.key}
              className="px-[calc(13*var(--u))] py-[calc(11.5*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]"
            >
              <div className="min-w-0">
                <p
                  className={`text-[calc(13.5*var(--u))] font-semibold leading-snug ${sheetTitleClass}`}
                >
                  {isId ? item.title.id : item.title.en}
                </p>
                <p
                  className={`text-[calc(11.5*var(--u))] leading-snug mt-[calc(1.5*var(--u))] ${sheetSubClass}`}
                >
                  {isId ? item.desc.id : item.desc.en}
                </p>
              </div>
              <ToggleSwitch
                isDark={isDark}
                checked={notifPrefs[item.key]}
                onToggle={() => handleToggleNotifPref(item.key)}
                ariaLabel={isId ? item.title.id : item.title.en}
              />
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* Sheet Pusat Bantuan */}
      <BottomSheet
        open={helpSheetOpen}
        onClose={() => setHelpSheetOpen(false)}
        title={isId ? 'Pusat Bantuan' : 'Help Center'}
      >
        <div className="space-y-[calc(8*var(--u))]">
          <div
            className={`p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] space-y-[calc(3*var(--u))] ${sheetCardClass}`}
          >
            <p
              className={`text-[calc(13*var(--u))] font-semibold ${sheetTitleClass}`}
            >
              {isId
                ? 'Bagaimana cara mencatat transaksi cepat?'
                : 'How do I log transactions quickly?'}
            </p>
            <p
              className={`text-[calc(12*var(--u))] leading-relaxed ${sheetSubClass}`}
            >
              {isId
                ? 'Ketuk tombol "+" merah di tengah bilah navigasi bawah untuk mencatat pemasukan, pengeluaran, atau transfer antar wallet.'
                : 'Tap the center maroon "+" button on the bottom bar to log income, expenses, or wallet transfers.'}
            </p>
          </div>

          <div
            className={`p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] space-y-[calc(3*var(--u))] ${sheetCardClass}`}
          >
            <p
              className={`text-[calc(13*var(--u))] font-semibold ${sheetTitleClass}`}
            >
              {isId
                ? 'Apakah data aman jika berganti perangkat?'
                : 'Is my data safe when switching devices?'}
            </p>
            <p
              className={`text-[calc(12*var(--u))] leading-relaxed ${sheetSubClass}`}
            >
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
            <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#059669]/10 text-[#059669] dark:text-[#4CCB82] text-[calc(13*var(--u))] font-medium">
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
              className={`w-full p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] border border-transparent focus:border-[#730217] dark:focus:border-[#E06A7D] text-[calc(13*var(--u))] outline-none resize-none select-text ${inputBoxClass} ${sheetTitleClass}`}
            />
            <button
              type="submit"
              disabled={feedbackText.trim().length < 4}
              className={`w-full h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] text-[calc(13*var(--u))] font-semibold transition-all ${
                feedbackText.trim().length >= 4
                  ? 'bg-[#730217] active:bg-[#BF0B2C] text-white'
                  : isDark
                    ? 'bg-[#323540] text-[#656B78] cursor-not-allowed'
                    : 'bg-[#CBD5E1] text-white cursor-not-allowed'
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
            className={`w-full p-[calc(12.5*var(--u))] rounded-[calc(8*var(--u))] flex items-center justify-between text-left active:scale-[0.985] transition-transform ${sheetCardClass}`}
          >
            <div>
              <p
                className={`text-[calc(13.5*var(--u))] font-semibold ${sheetTitleClass}`}
              >
                {isId ? 'Cadangan Data' : 'Data Backup'}
              </p>
              <p className={`text-[calc(11.5*var(--u))] ${sheetSubClass}`}>
                {isId
                  ? 'Unduh salinan cadangan pengaturan & profil (.json)'
                  : 'Download a backup copy of settings & profile (.json)'}
              </p>
            </div>
            <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#94A3B8] dark:text-[#656B78] shrink-0" />
          </button>

          {backupSuccess && (
            <p className="text-[calc(12*var(--u))] font-medium text-[#059669] dark:text-[#4CCB82] px-[calc(4*var(--u))]">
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
              className="w-full p-[calc(12.5*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 dark:bg-[#3B1720] flex items-center justify-between text-left active:scale-[0.985] transition-transform"
            >
              <div>
                <p className="text-[calc(13.5*var(--u))] font-semibold text-[#BF0B2C] dark:text-[#F07178]">
                  {isId ? 'Reset Data' : 'Reset Data'}
                </p>
                <p className="text-[calc(11.5*var(--u))] text-[#BF0B2C]/80 dark:text-[#F07178]/80">
                  {isId
                    ? 'Kembalikan preferensi lokal perangkat ini ke awal'
                    : 'Reset local preferences on this device to default'}
                </p>
              </div>
              <ChevronRight className="w-[calc(16*var(--u))] h-[calc(16*var(--u))] text-[#BF0B2C] dark:text-[#F07178] shrink-0" />
            </button>
          ) : (
            <div className="p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C]/10 dark:bg-[#3B1720] space-y-[calc(10*var(--u))]">
              <p className="text-[calc(12*var(--u))] font-semibold text-[#BF0B2C] dark:text-[#F07178] text-center">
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
                  className={`h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] border text-[calc(12.5*var(--u))] font-semibold active:scale-95 transition-transform ${outlineCancelClass}`}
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
                    writeContextPreference('notif_budget_alert', true);
                    (Object.keys(DEFAULT_NOTIF_PREFS) as NotifPrefKey[]).forEach(
                      (k) => writeContextPreference(k, true)
                    );
                    setPinEnabled(false);
                    setBiometricEnabled(false);
                    setDarkModeEnabled(false);
                    setNotifPrefs({ ...DEFAULT_NOTIF_PREFS });
                    emitNotifPrefChange();
                    setConfirmResetOpen(false);
                    setResetDone(true);
                  }}
                  className="h-[calc(38*var(--u))] rounded-[calc(8*var(--u))] bg-[#BF0B2C] text-white text-[calc(12.5*var(--u))] font-semibold active:scale-95 transition-transform"
                >
                  Reset
                </button>
              </div>
            </div>
          )}

          {resetDone && (
            <p className="text-[calc(12*var(--u))] font-medium text-[#059669] dark:text-[#4CCB82] px-[calc(4*var(--u))]">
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
          <div
            className={`p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] space-y-[calc(4*var(--u))] ${sheetCardClass}`}
          >
            <p
              className={`text-[calc(13.5*var(--u))] font-semibold ${sheetTitleClass}`}
            >
              MyKas v{latestVersion || appVersion}
            </p>
            <p className={`text-[calc(12*var(--u))] ${sheetSubClass}`}>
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
          <div
            className={`p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] space-y-[calc(4*var(--u))] ${sheetCardClass}`}
          >
            <p
              className={`text-[calc(14*var(--u))] font-bold ${sheetTitleClass}`}
            >
              MyKas v{appVersion}
            </p>
            <p
              className={`text-[calc(12*var(--u))] leading-relaxed ${sheetSubClass}`}
            >
              {isId
                ? 'Aplikasi pencatatan keuangan pribadi yang cepat, bersih, dan terintegrasi lintas perangkat.'
                : 'A fast, clean personal finance tracking app synced across your devices.'}
            </p>
          </div>

          <div
            className={`p-[calc(12*var(--u))] rounded-[calc(8*var(--u))] space-y-[calc(4*var(--u))] ${sheetCardClass}`}
          >
            <p
              className={`text-[calc(12.5*var(--u))] font-semibold ${sheetTitleClass}`}
            >
              {isId
                ? 'Privasi & Ketentuan Penggunaan'
                : 'Privacy & Terms of Use'}
            </p>
            <p
              className={`text-[calc(11.5*var(--u))] leading-relaxed ${sheetSubClass}`}
            >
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
            className={`h-[calc(42*var(--u))] rounded-[calc(8*var(--u))] border text-[calc(13*var(--u))] font-semibold active:scale-[0.97] transition-transform ${outlineCancelClass}`}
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
