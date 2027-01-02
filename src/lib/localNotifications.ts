import { Capacitor } from '@capacitor/core';
import {
  Channel,
  LocalNotifications,
  LocalNotificationSchema
} from '@capacitor/local-notifications';
import { AppLanguage } from './language';
import {
  formatNotificationIDR,
  getDailyReminderCopy,
  isAppUpdateDedupeKey,
  NotifiableRoutineItem
} from './notifications';
import {
  FinancialGoal,
  MyKasNotification,
  MyKasNotificationCategory,
  MyKasTransaction
} from '../types/finance';

export type MyKasNotificationChannelId =
  | 'mykas_budget_v5'
  | 'mykas_reminder_v5'
  | 'mykas_goals_v5'
  | 'mykas_security_v5'
  | 'mykas_sync_v5';

export const DEFAULT_FCM_CHANNEL_ID: MyKasNotificationChannelId =
  'mykas_reminder_v5';

export interface LocalNotificationTapPayload {
  target: 'notifikasi';
  notificationId?: string;
  dedupeKey?: string;
}

export interface NotificationTogglePreferences {
  dailyReminderEnabled: boolean;
  budgetWalletEnabled: boolean;
  routineAlertEnabled: boolean;
  goalsReportEnabled: boolean;
  insightEnabled: boolean;
}

export interface OfflineSmartScheduleParams {
  lang: AppLanguage;
  transactions: MyKasTransaction[];
  routineItems?: NotifiableRoutineItem[];
  goals?: FinancialGoal[];
  dailyReminderEnabled?: boolean;
  routineAlertEnabled?: boolean;
  goalsReportEnabled?: boolean;
  dailyHour?: number;
  dailyMinute?: number;
  /** UID akun aktif untuk menyamakan pola slot acak (17:00-20:30 & 08:00-10:45) dengan server */
  uid?: string | null;
  /** True jika akun login Firebase dan FCM Token sudah aktif tersimpan */
  serverPushActive?: boolean;
  /** Status jaringan perangkat (true = online, false = offline) */
  isOnline?: boolean;
  /** Aktifkan jendela waktu acak (17:00-20:30 & 08:00-10:45) */
  useRandomWindow?: boolean;
}

const DAILY_REMINDER_ID = 900101;
const DAILY_REMINDER_ROLLING_DAYS = 7;
const APP_UPDATE_NOTIFICATION_ID = 900201;
const NOTIFIED_UPDATE_VERSION_KEY = 'mykas_notified_update_version_v1';
const PENDING_UPDATE_ACTIVE_KEY = 'mykas_pending_update_notif_active_v1';
const SCHEDULED_SMART_IDS_KEY = 'mykas_scheduled_smart_notif_ids_v1';
const SMALL_ICON_NAME = 'ic_stat_mykas';
const LARGE_ICON_NAME = 'ic_notif_large_mykas';
const CUSTOM_SOUND_NAME = 'suara_notif_mykas';
const PWA_NOTIFICATION_SOUND = '/sounds/suara_notif_mykas.wav';
const PWA_NOTIFICATION_ICON = '/images/mykas/logo/logo-baru-mykas.png';
const PWA_NOTIFICATION_BADGE = '/images/mykas/logo/ic_stat_mykas.png';
const CHANNELS_INITIALIZED_FLAG = { current: false };

// Random Window per 15 menit (selaras dengan Cloudflare Worker)
const MORNING_START_HOUR = 8;
const MORNING_SLOTS = 12; // 08:00 - 10:45
const EVENING_START_HOUR = 17;
const EVENING_SLOTS = 15; // 17:00 - 20:30

