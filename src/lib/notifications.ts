import {
  FinancialGoal,
  MonthlyBudgetPlan,
  MyKasNotification,
  MyKasNotificationCategory,
  MyKasNotificationKind,
  MyKasTransaction,
  MyKasWallet
} from '../types/finance';

export interface NotifiableRoutineItem {
  id: string;
  name: string;
  categoryKey: string;
  frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly';
  amountPerCycle: number;
  spentThisMonth?: number;
  createdAt?: number | string;
}

export interface CreateNotificationInput {
  dedupeKey: string;
  category: MyKasNotificationCategory;
  kind: MyKasNotificationKind;
  title: { id: string; en: string };
  body: { id: string; en: string };
  dateISO?: string;
  timeLabel?: string;
  createdAt?: string;
  isRead?: boolean;
}

export interface EvaluateNotificationsParams {
  existing: MyKasNotification[];
  transactions: MyKasTransaction[];
  monthlyBudget: MonthlyBudgetPlan | null;
  wallets?: MyKasWallet[];
  routineItems?: NotifiableRoutineItem[];
  goals?: FinancialGoal[];
  syncStatus?: 'idle' | 'success' | 'failed';
}

interface BilingualCopy {
  title: { id: string; en: string };
  body: { id: string; en: string };
}

const DISMISSED_KEYS_STORAGE = 'mykas_dismissed_notif_keys_v1';
const DISMISSED_KEYS_LIMIT = 1000;
const MAX_STORED_NOTIFICATIONS = 150;
const WALLET_LOW_THRESHOLD = 50_000;
const ROUTINE_GRACE_PERIOD_MS = 48 * 60 * 60 * 1000;

let dismissedKeysCache: Set<string> | null = null;

const ROUTINE_FREQ_MULTIPLIER: Record<
  NotifiableRoutineItem['frequency'],
  number
> = {
  daily: 30,
  weekly: 4,
  biweekly: 2,
  monthly: 1
};

const CATEGORY_LABELS: Record<
  MyKasNotificationCategory,
  { id: string; en: string }
> = {
  recurring_bills: {
    id: 'Pos Rutin & Tagihan',
    en: 'Routine & Bills'
  },
  budget: { id: 'Anggaran', en: 'Budget' },
  goals: { id: 'Target Keuangan', en: 'Financial Goals' },
  monthly_report: { id: 'Laporan Bulanan', en: 'Monthly Report' },
  wallet: { id: 'Kondisi Wallet', en: 'Wallet Status' },
  reminder: { id: 'Pengingat Harian', en: 'Daily Reminder' },
  insight: { id: 'Wawasan Keuangan', en: 'Financial Insight' },
  security: { id: 'Keamanan Akun', en: 'Account Security' },
  sync: { id: 'Sinkronisasi', en: 'Sync' }
};

const DAILY_REMINDER_VARIANTS: ReadonlyArray<BilingualCopy> = [
  {
    title: {
      id: '10 detik buat rapikan hari ini ✨',
      en: '10 seconds to tidy today ✨'
    },
    body: {
      id: 'Ada transaksi hari ini? Simpan sebentar di MyKas biar pikiran lebih tenang.',
      en: 'Any transactions today? Log them in MyKas for instant peace of mind.'
    }
  },
  {
    title: {
      id: 'Gimana pengeluaran hari ini?',
      en: 'How did spending go today?'
    },
    body: {
      id: 'Yuk catat selagi nominalnya masih segar di ingatan, langkah kecil berdampak besar.',
      en: 'Log it while the numbers are fresh—small steps build lasting clarity.'
    }
  },
  {
    title: {
      id: 'Jaga ritme sehat keuanganmu',
      en: 'Keep your money rhythm steady'
    },
    body: {
      id: 'Catatan singkat tiap hari bikin kamu makin pegang kendali penuh atas keuangan.',
      en: 'A quick daily note keeps you effortlessly in control of your finances.'
    }
  },
  {
    title: {
      id: 'Punya struk belanja hari ini?',
      en: 'Got a receipt from today?'
    },
    body: {
      id: 'Langsung foto atau catat di MyKas biar akhir bulan nggak perlu nebak-nebak.',
      en: 'Snap or log it in MyKas now so month-end never feels like guesswork.'
    }
  },
  {
    title: {
      id: 'Sore santai, catatan tetap aman',
      en: 'Calm evening, tidy records'
    },
    body: {
      id: 'Belum ada transaksi hari ini. Kalau lagi hari tanpa jajan, keren banget!',
      en: 'No entries today yet. If you had a no-spend day, awesome discipline!'
    }
  }
];

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickFrom<T>(variants: ReadonlyArray<T>, index: number): T {
  return variants[Math.abs(index) % variants.length];
}

function isExpenseCountedForBudget(tx: MyKasTransaction): boolean {
  return tx.type === 'expense' && (!tx.excludeFromBudget || Boolean(tx.routineId));
}

/**
 * Mengecek apakah kunci/item merupakan notifikasi pembaruan aplikasi.
 * Notifikasi pembaruan cukup tampil di status bar & UpdateSnackbar, tidak masuk ke NotifikasiPage.
 */
export function isAppUpdateDedupeKey(dedupeKey: string): boolean {
  const clean = dedupeKey.trim().toLowerCase();
  return (
    clean.startsWith('mykas_update:') ||
    clean.startsWith('build:') ||
    clean.startsWith('sig:') ||
    clean.startsWith('sw:')
  );
}

function isEmptyNotificationContent(
  title?: { id?: string; en?: string },
  body?: { id?: string; en?: string }
): boolean {
  const tId = (title?.id || '').trim();
  const tEn = (title?.en || '').trim();
  const bId = (body?.id || '').trim();
  const bEn = (body?.en || '').trim();
  return (!tId && !tEn) || (!bId && !bEn);
}

function isDailyReminderCopy(titleId: string, bodyId: string): boolean {
  const combined = `${titleId} ${bodyId}`.toLowerCase();
  return (
    combined.includes('pengeluaran hari ini') ||
    combined.includes('rapikan hari ini') ||
    combined.includes('ritme sehat keuangan') ||
    combined.includes('struk belanja hari ini') ||
    combined.includes('belum ada transaksi hari ini') ||
    combined.includes('simpan catatan hari ini') ||
    combined.includes('ada transaksi hari ini')
  );
}

function normalizeStoredNotification(item: MyKasNotification): MyKasNotification {
  const titleId = (item.title?.id || '').trim();
  const bodyId = (item.body?.id || '').trim();

  if (
    isDailyReminderCopy(titleId, bodyId) &&
    (item.category !== 'reminder' || item.kind !== 'daily_expense_reminder')
  ) {
    return {
      ...item,
      dedupeKey: `daily_expense_reminder:${item.dateISO || getLocalDateISO(0)}`,
      category: 'reminder',
      kind: 'daily_expense_reminder'
    };
  }

  return item;
}

