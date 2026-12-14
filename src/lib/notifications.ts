import {
  MonthlyBudgetPlan,
  MyKasNotification,
  MyKasNotificationCategory,
  MyKasNotificationKind,
  MyKasTransaction
} from '../types/finance';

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
  switch (category) {
    case 'recurring_bills':
      return lang === 'id'
        ? 'Transaksi Berulang & Tagihan'
        : 'Recurring & Bills';
    case 'budget':
      return lang === 'id' ? 'Anggaran' : 'Budget';
    case 'goals':
      return lang === 'id' ? 'Target Keuangan' : 'Financial Goals';
    case 'monthly_report':
      return lang === 'id' ? 'Laporan Bulanan' : 'Monthly Report';
    case 'security':
      return lang === 'id' ? 'Keamanan Akun' : 'Account Security';
    case 'sync':
      return lang === 'id' ? 'Sinkronisasi' : 'Sync';
  }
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
 * Jika dedupeKey sudah ada, notifikasi tidak digandakan.
 */
export function appendUniqueNotification(
  existing: MyKasNotification[],
  incoming: CreateNotificationInput
): MyKasNotification[] {
  const normalizedKey = incoming.dedupeKey.trim();
  if (!normalizedKey) return existing;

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

/**
 * Mengembalikan hanya notifikasi baru yang belum ada pada daftar sebelumnya
 * (berdasarkan dedupeKey) agar pemanggilan Local Notification tidak duplikat.
 */
export function findNewlyAddedNotifications(
  previous: MyKasNotification[],
  next: MyKasNotification[]
): MyKasNotification[] {
  const previousKeys = new Set(previous.map((item) => item.dedupeKey));
  return next.filter((item) => !previousKeys.has(item.dedupeKey));
}

/**
 * Mengubah satu notifikasi menjadi sudah dibaca saat ditekan (tap-to-read).
 */
export function markNotificationAsRead(
  items: MyKasNotification[],
  notificationId: string
): MyKasNotification[] {
  return items.map((item) =>
    item.id === notificationId ? { ...item, isRead: true } : item
  );
}

/**
 * Menandai seluruh notifikasi sebagai sudah dibaca ("Baca Semua").
 */
export function markAllNotificationsAsRead(
  items: MyKasNotification[]
): MyKasNotification[] {
  return items.map((item) => (item.isRead ? item : { ...item, isRead: true }));
}

export function countUnreadNotifications(items: MyKasNotification[]): number {
  return items.filter((item) => !item.isRead).length;
}

/**
 * Menghasilkan daftar awal notifikasi MyKas yang mencerminkan seluruh kategori
 * utama dengan format nominal berspasi (Rp 54.900, Rp 0, Rp 50.000, Rp 5.000.000).
 */
export function buildInitialMyKasNotifications(): MyKasNotification[] {
  const todayISO = getLocalDateISO(0);
  const yesterdayISO = getLocalDateISO(-1);
  const earlierDateISO = getLocalDateISO(-2);

  const seeds: CreateNotificationInput[] = [
    {
      dedupeKey: 'recurring_reminder:streaming:2026-10-07',
      category: 'recurring_bills',
      kind: 'recurring_reminder',
      dateISO: todayISO,
      timeLabel: '10:24',
      createdAt: `${todayISO}T10:24:00.000Z`,
      isRead: false,
      title: {
        id: 'Pengingat Transaksi Berulang',
        en: 'Recurring Transaction Reminder'
      },
      body: {
        id: 'Besok, 7 Okt 2025 akan ada pencatatan otomatis “Langganan Streaming” sebesar Rp 54.900.',
        en: 'Tomorrow, Oct 7, 2025, an automatic entry for “Streaming Subscription” of Rp 54.900 will run.'
      }
    },
    {
      dedupeKey: 'goal_approaching:bali-trip:80',
      category: 'goals',
      kind: 'goal_approaching',
      dateISO: todayISO,
      timeLabel: '09:17',
      createdAt: `${todayISO}T09:17:00.000Z`,
      isRead: false,
      title: {
        id: 'Target Keuangan Mendekati',
        en: 'Financial Goal Approaching'
      },
      body: {
        id: 'Target “Liburan ke Bali” telah mencapai 80% dari target.',
        en: 'Goal “Trip to Bali” has reached 80% of its target.'
      }
    },
    {
      dedupeKey: 'budget_warning:transport:90:2025-10',
      category: 'budget',
      kind: 'budget_warning',
      dateISO: todayISO,
      timeLabel: '08:03',
      createdAt: `${todayISO}T08:03:00.000Z`,
      isRead: false,
      title: {
        id: 'Anggaran Hampir Habis',
        en: 'Budget Nearly Depleted'
      },
      body: {
        id: 'Anggaran kategori Transportasi telah terpakai 90% dari anggaran.',
        en: 'The Transportation budget category has used 90% of its allocation.'
      }
    },
    {
      dedupeKey: 'budget_critical:shopping:90:2025-10',
      category: 'budget',
      kind: 'budget_critical',
      dateISO: yesterdayISO,
      timeLabel: '20:00',
      createdAt: `${yesterdayISO}T20:00:00.000Z`,
      isRead: true,
      title: {
        id: 'Anggaran Kritis',
        en: 'Critical Budget Alert'
      },
      body: {
        id: 'Anggaran kategori Belanja telah terpakai 90% dari anggaran.',
        en: 'The Shopping budget category has used 90% of its allocation.'
      }
    },
    {
      dedupeKey: 'budget_depleted:food-drink:2025-10',
      category: 'budget',
      kind: 'budget_depleted',
      dateISO: yesterdayISO,
      timeLabel: '18:45',
      createdAt: `${yesterdayISO}T18:45:00.000Z`,
      isRead: true,
      title: {
        id: 'Anggaran Telah Habis',
        en: 'Budget Depleted'
      },
      body: {
        id: 'Anggaran kategori Makanan & Minuman telah habis (sisa Rp 0).',
        en: 'The Food & Beverage budget category has run out (Rp 0 remaining).'
      }
    },
    {
      dedupeKey: 'budget_exceeded:entertainment:50000:2025-10',
      category: 'budget',
      kind: 'budget_exceeded',
      dateISO: yesterdayISO,
      timeLabel: '17:32',
      createdAt: `${yesterdayISO}T17:32:00.000Z`,
      isRead: true,
      title: {
        id: 'Anggaran Terlampaui',
        en: 'Budget Exceeded'
      },
      body: {
        id: 'Pengeluaran pada kategori Hiburan telah melebihi anggaran sebesar Rp 50.000.',
        en: 'Spending in the Entertainment category has exceeded the budget by Rp 50.000.'
      }
    },
    {
      dedupeKey: 'recurring_failed:internet:2025-10-10',
      category: 'recurring_bills',
      kind: 'recurring_failed',
      dateISO: yesterdayISO,
      timeLabel: '16:18',
      createdAt: `${yesterdayISO}T16:18:00.000Z`,
      isRead: true,
      title: {
        id: 'Transaksi Berulang Gagal',
        en: 'Recurring Transaction Failed'
      },
      body: {
        id: 'Pencatatan otomatis “Tagihan Internet” sebesar Rp 299.000 gagal dilakukan.',
        en: 'Automatic recording for “Internet Bill” of Rp 299.000 failed.'
      }
    },
    {
      dedupeKey: 'sync_success:2025-10-10-1426',
      category: 'sync',
      kind: 'sync_success',
      dateISO: yesterdayISO,
      timeLabel: '14:26',
      createdAt: `${yesterdayISO}T14:26:00.000Z`,
      isRead: true,
      title: {
        id: 'Sinkronisasi Berhasil',
        en: 'Sync Successful'
      },
      body: {
        id: 'Data keuangan berhasil disinkronkan dengan cloud.',
        en: 'Financial data has been synced with the cloud.'
      }
    },
    {
      dedupeKey: 'sync_failed:2025-10-10-1357',
      category: 'sync',
      kind: 'sync_failed',
      dateISO: yesterdayISO,
      timeLabel: '13:57',
      createdAt: `${yesterdayISO}T13:57:00.000Z`,
      isRead: true,
      title: {
        id: 'Sinkronisasi Gagal',
        en: 'Sync Failed'
      },
      body: {
        id: 'Data keuangan belum berhasil disinkronkan. Periksa koneksi internet Anda dan coba lagi.',
        en: 'Financial data could not be synced. Check your internet connection and try again.'
      }
    },
    {
      dedupeKey: 'monthly_report_available:2025-09',
      category: 'monthly_report',
      kind: 'monthly_report_available',
      dateISO: earlierDateISO,
      timeLabel: '11:30',
      createdAt: `${earlierDateISO}T11:30:00.000Z`,
      isRead: true,
      title: {
        id: 'Laporan Bulanan Tersedia',
        en: 'Monthly Report Available'
      },
      body: {
        id: 'Laporan keuangan bulan September 2025 sudah siap dilihat.',
        en: 'The September 2025 financial report is ready to view.'
      }
    },
    {
      dedupeKey: 'new_device_login:SM-G780G:2025-10-11',
      category: 'security',
      kind: 'new_device_login',
      dateISO: earlierDateISO,
      timeLabel: '10:05',
      createdAt: `${earlierDateISO}T10:05:00.000Z`,
      isRead: true,
      title: {
        id: 'Login dari Perangkat Baru',
        en: 'New Device Login'
      },
      body: {
        id: 'Terdeteksi login ke akun MyKas dari perangkat baru (SM-G780G).',
        en: 'A login to your MyKas account was detected from a new device (SM-G780G).'
      }
    },
    {
      dedupeKey: 'goal_achieved:emergency-fund:100',
      category: 'goals',
      kind: 'goal_achieved',
      dateISO: earlierDateISO,
      timeLabel: '09:02',
      createdAt: `${earlierDateISO}T09:02:00.000Z`,
      isRead: true,
      title: {
        id: 'Target Keuangan Tercapai',
        en: 'Financial Goal Achieved'
      },
      body: {
        id: 'Selamat! Target “Dana Darurat” telah tercapai 100% (Rp 5.000.000).',
        en: 'Congratulations! Goal “Emergency Fund” has reached 100% (Rp 5.000.000).'
      }
    }
  ];

  return seeds.map((seed, index) => ({
    id: `notif-seed-${index + 1}-${seed.dedupeKey}`,
    dedupeKey: seed.dedupeKey,
    category: seed.category,
    kind: seed.kind,
    title: seed.title,
    body: seed.body,
    dateISO: seed.dateISO ?? todayISO,
    timeLabel: seed.timeLabel ?? '08:00',
    createdAt: seed.createdAt ?? new Date().toISOString(),
    isRead: seed.isRead ?? false
  }));
}

/**
 * Mengevaluasi kondisi anggaran bulanan & sinkronisasi untuk memicu notifikasi
 * baru secara otomatis dengan deduplikasi ketat.
 */
export function evaluateSystemNotifications(params: {
  existing: MyKasNotification[];
  transactions: MyKasTransaction[];
  monthlyBudget: MonthlyBudgetPlan | null;
  syncStatus?: 'idle' | 'success' | 'failed';
}): MyKasNotification[] {
  let next = [...params.existing];
  const todayISO = getLocalDateISO(0);
  const nowTime = formatCurrentTimeHHMM(new Date());

  if (params.syncStatus === 'success') {
    next = appendUniqueNotification(next, {
      dedupeKey: `sync_success:${todayISO}:${nowTime}`,
      category: 'sync',
      kind: 'sync_success',
      dateISO: todayISO,
      timeLabel: nowTime,
      title: {
        id: 'Sinkronisasi Berhasil',
        en: 'Sync Successful'
      },
      body: {
        id: 'Data keuangan berhasil disinkronkan dengan cloud.',
        en: 'Financial data has been synced with the cloud.'
      }
    });
  } else if (params.syncStatus === 'failed') {
    next = appendUniqueNotification(next, {
      dedupeKey: `sync_failed:${todayISO}:${nowTime}`,
      category: 'sync',
      kind: 'sync_failed',
      dateISO: todayISO,
      timeLabel: nowTime,
      title: {
        id: 'Sinkronisasi Gagal',
        en: 'Sync Failed'
      },
      body: {
        id: 'Data keuangan belum berhasil disinkronkan. Periksa koneksi internet Anda dan coba lagi.',
        en: 'Financial data could not be synced. Check your internet connection and try again.'
      }
    });
  }

  if (params.monthlyBudget && params.monthlyBudget.totalLimit > 0) {
    const periodKey = params.monthlyBudget.periodKey;
    const totalSpent = params.transactions
      .filter((tx) => tx.periodKey === periodKey && tx.type === 'expense')
      .reduce((acc, tx) => acc + tx.amount, 0);

    const limit = params.monthlyBudget.totalLimit;
    const ratio = totalSpent / limit;

    if (totalSpent > limit) {
      const overAmount = totalSpent - limit;
      next = appendUniqueNotification(next, {
        dedupeKey: `budget_exceeded:total:${periodKey}`,
        category: 'budget',
        kind: 'budget_exceeded',
        dateISO: todayISO,
        timeLabel: nowTime,
        title: {
          id: 'Anggaran Terlampaui',
          en: 'Budget Exceeded'
        },
        body: {
          id: `Pengeluaran bulan ini telah melebihi anggaran sebesar ${formatNotificationIDR(overAmount)}.`,
          en: `Spending this month has exceeded the budget by ${formatNotificationIDR(overAmount)}.`
        }
      });
    } else if (ratio >= 1) {
      next = appendUniqueNotification(next, {
        dedupeKey: `budget_depleted:total:${periodKey}`,
        category: 'budget',
        kind: 'budget_depleted',
        dateISO: todayISO,
        timeLabel: nowTime,
        title: {
          id: 'Anggaran Telah Habis',
          en: 'Budget Depleted'
        },
        body: {
          id: `Anggaran bulan ini telah habis (sisa ${formatNotificationIDR(0)}).`,
          en: `This month's budget has run out (${formatNotificationIDR(0)} remaining).`
        }
      });
    } else if (ratio >= 0.9) {
      next = appendUniqueNotification(next, {
        dedupeKey: `budget_warning:total:90:${periodKey}`,
        category: 'budget',
        kind: 'budget_warning',
        dateISO: todayISO,
        timeLabel: nowTime,
        title: {
          id: 'Anggaran Hampir Habis',
          en: 'Budget Nearly Depleted'
        },
        body: {
          id: 'Anggaran bulan ini telah terpakai 90% dari anggaran.',
          en: "This month's budget has used 90% of its allocation."
        }
      });
    }
  }

  return next;
}
