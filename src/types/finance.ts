export type WalletKind = 'cash' | 'bank' | 'ewallet' | 'investment' | 'other';

export type WalletCategoryKey =
  | 'income_fund'
  | 'daily_fund'
  | 'routine_bills'
  | 'savings'
  | 'emergency_fund'
  | 'investment'
  | 'goals'
  | 'lifestyle'
  | 'business'
  | 'family_fund'
  | 'other';

export interface MyKasWallet {
  id: string;
  name: string;
  kind: WalletKind;
  balance: number;
  category?: WalletCategoryKey | string | null;
  providerName?: string | null;
  iconKey?: string;
  order?: number;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType = 'expense' | 'income' | 'transfer';
export type TransactionKind = TransactionType;

export type BudgetTimePattern = 'flexible' | 'recurring';
export type BudgetFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly';

export interface MyKasTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  categoryKey: string;
  categoryLabel: {
    id: string;
    en: string;
  };
  walletId: string;
  walletName: string;
  toWalletId?: string;
  toWalletName?: string;
  /** ID pos budget terpadu (Fleksibel / Berkala) yang dialokasikan pada transaksi ini */
  budgetItemId?: string;
  /** Kompatibilitas data lama Pos Rutin */
  routineId?: string;
  /** True jika pengeluaran dikecualikan dari perhitungan realisasi & sisa anggaran bulanan */
  excludeFromBudget?: boolean;
  dateISO: string;
  periodKey: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewTransactionInput {
  type: TransactionType;
  amount: number;
  categoryKey: string;
  categoryLabel: {
    id: string;
    en: string;
  };
  walletId: string;
  walletName: string;
  toWalletId?: string;
  toWalletName?: string;
  /** ID pos budget terpadu (Fleksibel / Berkala) yang dialokasikan pada transaksi ini */
  budgetItemId?: string;
  /** Kompatibilitas data lama Pos Rutin */
  routineId?: string;
  /** True jika pengeluaran dikecualikan dari perhitungan realisasi & sisa anggaran bulanan */
  excludeFromBudget?: boolean;
  dateISO: string;
  note?: string;
}

export interface CategoryBudgetItem {
  /** ID unik pos budget (otomatis fallback ke categoryKey untuk data lama) */
  id?: string;
  /** Nama pos kustom (contoh: Listrik, Internet, Langganan YouTube) */
  name?: string;
  /** Kunci kategori (untuk data lama bisa berupa manual::... atau key kategori) */
  categoryKey: string;
  /** Kategori induk bersih untuk pengelompokan Grafik Analisis */
  baseCategoryKey?: string;
  categoryLabel: {
    id: string;
    en: string;
  };
  /** Batas total bulanan (untuk pola Berkala: amountPerCycle × pengali siklus) */
  limit: number;
  spent: number;
  /** Pola waktu pos budget: Fleksibel (tanpa jadwal) atau Berkala */
  pattern?: BudgetTimePattern;
  /** Siklus khusus untuk pola Berkala */
  frequency?: BudgetFrequency;
  /** Nominal target per siklus khusus untuk pola Berkala */
  amountPerCycle?: number;
  /** Wallet default opsional untuk praisi cepat di menu Pakai Budget */
  walletId?: string;
  /** Kompatibilitas data lama: true jika disinkronkan dari Pos Rutin */
  syncedFromRoutine?: boolean;
}

export interface MonthlyBudgetPlan {
  periodKey: string;
  totalLimit: number;
  /** True jika batas total diatur manual oleh pengguna */
  isCustomTotal?: boolean;
  categories: CategoryBudgetItem[];
  updatedAt: string;
}

export interface BudgetHistoryEntry {
  id: string;
  name: string;
  categoryKey: string;
  categoryLabel: {
    id: string;
    en: string;
  };
  pattern: BudgetTimePattern;
  frequency?: BudgetFrequency;
  amountPerCycle?: number;
  limit: number;
  walletId?: string;
  lastPeriodKey: string;
  updatedAt: string;
}

export interface FinancialGoal {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  deadlineISO?: string;
  createdAt: number;
  updatedAt?: string;
}

export type MyKasNotificationCategory =
  | 'recurring_bills'
  | 'budget'
  | 'goals'
  | 'monthly_report'
  | 'wallet'
  | 'reminder'
  | 'insight'
  | 'security'
  | 'sync';

export type MyKasNotificationKind =
  | 'recurring_reminder'
  | 'recurring_failed'
  | 'bill_due_soon'
  | 'budget_warning'
  | 'budget_critical'
  | 'budget_depleted'
  | 'budget_exceeded'
  | 'budget_burn_rate'
  | 'budget_evaluation_reminder'
  | 'monthly_spending_increase'
  | 'weekly_spending_spike'
  | 'routine_warning'
  | 'routine_exceeded'
  | 'routine_unrecorded'
  | 'wallet_low'
  | 'wallet_empty'
  | 'financial_surplus'
  | 'daily_expense_reminder'
  | 'goal_approaching'
  | 'goal_near_complete'
  | 'goal_achieved'
  | 'goal_schedule_reminder'
  | 'goal_at_risk'
  | 'monthly_report_available'
  | 'new_device_login'
  | 'security_alert'
  | 'sync_success'
  | 'sync_failed';

export interface MyKasNotification {
  id: string;
  dedupeKey: string;
  category: MyKasNotificationCategory;
  kind: MyKasNotificationKind;
  title: {
    id: string;
    en: string;
  };
  body: {
    id: string;
    en: string;
  };
  dateISO: string;
  timeLabel: string;
  createdAt: string;
  isRead: boolean;
}
