import { Capacitor } from '@capacitor/core';
import {
  ActionPerformed,
  PushNotificationSchema,
  PushNotifications,
  Token
} from '@capacitor/push-notifications';
import {
  MyKasNotificationCategory,
  MyKasNotificationKind
} from '../types/finance';
import {
  cancelScheduledNotificationByDedupeKey,
  ensureAndroidNotificationChannels
} from './localNotifications';
import { CreateNotificationInput, getLocalDateISO } from './notifications';

const FCM_TOKEN_STORAGE_KEY = 'mykas_fcm_token_v1';
const UPDATE_PUSH_SIGNAL_STORAGE_KEY = 'mykas_push_update_signal_v1';
const REGISTER_RETRY_DELAY_MS = 6000;

export const MYKAS_UPDATE_PUSH_EVENT = 'mykas:push-update-signal';

export interface UpdatePushSignal {
  versionKey: string;
  fromTap: boolean;
  receivedAt: number;
}

export interface PushNotificationTapPayload {
  target: 'notifikasi';
  notificationId?: string;
  dedupeKey?: string;
  incoming?: CreateNotificationInput;
}

export interface PushRegistrationCallbacks {
  onToken?: (token: string) => void;
  onForegroundNotification?: (incoming: CreateNotificationInput) => void;
  onDeliveredNotifications?: (items: CreateNotificationInput[]) => void;
  onNotificationTap?: (payload: PushNotificationTapPayload) => void;
}

const VALID_CATEGORIES = new Set<MyKasNotificationCategory>([
  'recurring_bills',
  'budget',
  'goals',
  'monthly_report',
  'wallet',
  'reminder',
  'insight',
  'security',
  'sync'
]);

const VALID_KINDS = new Set<MyKasNotificationKind>([
  'recurring_reminder',
  'recurring_failed',
  'routine_warning',
  'routine_exceeded',
  'routine_unrecorded',
  'budget_warning',
  'budget_critical',
  'budget_depleted',
  'budget_exceeded',
  'budget_burn_rate',
  'wallet_low',
  'wallet_empty',
  'goal_approaching',
  'goal_near_complete',
  'goal_achieved',
  'goal_at_risk',
  'monthly_report_available',
  'daily_expense_reminder',
  'weekly_spending_spike',
  'monthly_spending_increase',
  'financial_surplus',
  'new_device_login',
  'sync_success',
  'sync_failed'
]);

function isNativePushPluginAvailable(): boolean {
  return (
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable('PushNotifications')
  );
}

/**
 * Mencegah fatal crash FirebaseMessaging.getInstance() di Android saat
 * google-services.json kosong/tidak cocok dengan appId (ditandai MyKasFcmReady/0
 * oleh MainActivity.java).
 */
function isNativePushSafeToRegister(): boolean {
  if (!isNativePushPluginAvailable()) return false;
  if (
    Capacitor.getPlatform() === 'android' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.userAgent === 'string' &&
    navigator.userAgent.includes('MyKasFcmReady/0')
  ) {
    return false;
  }
  return true;
}