const LEGACY_ANDROID_CHANNEL_IDS: ReadonlyArray<string> = [
  'mykas_budget',
  'mykas_reminder',
  'mykas_goals',
  'mykas_security',
  'mykas_sync',
  'mykas_budget_v2',
  'mykas_reminder_v2',
  'mykas_goals_v2',
  'mykas_security_v2',
  'mykas_sync_v2',
  'mykas_budget_v3',
  'mykas_reminder_v3',
  'mykas_goals_v3',
  'mykas_security_v3',
  'mykas_sync_v3',
  'mykas_budget_v4',
  'mykas_reminder_v4',
  'mykas_goals_v4',
  'mykas_security_v4',
  'mykas_sync_v4'
];

const CATEGORY_CHANNEL_MAP: Record<
  MyKasNotificationCategory,
  MyKasNotificationChannelId
> = {
  budget: 'mykas_budget_v5',
  wallet: 'mykas_budget_v5',
  recurring_bills: 'mykas_reminder_v5',
  reminder: 'mykas_reminder_v5',
  goals: 'mykas_goals_v5',
  monthly_report: 'mykas_goals_v5',
  insight: 'mykas_goals_v5',
  security: 'mykas_security_v5',
  sync: 'mykas_sync_v5'
};

const ANDROID_CHANNELS: ReadonlyArray<Channel> = [
  {
    id: 'mykas_budget_v5',
    name: 'Peringatan Anggaran & Wallet',
    description:
      'Peringatan anggaran menipis, batas kategori, dan kondisi saldo wallet.',
    importance: 4,
    visibility: 1,
    sound: CUSTOM_SOUND_NAME,
    vibration: false,
    lights: true,
    lightColor: '#730217'
  },
  {
    id: 'mykas_reminder_v5',
    name: 'Pengingat & Pos Rutin',
    description: 'Pengingat lembut pencatatan harian dan Pos Rutin.',
    importance: 4,
    visibility: 1,
    sound: CUSTOM_SOUND_NAME,
    vibration: false,
    lights: true,
    lightColor: '#730217'
  },
  {
    id: 'mykas_goals_v5',
    name: 'Target & Wawasan Keuangan',
    description:
      'Apresiasi progres target keuangan, wawasan arus kas, dan kilas balik bulanan.',
    importance: 4,
    visibility: 1,
    sound: CUSTOM_SOUND_NAME,
    vibration: false
  },
  {
    id: 'mykas_security_v5',
    name: 'Keamanan Akun',
    description:
      'Peringatan login dari perangkat baru dan aktivitas keamanan akun.',
    importance: 4,
    visibility: 1,
    sound: CUSTOM_SOUND_NAME,
    vibration: false,
    lights: true,
    lightColor: '#BF0B2C'
  },
  {
    id: 'mykas_sync_v5',
    name: 'Sinkronisasi Data',
    description: 'Status sinkronisasi data MyKas dengan cloud.',
    importance: 2,
    visibility: 0,
    vibration: false
  }
];

function isNativeLocalNotifAvailable(): boolean {
  return (
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable('LocalNotifications')
  );
}

function hashStringUnsigned(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickRandomWindowTime(
  seedUid: string,
  dateISO: string,
  jobKey: string,
  startHour: number,
  totalSlots: number
): { hour: number; minute: number } {
  const slot =
    hashStringUnsigned(`${seedUid}:${dateISO}:${jobKey}`) % totalSlots;
  const totalMinutes = startHour * 60 + slot * 15;
  return {
    hour: Math.floor(totalMinutes / 60),
    minute: totalMinutes % 60
  };
}

function formatDateISO(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatMonthYearLabel(dt: Date, lang: AppLanguage): string {
  return dt.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    month: 'long',
    year: 'numeric'
  });
}

function readStoredScheduledIds(): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SCHEDULED_SMART_IDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is number => typeof id === 'number')
      : [];
  } catch {
    return [];
  }
}

