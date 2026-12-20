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

const DISMISSED_KEYS_STORAGE = 'mykas_dismissed_notif_keys_v1';
const DISMISSED_KEYS_LIMIT = 300;
const WALLET_LOW_THRESHOLD = 50_000;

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

const DAILY_REMINDER_VARIANTS: ReadonlyArray<{
  title: { id: string; en: string };
  body: { id: string; en: string };
}> = [
  {
    title: {
      id: 'Belum Mencatat Hari Ini?',
      en: "Haven't Recorded Today?"
    },
    body: {
      id: 'Yuk luangkan 10 detik untuk mencatat pengeluaran atau pemasukan hari ini biar arus kasmu tetap rapi.',
      en: "Take 10 seconds to log today's expenses or income so your cash flow stays tidy."
    }
  },
  {
    title: {
      id: 'Ada Transaksi Hari Ini?',
      en: 'Any Transactions Today?'
    },
    body: {
      id: 'Jajan kopi, makan siang, atau ongkos hari ini? Catat sekarang di MyKas selagi masih ingat ya.',
      en: 'Coffee, lunch, or commute today? Log them in MyKas while they are still fresh.'
    }
  },
  {
    title: {
      id: 'Jaga Kebiasaan Rapi Keuangan',
      en: 'Keep Your Money Habit Going'
    },
    body: {
      id: 'Catatan kecil setiap hari bantu kamu lihat arah keuangan bulan ini dengan jauh lebih jelas.',
      en: 'Small daily logs help you see where your monthly finances are heading much more clearly.'
    }
  },
  {
    title: {
      id: 'Cek Struk & Belanja Hari Ini',
      en: "Check Today's Receipts"
    },
    body: {
      id: 'Kalau hari ini ada belanja atau bayar kebutuhan, kamu bisa langsung catat atau scan struknya di MyKas.',
      en: 'If you shopped or paid for anything today, quickly record or scan the receipt in MyKas.'
    }
  },
  {
    title: {
      id: 'Sore Nyaman, Catatan Aman',
      en: 'Quick Evening Check-In'
    },
    body: {
      id: 'Belum ada transaksi tercatat hari ini. Kalau memang tidak ada pengeluaran, mantap—kamu berhasil hemat hari ini!',
      en: 'No transactions logged today yet. If you spent nothing, awesome—you stayed frugal today!'
    }
  }
];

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

export function getDailyReminderCopy(date: Date = new Date()): {
  title: { id: string; en: string };
  body: { id: string; en: string };
} {
  const daySeed =
    date.getFullYear() * 372 + (date.getMonth() + 1) * 31 + date.getDate();
  const index = Math.abs(daySeed) % DAILY_REMINDER_VARIANTS.length;
  return DAILY_REMINDER_VARIANTS[index];
}

function readDismissedKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEYS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? new Set(parsed.filter((k): k is string => typeof k === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

function writeDismissedKeys(keys: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DISMISSED_KEYS_STORAGE,
      JSON.stringify(Array.from(keys).slice(-DISMISSED_KEYS_LIMIT))
    );
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

export function markNotificationKeysDismissed(dedupeKeys: string[]): void {
  if (dedupeKeys.length === 0) return;
  const set = readDismissedKeys();
  dedupeKeys.forEach((key) => {
    if (key.trim()) set.add(key.trim());
  });
  writeDismissedKeys(set);
}

export function unmarkNotificationKeysDismissed(dedupeKeys: string[]): void {
  if (dedupeKeys.length === 0) return;
  const set = readDismissedKeys();
  let changed = false;
  dedupeKeys.forEach((key) => {
    if (set.delete(key.trim())) changed = true;
  });
  if (changed) writeDismissedKeys(set);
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
 * Menambahkan notifikasi baru secara aman dengan aturan anti-duplikasi.
 * Jika dedupeKey sudah ada (atau sebelumnya dihapus pengguna), notifikasi tidak digandakan.
 */
export function appendUniqueNotification(
  existing: MyKasNotification[],
  incoming: CreateNotificationInput,
  dismissedKeys?: Set<string>
): MyKasNotification[] {
  const normalizedKey = incoming.dedupeKey.trim();
  if (!normalizedKey) return existing;

  if (dismissedKeys?.has(normalizedKey)) {
    return existing;
  }

  const alreadyExists = existing.some(
    (item) => item.dedupeKey === normalizedKey
  );
  if (alreadyExists) {
    return existing;
  }

  const nextItem = createNotificationItem({
    ...incoming,
    dedupeKey: normalizedKey
  });

  return [nextItem, ...existing].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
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
 */
export function evaluateSystemNotifications(
  params: EvaluateNotificationsParams
): MyKasNotification[] {
  const dismissedKeys = readDismissedKeys();
  // Bersihkan notifikasi dummy lama (notif-seed-*) secara otomatis
  let next = params.existing.filter(
    (item) => !item.id.startsWith('notif-seed-')
  );

  const now = new Date();
  const todayISO = getLocalDateISO(0);
  const nowTime = formatCurrentTimeHHMM(now);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const dayOfMonth = now.getDate();
  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const daysRemaining = Math.max(1, daysInMonth - dayOfMonth);
  const currentPeriodKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
  const prevPeriodKey = getPreviousPeriodKey(currentPeriodKey);

  const push = (input: Omit<CreateNotificationInput, 'dateISO' | 'timeLabel'>) => {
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
      title: { id: 'Sinkronisasi Berhasil', en: 'Sync Successful' },
      body: {
        id: 'Data keuanganmu sudah tersinkron rapi dengan cloud.',
        en: 'Your financial data is synced safely with the cloud.'
      }
    });
  } else if (syncStatus === 'failed') {
    push({
      dedupeKey: `sync_failed:${todayISO}:${nowTime}`,
      category: 'sync',
      kind: 'sync_failed',
      title: { id: 'Sinkronisasi Tertunda', en: 'Sync Paused' },
      body: {
        id: 'Data belum berhasil disinkronkan. Periksa koneksi internetmu ya, nanti akan dicoba lagi otomatis.',
        en: 'Could not sync your data yet. Check your connection and it will retry automatically.'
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
      const over = periodSpent - limit;
      push({
        dedupeKey: `budget_exceeded:total:${periodKey}`,
        category: 'budget',
        kind: 'budget_exceeded',
        title: { id: 'Anggaran Bulan Ini Terlampaui', en: 'Monthly Budget Exceeded' },
        body: {
          id: `Pengeluaran bulan ini sudah melewati batas anggaran sebesar ${formatNotificationIDR(over)}. Yuk rem dulu pengeluaran non-prioritas.`,
          en: `This month's spending has exceeded your budget by ${formatNotificationIDR(over)}. Time to slow down non-essential spending.`
        }
      });
    } else if (ratio >= 1) {
      push({
        dedupeKey: `budget_depleted:total:${periodKey}`,
        category: 'budget',
        kind: 'budget_depleted',
        title: { id: 'Anggaran Bulan Ini Habis', en: 'Monthly Budget Depleted' },
        body: {
          id: `Batas anggaran bulan ini sudah terpakai 100% (sisa ${formatNotificationIDR(0)}).`,
          en: `Your monthly budget is now 100% used (${formatNotificationIDR(0)} remaining).`
        }
      });
    } else if (ratio >= 0.9) {
      push({
        dedupeKey: `budget_critical:total:90:${periodKey}`,
        category: 'budget',
        kind: 'budget_critical',
        title: { id: 'Anggaran Sudah Kritis', en: 'Budget Getting Critical' },
        body: {
          id: `Anggaran bulan ini sudah terpakai ${pct}%. Sisa ${formatNotificationIDR(remaining)} untuk ${daysRemaining} hari ke depan.`,
          en: `You have used ${pct}% of this month's budget, leaving ${formatNotificationIDR(remaining)} for the next ${daysRemaining} days.`
        }
      });
    } else if (ratio >= 0.8) {
      push({
        dedupeKey: `budget_warning:total:80:${periodKey}`,
        category: 'budget',
        kind: 'budget_warning',
        title: { id: 'Anggaran Hampir Habis', en: 'Budget Nearly Depleted' },
        body: {
          id: `Anggaran bulan ini sudah terpakai ${pct}%. Masih ada sisa ${formatNotificationIDR(remaining)} untuk ${daysRemaining} hari lagi.`,
          en: `Your monthly budget is at ${pct}%. You still have ${formatNotificationIDR(remaining)} left for the next ${daysRemaining} days.`
        }
      });
    } else if (
      periodKey === currentPeriodKey &&
      dayOfMonth >= 4 &&
      dayOfMonth / daysInMonth <= 0.5 &&
      ratio >= 0.62
    ) {
      // Laju Pengeluaran (Burn Rate) lebih cepat dari separuh bulan
      push({
        dedupeKey: `budget_burn_rate:${periodKey}`,
        category: 'budget',
        kind: 'budget_burn_rate',
        title: {
          id: 'Pengeluaran Lebih Cepat dari Biasanya',
          en: 'Spending Faster Than Usual'
        },
        body: {
          id: `Di tanggal ${dayOfMonth}, anggaran bulan ini sudah terpakai ${pct}% (sisa ${formatNotificationIDR(remaining)}). Yuk atur ritmenya biar tetap aman sampai akhir bulan.`,
          en: `By day ${dayOfMonth}, you have already used ${pct}% of your budget (${formatNotificationIDR(remaining)} left). Pace it so it lasts the month.`
        }
      });
    }

    // 3. Anggaran Per Kategori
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
      const catNameId = cat.categoryLabel.id;
      const catNameEn = cat.categoryLabel.en;

      if (catSpent > cat.limit) {
        const overCat = catSpent - cat.limit;
        push({
          dedupeKey: `budget_exceeded:cat:${cat.categoryKey}:${periodKey}`,
          category: 'budget',
          kind: 'budget_exceeded',
          title: {
            id: `Anggaran ${catNameId} Terlampaui`,
            en: `${catNameEn} Budget Exceeded`
          },
          body: {
            id: `Pengeluaran kategori ${catNameId} melewati batas sebesar ${formatNotificationIDR(overCat)}.`,
            en: `Spending in ${catNameEn} has exceeded its budget by ${formatNotificationIDR(overCat)}.`
          }
        });
      } else if (catRatio >= 1) {
        push({
          dedupeKey: `budget_depleted:cat:${cat.categoryKey}:${periodKey}`,
          category: 'budget',
          kind: 'budget_depleted',
          title: {
            id: `Anggaran ${catNameId} Habis`,
            en: `${catNameEn} Budget Depleted`
          },
          body: {
            id: `Anggaran kategori ${catNameId} sudah terpakai penuh (sisa ${formatNotificationIDR(0)}).`,
            en: `Your ${catNameEn} budget is fully used (${formatNotificationIDR(0)} remaining).`
          }
        });
      } else if (catRatio >= 0.8) {
        const catLeft = Math.max(0, cat.limit - catSpent);
        push({
          dedupeKey: `budget_warning:cat:${cat.categoryKey}:80:${periodKey}`,
          category: 'budget',
          kind: catRatio >= 0.9 ? 'budget_critical' : 'budget_warning',
          title: {
            id: `Anggaran ${catNameId} Hampir Habis`,
            en: `${catNameEn} Budget Nearly Full`
          },
          body: {
            id: `Kategori ${catNameId} sudah terpakai ${catPct}% (tersisa ${formatNotificationIDR(catLeft)}).`,
            en: `${catNameEn} has reached ${catPct}% of its budget (${formatNotificationIDR(catLeft)} left).`
          }
        });
      }
    });
  }

  // 4. Pos Rutin (Realisasi ≥90%, Melewati Estimasi, atau Pos Bulanan Belum Tercatat)
  routineItems.forEach((item) => {
    const estMonthly =
      Math.max(0, Math.round(item.amountPerCycle)) *
      ROUTINE_FREQ_MULTIPLIER[item.frequency];
    if (estMonthly <= 0) return;

    const spent = spentByRoutineCurrent.get(item.id) || 0;
    const ratio = spent / estMonthly;
    const pct = Math.round(ratio * 100);

    if (spent > estMonthly) {
      const over = spent - estMonthly;
      push({
        dedupeKey: `routine_exceeded:${item.id}:${currentPeriodKey}`,
        category: 'recurring_bills',
        kind: 'routine_exceeded',
        title: {
          id: `Pos Rutin "${item.name}" Melewati Estimasi`,
          en: `Routine "${item.name}" Over Estimate`
        },
        body: {
          id: `Pengeluaran Pos Rutin ${item.name} bulan ini sudah ${formatNotificationIDR(spent)}, lebih tinggi ${formatNotificationIDR(over)} dari estimasi.`,
          en: `Your ${item.name} routine reached ${formatNotificationIDR(spent)} this month, ${formatNotificationIDR(over)} above estimate.`
        }
      });
    } else if (ratio >= 0.9) {
      push({
        dedupeKey: `routine_warning:${item.id}:90:${currentPeriodKey}`,
        category: 'recurring_bills',
        kind: 'routine_warning',
        title: {
          id: `Pos Rutin "${item.name}" Hampir Penuh`,
          en: `Routine "${item.name}" Almost Full`
        },
        body: {
          id: `Pos Rutin ${item.name} sudah terpakai ${pct}% (${formatNotificationIDR(spent)} dari estimasi ${formatNotificationIDR(estMonthly)}).`,
          en: `Routine ${item.name} is at ${pct}% (${formatNotificationIDR(spent)} of ${formatNotificationIDR(estMonthly)} estimate).`
        }
      });
    } else if (
      item.frequency === 'monthly' &&
      spent === 0 &&
      dayOfMonth >= 20
    ) {
      push({
        dedupeKey: `routine_unrecorded:${item.id}:${currentPeriodKey}`,
        category: 'recurring_bills',
        kind: 'routine_unrecorded',
        title: {
          id: `Pos Bulanan "${item.name}" Belum Tercatat`,
          en: `Monthly Routine "${item.name}" Unrecorded`
        },
        body: {
          id: `Pos bulanan ${item.name} (estimasi ${formatNotificationIDR(estMonthly)}) belum tercatat bulan ini. Jangan lupa dicatat ya!`,
          en: `Monthly routine ${item.name} (est. ${formatNotificationIDR(estMonthly)}) hasn't been logged this month yet.`
        }
      });
    }
  });

  // 5. Kondisi Wallet (Saldo Habis / Menipis — hanya jika akun sudah aktif bertransaksi)
  if (transactions.length > 0 && wallets.length > 0) {
    wallets.forEach((wallet) => {
      const bal = Math.max(0, Math.round(wallet.balance || 0));
      if (bal === 0) {
        push({
          dedupeKey: `wallet_empty:${wallet.id}:${currentPeriodKey}`,
          category: 'wallet',
          kind: 'wallet_empty',
          title: {
            id: `Saldo Wallet ${wallet.name} Kosong`,
            en: `${wallet.name} Balance Is Empty`
          },
          body: {
            id: `Saldo di ${wallet.name} saat ini ${formatNotificationIDR(0)}. Kamu bisa top up atau transfer dari wallet lain kalau masih dipakai.`,
            en: `Your ${wallet.name} balance is currently ${formatNotificationIDR(0)}. Top up or transfer from another wallet if needed.`
          }
        });
      } else if (bal <= WALLET_LOW_THRESHOLD) {
        push({
          dedupeKey: `wallet_low:${wallet.id}:${currentPeriodKey}`,
          category: 'wallet',
          kind: 'wallet_low',
          title: {
            id: `Saldo Wallet ${wallet.name} Menipis`,
            en: `Low Balance in ${wallet.name}`
          },
          body: {
            id: `Saldo ${wallet.name} tinggal ${formatNotificationIDR(bal)}. Siapkan cadangan supaya transaksi harian tetap lancar.`,
            en: `Your ${wallet.name} balance is down to ${formatNotificationIDR(bal)}. Consider topping up for daily needs.`
          }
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
        id: 'Pengeluaran Minggu Ini Meningkat',
        en: 'Weekly Spending Spiked'
      },
      body: {
        id: topCategory
          ? `Pengeluaran 7 hari terakhir naik ${spikePct}% dibanding minggu lalu, paling besar di kategori ${topCategory.label.id}.`
          : `Pengeluaran 7 hari terakhir naik ${spikePct}% (${formatNotificationIDR(last7Expense)}) dibanding minggu lalu.`,
        en: topCategory
          ? `Spending over the last 7 days jumped ${spikePct}% vs last week, led by ${topCategory.label.en}.`
          : `Spending over the last 7 days rose ${spikePct}% (${formatNotificationIDR(last7Expense)}) vs last week.`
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
        id: 'Pengeluaran Bulan Ini Lebih Tinggi',
        en: 'Higher Spending This Month'
      },
      body: {
        id: `Total pengeluaran bulan ini (${formatNotificationIDR(currentMonthExpense)}) naik ${monthUpPct}% dibanding bulan lalu.`,
        en: `This month's spending (${formatNotificationIDR(currentMonthExpense)}) is up ${monthUpPct}% compared to last month.`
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
    const savedBudget = monthlyBudget.totalLimit - currentMonthExpense;
    push({
      dedupeKey: `financial_surplus:budget:${currentPeriodKey}`,
      category: 'insight',
      kind: 'financial_surplus',
      title: {
        id: 'Mantap! Anggaran Bulan Ini Terjaga',
        en: 'Great Job Staying Under Budget!'
      },
      body: {
        id: `Pengeluaranmu bulan ini tetap terkendali di bawah anggaran—masih hemat ${formatNotificationIDR(savedBudget)}!`,
        en: `Your spending stayed well under budget this month—you saved ${formatNotificationIDR(savedBudget)}!`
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
          id: 'Arus Kas Bulan Ini Surplus Sehat',
          en: 'Healthy Monthly Cash Flow Surplus'
        },
        body: {
          id: `Keren! Arus kasmu surplus ${formatNotificationIDR(surplus)} (${surplusPct}% dari pemasukan). Cocok banget disisihkan ke targetmu.`,
          en: `Awesome! You have a ${formatNotificationIDR(surplus)} surplus (${surplusPct}% of income). Great time to boost your goals.`
        }
      });
    }
  }

  // 8. Target Keuangan (Goals: 50%, 85%, 100%, & Risiko Tenggat)
  goals.forEach((goal) => {
    if (!goal.targetAmount || goal.targetAmount <= 0) return;
    const saved = Math.max(0, goal.savedAmount || 0);
    const ratio = saved / goal.targetAmount;
    const pct = Math.min(100, Math.round(ratio * 100));
    const remainingGoal = Math.max(0, goal.targetAmount - saved);

    if (saved >= goal.targetAmount) {
      push({
        dedupeKey: `goal_achieved:${goal.id}`,
        category: 'goals',
        kind: 'goal_achieved',
        title: { id: 'Target Keuangan Tercapai!', en: 'Financial Goal Achieved!' },
        body: {
          id: `Selamat! Target "${goal.title}" sudah tercapai 100% (${formatNotificationIDR(goal.targetAmount)}).`,
          en: `Congratulations! Your goal "${goal.title}" has reached 100% (${formatNotificationIDR(goal.targetAmount)}).`
        }
      });
    } else if (ratio >= 0.85) {
      push({
        dedupeKey: `goal_near_complete:${goal.id}:85`,
        category: 'goals',
        kind: 'goal_near_complete',
        title: {
          id: `Target "${goal.title}" Hampir Tercapai`,
          en: `Goal "${goal.title}" Almost There`
        },
        body: {
          id: `Tinggal selangkah lagi! Progres "${goal.title}" sudah ${pct}%, kurang ${formatNotificationIDR(remainingGoal)} lagi.`,
          en: `So close! "${goal.title}" is at ${pct}%, with only ${formatNotificationIDR(remainingGoal)} left to go.`
        }
      });
    } else if (ratio >= 0.5) {
      push({
        dedupeKey: `goal_approaching:${goal.id}:50`,
        category: 'goals',
        kind: 'goal_approaching',
        title: {
          id: `Target "${goal.title}" Tembus Setengah Jalan`,
          en: `Goal "${goal.title}" Passed Halfway`
        },
        body: {
          id: `Progres mantap! Target "${goal.title}" sudah mencapai ${pct}% (${formatNotificationIDR(saved)}). Terus lanjutkan ya.`,
          en: `Great progress! "${goal.title}" has reached ${pct}% (${formatNotificationIDR(saved)}). Keep it up!`
        }
      });
    }

    if (goal.deadlineISO && ratio < 0.75) {
      const daysLeft = diffCalendarDays(todayISO, goal.deadlineISO);
      if (daysLeft !== null && daysLeft >= 1 && daysLeft <= 14) {
        push({
          dedupeKey: `goal_at_risk:${goal.id}:${currentPeriodKey}`,
          category: 'goals',
          kind: 'goal_at_risk',
          title: {
            id: `Tenggat "${goal.title}" Semakin Dekat`,
            en: `"${goal.title}" Deadline Approaching`
          },
          body: {
            id: `Sisa ${daysLeft} hari lagi menuju target "${goal.title}" (baru ${pct}%). Yuk sisihkan dana tambahan agar tetap sesuai rencana.`,
            en: `${daysLeft} days left for "${goal.title}" (currently ${pct}%). Consider setting aside extra funds to stay on track.`
          }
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
      title: { id: 'Laporan Bulanan Siap Dilihat', en: 'Monthly Report Is Ready' },
      body: {
        id: `Ringkasan keuangan bulan ${prevLabelId} sudah tersedia di tab Analisis. Yuk intip evaluasinya!`,
        en: `Your ${prevLabelEn} financial summary is ready in the Analytics tab. Check out your highlights!`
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