function hashTextShort(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

/**
 * Menebak kategori & jenis notifikasi dari judul/isi ketika tray OS Android
 * tidak menyertakan payload `data.category` / `data.kind`.
 */
function inferCategoryAndKindFromText(
  title: string,
  body: string
): { category: MyKasNotificationCategory; kind: MyKasNotificationKind } {
  const combined = `${title} ${body}`.toLowerCase();

  if (
    combined.includes('login') ||
    combined.includes('perangkat baru') ||
    combined.includes('new device') ||
    combined.includes('kata sandi') ||
    combined.includes('keamanan akun') ||
    combined.includes('security')
  ) {
    return { category: 'security', kind: 'new_device_login' };
  }

  if (
    combined.includes('sinkron') ||
    combined.includes('cloud') ||
    combined.includes('sync')
  ) {
    return {
      category: 'sync',
      kind:
        combined.includes('gagal') ||
        combined.includes('istirahat') ||
        combined.includes('paused')
          ? 'sync_failed'
          : 'sync_success'
    };
  }

  if (
    combined.includes('kilas balik') ||
    combined.includes('laporan bulanan') ||
    combined.includes('recap') ||
    combined.includes('monthly report')
  ) {
    return { category: 'monthly_report', kind: 'monthly_report_available' };
  }

  if (
    combined.includes('target ') ||
    combined.includes('goal') ||
    combined.includes('tenggat')
  ) {
    if (
      combined.includes('tercapai') ||
      combined.includes('100%') ||
      combined.includes('achieved') ||
      combined.includes('funded')
    ) {
      return { category: 'goals', kind: 'goal_achieved' };
    }
    if (combined.includes('tenggat') || combined.includes('days left')) {
      return { category: 'goals', kind: 'goal_at_risk' };
    }
    if (combined.includes('selangkah') || combined.includes('almost')) {
      return { category: 'goals', kind: 'goal_near_complete' };
    }
    return { category: 'goals', kind: 'goal_approaching' };
  }

  if (combined.includes('pos rutin') || combined.includes('routine')) {
    if (
      combined.includes('naik') ||
      combined.includes('di atas') ||
      combined.includes('over')
    ) {
      return { category: 'recurring_bills', kind: 'routine_exceeded' };
    }
    if (
      combined.includes('belum tercatat') ||
      combined.includes('belum dicatat') ||
      combined.includes('already paid')
    ) {
      return { category: 'recurring_bills', kind: 'routine_unrecorded' };
    }
    return { category: 'recurring_bills', kind: 'routine_warning' };
  }

  if (combined.includes('saldo ') || combined.includes('wallet')) {
    if (
      combined.includes('rp 0') ||
      combined.includes('habis') ||
      combined.includes('fully used')
    ) {
      return { category: 'wallet', kind: 'wallet_empty' };
    }
    return { category: 'wallet', kind: 'wallet_low' };
  }

  if (combined.includes('anggaran') || combined.includes('budget')) {
    if (
      combined.includes('lewat') ||
      combined.includes('melampaui') ||
      combined.includes('over')
    ) {
      return { category: 'budget', kind: 'budget_exceeded' };
    }
    if (combined.includes('100%') || combined.includes('penuh')) {
      return { category: 'budget', kind: 'budget_depleted' };
    }
    if (combined.includes('kencang') || combined.includes('pace')) {
      return { category: 'budget', kind: 'budget_burn_rate' };
    }
    return { category: 'budget', kind: 'budget_warning' };
  }

  if (
    combined.includes('surplus') ||
    combined.includes('menghemat') ||
    combined.includes('belanja minggu ini') ||
    combined.includes('spending rose')
  ) {
    return {
      category: 'insight',
      kind:
        combined.includes('surplus') || combined.includes('menghemat')
          ? 'financial_surplus'
          : 'weekly_spending_spike'
    };
  }

  // Default aman untuk pengingat harian / nudge pencatatan
  return { category: 'reminder', kind: 'daily_expense_reminder' };
}

function normalizeCategoryAndKind(
  rawCategory: unknown,
  rawKind: unknown,
  title: string,
  body: string
): { category: MyKasNotificationCategory; kind: MyKasNotificationKind } {
  const hasValidCategory =
    typeof rawCategory === 'string' &&
    VALID_CATEGORIES.has(rawCategory as MyKasNotificationCategory);
  const hasValidKind =
    typeof rawKind === 'string' &&
    VALID_KINDS.has(rawKind as MyKasNotificationKind);

  if (hasValidCategory && hasValidKind) {
    return {
      category: rawCategory as MyKasNotificationCategory,
      kind: rawKind as MyKasNotificationKind
    };
  }

  if (hasValidCategory) {
    const category = rawCategory as MyKasNotificationCategory;
    const inferred = inferCategoryAndKindFromText(title, body);
    if (inferred.category === category) return inferred;

    switch (category) {
      case 'budget':
        return { category, kind: 'budget_warning' };
      case 'wallet':
        return { category, kind: 'wallet_low' };
      case 'recurring_bills':
        return { category, kind: 'recurring_reminder' };
      case 'reminder':
        return { category, kind: 'daily_expense_reminder' };
      case 'goals':
        return { category, kind: 'goal_approaching' };
      case 'monthly_report':
        return { category, kind: 'monthly_report_available' };
      case 'insight':
        return { category, kind: 'weekly_spending_spike' };
      case 'sync':
        return { category, kind: 'sync_success' };
      case 'security':
      default:
        return { category: 'security', kind: 'new_device_login' };
    }
  }

  return inferCategoryAndKindFromText(title, body);
}

function isUpdatePushPayload(data: Record<string, unknown>): boolean {
  if (data.target === 'update') return true;
  if (
    typeof data.dedupeKey === 'string' &&
    data.dedupeKey.startsWith('mykas_update:')
  ) {
    return true;
  }
  return false;
}

function extractUpdateVersionKey(
  data: Record<string, unknown>,
  fallbackId?: string
): string {
  if (typeof data.version === 'string' && data.version.trim()) {
    return `build:${data.version.trim()}`;
  }
  if (typeof data.dedupeKey === 'string' && data.dedupeKey.trim()) {
    const clean = data.dedupeKey.trim().replace(/^mykas_update:/, '');
    if (clean) return `build:${clean}`;
  }
  return `push:${fallbackId || Date.now()}`;
}

export function readPendingUpdatePushSignal(): UpdatePushSignal | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(UPDATE_PUSH_SIGNAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UpdatePushSignal>;
    if (typeof parsed?.versionKey !== 'string' || !parsed.versionKey.trim()) {
      return null;
    }
    return {
      versionKey: parsed.versionKey.trim(),
      fromTap: Boolean(parsed.fromTap),
      receivedAt:
        typeof parsed.receivedAt === 'number' ? parsed.receivedAt : Date.now()
    };
  } catch {
    return null;
  }
}

