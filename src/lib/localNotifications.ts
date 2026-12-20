import { Capacitor } from '@capacitor/core';
import {
  Channel,
  LocalNotifications,
  LocalNotificationSchema
} from '@capacitor/local-notifications';
import { AppLanguage } from './language';
import { getDailyReminderCopy } from './notifications';
import {
  MyKasNotification,
  MyKasNotificationCategory
} from '../types/finance';

export type MyKasNotificationChannelId =
  | 'mykas_budget'
  | 'mykas_reminder'
  | 'mykas_goals'
  | 'mykas_security'
  | 'mykas_sync';

export interface LocalNotificationTapPayload {
  target: 'notifikasi';
  notificationId?: string;
  dedupeKey?: string;
}

const DAILY_REMINDER_ID = 900101;
const APP_UPDATE_NOTIFICATION_ID = 900201;
const NOTIFIED_UPDATE_VERSION_KEY = 'mykas_notified_update_version_v1';
const SMALL_ICON_NAME = 'ic_stat_mykas';
const LARGE_ICON_NAME = 'ic_notif_large_mykas';
const PWA_NOTIFICATION_ICON = '/images/mykas/logo/logo-baru-mykas.png';
const PWA_NOTIFICATION_BADGE = '/images/mykas/logo/ic_stat_mykas.png';
const CHANNELS_INITIALIZED_FLAG = { current: false };

const CATEGORY_CHANNEL_MAP: Record<
  MyKasNotificationCategory,
  MyKasNotificationChannelId
> = {
  budget: 'mykas_budget',
  wallet: 'mykas_budget',
  recurring_bills: 'mykas_reminder',
  reminder: 'mykas_reminder',
  goals: 'mykas_goals',
  monthly_report: 'mykas_goals',
  insight: 'mykas_goals',
  security: 'mykas_security',
  sync: 'mykas_sync'
};

const ANDROID_CHANNELS: ReadonlyArray<Channel> = [
  {
    id: 'mykas_budget',
    name: 'Peringatan Anggaran & Wallet',
    description:
      'Peringatan anggaran hampir habis, kritis, terlampaui, dan kondisi saldo wallet.',
    importance: 4,
    visibility: 1,
    vibration: true,
    lights: true,
    lightColor: '#730217'
  },
  {
    id: 'mykas_reminder',
    name: 'Pengingat & Pos Rutin',
    description: 'Pengingat pencatatan pengeluaran harian dan Pos Rutin.',
    importance: 3,
    visibility: 1,
    vibration: true
  },
  {
    id: 'mykas_goals',
    name: 'Target & Wawasan Keuangan',
    description:
      'Informasi pencapaian target keuangan, wawasan arus kas, dan laporan bulanan.',
    importance: 3,
    visibility: 1,
    vibration: true
  },
  {
    id: 'mykas_security',
    name: 'Keamanan Akun',
    description:
      'Peringatan login dari perangkat baru dan aktivitas keamanan akun.',
    importance: 4,
    visibility: 1,
    vibration: true,
    lights: true,
    lightColor: '#BF0B2C'
  },
  {
    id: 'mykas_sync',
    name: 'Sinkronisasi Data',
    description: 'Status sinkronisasi data MyKas dengan cloud.',
    importance: 2,
    visibility: 0,
    vibration: false
  }
];

function formatDateISO(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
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
  return CATEGORY_CHANNEL_MAP[category] ?? 'mykas_sync';
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return;
  }
  if (CHANNELS_INITIALIZED_FLAG.current) return;

  try {
    for (const channel of ANDROID_CHANNELS) {
      await LocalNotifications.createChannel(channel);
    }
    CHANNELS_INITIALIZED_FLAG.current = true;
  } catch {
    // Abaikan jika perangkat tidak mendukung channel API
  }
}

