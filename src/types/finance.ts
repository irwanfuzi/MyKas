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
  routineId?: string;
  /** True jika pengeluaran dikecualikan dari perhitungan realisasi & sisa anggaran bulanan */
  excludeFromBudget?: boolean;
  dateISO: string;
  note?: string;
}

export interface CategoryBudgetItem {
  categoryKey: string;
  categoryLabel: {
    id: string;
    en: string;
  };
  limit: number;
  spent: number;
  /** True jika batas kategori disinkronkan otomatis dari estimasi bulanan Pos Rutin */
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