export function clearPendingUpdatePushSignal(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(UPDATE_PUSH_SIGNAL_STORAGE_KEY);
  } catch {
    // Abaikan
  }
}

function emitUpdatePushSignal(
  data: Record<string, unknown>,
  fromTap: boolean,
  fallbackId?: string
): void {
  if (typeof window === 'undefined') return;
  const signal: UpdatePushSignal = {
    versionKey: extractUpdateVersionKey(data, fallbackId),
    fromTap,
    receivedAt: Date.now()
  };

  try {
    window.localStorage.setItem(
      UPDATE_PUSH_SIGNAL_STORAGE_KEY,
      JSON.stringify(signal)
    );
  } catch {
    // Abaikan jika penyimpanan lokal penuh
  }

  window.dispatchEvent(
    new CustomEvent<UpdatePushSignal>(MYKAS_UPDATE_PUSH_EVENT, {
      detail: signal
    })
  );
}

/**
 * Membersihkan notifikasi push pembaruan (target: 'update') dari tray OS
 * saat pengguna memulai atau menyelesaikan pembaruan di UpdateSnackbar.
 */
export async function clearDeliveredUpdatePushNotifications(): Promise<void> {
  clearPendingUpdatePushSignal();
  if (!isNativePushPluginAvailable()) return;

  try {
    const delivered = await PushNotifications.getDeliveredNotifications();
    const updateItems = (delivered?.notifications ?? []).filter((item) =>
      isUpdatePushPayload((item?.data || {}) as Record<string, unknown>)
    );
    if (updateItems.length > 0) {
      await PushNotifications.removeDeliveredNotifications({
        notifications: updateItems
      });
    }
  } catch {
    // Abaikan jika OS tidak mendukung penghapusan sebagian tray
  }
}