function writeStoredScheduledIds(ids: number[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SCHEDULED_SMART_IDS_KEY, JSON.stringify(ids));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

function playPwaNotificationSound(): void {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  try {
    const audio = new Audio(PWA_NOTIFICATION_SOUND);
    audio.preload = 'auto';
    void audio.play().catch(() => {
      // Abaikan jika browser memblokir autoplay audio di latar belakang
    });
  } catch {
    // Abaikan jika Audio API tidak tersedia
  }
}

/**
 * Mengecek apakah kategori notifikasi diizinkan berdasarkan 5 toggle di halaman Profil.
 * Kategori security & sync selalu aktif sebagai standar aplikasi fintech native.
 */
export function isNotificationCategoryEnabled(
  category: MyKasNotificationCategory,
  prefs: NotificationTogglePreferences
): boolean {
  switch (category) {
    case 'reminder':
      return prefs.dailyReminderEnabled;
    case 'budget':
    case 'wallet':
      return prefs.budgetWalletEnabled;
    case 'recurring_bills':
      return prefs.routineAlertEnabled;
    case 'goals':
    case 'monthly_report':
      return prefs.goalsReportEnabled;
    case 'insight':
      return prefs.insightEnabled;
    case 'security':
    case 'sync':
    default:
      return true;
  }
}

/**
 * Mengonversi dedupeKey menjadi integer positif 32-bit yang stabil
 * agar notifikasi dengan pemicu sama tidak mengganda di tray perangkat.
 */
export function hashDedupeKeyToNotificationId(dedupeKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dedupeKey.length; i++) {
    hash ^= dedupeKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positive = Math.abs(hash) % 800000000;
  return positive + 1000;
}

export function resolveNotificationChannelId(
  category: MyKasNotificationCategory
): MyKasNotificationChannelId {
  return CATEGORY_CHANNEL_MAP[category] ?? 'mykas_sync_v5';
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (
    !isNativeLocalNotifAvailable() ||
    Capacitor.getPlatform() !== 'android'
  ) {
    return;
  }
  if (CHANNELS_INITIALIZED_FLAG.current) return;

  try {
    for (const legacyId of LEGACY_ANDROID_CHANNEL_IDS) {
      try {
        await LocalNotifications.deleteChannel({ id: legacyId });
      } catch {
        // Abaikan jika channel lama belum pernah dibuat
      }
    }

    for (const channel of ANDROID_CHANNELS) {
      try {
        await LocalNotifications.createChannel(channel);
      } catch {
        // Lanjut ke channel berikutnya jika satu channel gagal dibuat
      }
    }
    CHANNELS_INITIALIZED_FLAG.current = true;
  } catch {
    // Abaikan jika perangkat tidak mendukung channel API
  }
}

export async function checkLocalNotificationPermission(): Promise<boolean> {
  if (isNativeLocalNotifAvailable()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      return status.display === 'granted';
    } catch {
      return false;
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    return window.Notification.permission === 'granted';
  }

  return false;
}

export async function requestLocalNotificationPermission(): Promise<boolean> {
  if (isNativeLocalNotifAvailable()) {
    try {
      await ensureAndroidNotificationChannels();
      const current = await LocalNotifications.checkPermissions();
      if (current.display === 'granted') return true;
      const requested = await LocalNotifications.requestPermissions();
      return requested.display === 'granted';
    } catch {
      return false;
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (window.Notification.permission === 'granted') return true;
    if (window.Notification.permission === 'denied') return false;
    try {
      const result = await window.Notification.requestPermission();
      return result === 'granted';
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Menampilkan 1 notifikasi lokal instan di tray perangkat (Android/iOS/PWA)
 * berdasarkan item MyKasNotification yang baru terbentuk.
 */
export async function dispatchLocalNotification(
  item: MyKasNotification,
  lang: AppLanguage
): Promise<void> {
  if (isAppUpdateDedupeKey(item.dedupeKey)) return;

  const granted = await checkLocalNotificationPermission();
  if (!granted) return;

  const title = item.title[lang] || item.title.id;
  const body = item.body[lang] || item.body.id;

  if (isNativeLocalNotifAvailable()) {
    try {
      await ensureAndroidNotificationChannels();
      const channelId = resolveNotificationChannelId(item.category);
      const notification: LocalNotificationSchema = {
        id: hashDedupeKeyToNotificationId(item.dedupeKey),
        title,
        body,
        channelId,
        smallIcon: SMALL_ICON_NAME,
        largeIcon: LARGE_ICON_NAME,
        iconColor: '#730217',
        sound: channelId === 'mykas_sync_v5' ? undefined : CUSTOM_SOUND_NAME,
        autoCancel: true,
        extra: {
          target: 'notifikasi',
          notificationId: item.id,
          dedupeKey: item.dedupeKey
        }
      };

      await LocalNotifications.schedule({
        notifications: [notification]
      });
    } catch {
      // Jangan blokir alur aplikasi jika penjadwalan lokal gagal
    }
    return;
  }

  // Fallback Web / PWA
  if (typeof window === 'undefined' || !('Notification' in window)) return;

  playPwaNotificationSound();

  const options: NotificationOptions = {
    body,
    tag: item.dedupeKey,
    icon: PWA_NOTIFICATION_ICON,
    badge: PWA_NOTIFICATION_BADGE,
    silent: false,
    data: {
      target: 'notifikasi',
      notificationId: item.id,
      dedupeKey: item.dedupeKey
    }
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
    new window.Notification(title, options);
  } catch {
    // Abaikan jika browser membatasi tampilan notifikasi
  }
}

/**
 * Menampilkan cukup 1 notifikasi pembaruan di status bar (tidak menumpuk dan tidak masuk NotifikasiPage).
 * Selama pembaruan belum diterapkan oleh pengguna, tidak memicu notifikasi tambahan lagi.
 */
export async function dispatchAppUpdateNotification(
  versionKey: string,
  lang: AppLanguage
): Promise<void> {
  if (!versionKey || typeof window === 'undefined') return;

  try {
    const alreadyNotifiedVersion = window.localStorage.getItem(
      NOTIFIED_UPDATE_VERSION_KEY
    );
    const hasPendingUpdateNotif =
      window.localStorage.getItem(PENDING_UPDATE_ACTIVE_KEY) === '1';

    if (alreadyNotifiedVersion === versionKey || hasPendingUpdateNotif) {
      return;
    }
  } catch {
    // Lanjut jika localStorage tidak tersedia
  }

  const granted = await checkLocalNotificationPermission();
  if (!granted) return;

  try {
    window.localStorage.setItem(NOTIFIED_UPDATE_VERSION_KEY, versionKey);
    window.localStorage.setItem(PENDING_UPDATE_ACTIVE_KEY, '1');
  } catch {
    // Abaikan jika kuota storage penuh
  }

  const title =
    lang === 'id' ? 'Ada yang baru di MyKas ✨' : 'Something new in MyKas ✨';
  const body =
    lang === 'id'
      ? 'Perbaikan & peningkatan siap dipakai. Buka MyKas dan ketuk Perbarui ya.'
      : 'Fresh improvements are ready. Open MyKas and tap Update.';

  if (isNativeLocalNotifAvailable()) {
    try {
      await ensureAndroidNotificationChannels();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: APP_UPDATE_NOTIFICATION_ID,
            title,
            body,
            channelId: 'mykas_reminder_v5',
            smallIcon: SMALL_ICON_NAME,
            largeIcon: LARGE_ICON_NAME,
            iconColor: '#730217',
            sound: CUSTOM_SOUND_NAME,
            autoCancel: true,
            extra: {
              target: 'update',
              versionKey
            }
          }
        ]
      });
    } catch {
      // Abaikan jika penjadwalan lokal gagal
    }
    return;
  }

  if (!('Notification' in window)) return;

  playPwaNotificationSound();

  const options: NotificationOptions = {
    body,
    tag: 'mykas_app_update',
    icon: PWA_NOTIFICATION_ICON,
    badge: PWA_NOTIFICATION_BADGE,
    data: {
      target: 'update',
      versionKey
    }
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
    new window.Notification(title, options);
  } catch {
    // Abaikan jika browser membatasi tampilan notifikasi
  }
}

export async function cancelAppUpdateNotification(): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(PENDING_UPDATE_ACTIVE_KEY);
    } catch {
      // Abaikan
    }
  }

  if (!isNativeLocalNotifAvailable()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: APP_UPDATE_NOTIFICATION_ID }]
    });
  } catch {
    // Abaikan
  }
}

