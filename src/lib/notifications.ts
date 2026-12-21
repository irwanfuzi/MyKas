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
      id: 'Belum mencatat hari ini?',
      en: "Haven't recorded today?"
    },
    body: {
      id: 'Luangkan 10 detik untuk catat transaksimu hari ini biar rapi.',
      en: "Take 10 seconds to log today's transactions and stay tidy."
    }
  },
  {
    title: {
      id: 'Ada pengeluaran hari ini?',
      en: 'Any spending today?'
    },
    body: {
      id: 'Ada jajan atau ongkos hari ini? Yuk catat selagi masih ingat.',
      en: "Had coffee, lunch, or commute today? Log it while it's fresh."
    }
  },
  {
    title: {
      id: 'Jaga kebiasaan rapi keuangan',
      en: 'Keep your money habit going'
    },
    body: {
      id: 'Catatan kecil tiap hari bikin keuangan bulan ini lebih jelas.',
      en: 'Small daily logs keep your monthly spending clear and steady.'
    }
  },
  {
    title: {
      id: 'Cek struk belanja hari ini',
      en: "Check today's receipts"
    },
    body: {
      id: 'Punya struk belanja hari ini? Langsung catat atau scan di MyKas.',
      en: 'Got a receipt today? Quickly record or scan it in MyKas.'
    }
  },
  {
    title: {
      id: 'Sore santai, catatan aman',
      en: 'Quick evening check-in'
    },
    body: {
      id: 'Belum ada transaksi hari ini. Kalau tidak jajan, mantap hemat!',
      en: 'No transactions today yet. Spent nothing? Awesome job saving!'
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

  // Jangan langsung memicu notifikasi dalam 48 jam pertama sejak Pos Rutin dibuat
  if (nowMs - createdMs < ROUTINE_GRACE_PERIOD_MS) {
    return true;
  }

  // Jika Pos Rutin bulanan baru dibuat di bulan berjalan pada tgl >= 18,
  // tunda pengingat belum tercatat ke siklus bulan berikutnya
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
  const dismissed = readDismissedKeys();
  if (dismissed.size === 0) return items;
  let hasDismissed = false;
  for (let i = 0; i < items.length; i++) {
    if (dismissed.has(items[i].dedupeKey.trim())) {
      hasDismissed = true;
      break;
    }
  }
  if (!hasDismissed) return items;
  return items.filter((item) => !dismissed.has(item.dedupeKey.trim()));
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
 * Secara otomatis menolak dedupeKey yang pernah dihapus oleh pengguna (dismissedKeys).
 */
export function appendUniqueNotification(
  existing: MyKasNotification[],
  incoming: CreateNotificationInput,
  dismissedKeys?: Set<string>
): MyKasNotification[] {
  const normalizedKey = incoming.dedupeKey.trim();
  if (!normalizedKey) return existing;

  const activeDismissed = dismissedKeys ?? readDismissedKeys();
  if (activeDismissed.has(normalizedKey)) {
    return existing;
  }

  const existingIndex = existing.findIndex(
    (item) => item.dedupeKey === normalizedKey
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
    dedupeKey: normalizedKey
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
 * Rule-Based Engine dinamis untuk 9 kelompok kondisi keuangan nyata pengguna:
 * 1. Anggaran Bulanan  2. Laju Pengeluaran (Burn Rate)  3. Anggaran Per Kategori
 * 4. Pos Rutin         5. Kondisi Wallet                6. Lonjakan Mingguan & Bulanan
 * 7. Apresiasi/Surplus 8. Target Keuangan (Goals)       9. Pengingat Harian & Laporan
 *
 * Mengembalikan referensi array yang sama bila tidak ada perubahan untuk mencegah
 * re-render & penulisan storage berulang.
 */
export function evaluateSystemNotifications(
  params: EvaluateNotificationsParams
): MyKasNotification[] {
  const dismissedKeys = readDismissedKeys();

  let needsClean = false;
  for (let i = 0; i < params.existing.length; i++) {
    const item = params.existing[i];
    if (
      item.id.startsWith('notif-seed-') ||
      dismissedKeys.has(item.dedupeKey.trim())
    ) {
      needsClean = true;
      break;
    }
  }

  let next = needsClean
    ? params.existing.filter(
        (item) =>
          !item.id.startsWith('notif-seed-') &&
          !dismissedKeys.has(item.dedupeKey.trim())
      )
    : params.existing;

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

  // Pemilihan variasi stabil per item + anti-bentrok untuk item sejenis di periode sama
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
      title: { id: 'Data keuangan sudah sinkron', en: 'Your data is synced' },
      body: {
        id: 'Semua catatan keuanganmu sudah aman tersimpan di cloud.',
        en: 'All your financial records are safely synced to the cloud.'
      }
    });
  } else if (syncStatus === 'failed') {
    push({
      dedupeKey: `sync_failed:${todayISO}:${nowTime}`,
      category: 'sync',
      kind: 'sync_failed',
      title: { id: 'Sinkronisasi sedang tertunda', en: 'Sync is paused' },
      body: {
        id: 'Koneksi belum stabil. Data tetap aman dan akan sinkron otomatis.',
        en: 'Unstable connection. Data is safe locally and will auto-sync.'
      }
    });
  }

  // Agregasi transaksi bulan berjalan & bulan lalu
  let currentMonthExpense = 0;
  let currentMonthIncome = 0;
  let prevMonthExpense = 0;
  let prevMonthTxCount = 0;
  let hasRecordedToday = false;

  const spentByCategoryCurrent = new Map<string, number>();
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
        spentByCategoryCurrent.set(
          tx.categoryKey,
          (spentByCategoryCurrent.get(tx.categoryKey) || 0) + tx.amount
        );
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

  // 1. Anggaran Bulanan & 2. Laju Pengeluaran (Burn Rate)
  if (monthlyBudget && monthlyBudget.totalLimit > 0) {
    const periodKey = monthlyBudget.periodKey || currentPeriodKey;
    const periodSpent =
      periodKey === currentPeriodKey
        ? currentMonthExpense
        : transactions
            .filter((tx) => tx.periodKey === periodKey && tx.type === 'expense')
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
          id: 'Anggaran bulan ini lewat batas',
          en: 'Monthly budget exceeded'
        },
        body: {
          id: `Pengeluaran lewat ${over} dari rencana. Yuk rem jajan dulu.`,
          en: `Spending is ${over} over plan. Time to pause extra expenses.`
        }
      });
    } else if (ratio >= 1) {
      push({
        dedupeKey: `budget_depleted:total:${periodKey}`,
        category: 'budget',
        kind: 'budget_depleted',
        title: {
          id: 'Anggaran bulan ini sudah 100%',
          en: 'Monthly budget fully used'
        },
        body: {
          id: `Batas anggaran bulan ini terpakai penuh (sisa ${formatNotificationIDR(0)}).`,
          en: `Monthly budget is 100% used (${formatNotificationIDR(0)} remaining).`
        }
      });
    } else if (ratio >= 0.9) {
      const remText = formatNotificationIDR(remaining);
      push({
        dedupeKey: `budget_critical:total:90:${periodKey}`,
        category: 'budget',
        kind: 'budget_critical',
        title: {
          id: `Anggaran tinggal ${100 - pct}% lagi`,
          en: `Only ${100 - pct}% of budget left`
        },
        body: {
          id: `Terpakai ${pct}%. Sisa ${remText} untuk ${daysRemaining} hari lagi.`,
          en: `${pct}% used. ${remText} left for the next ${daysRemaining} days.`
        }
      });
    } else if (ratio >= 0.8) {
      const remText = formatNotificationIDR(remaining);
      push({
        dedupeKey: `budget_warning:total:80:${periodKey}`,
        category: 'budget',
        kind: 'budget_warning',
        title: {
          id: 'Anggaran bulan ini mulai menipis',
          en: 'Monthly budget running low'
        },
        body: {
          id: `Sudah terpakai ${pct}%, masih ada sisa ${remText} buat ${daysRemaining} hari.`,
          en: `${pct}% used, with ${remText} left for the next ${daysRemaining} days.`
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
          id: 'Ritme belanjamu agak ngebut nih',
          en: 'Your spending pace is fast'
        },
        body: {
          id: `Tanggal ${dayOfMonth}, anggaran sudah ${pct}% (sisa ${remText}). Yuk atur ritmenya.`,
          en: `Day ${dayOfMonth} and ${pct}% used (${remText} left). Pace it for the month.`
        }
      });
    }

    // 3. Anggaran Per Kategori (Variasi Copy Stabil, Ringkas Maks 2 Baris & Anti-Bentrok)
    monthlyBudget.categories.forEach((cat) => {
      if (!cat.limit || cat.limit <= 0) return;
      const catSpent =
        periodKey === currentPeriodKey
          ? spentByCategoryCurrent.get(cat.categoryKey) ?? 0
          : transactions
              .filter(
                (tx) =>
                  tx.periodKey === periodKey &&
                  tx.type === 'expense' &&
                  tx.categoryKey === cat.categoryKey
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
                id: `${idName} sudah melewati batas`,
                en: `${enName} went over budget`
              },
              body: {
                id: `Pengeluaran ${idName} kelebihan ${overText} dari batas bulan ini.`,
                en: `${enName} spending is ${overText} over this month's limit.`
              }
            },
            {
              title: {
                id: `Belanja ${idName} kelebihan ${overText}`,
                en: `${enName} is ${overText} over limit`
              },
              body: {
                id: `Batas ${idName} sudah terlewati. Yuk kurangi dulu di sisa bulan.`,
                en: `You passed your ${enName} limit. Ease off for the rest of the month.`
              }
            },
            {
              title: {
                id: `Ups, pos ${idName} lewat rencana`,
                en: `${enName} exceeded its plan`
              },
              body: {
                id: `Total ${idName} bulan ini melampaui anggaran sebesar ${overText}.`,
                en: `${enName} expenses are now ${overText} above your monthly budget.`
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
                id: `Anggaran ${idName} sudah penuh`,
                en: `${enName} budget is full`
              },
              body: {
                id: `Alokasi ${idName} sudah terpakai 100% (sisa ${formatNotificationIDR(0)}).`,
                en: `${enName} allocation is 100% used (${formatNotificationIDR(0)} remaining).`
              }
            },
            {
              title: {
                id: `Kuota ${idName} bulan ini habis`,
                en: `${enName} monthly limit reached`
              },
              body: {
                id: `Batas ${idName} menyentuh 100%. Hati-hati transaksi tambahan.`,
                en: `${enName} hit 100% of its limit. Watch out for extra spending.`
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
                id: `Anggaran ${idName} tinggal sedikit`,
                en: `${enName} budget running low`
              },
              body: {
                id: `Pemakaian ${idName} sudah ${catPct}%, sisa ${leftText} bulan ini.`,
                en: `${enName} is at ${catPct}% used, with ${leftText} left.`
              }
            },
            {
              title: {
                id: `${idName} sudah terpakai ${catPct}%`,
                en: `${enName} hit ${catPct}% of budget`
              },
              body: {
                id: `Sisa batas ${idName} tinggal ${leftText}. Yuk jaga sampai akhir bulan.`,
                en: `Only ${leftText} left for ${enName}. Pace it until month end.`
              }
            },
            {
              title: {
                id: `Pantau pengeluaran ${idName} ya`,
                en: `Keep an eye on ${enName}`
              },
              body: {
                id: `${idName} mendekati batas (${catPct}% terpakai, sisa ${leftText}).`,
                en: `${enName} is nearing its limit (${catPct}% used, ${leftText} left).`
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

  // 4. Pos Rutin (Masa Tenggang Item Baru, Tanpa Tanda Petik, Maks 2 Baris & Variasi Copy Unik)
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
              id: `${name} bulan ini di atas estimasi`,
              en: `${name} went above estimate`
            },
            body: {
              id: `Total ${name} sudah ${spentText}, lewat ${overText} dari estimasi.`,
              en: `${name} reached ${spentText}, ${overText} above your estimate.`
            }
          },
          {
            title: {
              id: `Pengeluaran ${name} lewat ${overText}`,
              en: `${name} is ${overText} over plan`
            },
            body: {
              id: `Realisasi ${name} mencapai ${spentText} dari rencana ${estText}.`,
              en: `${name} spending hit ${spentText} vs your ${estText} plan.`
            }
          },
          {
            title: {
              id: `Rutin ${name} sedikit membengkak`,
              en: `${name} spending ran higher`
            },
            body: {
              id: `Bulan ini ${name} tercatat ${spentText} (lebih ${overText}).`,
              en: `${name} totaled ${spentText} this month (${overText} over).`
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
              id: `Rutin ${name} hampir penuh`,
              en: `${name} routine almost full`
            },
            body: {
              id: `Pemakaian ${name} sudah ${pct}% (${spentText} dari ${estText}).`,
              en: `${name} is at ${pct}% (${spentText} of ${estText}) this month.`
            }
          },
          {
            title: {
              id: `${name} sudah terpakai ${pct}%`,
              en: `${name} reached ${pct}%`
            },
            body: {
              id: `Rutin ${name} tinggal sedikit lagi menyentuh estimasi ${estText}.`,
              en: `${name} is close to its ${estText} monthly estimate.`
            }
          },
          {
            title: {
              id: `Realisasi ${name} mendekati batas`,
              en: `${name} nearing estimate`
            },
            body: {
              id: `Bulan ini ${name} tercatat ${spentText} (${pct}% dari rencana).`,
              en: `Logged ${spentText} for ${name} (${pct}% of plan).`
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
              id: `Waktunya catat ${name} nih`,
              en: `Time to log ${name}`
            },
            body: {
              id: `Rutin ${name} (${estText}) belum dicatat bulan ini. Yuk lengkapi.`,
              en: `Monthly ${name} (${estText}) isn't logged yet. Add it now.`
            }
          },
          {
            title: {
              id: `${name} bulan ini sudah bayar?`,
              en: `Already paid ${name} this month?`
            },
            body: {
              id: `Belum ada catatan ${name} (${estText}). Kalau sudah, yuk masukkan.`,
              en: `No ${name} entry (${estText}) yet. Log it if already paid.`
            }
          },
          {
            title: {
              id: `Jangan kelewat catat ${name}`,
              en: `Don't forget to log ${name}`
            },
            body: {
              id: `Sudah tanggal ${dayOfMonth}, rutin ${name} (${estText}) masih kosong.`,
              en: `It's day ${dayOfMonth}, and ${name} (${estText}) is still empty.`
            }
          },
          {
            title: {
              id: `Cek lagi rutin ${name} bulan ini`,
              en: `Check your ${name} routine`
            },
            body: {
              id: `Estimasi ${name} ${estText} belum masuk catatan bulan ini.`,
              en: `Your ${name} estimate (${estText}) hasn't been logged yet.`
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

  // 5. Kondisi Wallet (Variasi Copy Stabil, Ringkas Maks 2 Baris & Anti-Bentrok)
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
                id: `Saldo ${wName} sedang kosong`,
                en: `${wName} balance is empty`
              },
              body: {
                id: `Isi ${wName} kini ${formatNotificationIDR(0)}. Bisa transfer dari wallet lain.`,
                en: `${wName} is at ${formatNotificationIDR(0)}. Transfer from another wallet if needed.`
              }
            },
            {
              title: {
                id: `${wName} tersisa ${formatNotificationIDR(0)}`,
                en: `${wName} is down to ${formatNotificationIDR(0)}`
              },
              body: {
                id: `Saldo ${wName} sudah habis. Jangan lupa top up sebelum dipakai.`,
                en: `${wName} has run out. Top it up before your next payment.`
              }
            },
            {
              title: {
                id: `Waktunya isi ulang ${wName}?`,
                en: `Time to top up ${wName}?`
              },
              body: {
                id: `Saldo ${wName} tercatat ${formatNotificationIDR(0)}. Cek lagi atau isi ulang ya.`,
                en: `${wName} sits at ${formatNotificationIDR(0)}. Check or move funds over.`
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
                id: `Saldo ${wName} mulai menipis`,
                en: `${wName} balance is running low`
              },
              body: {
                id: `Saldo ${wName} tinggal ${balText}. Siapkan cadangan biar lancar.`,
                en: `${wName} is down to ${balText}. Keep a buffer for daily needs.`
              }
            },
            {
              title: {
                id: `${wName} tinggal ${balText} lagi`,
                en: `Only ${balText} left in ${wName}`
              },
              body: {
                id: `Sisa dana ${wName} mulai rendah. Cek apakah perlu top up ya.`,
                en: `Balance in ${wName} is getting low. Check if you need a top-up.`
              }
            },
            {
              title: {
                id: `Cek sisa saldo ${wName} ya`,
                en: `Heads up on your ${wName} balance`
              },
              body: {
                id: `${wName} menyisakan ${balText}. Yuk isi ulang biar tidak kurang.`,
                en: `${wName} holds ${balText}. Top up ahead so you don't run short.`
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
        id: `Pengeluaran minggu ini naik ${spikePct}%`,
        en: `Weekly spending jumped ${spikePct}%`
      },
      body: {
        id: topCategory
          ? `Belanja 7 hari terakhir naik, terbesar di ${topCategory.label.id}.`
          : `Belanja 7 hari terakhir ${formatNotificationIDR(last7Expense)}, naik dari minggu lalu.`,
        en: topCategory
          ? `Last 7 days spending rose vs last week, led by ${topCategory.label.en}.`
          : `Last 7 days spending hit ${formatNotificationIDR(last7Expense)}, up vs last week.`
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
        id: 'Belanja bulan ini lebih tinggi',
        en: 'Higher spending this month'
      },
      body: {
        id: `Total bulan ini (${formatNotificationIDR(currentMonthExpense)}) naik ${monthUpPct}% dari bulan lalu.`,
        en: `Spending (${formatNotificationIDR(currentMonthExpense)}) is up ${monthUpPct}% vs last month.`
      }
    });
  }

  // 7. Apresiasi / Surplus Keuangan
  if (
    monthlyBudget &&
    monthlyBudget.totalLimit > 0 &&
    dayOfMonth >= daysInMonth - 4 &&
    currentMonthExpense > 0 &&
    currentMonthExpense <= monthlyBudget.totalLimit * 0.85
  ) {
    const savedBudget = formatNotificationIDR(
      monthlyBudget.totalLimit - currentMonthExpense
    );
    push({
      dedupeKey: `financial_surplus:budget:${currentPeriodKey}`,
      category: 'insight',
      kind: 'financial_surplus',
      title: {
        id: 'Mantap! Anggaran bulan ini aman',
        en: 'Nice! You stayed under budget'
      },
      body: {
        id: `Pengeluaranmu terjaga di bawah anggaran—masih hemat ${savedBudget}!`,
        en: `Spending stayed below budget this month—saving ${savedBudget}!`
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
          id: 'Arus kas bulan ini surplus sehat',
          en: 'Healthy cash flow surplus'
        },
        body: {
          id: `Kamu surplus ${formatNotificationIDR(surplus)} (${surplusPct}%). Cocok disisihkan ke targetmu.`,
          en: `You have a ${formatNotificationIDR(surplus)} surplus (${surplusPct}%). Great to boost goals.`
        }
      });
    }
  }

  // 8. Target Keuangan (Goals: 50%, 85%, 100%, & Risiko Tenggat — Ringkas Maks 2 Baris)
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
              id: `Yeay! Target ${title} tercapai`,
              en: `Yay! ${title} goal reached`
            },
            body: {
              id: `Selamat! Dana ${title} sudah penuh 100% sebesar ${targetText}.`,
              en: `Congrats! Your ${title} fund hit 100% at ${targetText}.`
            }
          },
          {
            title: {
              id: `${title} resmi 100% terkumpul!`,
              en: `${title} is 100% funded!`
            },
            body: {
              id: `Kerja bagus! Target ${title} senilai ${targetText} berhasil tercapai.`,
              en: `Well done! You completed your ${title} goal of ${targetText}.`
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
              id: `Selangkah lagi menuju ${title}`,
              en: `One step away from ${title}`
            },
            body: {
              id: `Progres ${title} sudah ${pct}%, kurang ${remainingText} lagi.`,
              en: `${title} is at ${pct}%, with only ${remainingText} left.`
            }
          },
          {
            title: {
              id: `${title} hampir selesai (${pct}%)`,
              en: `${title} is almost there (${pct}%)`
            },
            body: {
              id: `Keren! Tinggal tambah ${remainingText} biar target ${title} penuh.`,
              en: `So close! Just ${remainingText} more to finish ${title}.`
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
              id: `${title} tembus setengah jalan`,
              en: `${title} passed halfway`
            },
            body: {
              id: `Tabungan ${title} sudah ${pct}% (${savedText}). Terus lanjutkan ya!`,
              en: `${title} reached ${pct}% (${savedText}). Keep it going!`
            }
          },
          {
            title: {
              id: `Progres ${title} makin solid (${pct}%)`,
              en: `Solid progress on ${title} (${pct}%)`
            },
            body: {
              id: `Terkumpul ${savedText} dari target ${targetText} untuk ${title}.`,
              en: `Saved ${savedText} of ${targetText} for ${title}. Great pace!`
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
                id: `Tenggat ${title} sisa ${daysLeft} hari`,
                en: `${daysLeft} days left for ${title}`
              },
              body: {
                id: `Progres ${title} baru ${pct}% (kurang ${remainingText}). Yuk tambah dana.`,
                en: `${title} is at ${pct}% (${remainingText} left). Add extra to stay on track.`
              }
            },
            {
              title: {
                id: `Yuk kebut target ${title}`,
                en: `Time to boost ${title}`
              },
              body: {
                id: `Batas waktu ${title} sisa ${daysLeft} hari dengan kurang ${remainingText}.`,
                en: `${title} deadline is in ${daysLeft} days with ${remainingText} left.`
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
        id: `Ringkasan ${prevLabelId} sudah siap`,
        en: `Your ${prevLabelEn} summary is ready`
      },
      body: {
        id: `Ringkasan arus kas ${prevLabelId} sudah bisa dicek di tab Analisis.`,
        en: `Your ${prevLabelEn} cash flow summary is ready in Analytics.`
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
