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
      id: 'Belum sempat catat hari ini?',
      en: "Haven't logged anything today?"
    },
    body: {
      id: 'Cukup 10 detik untuk merapikan pengeluaran atau pemasukan hari ini di MyKas.',
      en: "Take 10 seconds to tidy up today's expenses or income in MyKas."
    }
  },
  {
    title: {
      id: 'Ada transaksi yang lewat hari ini?',
      en: 'Any quick spend to note today?'
    },
    body: {
      id: 'Makan, ongkos, atau jajan hari ini bisa langsung kamu catat selagi masih ingat.',
      en: 'Meals, fares, or snacks today are easy to log while still fresh.'
    }
  },
  {
    title: {
      id: 'Jaga ritme catatan keuanganmu',
      en: 'Keep your money log flowing'
    },
    body: {
      id: 'Catatan harian yang konsisten bikin evaluasi akhir bulan jauh lebih ringan.',
      en: 'Steady daily entries make end-of-month reviews much easier.'
    }
  },
  {
    title: {
      id: 'Ada struk belanja hari ini?',
      en: 'Got a receipt from today?'
    },
    body: {
      id: 'Scan atau tulis nominalnya di MyKas supaya saldo wallet tetap sinkron.',
      en: 'Scan or enter the total in MyKas so your wallet balances stay accurate.'
    }
  },
  {
    title: {
      id: 'Cek singkat sebelum malam',
      en: 'Quick evening check-in'
    },
    body: {
      id: 'Belum ada transaksi hari ini. Kalau memang nihil pengeluaran, berarti aman terkendali!',
      en: 'No entries yet today. If you spent nothing, nice work staying on track!'
    }
  }
];

function hashStringSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function pickVariant<T>(variants: ReadonlyArray<T>, seedKey: string): T {
  const idx = hashStringSeed(seedKey) % variants.length;
  return variants[idx];
}

function buildRoutineUnrecordedCopy(
  name: string,
  estMonthlyText: string,
  seedKey: string
): { title: { id: string; en: string }; body: { id: string; en: string } } {
  const variants: ReadonlyArray<{
    title: { id: string; en: string };
    body: { id: string; en: string };
  }> = [
    {
      title: {
        id: `Jadwal ${name} menanti dicatat`,
        en: `${name} is waiting to be logged`
      },
      body: {
        id: `Estimasi bulan ini sekitar ${estMonthlyText}. Sudah dibayarkan atau masih dijadwalkan?`,
        en: `Estimated around ${estMonthlyText} this month. Paid already or still upcoming?`
      }
    },
    {
      title: {
        id: `Jangan lupa cek ${name} bulan ini`,
        en: `Time to check ${name} this month`
      },
      body: {
        id: `Belum ada catatan masuk untuk ${name} (patokan ${estMonthlyText}).`,
        en: `No entry recorded yet for ${name} (benchmark ${estMonthlyText}).`
      }
    },
    {
      title: {
        id: `${name} belum masuk di MyKas`,
        en: `${name} isn't on the board yet`
      },
      body: {
        id: `Siapkan alokasi sekitar ${estMonthlyText} kalau pengeluaran ini memang berjalan.`,
        en: `Keep about ${estMonthlyText} in mind if this bill is going through.`
      }
    },
    {
      title: {
        id: `Pengingat santai untuk ${name}`,
        en: `Gentle nudge for ${name}`
      },
      body: {
        id: `Periode sudah masuk akhir bulan dan ${name} (est. ${estMonthlyText}) belum tercatat.`,
        en: `Late in the month and ${name} (est. ${estMonthlyText}) still has no entry.`
      }
    }
  ];
  return pickVariant(variants, seedKey);
}

function buildRoutineWarningCopy(
  name: string,
  pct: number,
  spentText: string,
  estMonthlyText: string,
  seedKey: string
): { title: { id: string; en: string }; body: { id: string; en: string } } {
  const variants: ReadonlyArray<{
    title: { id: string; en: string };
    body: { id: string; en: string };
  }> = [
    {
      title: {
        id: `${name} sudah menyentuh ${pct}%`,
        en: `${name} just hit ${pct}%`
      },
      body: {
        id: `Sudah terpakai ${spentText} dari estimasi ${estMonthlyText} bulan ini.`,
        en: `${spentText} used out of the ${estMonthlyText} monthly estimate.`
      }
    },
    {
      title: {
        id: `Jatah ${name} hampir penuh`,
        en: `${name} allowance is nearly full`
      },
      body: {
        id: `Realisasi ${name} berada di ${pct}% (${spentText} / ${estMonthlyText}).`,
        en: `${name} is sitting at ${pct}% (${spentText} / ${estMonthlyText}).`
      }
    },
    {
      title: {
        id: `Pantau laju ${name} bulan ini`,
        en: `Keep an eye on ${name}`
      },
      body: {
        id: `Sisa ruang di pos ini makin tipis—${spentText} dari ${estMonthlyText}.`,
        en: `Headroom is getting tight—${spentText} of ${estMonthlyText} used.`
      }
    }
  ];
  return pickVariant(variants, seedKey);
}