function getNotificationContentSignature(item: {
  dateISO?: string;
  kind: MyKasNotificationKind;
  title: { id: string; en: string };
  body: { id: string; en: string };
}): string {
  const datePart = item.dateISO || getLocalDateISO(0);
  if (item.kind === 'daily_expense_reminder') {
    return `daily_reminder:${datePart}`;
  }
  const titlePart = (item.title?.id || item.title?.en || '')
    .trim()
    .toLowerCase();
  const bodyPart = (item.body?.id || item.body?.en || '').trim().toLowerCase();
  return `${datePart}|${titlePart}|${bodyPart}`;
}

function isLegacyOrUpdateNotification(item: MyKasNotification): boolean {
  if (item.id.startsWith('notif-seed-')) return true;
  if (isAppUpdateDedupeKey(item.dedupeKey)) return true;
  if (isEmptyNotificationContent(item.title, item.body)) return true;
  const titleIdLower = (item.title?.id || '').toLowerCase();
  const titleEnLower = (item.title?.en || '').toLowerCase();
  return (
    titleIdLower.includes('pembaruan mykas') ||
    titleIdLower.includes('ada yang baru di mykas') ||
    titleEnLower.includes('mykas update') ||
    titleEnLower.includes('something new in mykas')
  );
}

function sanitizeAndDeduplicateNotifications(
  items: MyKasNotification[],
  dismissed: Set<string>
): MyKasNotification[] {
  const seenKeys = new Set<string>();
  const seenSignatures = new Set<string>();
  const result: MyKasNotification[] = [];
  let changed = false;

  for (let i = 0; i < items.length; i++) {
    const raw = items[i];
    if (
      isLegacyOrUpdateNotification(raw) ||
      dismissed.has(raw.dedupeKey.trim())
    ) {
      changed = true;
      continue;
    }

    const normalized = normalizeStoredNotification(raw);
    if (normalized !== raw) changed = true;

    const cleanKey = normalized.dedupeKey.trim();
    if (dismissed.has(cleanKey)) {
      changed = true;
      continue;
    }

    const sig = getNotificationContentSignature(normalized);
    if (seenKeys.has(cleanKey) || seenSignatures.has(sig)) {
      changed = true;
      continue;
    }

    seenKeys.add(cleanKey);
    seenSignatures.add(sig);
    result.push(normalized);
  }

  return changed ? result : items;
}

function parseTimestampMs(raw?: number | string): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw > 1_000_000_000_000) return raw;
    if (raw > 1_000_000_000) return raw * 1000;
    return null;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const ms = Date.parse(raw);
    return Number.isNaN(ms) ? null : ms;
  }
  return null;
}

function extractRoutineCreatedMs(item: NotifiableRoutineItem): number | null {
  const fromField = parseTimestampMs(item.createdAt);
  if (fromField !== null) return fromField;
  const match = item.id.match(/(\d{13})/);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 1_000_000_000_000) {
      return parsed;
    }
  }
  return null;
}

function isRoutineInGracePeriod(
  item: NotifiableRoutineItem,
  nowMs: number,
  currentPeriodKey: string
): boolean {
  const createdMs = extractRoutineCreatedMs(item);
  if (createdMs === null) return false;

  if (nowMs - createdMs < ROUTINE_GRACE_PERIOD_MS) {
    return true;
  }

  const createdDate = new Date(createdMs);
  const createdPeriodKey = `${createdDate.getFullYear()}-${String(
    createdDate.getMonth() + 1
  ).padStart(2, '0')}`;
  if (createdPeriodKey === currentPeriodKey && createdDate.getDate() >= 18) {
    return true;
  }

  return false;
}

export function formatNotificationIDR(amount: number): string {
  return (
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(
      Math.max(0, Math.round(amount))
    )
  );
}

export function getLocalDateISO(offsetDays = 0): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatCurrentTimeHHMM(
  dateInput: Date | string = new Date()
): string {
  const dt = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(dt.getTime())) return '00:00';
  return dt.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

export function formatNotificationDateHeading(
  dateISO: string,
  lang: 'id' | 'en'
): string {
  const todayISO = getLocalDateISO(0);
  const yesterdayISO = getLocalDateISO(-1);

  if (dateISO === todayISO) {
    return lang === 'id' ? 'Hari Ini' : 'Today';
  }
  if (dateISO === yesterdayISO) {
    return lang === 'id' ? 'Kemarin' : 'Yesterday';
  }

  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;

  return new Date(y, m - 1, d).toLocaleDateString(
    lang === 'id' ? 'id-ID' : 'en-US',
    {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }
  );
}

export function getNotificationCategoryLabel(
  category: MyKasNotificationCategory,
  lang: 'id' | 'en'
): string {
  return CATEGORY_LABELS[category]?.[lang] ?? CATEGORY_LABELS.insight[lang];
}

export function getDailyReminderCopy(date: Date = new Date()): BilingualCopy {
  const daySeed =
    date.getFullYear() * 372 + (date.getMonth() + 1) * 31 + date.getDate();
  return pickFrom(DAILY_REMINDER_VARIANTS, daySeed);
}

function readDismissedKeys(): Set<string> {
  if (dismissedKeysCache) return dismissedKeysCache;
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEYS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : [];
    dismissedKeysCache = Array.isArray(parsed)
      ? new Set(
          parsed
            .filter((k): k is string => typeof k === 'string')
            .map((k) => k.trim())
            .filter(Boolean)
        )
      : new Set();
  } catch {
    dismissedKeysCache = new Set();
  }
  return dismissedKeysCache;
}

function writeDismissedKeys(keys: Set<string>): string[] {
  const trimmedList = Array.from(keys).slice(-DISMISSED_KEYS_LIMIT);
  dismissedKeysCache = new Set(trimmedList);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        DISMISSED_KEYS_STORAGE,
        JSON.stringify(trimmedList)
      );
    } catch {
      // Abaikan jika penyimpanan penuh
    }
  }
  return trimmedList;
}

export function getDismissedNotificationKeys(): string[] {
  return Array.from(readDismissedKeys());
}

export function mergeDismissedNotificationKeys(keys: string[]): string[] {
  const set = new Set(readDismissedKeys());
  let changed = false;
  keys.forEach((rawKey) => {
    const clean = rawKey.trim();
    if (clean && !set.has(clean)) {
      set.add(clean);
      changed = true;
    }
  });
  return changed ? writeDismissedKeys(set) : Array.from(set);
}