export function getStoredFcmToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(FCM_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveFcmTokenLocally(token: string): void {
  if (typeof window === 'undefined' || !token) return;
  try {
    window.localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token);
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi
  }
}

function mapPushToCreateInput(
  notification: PushNotificationSchema
): CreateNotificationInput | null {
  const data = (notification.data || {}) as Record<string, unknown>;

  const rawTitleId =
    typeof data.titleId === 'string' && data.titleId.trim()
      ? data.titleId.trim()
      : (notification.title || '').trim();
  const rawTitleEn =
    typeof data.titleEn === 'string' && data.titleEn.trim()
      ? data.titleEn.trim()
      : (notification.title || '').trim() || rawTitleId;

  const rawBodyId =
    typeof data.bodyId === 'string' && data.bodyId.trim()
      ? data.bodyId.trim()
      : (notification.body || '').trim();
  const rawBodyEn =
    typeof data.bodyEn === 'string' && data.bodyEn.trim()
      ? data.bodyEn.trim()
      : (notification.body || '').trim() || rawBodyId;

  // Tolak notifikasi kosong / group summary bawaan Android agar tidak jadi "Notifikasi MyKas" kosong
  if (!rawTitleId || !rawBodyId) {
    return null;
  }

  const { category, kind } = normalizeCategoryAndKind(
    data.category,
    data.kind,
    rawTitleId,
    rawBodyId
  );

  const todayISO = getLocalDateISO(0);
  const explicitDedupeKey =
    typeof data.dedupeKey === 'string' && data.dedupeKey.trim()
      ? data.dedupeKey.trim()
      : '';

  // Kunci dedupe deterministik agar tidak duplikat tiap resume atau bentrok dengan local reminder
  const dedupeKey = explicitDedupeKey
    ? explicitDedupeKey
    : kind === 'daily_expense_reminder'
      ? `daily_expense_reminder:${todayISO}`
      : `push:${kind}:${todayISO}:${hashTextShort(
          `${rawTitleId.toLowerCase()}|${rawBodyId.toLowerCase()}`
        )}`;

  return {
    dedupeKey,
    category,
    kind,
    title: {
      id: rawTitleId,
      en: rawTitleEn
    },
    body: {
      id: rawBodyId,
      en: rawBodyEn
    }
  };
}

/**
 * Mengambil seluruh Push Notification yang sudah masuk ke tray OS saat aplikasi
 * sedang sleep/tertutup agar ikut tersinkron ke inbox NotifikasiPage.
 * Notifikasi pembaruan (target: 'update') diteruskan ke UpdateSnackbar tanpa masuk inbox.
 */
export async function fetchDeliveredPushNotifications(): Promise<
  CreateNotificationInput[]
> {
  if (!isNativePushPluginAvailable()) return [];
  try {
    const delivered = await PushNotifications.getDeliveredNotifications();
    const list = delivered?.notifications ?? [];
    const inboxItems: CreateNotificationInput[] = [];
    const seenKeys = new Set<string>();

    for (const item of list) {
      const data = (item?.data || {}) as Record<string, unknown>;
      if (isUpdatePushPayload(data)) {
        emitUpdatePushSignal(data, false, item?.id);
        continue;
      }
      const mapped = mapPushToCreateInput(item);
      if (!mapped || seenKeys.has(mapped.dedupeKey)) continue;
      seenKeys.add(mapped.dedupeKey);
      void cancelScheduledNotificationByDedupeKey(mapped.dedupeKey);
      inboxItems.push(mapped);
    }

    return inboxItems;
  } catch {
    return [];
  }
}

/**
 * Menginisialisasi Push Notifications (FCM) pada platform Native Capacitor.
 * Selalu menyegarkan registrasi token di setiap sesi aktif agar token lama
 * bekas reinstall APK langsung tergantikan dengan token FCM terbaru.
 */