function buildRoutineExceededCopy(
  name: string,
  spentText: string,
  overText: string,
  seedKey: string
): { title: { id: string; en: string }; body: { id: string; en: string } } {
  const variants: ReadonlyArray<{
    title: { id: string; en: string };
    body: { id: string; en: string };
  }> = [
    {
      title: {
        id: `${name} lewat dari estimasi`,
        en: `${name} passed its estimate`
      },
      body: {
        id: `Tercatat ${spentText} bulan ini, selisih ${overText} di atas perkiraan.`,
        en: `Logged ${spentText} this month, ${overText} above expectation.`
      }
    },
    {
      title: {
        id: `Alokasi ${name} terlampaui`,
        en: `${name} went over plan`
      },
      body: {
        id: `Kelebihan ${overText} dibanding estimasi awal untuk ${name}.`,
        en: `Extra ${overText} compared with the initial plan for ${name}.`
      }
    },
    {
      title: {
        id: `Cek selisih pos ${name}`,
        en: `Review ${name} overrun`
      },
      body: {
        id: `Total ${spentText} sudah melewati batas estimasi sebesar ${overText}.`,
        en: `Total ${spentText} is now ${overText} above the estimated mark.`
      }
    }
  ];
  return pickVariant(variants, seedKey);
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

export function evaluateSystemNotifications(
  params: EvaluateNotificationsParams
): MyKasNotification[] {
  const dismissedKeys = readDismissedKeys();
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

  if (syncStatus === 'success') {
    push({
      dedupeKey: `sync_success:${todayISO}:${nowTime}`,
      category: 'sync',
      kind: 'sync_success',
      title: { id: 'Data sudah sinkron', en: 'Data is in sync' },
      body: {
        id: 'Catatan keuanganmu aman tersimpan di cloud.',
        en: 'Your financial records are safely backed up to the cloud.'
      }
    });
  } else if (syncStatus === 'failed') {
    push({
      dedupeKey: `sync_failed:${todayISO}:${nowTime}`,
      category: 'sync',
      kind: 'sync_failed',
      title: { id: 'Sinkronisasi tertunda', en: 'Sync paused' },
      body: {
        id: 'Koneksi sedang kurang stabil. Nanti akan dicoba lagi otomatis.',
        en: 'Connection looks shaky. We will retry automatically.'
      }
    });
  }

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
        title: {
          id: 'Anggaran bulan ini lewat batas',
          en: 'Monthly budget passed'
        },
        body: {
          id: `Selisih ${formatNotificationIDR(over)} dari batas. Yuk tahan dulu belanja yang kurang mendesak.`,
          en: `${formatNotificationIDR(over)} over limit. Pause non-essential spending for a bit.`
        }
      });
    } else if (ratio >= 1) {
      push({
        dedupeKey: `budget_depleted:total:${periodKey}`,
        category: 'budget',
        kind: 'budget_depleted',
        title: {
          id: 'Anggaran bulanan sudah habis',
          en: 'Monthly budget is used up'
        },
        body: {
          id: `Seluruh kuota bulan ini sudah terpakai (sisa ${formatNotificationIDR(0)}).`,
          en: `All of this month's budget is used (${formatNotificationIDR(0)} left).`
        }
      });
    } else if (ratio >= 0.9) {
      push({
        dedupeKey: `budget_critical:total:90:${periodKey}`,
        category: 'budget',
        kind: 'budget_critical',
        title: {
          id: `Sisa anggaran tinggal ${formatNotificationIDR(remaining)}`,
          en: `${formatNotificationIDR(remaining)} left in budget`
        },
        body: {
          id: `Sudah ${pct}% terpakai untuk ${daysRemaining} hari tersisa bulan ini.`,
          en: `${pct}% used with ${daysRemaining} days left in the month.`
        }
      });
    } else if (ratio >= 0.8) {
      push({
        dedupeKey: `budget_warning:total:80:${periodKey}`,
        category: 'budget',
        kind: 'budget_warning',
        title: {
          id: `Anggaran sudah ${pct}% terpakai`,
          en: `Budget is at ${pct}%`
        },
        body: {
          id: `Masih ada ${formatNotificationIDR(remaining)} buat ${daysRemaining} hari ke depan.`,
          en: `${formatNotificationIDR(remaining)} still available for the next ${daysRemaining} days.`
        }
      });
    } else if (
      periodKey === currentPeriodKey &&
      dayOfMonth >= 4 &&
      dayOfMonth / daysInMonth <= 0.5 &&
      ratio >= 0.62
    ) {
      push({
        dedupeKey: `budget_burn_rate:${periodKey}`,
        category: 'budget',
        kind: 'budget_burn_rate',
        title: {
          id: 'Belanja jalan lebih cepat',
          en: 'Spending is moving fast'
        },
        body: {
          id: `Baru tanggal ${dayOfMonth} tapi sudah ${pct}% (sisa ${formatNotificationIDR(remaining)}).`,
          en: `Only day ${dayOfMonth} and already at ${pct}% (${formatNotificationIDR(remaining)} left).`
        }
      });
    }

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
            id: `${catNameId} lewat batas anggaran`,
            en: `${catNameEn} passed its limit`
          },
          body: {
            id: `Melebihi kuota sebesar ${formatNotificationIDR(overCat)} di periode ini.`,
            en: `Over its cap by ${formatNotificationIDR(overCat)} this period.`
          }
        });
      } else if (catRatio >= 1) {
        push({
          dedupeKey: `budget_depleted:cat:${cat.categoryKey}:${periodKey}`,
          category: 'budget',
          kind: 'budget_depleted',
          title: {
            id: `Kuota ${catNameId} sudah habis`,
            en: `${catNameEn} quota is empty`
          },
          body: {
            id: `Seluruh anggaran ${catNameId} sudah terpakai bulan ini.`,
            en: `All of your ${catNameEn} budget is used this month.`
          }
        });
      } else if (catRatio >= 0.8) {
        const catLeft = Math.max(0, cat.limit - catSpent);
        push({
          dedupeKey: `budget_warning:cat:${cat.categoryKey}:80:${periodKey}`,
          category: 'budget',
          kind: catRatio >= 0.9 ? 'budget_critical' : 'budget_warning',
          title: {
            id: `${catNameId} tinggal ${formatNotificationIDR(catLeft)}`,
            en: `${formatNotificationIDR(catLeft)} left in ${catNameEn}`
          },
          body: {
            id: `Sudah ${catPct}% dari batas kategori yang kamu atur.`,
            en: `Already at ${catPct}% of your set category limit.`
          }
        });
      }
    });
  }

  routineItems.forEach((item) => {
    const estMonthly =
      Math.max(0, Math.round(item.amountPerCycle)) *
      ROUTINE_FREQ_MULTIPLIER[item.frequency];
    if (estMonthly <= 0) return;

    const spent = spentByRoutineCurrent.get(item.id) || 0;
    const ratio = spent / estMonthly;
    const pct = Math.round(ratio * 100);
    const seedKey = `${item.id}:${item.name}:${currentPeriodKey}`;

    if (spent > estMonthly) {
      const over = spent - estMonthly;
      const copy = buildRoutineExceededCopy(
        item.name,
        formatNotificationIDR(spent),
        formatNotificationIDR(over),
        seedKey
      );
      push({
        dedupeKey: `routine_exceeded:${item.id}:${currentPeriodKey}`,
        category: 'recurring_bills',
        kind: 'routine_exceeded',
        title: copy.title,
        body: copy.body
      });
    } else if (ratio >= 0.9) {
      const copy = buildRoutineWarningCopy(
        item.name,
        pct,
        formatNotificationIDR(spent),
        formatNotificationIDR(estMonthly),
        seedKey
      );
      push({
        dedupeKey: `routine_warning:${item.id}:90:${currentPeriodKey}`,
        category: 'recurring_bills',
        kind: 'routine_warning',
        title: copy.title,
        body: copy.body
      });
    } else if (
      item.frequency === 'monthly' &&
      spent === 0 &&
      dayOfMonth >= 20
    ) {
      const copy = buildRoutineUnrecordedCopy(
        item.name,
        formatNotificationIDR(estMonthly),
        seedKey
      );
      push({
        dedupeKey: `routine_unrecorded:${item.id}:${currentPeriodKey}`,
        category: 'recurring_bills',
        kind: 'routine_unrecorded',
        title: copy.title,
        body: copy.body
      });
    }
  });

  if (transactions.length > 0 && wallets.length > 0) {
    wallets.forEach((wallet) => {
      const bal = Math.max(0, Math.round(wallet.balance || 0));
      if (bal === 0) {
        push({
          dedupeKey: `wallet_empty:${wallet.id}:${currentPeriodKey}`,
          category: 'wallet',
          kind: 'wallet_empty',
          title: {
            id: `${wallet.name} sedang kosong`,
            en: `${wallet.name} is at zero`
          },
          body: {
            id: `Pindahkan saldo ke ${wallet.name} kalau masih dipakai transaksi.`,
            en: `Top up ${wallet.name} if you still plan to use it.`
          }
        });
      } else if (bal <= WALLET_LOW_THRESHOLD) {
        push({
          dedupeKey: `wallet_low:${wallet.id}:${currentPeriodKey}`,
          category: 'wallet',
          kind: 'wallet_low',
          title: {
            id: `Saldo ${wallet.name} tinggal ${formatNotificationIDR(bal)}`,
            en: `${wallet.name} down to ${formatNotificationIDR(bal)}`
          },
          body: {
            id: `Siapkan dana cadangan biar transaksi harianmu tetap lancar.`,
            en: `Consider topping up so daily payments stay smooth.`
          }
        });
      }
    });
  }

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
        id: `Belanja 7 hari naik ${spikePct}%`,
        en: `7-day spend up ${spikePct}%`
      },
      body: {
        id: topCategory
          ? `Paling terasa di ${topCategory.label.id} dibanding pekan sebelumnya.`
          : `Total ${formatNotificationIDR(last7Expense)} dibanding pekan lalu.`,
        en: topCategory
          ? `Mostly driven by ${topCategory.label.en} vs last week.`
          : `${formatNotificationIDR(last7Expense)} compared with last week.`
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
        id: `Pengeluaran naik ${monthUpPct}% dari bulan lalu`,
        en: `Spending up ${monthUpPct}% vs last month`
      },
      body: {
        id: `Total bulan ini sudah ${formatNotificationIDR(currentMonthExpense)}.`,
        en: `This month is already at ${formatNotificationIDR(currentMonthExpense)}.`
      }
    });
  }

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
        id: `Hemat ${formatNotificationIDR(savedBudget)} di anggaran`,
        en: `Saved ${formatNotificationIDR(savedBudget)} under budget`
      },
      body: {
        id: `Menjelang tutup bulan, pengeluaranmu masih aman di bawah batas.`,
        en: `Heading into month-end, your spending stays safely below limit.`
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
          id: `Surplus arus kas ${formatNotificationIDR(surplus)}`,
          en: `${formatNotificationIDR(surplus)} cash flow surplus`
        },
        body: {
          id: `Sekitar ${surplusPct}% pemasukan masih tersisa—pas buat tambah tabungan.`,
          en: `About ${surplusPct}% of income remains—great timing to boost savings.`
        }
      });
    }
  }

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
        title: {
          id: `${goal.title} tercapai 100%`,
          en: `${goal.title} reached 100%`
        },
        body: {
          id: `Target ${formatNotificationIDR(goal.targetAmount)} sudah penuh.`,
          en: `Your ${formatNotificationIDR(goal.targetAmount)} target is complete.`
        }
      });
    } else if (ratio >= 0.85) {
      push({
        dedupeKey: `goal_near_complete:${goal.id}:85`,
        category: 'goals',
        kind: 'goal_near_complete',
        title: {
          id: `${goal.title} kurang ${formatNotificationIDR(remainingGoal)}`,
          en: `${formatNotificationIDR(remainingGoal)} left for ${goal.title}`
        },
        body: {
          id: `Sudah ${pct}% terkumpul—tinggal sedikit lagi.`,
          en: `Already at ${pct}%—just a final push to go.`
        }
      });
    } else if (ratio >= 0.5) {
      push({
        dedupeKey: `goal_approaching:${goal.id}:50`,
        category: 'goals',
        kind: 'goal_approaching',
        title: {
          id: `${goal.title} tembus ${pct}%`,
          en: `${goal.title} passed ${pct}%`
        },
        body: {
          id: `Terkumpul ${formatNotificationIDR(saved)} dari target.`,
          en: `${formatNotificationIDR(saved)} saved toward your target.`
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
            id: `Tenggat ${goal.title} ${daysLeft} hari lagi`,
            en: `${daysLeft} days left for ${goal.title}`
          },
          body: {
            id: `Baru ${pct}% terkumpul—coba tambah setoran bila sempat.`,
            en: `At ${pct}% so far—consider an extra deposit if possible.`
          }
        });
      }
    }
  });

  if (dayOfMonth <= 5 && prevMonthTxCount > 0) {
    const prevLabelId = formatMonthYearLabel(prevPeriodKey, 'id');
    const prevLabelEn = formatMonthYearLabel(prevPeriodKey, 'en');
    push({
      dedupeKey: `monthly_report_available:${prevPeriodKey}`,
      category: 'monthly_report',
      kind: 'monthly_report_available',
      title: {
        id: `Ringkasan ${prevLabelId} sudah siap`,
        en: `${prevLabelEn} recap is ready`
      },
      body: {
        id: 'Buka tab Analisis untuk melihat ringkasan pengeluaran dan targetmu.',
        en: 'Open Analytics to check your spending highlights and progress.'
      }
    });
  }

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