/**
 * Membatalkan alarm lokal yang sesuai ketika push FCM dari server sudah tiba
 * agar pengguna tidak menerima notifikasi ganda untuk pemicu yang sama.
 */
export async function cancelScheduledNotificationByDedupeKey(
  dedupeKey: string
): Promise<void> {
  if (!isNativeLocalNotifAvailable() || !dedupeKey.trim()) return;

  const cleanKey = dedupeKey.trim();
  const idsToCancel: Array<{ id: number }> = [
    { id: hashDedupeKeyToNotificationId(cleanKey) }
  ];

  if (cleanKey.startsWith('daily_expense_reminder:')) {
    const targetDateISO = cleanKey.slice('daily_expense_reminder:'.length);
    const now = new Date();
    for (let offset = 0; offset < DAILY_REMINDER_ROLLING_DAYS; offset++) {
      const dt = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset
      );
      if (formatDateISO(dt) === targetDateISO) {
        idsToCancel.push({ id: DAILY_REMINDER_ID + offset });
      }
    }
  }

  try {
    await LocalNotifications.cancel({ notifications: idsToCancel });
  } catch {
    // Abaikan
  }
}

/**
 * Smart Reminder Harian bergulir 7 hari (acak antara 17:00-20:30 waktu lokal perangkat):
 * - Memakai `allowWhileIdle: true` (setAndAllowWhileIdle) agar tetap berjalan saat perangkat Doze/layar mati
 *   tanpa memerlukan izin SCHEDULE_EXACT_ALARM di Android 14/15.
 */