export function markNotificationKeysDismissed(dedupeKeys: string[]): string[] {
  if (dedupeKeys.length === 0) return getDismissedNotificationKeys();
  const set = new Set(readDismissedKeys());
  let changed = false;
  dedupeKeys.forEach((key) => {
    const clean = key.trim();
    if (clean && !set.has(clean)) {
      set.add(clean);
      changed = true;
    }
  });
  return changed ? writeDismissedKeys(set) : Array.from(set);
}

export function unmarkNotificationKeysDismissed(
  dedupeKeys: string[]
): string[] {
  if (dedupeKeys.length === 0) return getDismissedNotificationKeys();
  const set = new Set(readDismissedKeys());
  let changed = false;
  dedupeKeys.forEach((key) => {
    if (set.delete(key.trim())) changed = true;
  });
  return changed ? writeDismissedKeys(set) : Array.from(set);
}

export function filterOutDismissedNotifications(
  items: MyKasNotification[]
): MyKasNotification[] {
  return sanitizeAndDeduplicateNotifications(items, readDismissedKeys());
}

export function createNotificationItem(
  input: CreateNotificationInput
): MyKasNotification {
  const now = new Date();
  const createdAt = input.createdAt ?? now.toISOString();
  const dateISO = input.dateISO ?? getLocalDateISO(0);
  const timeLabel = input.timeLabel ?? formatCurrentTimeHHMM(createdAt);

  return {
    id: `notif-${input.dedupeKey.replace(/[^a-zA-Z0-9_-]/g, '-')}-${createdAt}`,
    dedupeKey: input.dedupeKey,
    category: input.category,
    kind: input.kind,
    title: input.title,
    body: input.body,
    dateISO,
    timeLabel,
    createdAt,
    isRead: input.isRead ?? false
  };
}

/**
 * Menambahkan notifikasi baru secara aman dengan aturan anti-duplikasi & anti-hidup kembali.
 * Secara otomatis menolak notifikasi kosong, pembaruan aplikasi, serta dedupeKey yang pernah dihapus.
 */
export function appendUniqueNotification(
  existing: MyKasNotification[],
  incoming: CreateNotificationInput,
  dismissedKeys?: Set<string>
): MyKasNotification[] {
  const normalizedKey = incoming.dedupeKey.trim();
  if (
    !normalizedKey ||
    isAppUpdateDedupeKey(normalizedKey) ||
    isEmptyNotificationContent(incoming.title, incoming.body)
  ) {
    return existing;
  }

  const activeDismissed = dismissedKeys ?? readDismissedKeys();
  if (activeDismissed.has(normalizedKey)) {
    return existing;
  }

  const incomingDateISO = incoming.dateISO ?? getLocalDateISO(0);
  const incomingSig = getNotificationContentSignature({
    dateISO: incomingDateISO,
    kind: incoming.kind,
    title: incoming.title,
    body: incoming.body
  });

  const existingIndex = existing.findIndex(
    (item) =>
      item.dedupeKey === normalizedKey ||
      getNotificationContentSignature(item) === incomingSig
  );
  if (existingIndex >= 0) {
    const current = existing[existingIndex];
    const hasChanged =
      current.category !== incoming.category ||
      current.kind !== incoming.kind ||
      current.title.id !== incoming.title.id ||
      current.title.en !== incoming.title.en ||
      current.body.id !== incoming.body.id ||
      current.body.en !== incoming.body.en;

    if (!hasChanged) return existing;

    return existing.map((item, idx) =>
      idx === existingIndex
        ? {
            ...item,
            category: incoming.category,
            kind: incoming.kind,
            title: incoming.title,
            body: incoming.body
          }
        : item
    );
  }

  const nextItem = createNotificationItem({
    ...incoming,
    dedupeKey: normalizedKey,
    dateISO: incomingDateISO
  });

  const sorted = [nextItem, ...existing].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  return sorted.length > MAX_STORED_NOTIFICATIONS
    ? sorted.slice(0, MAX_STORED_NOTIFICATIONS)
    : sorted;
}

export function findNewlyAddedNotifications(
  previous: MyKasNotification[],
  next: MyKasNotification[]
): MyKasNotification[] {
  const previousKeys = new Set(previous.map((item) => item.dedupeKey));
  return next.filter((item) => !previousKeys.has(item.dedupeKey));
}

export function markNotificationAsRead(
  items: MyKasNotification[],
  notificationId: string
): MyKasNotification[] {
  return items.map((item) =>
    item.id === notificationId ? { ...item, isRead: true } : item
  );
}

export function markAllNotificationsAsRead(
  items: MyKasNotification[]
): MyKasNotification[] {
  return items.map((item) => (item.isRead ? item : { ...item, isRead: true }));
}

export function countUnreadNotifications(items: MyKasNotification[]): number {
  return items.filter((item) => !item.isRead).length;
}

/**
 * Daftar awal kosong — seluruh notifikasi terbentuk dinamis dari kondisi keuangan nyata.
 */
export function buildInitialMyKasNotifications(): MyKasNotification[] {
  return [];
}

function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