export function initNativePushNotifications(
  callbacks: PushRegistrationCallbacks
): () => void {
  if (!isNativePushPluginAvailable()) {
    return () => {};
  }

  let disposed = false;
  let retryAttempted = false;
  let retryTimer: number | null = null;
  const listenerHandles: Array<{ remove: () => Promise<void> }> = [];

  const registerHandle = (
    promise: Promise<{ remove: () => Promise<void> }>
  ) => {
    void promise
      .then((handle) => {
        if (disposed) {
          void handle.remove();
        } else {
          listenerHandles.push(handle);
        }
      })
      .catch(() => {
        // Abaikan jika plugin push belum tersedia di build saat ini
      });
  };

  registerHandle(
    PushNotifications.addListener('registration', (token: Token) => {
      if (disposed || !token?.value) return;
      saveFcmTokenLocally(token.value);
      callbacks.onToken?.(token.value);
    })
  );

  registerHandle(
    PushNotifications.addListener('registrationError', () => {
      if (disposed || retryAttempted || !isNativePushSafeToRegister()) return;
      retryAttempted = true;
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        if (!disposed && isNativePushSafeToRegister()) {
          void PushNotifications.register().catch(() => {});
        }
      }, REGISTER_RETRY_DELAY_MS);
    })
  );

  registerHandle(
    PushNotifications.addListener(
      'pushNotificationReceived',
      (notification: PushNotificationSchema) => {
        if (disposed) return;
        const data = (notification?.data || {}) as Record<string, unknown>;
        if (isUpdatePushPayload(data)) {
          emitUpdatePushSignal(data, false, notification?.id);
          return;
        }
        const mapped = mapPushToCreateInput(notification);
        if (!mapped) return;
        void cancelScheduledNotificationByDedupeKey(mapped.dedupeKey);
        callbacks.onForegroundNotification?.(mapped);
      }
    )
  );

  registerHandle(
    PushNotifications.addListener(
      'pushNotificationActionPerformed',
      (action: ActionPerformed) => {
        if (disposed) return;
        const notif = action?.notification;
        const data = (notif?.data || {}) as Record<string, unknown>;
        if (isUpdatePushPayload(data)) {
          emitUpdatePushSignal(data, true, notif?.id);
          return;
        }

        const mapped = notif ? mapPushToCreateInput(notif) ?? undefined : undefined;
        if (mapped) {
          void cancelScheduledNotificationByDedupeKey(mapped.dedupeKey);
        }
        callbacks.onNotificationTap?.({
          target: 'notifikasi',
          notificationId:
            typeof data.notificationId === 'string'
              ? data.notificationId
              : undefined,
          dedupeKey:
            typeof data.dedupeKey === 'string'
              ? data.dedupeKey
              : mapped?.dedupeKey,
          incoming: mapped
        });
      }
    )
  );

  void (async () => {
    try {
      await ensureAndroidNotificationChannels();
      if (disposed) return;

      const delivered = await fetchDeliveredPushNotifications();
      if (!disposed && delivered.length > 0) {
        callbacks.onDeliveredNotifications?.(delivered);
      }

      if (!isNativePushSafeToRegister() || disposed) {
        return;
      }

      const perm = await PushNotifications.checkPermissions();
      if (disposed) return;

      let granted = perm.receive === 'granted';
      if (!granted && perm.receive === 'prompt') {
        const requested = await PushNotifications.requestPermissions();
        granted = !disposed && requested.receive === 'granted';
      }

      if (granted && !disposed && isNativePushSafeToRegister()) {
        await PushNotifications.register();
      }
    } catch {
      // Jangan blokir aplikasi jika izin/registrasi FCM gagal
    }
  })();

  return () => {
    disposed = true;
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
    while (listenerHandles.length > 0) {
      const handle = listenerHandles.pop();
      if (handle) {
        void handle.remove();
      }
    }
  };
}