export async function scheduleDailyExpenseReminder(
  lang: AppLanguage,
  hasRecordedToday = false,
  hour = 17,
  minute = 0,
  options?: {
    uid?: string | null;
    useRandomWindow?: boolean;
  }
): Promise<void> {
  if (!isNativeLocalNotifAvailable()) return;

  const granted = await checkLocalNotificationPermission();
  if (!granted) return;

  const seedUid = options?.uid?.trim() || 'mykas_local_device';
  const useRandomWindow = options?.useRandomWindow !== false;

  try {
    await ensureAndroidNotificationChannels();
    await cancelDailyExpenseReminder();

    const now = new Date();
    const notifications: LocalNotificationSchema[] = [];

    for (let offset = 0; offset < DAILY_REMINDER_ROLLING_DAYS; offset++) {
      const baseDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset
      );
      const dateISO = formatDateISO(baseDate);
      const picked = useRandomWindow
        ? pickRandomWindowTime(
            seedUid,
            dateISO,
            'daily_reminder',
            EVENING_START_HOUR,
            EVENING_SLOTS
          )
        : { hour, minute };

      const target = new Date(
        baseDate.getFullYear(),
        baseDate.getMonth(),
        baseDate.getDate(),
        picked.hour,
        picked.minute,
        0,
        0
      );

      if (offset === 0 && (hasRecordedToday || target.getTime() <= now.getTime())) {
        continue;
      }

      const copy = getDailyReminderCopy(target);

      notifications.push({
        id: DAILY_REMINDER_ID + offset,
        title: copy.title[lang] || copy.title.id,
        body: copy.body[lang] || copy.body.id,
        channelId: 'mykas_reminder_v5',
        smallIcon: SMALL_ICON_NAME,
        largeIcon: LARGE_ICON_NAME,
        iconColor: '#730217',
        sound: CUSTOM_SOUND_NAME,
        autoCancel: true,
        schedule: {
          at: target,
          allowWhileIdle: true
        },
        extra: {
          target: 'notifikasi',
          dedupeKey: `daily_expense_reminder:${dateISO}`
        }
      });
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
  } catch {
    // Abaikan jika penjadwalan gagal
  }
}