function getPreviousPeriodKey(periodKey: string): string {
  const [y, m] = periodKey.split('-').map(Number);
  if (!y || !m) return periodKey;
  const dt = new Date(y, m - 2, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthYearLabel(periodKey: string, lang: 'id' | 'en'): string {
  const [y, m] = periodKey.split('-').map(Number);
  if (!y || !m) return periodKey;
  return new Date(y, m - 1, 1).toLocaleDateString(
    lang === 'id' ? 'id-ID' : 'en-US',
    { month: 'long', year: 'numeric' }
  );
}

function getISOWeekKey(date: Date): string {
  const tmp = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  );
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((tmp.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7
  );
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function diffCalendarDays(fromISO: string, toISO: string): number | null {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return null;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

/**
 * Rule-Based Engine dinamis dengan pendekatan psikologis (Microcopy + Nudge)
 * untuk 9 kelompok kondisi keuangan nyata pengguna.
 */
export function evaluateSystemNotifications(
  params: EvaluateNotificationsParams
): MyKasNotification[] {
  const dismissedKeys = readDismissedKeys();
  let next = sanitizeAndDeduplicateNotifications(params.existing, dismissedKeys);

  const now = new Date();
  const nowMs = now.getTime();
  const todayISO = getLocalDateISO(0);
  const nowTime = formatCurrentTimeHHMM(now);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const dayOfMonth = now.getDate();
  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const daysRemaining = Math.max(1, daysInMonth - dayOfMonth);
  const currentPeriodKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
  const prevPeriodKey = getPreviousPeriodKey(currentPeriodKey);

  const usedVariantIndices = new Map<string, Set<number>>();
  const pickUniqueCopy = (
    groupKey: string,
    itemSeed: string,
    variants: ReadonlyArray<BilingualCopy>
  ): BilingualCopy => {
    let used = usedVariantIndices.get(groupKey);
    if (!used) {
      used = new Set<number>();
      usedVariantIndices.set(groupKey, used);
    }

    const startIdx = hashSeed(itemSeed) % variants.length;
    for (let offset = 0; offset < variants.length; offset++) {
      const candidateIdx = (startIdx + offset) % variants.length;
      if (!used.has(candidateIdx)) {
        used.add(candidateIdx);
        return variants[candidateIdx];
      }
    }

    return variants[startIdx];
  };

  const push = (
    input: Omit<CreateNotificationInput, 'dateISO' | 'timeLabel'>
  ) => {
    next = appendUniqueNotification(
      next,
      {
        ...input,
        dateISO: todayISO,
        timeLabel: nowTime
      },
      dismissedKeys
    );
  };

  const {
    transactions,
    monthlyBudget,
    wallets = [],
    routineItems = [],
    goals = [],
    syncStatus = 'idle'
  } = params;

  // 0. Status Sinkronisasi Cloud
  if (syncStatus === 'success') {
    push({
      dedupeKey: `sync_success:${todayISO}:${nowTime}`,
      category: 'sync',
      kind: 'sync_success',
      title: { id: 'Catatanmu sudah aman di cloud ✨', en: 'Your records are safely synced ✨' },
      body: {
        id: 'Semua data keuanganmu tersimpan rapi dan siap diakses kapan saja.',
        en: 'All your financial records are backed up and ready whenever you need them.'
      }
    });
  } else if (syncStatus === 'failed') {
    push({
      dedupeKey: `sync_failed:${todayISO}:${nowTime}`,
      category: 'sync',
      kind: 'sync_failed',
      title: { id: 'Tenang, datamu tetap aman', en: 'No worries, your data is safe' },
      body: {
        id: 'Koneksi sedang istirahat. Catatan tersimpan di HP dan akan sinkron otomatis.',
        en: 'Connection paused. Saved locally on your device and will sync automatically.'
      }
    });
  }

  // Kategori yang memiliki alokasi budget (selaras dengan Beranda & Analisis)
  const budgetedCategoryKeys = new Set<string>();
  if (monthlyBudget?.categories) {
    monthlyBudget.categories.forEach((cat) => {
      if (cat.limit > 0) budgetedCategoryKeys.add(cat.categoryKey);
    });
  }
  const hasCategoryBudgets = budgetedCategoryKeys.size > 0;

  // Agregasi transaksi bulan berjalan & bulan lalu
  let currentMonthExpense = 0;
  let currentMonthBudgetSpent = 0;
  let currentMonthIncome = 0;
  let prevMonthExpense = 0;
  let prevMonthTxCount = 0;
  let hasRecordedToday = false;

  const budgetSpentByCategoryCurrent = new Map<string, number>();
  const spentByRoutineCurrent = new Map<string, number>();

  const last7StartISO = getLocalDateISO(-6);
  const prev7StartISO = getLocalDateISO(-13);
  const prev7EndISO = getLocalDateISO(-7);

  let last7Expense = 0;
  let prev7Expense = 0;
  const last7ByCategory = new Map<
    string,
    { amount: number; label: { id: string; en: string } }
  >();

  transactions.forEach((tx) => {
    if (tx.dateISO === todayISO) hasRecordedToday = true;

    if (tx.periodKey === prevPeriodKey) {
      prevMonthTxCount += 1;
      if (tx.type === 'expense') prevMonthExpense += tx.amount;
    }

    if (tx.periodKey === currentPeriodKey) {
      if (tx.type === 'income') {
        currentMonthIncome += tx.amount;
      } else if (tx.type === 'expense') {
        currentMonthExpense += tx.amount;

        if (isExpenseCountedForBudget(tx)) {
          budgetSpentByCategoryCurrent.set(
            tx.categoryKey,
            (budgetSpentByCategoryCurrent.get(tx.categoryKey) || 0) + tx.amount
          );
          if (!hasCategoryBudgets || budgetedCategoryKeys.has(tx.categoryKey)) {
            currentMonthBudgetSpent += tx.amount;
          }
        }

        if (tx.routineId) {
          spentByRoutineCurrent.set(
            tx.routineId,
            (spentByRoutineCurrent.get(tx.routineId) || 0) + tx.amount
          );
        }
      }
    }

    if (tx.type === 'expense') {
      if (tx.dateISO >= last7StartISO && tx.dateISO <= todayISO) {
        last7Expense += tx.amount;
        const prevCat = last7ByCategory.get(tx.categoryKey);
        last7ByCategory.set(tx.categoryKey, {
          amount: (prevCat?.amount || 0) + tx.amount,
          label: tx.categoryLabel
        });
      } else if (tx.dateISO >= prev7StartISO && tx.dateISO <= prev7EndISO) {
        prev7Expense += tx.amount;
      }
    }
  });

  // 1. Anggaran Bulanan & 2. Laju Pengeluaran (Burn Rate) — Khusus Kategori Budget & Tidak excludeFromBudget
  if (monthlyBudget && monthlyBudget.totalLimit > 0) {
    const periodKey = monthlyBudget.periodKey || currentPeriodKey;
    const periodSpent =
      periodKey === currentPeriodKey
        ? currentMonthBudgetSpent
        : transactions
            .filter(
              (tx) =>
                tx.periodKey === periodKey &&
                isExpenseCountedForBudget(tx) &&
                (!hasCategoryBudgets || budgetedCategoryKeys.has(tx.categoryKey))
            )
            .reduce((acc, tx) => acc + tx.amount, 0);

    const limit = monthlyBudget.totalLimit;
    const ratio = periodSpent / limit;
    const pct = Math.round(ratio * 100);
    const remaining = Math.max(0, limit - periodSpent);

    if (periodSpent > limit) {
      const over = formatNotificationIDR(periodSpent - limit);
      push({
        dedupeKey: `budget_exceeded:total:${periodKey}`,
        category: 'budget',
        kind: 'budget_exceeded',
        title: {
          id: 'Anggaran bulan ini lewat sedikit',
          en: 'Slightly over monthly budget'
        },
        body: {
          id: `Terpakai ${over} di atas rencana. Yuk mode hemat dulu di sisa bulan ini.`,
          en: `Spending is ${over} above plan. Switching to mindful mode helps balance it out.`
        }
      });
    } else if (ratio >= 1) {
      push({
        dedupeKey: `budget_depleted:total:${periodKey}`,
        category: 'budget',
        kind: 'budget_depleted',
        title: {
          id: 'Anggaran bulan ini pas 100%',
          en: 'Monthly budget reached 100%'
        },
        body: {
          id: `Alokasi bulan ini sudah terpakai penuh. Jaga belanja ekstra sampai gajian ya.`,
          en: `Your monthly allocation is fully used. Hold off on extras until next cycle.`
        }
      });
    } else if (ratio >= 0.9) {
      const remText = formatNotificationIDR(remaining);
      push({
        dedupeKey: `budget_critical:total:90:${periodKey}`,
        category: 'budget',
        kind: 'budget_critical',
        title: {
          id: `Sisa ruang anggaran tinggal ${100 - pct}%`,
          en: `Only ${100 - pct}% budget room left`
        },
        body: {
          id: `Masih ada ${remText} untuk ${daysRemaining} hari ke depan. Kamu pasti bisa jaga!`,
          en: `You have ${remText} left for the next ${daysRemaining} days. Keep it steady!`
        }
      });
    } else if (ratio >= 0.8) {
      const remText = formatNotificationIDR(remaining);
      push({
        dedupeKey: `budget_warning:total:80:${periodKey}`,
        category: 'budget',
        kind: 'budget_warning',
        title: {
          id: 'Yuk jaga ritme anggaran bulan ini',
          en: 'Keep your monthly budget on track'
        },
        body: {
          id: `Sudah terpakai ${pct}%, masih tersisa ${remText} buat ${daysRemaining} hari lagi.`,
          en: `${pct}% used so far, leaving ${remText} for the next ${daysRemaining} days.`
        }
      });
    } else if (
      periodKey === currentPeriodKey &&
      dayOfMonth >= 4 &&
      dayOfMonth / daysInMonth <= 0.5 &&
      ratio >= 0.62
    ) {
      const remText = formatNotificationIDR(remaining);
      push({
        dedupeKey: `budget_burn_rate:${periodKey}`,
        category: 'budget',
        kind: 'budget_burn_rate',
        title: {
          id: 'Ritme belanjamu lagi agak kencang',
          en: 'Your spending pace is a bit fast'
        },
        body: {
          id: `Baru tanggal ${dayOfMonth} tapi sudah ${pct}% (sisa ${remText}). Yuk pelankan sedikit.`,
          en: `Day ${dayOfMonth} and ${pct}% used (${remText} left). Slow down slightly to finish strong.`
        }
      });
    }

    // 3. Anggaran Per Kategori
    monthlyBudget.categories.forEach((cat) => {
      if (!cat.limit || cat.limit <= 0) return;
      const catSpent =
        periodKey === currentPeriodKey
          ? budgetSpentByCategoryCurrent.get(cat.categoryKey) ?? 0
          : transactions
              .filter(
                (tx) =>
                  tx.periodKey === periodKey &&
                  tx.categoryKey === cat.categoryKey &&
                  isExpenseCountedForBudget(tx)
              )
              .reduce((acc, tx) => acc + tx.amount, 0);

      if (catSpent <= 0) return;
      const catRatio = catSpent / cat.limit;
      const catPct = Math.round(catRatio * 100);
      const idName = cat.categoryLabel.id;
      const enName = cat.categoryLabel.en;

      if (catSpent > cat.limit) {
        const overText = formatNotificationIDR(catSpent - cat.limit);
        const copy = pickUniqueCopy(
          'cat_over',
          `${periodKey}:${cat.categoryKey}`,
          [
            {
              title: {
                id: `Pos ${idName} lewat rencana ${overText}`,
                en: `${enName} went ${overText} over plan`
              },
              body: {
                id: `Nggak apa-apa, yuk rem dulu pengeluaran ${idName} di sisa hari bulan ini.`,
                en: `No worries—just pause extra ${enName} spending for the rest of the month.`
              }
            },
            {
              title: {
                id: `Belanja ${idName} sedikit melampaui batas`,
                en: `${enName} slightly passed its limit`
              },
              body: {
                id: `Kelebihan ${overText} dari alokasi ${idName}. Bisa diseimbangkan dari pos lain.`,
                en: `${overText} above your ${enName} budget. You can balance it with another category.`
              }
            },
            {
              title: {
                id: `Waktunya istirahatkan pos ${idName}`,
                en: `Time to rest your ${enName} budget`
              },
              body: {
                id: `Total ${idName} lewat ${overText}. Coba tahan dulu transaksi serupa ya.`,
                en: `${enName} is ${overText} over limit. Hold off on similar expenses for now.`
              }
            }
          ]
        );
        push({
          dedupeKey: `budget_exceeded:cat:${cat.categoryKey}:${periodKey}`,
          category: 'budget',
          kind: 'budget_exceeded',
          ...copy
        });
      } else if (catRatio >= 1) {
        const copy = pickUniqueCopy(
          'cat_depleted',
          `${periodKey}:${cat.categoryKey}`,
          [
            {
              title: {
                id: `Alokasi ${idName} sudah pas 100%`,
                en: `${enName} allocation reached 100%`
              },
              body: {
                id: `Kuota ${idName} bulan ini sudah terpakai penuh. Jaga biar nggak kebablasan ya.`,
                en: `Your ${enName} budget is fully used. Keep it steady so it doesn’t spill over.`
              }
            },
            {
              title: {
                id: `Batas ${idName} bulan ini tercapai`,
                en: `${enName} monthly limit reached`
              },
              body: {
                id: `Pengeluaran ${idName} sudah menyentuh 100% rencana. Cukupkan dulu ya!`,
                en: `${enName} hit 100% of your plan. Let’s wrap up spending here for now!`
              }
            }
          ]
        );
        push({
          dedupeKey: `budget_depleted:cat:${cat.categoryKey}:${periodKey}`,
          category: 'budget',
          kind: 'budget_depleted',
          ...copy
        });
      } else if (catRatio >= 0.8) {
        const leftText = formatNotificationIDR(Math.max(0, cat.limit - catSpent));
        const copy = pickUniqueCopy(
          'cat_warn',
          `${periodKey}:${cat.categoryKey}`,
          [
            {
              title: {
                id: `Sisa ruang ${idName} tinggal ${leftText}`,
                en: `${leftText} left for ${enName}`
              },
              body: {
                id: `Pemakaian ${idName} sudah ${catPct}%. Yuk atur pelan-pelan sampai akhir bulan.`,
                en: `${enName} is at ${catPct}% used. Pace it gently until the end of the month.`
              }
            },
            {
              title: {
                id: `${idName} sudah ${catPct}% dari rencana`,
                en: `${enName} is at ${catPct}% of plan`
              },
              body: {
                id: `Masih ada sisa ${leftText} buat ${idName}. Sedikit lagi menuju akhir bulan!`,
                en: `You still have ${leftText} left for ${enName}. Almost at the finish line!`
              }
            },
            {
              title: {
                id: `Jaga batas ${idName} tetap aman ya`,
                en: `Keep ${enName} comfortably on track`
              },
              body: {
                id: `Terpakai ${catPct}%, tersisa ${leftText} untuk kebutuhan ${idName} berikutnya.`,
                en: `${catPct}% used with ${leftText} remaining for your next ${enName} needs.`
              }
            }
          ]
        );
        push({
          dedupeKey: `budget_warning:cat:${cat.categoryKey}:80:${periodKey}`,
          category: 'budget',
          kind: catRatio >= 0.9 ? 'budget_critical' : 'budget_warning',
          ...copy
        });
      }
    });
  }

  // 4. Pos Rutin
  routineItems.forEach((item) => {
    const estMonthly =
      Math.max(0, Math.round(item.amountPerCycle)) *
      ROUTINE_FREQ_MULTIPLIER[item.frequency];
    if (estMonthly <= 0) return;

    const spent = spentByRoutineCurrent.get(item.id) || 0;
    const ratio = spent / estMonthly;
    const pct = Math.round(ratio * 100);
    const name = item.name.trim();
    const estText = formatNotificationIDR(estMonthly);
    const spentText = formatNotificationIDR(spent);

    if (spent > estMonthly) {
      const overText = formatNotificationIDR(spent - estMonthly);
      const copy = pickUniqueCopy(
        'routine_over',
        `${currentPeriodKey}:${item.id}`,
        [
          {
            title: {
              id: `Pos ${name} naik ${overText} dari estimasi`,
              en: `${name} ran ${overText} above estimate`
            },
            body: {
              id: `Tercatat ${spentText} dari perkiraan ${estText}. Bisa jadi acuan evaluasi bulan depan.`,
              en: `Logged ${spentText} vs ${estText} estimate—a helpful cue to adjust next month.`
            }
          },
          {
            title: {
              id: `Realisasi ${name} di atas rencana`,
              en: `${name} went above your plan`
            },
            body: {
              id: `Total ${name} bulan ini ${spentText} (lebih ${overText}). Yuk cek lagi kebutuhannya.`,
              en: `${name} reached ${spentText} (${overText} over). Worth a quick look for next cycle.`
            }
          },
          {
            title: {
              id: `${name} bulan ini sedikit lebih besar`,
              en: `${name} was slightly higher this month`
            },
            body: {
              id: `Sudah tercatat ${spentText} vs estimasi ${estText}. Nggak apa-apa, tetap terkendali!`,
              en: `Recorded ${spentText} vs ${estText} estimate. No stress—you’re still in control!`
            }
          }
        ]
      );
      push({
        dedupeKey: `routine_exceeded:${item.id}:${currentPeriodKey}`,
        category: 'recurring_bills',
        kind: 'routine_exceeded',
        ...copy
      });
    } else if (spent > 0 && ratio >= 0.9) {
      const copy = pickUniqueCopy(
        'routine_warn',
        `${currentPeriodKey}:${item.id}`,
        [
          {
            title: {
              id: `Pos ${name} sudah ${pct}% sesuai rencana`,
              en: `${name} is ${pct}% on plan`
            },
            body: {
              id: `Tercatat ${spentText} dari estimasi ${estText}. Hampir rampung untuk bulan ini!`,
              en: `Logged ${spentText} of ${estText} estimate—almost wrapped up for this month!`
            }
          },
          {
            title: {
              id: `${name} mendekati estimasi bulanan`,
              en: `${name} nearing monthly estimate`
            },
            body: {
              id: `Pemakaian ${name} mencapai ${pct}% (${spentText} dari ${estText}).`,
              en: `${name} usage reached ${pct}% (${spentText} of ${estText}).`
            }
          },
          {
            title: {
              id: `Progres rutin ${name} sudah ${pct}%`,
              en: `${name} routine progress at ${pct}%`
            },
            body: {
              id: `Tinggal sedikit lagi menyentuh target estimasi ${estText} bulan ini.`,
              en: `Just a little bit left before reaching this month’s ${estText} estimate.`
            }
          }
        ]
      );
      push({
        dedupeKey: `routine_warning:${item.id}:90:${currentPeriodKey}`,
        category: 'recurring_bills',
        kind: 'routine_warning',
        ...copy
      });
    } else if (
      item.frequency === 'monthly' &&
      spent === 0 &&
      dayOfMonth >= 20 &&
      !isRoutineInGracePeriod(item, nowMs, currentPeriodKey)
    ) {
      const copy = pickUniqueCopy(
        'routine_unrec',
        `${currentPeriodKey}:${item.id}`,
        [
          {
            title: {
              id: `Waktunya cek pos ${name}`,
              en: `Time to check ${name}`
            },
            body: {
              id: `Pos rutin ${name} (${estText}) belum tercatat bulan ini. Yuk lengkapi biar pas.`,
              en: `Routine ${name} (${estText}) isn’t logged yet. Add it to keep your budget accurate.`
            }
          },
          {
            title: {
              id: `Pos ${name} bulan ini sudah dibayar?`,
              en: `Already paid ${name} this month?`
            },
            body: {
              id: `Kalau sudah, yuk catat ${name} (${estText}) biar sisa anggaranmu makin akurat.`,
              en: `If already paid, log ${name} (${estText}) so your remaining budget stays true.`
            }
          },
          {
            title: {
              id: `Jangan kelewat pos rutin ${name}`,
              en: `Don’t miss your ${name} routine`
            },
            body: {
              id: `Estimasi ${name} sebesar ${estText} masih kosong bulan ini. Catat sekali ketuk aja!`,
              en: `Your ${name} estimate (${estText}) is still open this month—log it in one tap!`
            }
          },
          {
            title: {
              id: `Ingat pos ${name} bulan ini ya`,
              en: `Quick nudge for ${name}`
            },
            body: {
              id: `Sudah masuk akhir bulan dan ${name} (${estText}) belum dicatat di MyKas.`,
              en: `Month-end is near and ${name} (${estText}) hasn’t been recorded yet.`
            }
          }
        ]
      );
      push({
        dedupeKey: `routine_unrecorded:${item.id}:${currentPeriodKey}`,
        category: 'recurring_bills',
        kind: 'routine_unrecorded',
        ...copy
      });
    }
  });

  // 5. Kondisi Wallet
  if (transactions.length > 0 && wallets.length > 0) {
    wallets.forEach((wallet) => {
      const bal = Math.max(0, Math.round(wallet.balance || 0));
      const balText = formatNotificationIDR(bal);
      const wName = wallet.name.trim();

      if (bal === 0) {
        const copy = pickUniqueCopy(
          'wallet_empty',
          `${currentPeriodKey}:${wallet.id}`,
          [
            {
              title: {
                id: `Saldo ${wName} sedang ${formatNotificationIDR(0)}`,
                en: `${wName} balance is ${formatNotificationIDR(0)}`
              },
              body: {
                id: `Bisa isi ulang atau pindahkan dana dari wallet lain kapan pun kamu butuh.`,
                en: `Top it up or transfer from another wallet whenever you’re ready to use it.`
              }
            },
            {
              title: {
                id: `${wName} sudah terpakai habis`,
                en: `${wName} has been fully used`
              },
              body: {
                id: `Saldo ${wName} kini ${formatNotificationIDR(0)}. Jangan lupa isi dulu sebelum transaksi.`,
                en: `${wName} is at ${formatNotificationIDR(0)}. Top up ahead of your next payment.`
              }
            },
            {
              title: {
                id: `Waktunya isi ulang ${wName}?`,
                en: `Ready to top up ${wName}?`
              },
              body: {
                id: `Saldo ${wName} tercatat ${formatNotificationIDR(0)}. Yuk atur ulang alokasi danamu.`,
                en: `${wName} sits at ${formatNotificationIDR(0)}. Move funds over if you still need it.`
              }
            }
          ]
        );
        push({
          dedupeKey: `wallet_empty:${wallet.id}:${currentPeriodKey}`,
          category: 'wallet',
          kind: 'wallet_empty',
          ...copy
        });
      } else if (bal <= WALLET_LOW_THRESHOLD) {
        const copy = pickUniqueCopy(
          'wallet_low',
          `${currentPeriodKey}:${wallet.id}`,
          [
            {
              title: {
                id: `Saldo ${wName} tinggal ${balText}`,
                en: `${wName} is down to ${balText}`
              },
              body: {
                id: `Siapkan cadangan dari wallet lain biar transaksi harianmu tetap lancar.`,
                en: `Keep a small buffer from another wallet so daily payments stay smooth.`
              }
            },
            {
              title: {
                id: `Sisa ${wName} mulai menipis (${balText})`,
                en: `Low balance in ${wName} (${balText})`
              },
              body: {
                id: `Cek apakah perlu isi ulang ${wName} sebelum dipakai bayar kebutuhan berikutnya.`,
                en: `Check if you need a quick top-up for ${wName} before your next expense.`
              }
            },
            {
              title: {
                id: `Info saldo ${wName}: sisa ${balText}`,
                en: `${wName} heads-up: ${balText} left`
              },
              body: {
                id: `Biar nggak kaget pas bayar, yuk isi ulang ${wName} kalau masih sering dipakai.`,
                en: `Top up ${wName} ahead of time if you plan to use it soon.`
              }
            }
          ]
        );
        push({
          dedupeKey: `wallet_low:${wallet.id}:${currentPeriodKey}`,
          category: 'wallet',
          kind: 'wallet_low',
          ...copy
        });
      }
    });
  }

  // 6. Anomali / Lonjakan Pengeluaran Mingguan & Bulanan
  if (
    prev7Expense >= 100_000 &&
    last7Expense >= prev7Expense * 1.3 &&
    last7Expense - prev7Expense >= 50_000
  ) {
    const spikePct = Math.round(
      ((last7Expense - prev7Expense) / prev7Expense) * 100
    );
    const topCategory = Array.from(last7ByCategory.values()).sort(
      (a, b) => b.amount - a.amount
    )[0];
    const weekKey = getISOWeekKey(now);

    push({
      dedupeKey: `weekly_spending_spike:${weekKey}`,
      category: 'insight',
      kind: 'weekly_spending_spike',
      title: {
        id: `Belanja minggu ini naik ${spikePct}%`,
        en: `This week’s spending rose ${spikePct}%`
      },
      body: {
        id: topCategory
          ? `Paling terasa di pos ${topCategory.label.id}. Yuk pelankan sedikit minggu depan.`
          : `Total 7 hari terakhir ${formatNotificationIDR(last7Expense)}. Yuk seimbangkan di minggu depan.`,
        en: topCategory
          ? `Mostly in ${topCategory.label.en}. Easy does it next week to keep balance.`
          : `Last 7 days hit ${formatNotificationIDR(last7Expense)}. A calmer pace next week will help.`
      }
    });
  }

  if (
    prevMonthExpense >= 200_000 &&
    currentMonthExpense >= prevMonthExpense * 1.25
  ) {
    const monthUpPct = Math.round(
      ((currentMonthExpense - prevMonthExpense) / prevMonthExpense) * 100
    );
    push({
      dedupeKey: `monthly_spending_increase:${currentPeriodKey}`,
      category: 'insight',
      kind: 'monthly_spending_increase',
      title: {
        id: 'Ritme belanja bulan ini lebih tinggi',
        en: 'Higher spending rhythm this month'
      },
      body: {
        id: `Total ${formatNotificationIDR(currentMonthExpense)} (naik ${monthUpPct}%). Intip pos terbesar di Analisis yuk.`,
        en: `Total ${formatNotificationIDR(currentMonthExpense)} (up ${monthUpPct}%). Peek at top categories in Analytics.`
      }
    });
  }

  // 7. Apresiasi / Surplus Keuangan
  if (
    monthlyBudget &&
    monthlyBudget.totalLimit > 0 &&
    dayOfMonth >= daysInMonth - 4 &&
    currentMonthBudgetSpent > 0 &&
    currentMonthBudgetSpent <= monthlyBudget.totalLimit * 0.85
  ) {
    const savedBudget = formatNotificationIDR(
      monthlyBudget.totalLimit - currentMonthBudgetSpent
    );
    push({
      dedupeKey: `financial_surplus:budget:${currentPeriodKey}`,
      category: 'insight',
      kind: 'financial_surplus',
      title: {
        id: 'Keren! Anggaranmu terjaga rapi 🎉',
        en: 'Awesome! Your budget stayed on track 🎉'
      },
      body: {
        id: `Kamu berhasil menghemat ${savedBudget} dari rencana bulan ini. Pertahankan ya!`,
        en: `You saved ${savedBudget} under your monthly plan. Great discipline!`
      }
    });
  } else if (
    dayOfMonth >= 15 &&
    currentMonthIncome >= 500_000 &&
    currentMonthExpense > 0 &&
    currentMonthIncome > currentMonthExpense
  ) {
    const surplus = currentMonthIncome - currentMonthExpense;
    const surplusPct = Math.round((surplus / currentMonthIncome) * 100);
    if (surplusPct >= 25) {
      push({
        dedupeKey: `financial_surplus:cashflow:${currentPeriodKey}`,
        category: 'insight',
        kind: 'financial_surplus',
        title: {
          id: 'Arus kasmu lagi surplus sehat ✨',
          en: 'Healthy cash flow surplus ✨'
        },
        body: {
          id: `Ada sisa positif ${formatNotificationIDR(surplus)} (${surplusPct}%). Pas banget buat isi target tabungan!`,
          en: `You’re ahead by ${formatNotificationIDR(surplus)} (${surplusPct}%). A great time to boost your goals!`
        }
      });
    }
  }

  // 8. Target Keuangan (Goals)
  goals.forEach((goal) => {
    if (!goal.targetAmount || goal.targetAmount <= 0) return;
    const saved = Math.max(0, goal.savedAmount || 0);
    const ratio = saved / goal.targetAmount;
    const pct = Math.min(100, Math.round(ratio * 100));
    const title = goal.title.trim();
    const targetText = formatNotificationIDR(goal.targetAmount);
    const savedText = formatNotificationIDR(saved);
    const remainingText = formatNotificationIDR(
      Math.max(0, goal.targetAmount - saved)
    );

    if (saved >= goal.targetAmount) {
      const copy = pickUniqueCopy(
        'goal_done',
        `${currentPeriodKey}:${goal.id}`,
        [
          {
            title: {
              id: `Yeay! Target ${title} tercapai 🎉`,
              en: `Yay! ${title} goal achieved 🎉`
            },
            body: {
              id: `Konsistensimu membuahkan hasil! Dana ${title} genap 100% sebesar ${targetText}.`,
              en: `Your consistency paid off! ${title} reached 100% at ${targetText}.`
            }
          },
          {
            title: {
              id: `${title} resmi penuh 100%! 🏆`,
              en: `${title} is 100% funded! 🏆`
            },
            body: {
              id: `Luar biasa! Target ${title} senilai ${targetText} berhasil kamu wujudkan.`,
              en: `Amazing job! You completed your ${title} goal of ${targetText}.`
            }
          }
        ]
      );
      push({
        dedupeKey: `goal_achieved:${goal.id}`,
        category: 'goals',
        kind: 'goal_achieved',
        ...copy
      });
    } else if (ratio >= 0.85) {
      const copy = pickUniqueCopy(
        'goal_near',
        `${currentPeriodKey}:${goal.id}`,
        [
          {
            title: {
              id: `Selangkah lagi menuju ${title}!`,
              en: `One step away from ${title}!`
            },
            body: {
              id: `Progres ${title} sudah ${pct}%, tinggal ${remainingText} lagi menuju garis finis.`,
              en: `${title} is at ${pct}%—only ${remainingText} left to cross the finish line.`
            }
          },
          {
            title: {
              id: `${title} hampir rampung (${pct}%) ✨`,
              en: `${title} is almost there (${pct}%) ✨`
            },
            body: {
              id: `Keren banget! Kurang ${remainingText} lagi target ${title} bakal tercapai.`,
              en: `So close! Just ${remainingText} more to complete your ${title} target.`
            }
          }
        ]
      );
      push({
        dedupeKey: `goal_near_complete:${goal.id}:85`,
        category: 'goals',
        kind: 'goal_near_complete',
        ...copy
      });
    } else if (ratio >= 0.5) {
      const copy = pickUniqueCopy(
        'goal_half',
        `${currentPeriodKey}:${goal.id}`,
        [
          {
            title: {
              id: `${title} tembus setengah jalan!`,
              en: `${title} passed halfway!`
            },
            body: {
              id: `Sudah terkumpul ${savedText} (${pct}%). Terus jaga momentum baik ini ya!`,
              en: `You’ve saved ${savedText} (${pct}%). Keep this awesome momentum going!`
            }
          },
          {
            title: {
              id: `Progres ${title} makin mantap (${pct}%)`,
              en: `Strong progress on ${title} (${pct}%)`
            },
            body: {
              id: `Terkumpul ${savedText} dari target ${targetText}. Langkah kecilmu terus mendekat!`,
              en: `Saved ${savedText} of ${targetText}. Every small deposit brings you closer!`
            }
          }
        ]
      );
      push({
        dedupeKey: `goal_approaching:${goal.id}:50`,
        category: 'goals',
        kind: 'goal_approaching',
        ...copy
      });
    }

    if (goal.deadlineISO && ratio < 0.75) {
      const daysLeft = diffCalendarDays(todayISO, goal.deadlineISO);
      if (daysLeft !== null && daysLeft >= 1 && daysLeft <= 14) {
        const copy = pickUniqueCopy(
          'goal_risk',
          `${currentPeriodKey}:${goal.id}`,
          [
            {
              title: {
                id: `${daysLeft} hari lagi menuju tenggat ${title}`,
                en: `${daysLeft} days left for ${title}`
              },
              body: {
                id: `Progres saat ini ${pct}% (kurang ${remainingText}). Yuk cicil sedikit demi sedikit.`,
                en: `Currently at ${pct}% (${remainingText} left). Small top-ups now go a long way.`
              }
            },
            {
              title: {
                id: `Yuk kejar target ${title} bareng`,
                en: `Let’s give ${title} a gentle boost`
              },
              body: {
                id: `Sisa ${daysLeft} hari dengan kurang ${remainingText}. Setor ringan hari ini yuk!`,
                en: `${daysLeft} days remaining with ${remainingText} left—add a small boost today!`
              }
            }
          ]
        );
        push({
          dedupeKey: `goal_at_risk:${goal.id}:${currentPeriodKey}`,
          category: 'goals',
          kind: 'goal_at_risk',
          ...copy
        });
      }
    }
  });

  // 9A. Laporan Bulanan Tersedia (hari 1–5 setiap awal bulan jika bulan lalu ada transaksi)
  if (dayOfMonth <= 5 && prevMonthTxCount > 0) {
    const prevLabelId = formatMonthYearLabel(prevPeriodKey, 'id');
    const prevLabelEn = formatMonthYearLabel(prevPeriodKey, 'en');
    push({
      dedupeKey: `monthly_report_available:${prevPeriodKey}`,
      category: 'monthly_report',
      kind: 'monthly_report_available',
      title: {
        id: `Kilas balik ${prevLabelId} siap ✨`,
        en: `Your ${prevLabelEn} recap is ready ✨`
      },
      body: {
        id: `Intip pola keuanganmu selama ${prevLabelId} di Analisis biar bulan ini makin terarah.`,
        en: `Explore your ${prevLabelEn} cash flow patterns in Analytics to plan ahead.`
      }
    });
  }

  // 9B. Pengingat Catatan Harian Bervariasi (muncul sore ≥17:00 jika hari ini belum mencatat)
  if (!hasRecordedToday && now.getHours() >= 17) {
    const reminderCopy = getDailyReminderCopy(now);
    push({
      dedupeKey: `daily_expense_reminder:${todayISO}`,
      category: 'reminder',
      kind: 'daily_expense_reminder',
      title: reminderCopy.title,
      body: reminderCopy.body
    });
  }

  return next;
}