export async function checkLocalNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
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
  if (Capacitor.isNativePlatform()) {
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
  const granted = await checkLocalNotificationPermission();
  if (!granted) return;

  const title = item.title[lang] || item.title.id;
  const body = item.body[lang] || item.body.id;

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAndroidNotificationChannels();
      const notification: LocalNotificationSchema = {
        id: hashDedupeKeyToNotificationId(item.dedupeKey),
        title,
        body,
        channelId: resolveNotificationChannelId(item.category),
        smallIcon: SMALL_ICON_NAME,
        largeIcon: LARGE_ICON_NAME,
        iconColor: '#730217',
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

  const options: NotificationOptions = {
    body,
    tag: item.dedupeKey,
    icon: PWA_NOTIFICATION_ICON,
    badge: PWA_NOTIFICATION_BADGE,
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
 * Menampilkan notifikasi sistem (status bar + notification center) 1x per versi
 * saat pembaruan MyKas terbaru tersedia. Tindakan update tetap dilakukan di UpdateSnackbar.
 */
export async function dispatchAppUpdateNotification(
  versionKey: string,
  lang: AppLanguage
): Promise<void> {
  if (!versionKey || typeof window === 'undefined') return;

  try {
    if (window.localStorage.getItem(NOTIFIED_UPDATE_VERSION_KEY) === versionKey) {
      return;
    }
  } catch {
    // Lanjut jika localStorage tidak tersedia
  }

  const granted = await checkLocalNotificationPermission();
  if (!granted) return;

  try {
    window.localStorage.setItem(NOTIFIED_UPDATE_VERSION_KEY, versionKey);
  } catch {
    // Abaikan jika kuota storage penuh
  }

  const title =
    lang === 'id' ? 'Pembaruan MyKas Tersedia' : 'MyKas Update Available';
  const body =
    lang === 'id'
      ? 'Buka MyKas dan ketuk Perbarui di bawah layar.'
      : 'Open MyKas and tap Update at the bottom.';

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAndroidNotificationChannels();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: APP_UPDATE_NOTIFICATION_ID,
            title,
            body,
            channelId: 'mykas_reminder',
            smallIcon: SMALL_ICON_NAME,
            largeIcon: LARGE_ICON_NAME,
            iconColor: '#730217',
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
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: APP_UPDATE_NOTIFICATION_ID }]
    });
  } catch {
    // Abaikan
  }
}

/**
 * Smart Reminder Harian (bawaan pukul 17:00 waktu lokal perangkat) dengan variasi kalimat ramah:
 * - Jika hari ini belum ada transaksi & waktu belum melewati 17:00 -> jadwalkan hari ini 17:00.
 * - Jika hari ini sudah ada transaksi atau sudah lewat 17:00 -> batalkan hari ini & geser ke besok 17:00.
 */
export async function scheduleDailyExpenseReminder(
  lang: AppLanguage,
  hasRecordedToday = false,
  hour = 17,
  minute = 0
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  const granted = await checkLocalNotificationPermission();
  if (!granted) return;

  try {
    await ensureAndroidNotificationChannels();
    await LocalNotifications.cancel({
      notifications: [{ id: DAILY_REMINDER_ID }]
    });

    const now = new Date();
    const target = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hour,
      minute,
      0,
      0
    );

    if (hasRecordedToday || target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }

    const copy = getDailyReminderCopy(target);
    const title = copy.title[lang] || copy.title.id;
    const body = copy.body[lang] || copy.body.id;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: DAILY_REMINDER_ID,
          title,
          body,
          channelId: 'mykas_reminder',
          smallIcon: SMALL_ICON_NAME,
          largeIcon: LARGE_ICON_NAME,
          iconColor: '#730217',
          schedule: {
            at: target,
            allowWhileIdle: true
          },
          extra: {
            target: 'notifikasi',
            dedupeKey: `daily_expense_reminder:${formatDateISO(target)}`
          }
        }
      ]
    });
  } catch {
    // Abaikan jika penjadwalan gagal
  }
}

export async function cancelDailyExpenseReminder(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: DAILY_REMINDER_ID }]
    });
  } catch {
    // Abaikan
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
  if (!Capacitor.isNativePlatform()) {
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
  ).then((handle) => {
    if (removed) {
      void handle.remove();
    } else {
      handleRef = handle;
    }
  });

  return () => {
    removed = true;
    if (handleRef) {
      void handleRef.remove();
      handleRef = null;
    }
  };
}