export async function cancelDailyExpenseReminder(): Promise<void> {
  if (!isNativeLocalNotifAvailable()) return;
  try {
    const ids = Array.from({ length: DAILY_REMINDER_ROLLING_DAYS }, (_, idx) => ({
      id: DAILY_REMINDER_ID + idx
    }));
    await LocalNotifications.cancel({ notifications: ids });
  } catch {
    // Abaikan
  }
}

/**
 * Menjadwalkan Smart Notification berbasis waktu ke sistem OS (Android/iOS) dengan `allowWhileIdle: true`:
 * - Jika FCM push server aktif dan perangkat online (`serverPushActive && isOnline`),
 *   jadwal lokal untuk Pengingat Harian, Pos Rutin tgl 20, dan Laporan Bulanan tgl 1
 *   otomatis dibatalkan agar tidak bentrok / dobel dengan Cloudflare Worker.
 * - Jika perangkat offline atau belum memiliki FCM token, alarm lokal otomatis mengambil alih sebagai cadangan.
 * - Pengingat tenggat Goals (H-7 & H-3) tetap dijadwalkan lokal karena tidak dikirim oleh Worker.
 */
export async function syncOfflineSmartNotificationSchedules(
  params: OfflineSmartScheduleParams
): Promise<void> {
  if (!isNativeLocalNotifAvailable()) return;

  const granted = await checkLocalNotificationPermission();
  if (!granted) return;

  const {
    lang,
    transactions,
    routineItems = [],
    goals = [],
    dailyReminderEnabled = true,
    routineAlertEnabled = true,
    goalsReportEnabled = true,
    dailyHour = 17,
    dailyMinute = 0,
    uid = null,
    serverPushActive = false,
    isOnline = true,
    useRandomWindow = true
  } = params;

  const seedUid = uid?.trim() || 'mykas_local_device';
  const useLocalServerBackup = !(serverPushActive && isOnline);

  try {
    await ensureAndroidNotificationChannels();

    const now = new Date();
    const todayISO = formatDateISO(now);
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const currentPeriodKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;

    const hasRecordedToday = transactions.some((tx) => tx.dateISO === todayISO);

    // 1. Pengingat Harian (hanya lokal saat offline / tanpa FCM server)
    if (dailyReminderEnabled && useLocalServerBackup) {
      await scheduleDailyExpenseReminder(
        lang,
        hasRecordedToday,
        dailyHour,
        dailyMinute,
        { uid: seedUid, useRandomWindow }
      );
    } else {
      await cancelDailyExpenseReminder();
    }

    // Bersihkan jadwal smart sebelumnya agar bebas ghost alarm
    const prevIds = readStoredScheduledIds();
    if (prevIds.length > 0) {
      await LocalNotifications.cancel({
        notifications: prevIds.map((id) => ({ id }))
      });
    }

    const scheduled: LocalNotificationSchema[] = [];

    // 2. Pos Rutin bulanan (tgl 20, hanya lokal saat offline / tanpa FCM server)
    if (routineAlertEnabled && useLocalServerBackup && routineItems.length > 0) {
      const recordedRoutineIds = new Set(
        transactions
          .filter(
            (tx) =>
              tx.periodKey === currentPeriodKey &&
              tx.type === 'expense' &&
              Boolean(tx.routineId)
          )
          .map((tx) => tx.routineId as string)
      );

      const routineDayDate = new Date(currentYear, currentMonth - 1, 20);
      const routineDateISO = formatDateISO(routineDayDate);
      const routineSlot = useRandomWindow
        ? pickRandomWindowTime(
            seedUid,
            routineDateISO,
            'routine_reminder',
            MORNING_START_HOUR,
            MORNING_SLOTS
          )
        : { hour: 9, minute: 0 };

      const routineTarget = new Date(
        currentYear,
        currentMonth - 1,
        20,
        routineSlot.hour,
        routineSlot.minute,
        0,
        0
      );

      if (routineTarget.getTime() > now.getTime()) {
        routineItems.forEach((item, index) => {
          if (item.frequency !== 'monthly') return;
          if (recordedRoutineIds.has(item.id)) return;

          const name = item.name.trim();
          const estText = formatNotificationIDR(item.amountPerCycle);
          const dedupeKey = `routine_unrecorded:${item.id}:${currentPeriodKey}`;
          const fireAt = new Date(routineTarget.getTime() + index * 60_000);

          scheduled.push({
            id: hashDedupeKeyToNotificationId(dedupeKey),
            title:
              lang === 'id'
                ? `Waktunya cek pos ${name}`
                : `Time to check ${name}`,
            body:
              lang === 'id'
                ? `Pos rutin ${name} (${estText}) belum tercatat bulan ini. Yuk lengkapi biar pas.`
                : `Routine ${name} (${estText}) isn’t logged yet. Add it to keep your budget accurate.`,
            channelId: 'mykas_reminder_v5',
            smallIcon: SMALL_ICON_NAME,
            largeIcon: LARGE_ICON_NAME,
            iconColor: '#730217',
            sound: CUSTOM_SOUND_NAME,
            autoCancel: true,
            schedule: {
              at: fireAt,
              allowWhileIdle: true
            },
            extra: {
              target: 'notifikasi',
              dedupeKey
            }
          });
        });
      }
    }

    // 3. Risiko Tenggat Goals (H-7 & H-3 pukul 10:00 — selalu lokal karena tidak dikirim Worker)
    if (goalsReportEnabled) {
      goals.forEach((goal) => {
        if (!goal.deadlineISO || !goal.targetAmount || goal.targetAmount <= 0) {
          return;
        }
        const saved = Math.max(0, goal.savedAmount || 0);
        const ratio = saved / goal.targetAmount;
        if (ratio >= 0.75) return;

        const [dy, dm, dd] = goal.deadlineISO.split('-').map(Number);
        if (!dy || !dm || !dd) return;

        const pct = Math.min(100, Math.round(ratio * 100));
        const remainingText = formatNotificationIDR(
          Math.max(0, goal.targetAmount - saved)
        );
        const title = goal.title.trim();

        [7, 3].forEach((daysBefore) => {
          const fireAt = new Date(dy, dm - 1, dd - daysBefore, 10, 0, 0, 0);
          if (fireAt.getTime() <= now.getTime()) return;

          const dedupeKey = `goal_at_risk:${goal.id}:${currentPeriodKey}:d${daysBefore}`;
          scheduled.push({
            id: hashDedupeKeyToNotificationId(dedupeKey),
            title:
              lang === 'id'
                ? `${daysBefore} hari lagi menuju tenggat ${title}`
                : `${daysBefore} days left for ${title}`,
            body:
              lang === 'id'
                ? `Progres saat ini ${pct}% (kurang ${remainingText}). Yuk cicil sedikit demi sedikit.`
                : `Currently at ${pct}% (${remainingText} left). Small top-ups now go a long way.`,
            channelId: 'mykas_goals_v5',
            smallIcon: SMALL_ICON_NAME,
            largeIcon: LARGE_ICON_NAME,
            iconColor: '#730217',
            sound: CUSTOM_SOUND_NAME,
            autoCancel: true,
            schedule: {
              at: fireAt,
              allowWhileIdle: true
            },
            extra: {
              target: 'notifikasi',
              dedupeKey
            }
          });
        });
      });

      // 4. Laporan Bulanan (tgl 1 bulan berikutnya, hanya lokal saat offline / tanpa FCM server)
      if (useLocalServerBackup) {
        const nextMonthDay = new Date(currentYear, currentMonth, 1);
        const nextMonthDateISO = formatDateISO(nextMonthDay);
        const nextMonthPeriodKey = `${nextMonthDay.getFullYear()}-${String(
          nextMonthDay.getMonth() + 1
        ).padStart(2, '0')}`;
        const reportSlot = useRandomWindow
          ? pickRandomWindowTime(
              seedUid,
              nextMonthDateISO,
              'monthly_report',
              MORNING_START_HOUR,
              MORNING_SLOTS
            )
          : { hour: 9, minute: 0 };

        const nextMonthFirst = new Date(
          currentYear,
          currentMonth,
          1,
          reportSlot.hour,
          reportSlot.minute,
          0,
          0
        );

        if (nextMonthFirst.getTime() > now.getTime()) {
          const monthLabel = formatMonthYearLabel(now, lang);
          const dedupeKey = `monthly_report_available:${nextMonthPeriodKey}`;
          scheduled.push({
            id: hashDedupeKeyToNotificationId(dedupeKey),
            title:
              lang === 'id'
                ? `Kilas balik ${monthLabel} siap ✨`
                : `Your ${monthLabel} recap is ready ✨`,
            body:
              lang === 'id'
                ? `Intip pola keuanganmu selama ${monthLabel} di Analisis biar bulan ini makin terarah.`
                : `Explore your ${monthLabel} cash flow patterns in Analytics to plan ahead.`,
            channelId: 'mykas_goals_v5',
            smallIcon: SMALL_ICON_NAME,
            largeIcon: LARGE_ICON_NAME,
            iconColor: '#730217',
            sound: CUSTOM_SOUND_NAME,
            autoCancel: true,
            schedule: {
              at: nextMonthFirst,
              allowWhileIdle: true
            },
            extra: {
              target: 'notifikasi',
              dedupeKey
            }
          });
        }
      }
    }

    if (scheduled.length > 0) {
      await LocalNotifications.schedule({ notifications: scheduled });
      writeStoredScheduledIds(scheduled.map((n) => n.id));
    } else {
      writeStoredScheduledIds([]);
    }
  } catch {
    // Abaikan jika OS membatasi penjadwalan
  }
}

/**
 * Mendaftarkan listener saat pengguna mengetuk notifikasi lokal di tray HP
 * agar aplikasi langsung membuka halaman Notifikasi (kecuali notifikasi update
 * yang cukup membuka layar aktif tempat UpdateSnackbar tampil).
 */
export function registerLocalNotificationTapListener(
  onTap: (payload: LocalNotificationTapPayload) => void
): () => void {
  if (!isNativeLocalNotifAvailable()) {
    return () => {};
  }

  let removed = false;
  let handleRef: { remove: () => Promise<void> } | null = null;

  void LocalNotifications.addListener(
    'localNotificationActionPerformed',
    (event) => {
      if (removed) return;
      const extra = (event?.notification?.extra || {}) as Record<
        string,
        unknown
      >;
      if (extra.target === 'update') {
        return;
      }
      onTap({
        target: 'notifikasi',
        notificationId:
          typeof extra.notificationId === 'string'
            ? extra.notificationId
            : undefined,
        dedupeKey:
          typeof extra.dedupeKey === 'string' ? extra.dedupeKey : undefined
      });
    }
  )
    .then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        handleRef = handle;
      }
    })
    .catch(() => {
      // Abaikan jika listener gagal didaftarkan
    });

  return () => {
    removed = true;
    if (handleRef) {
      void handleRef.remove();
      handleRef = null;
    }
  };
}
