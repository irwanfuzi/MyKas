import { AppLanguage } from '../lib/language';

export type TransactionKind = 'expense' | 'income' | 'transfer';

export type WalletKind = 'bank' | 'ewallet' | 'cash' | 'investment';

export interface MyKasWallet {
  id: string;
  name: string;
  kind: WalletKind;
  balance: number;
  iconKey: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface MyKasTransaction {
  id: string;
  type: TransactionKind;
  amount: number;
  categoryKey: string;
  categoryLabel: Record<AppLanguage, string>;
  walletId: string;
  walletName: string;
  toWalletId?: string;
  toWalletName?: string;
  dateISO: string; // Format YYYY-MM-DD (netral bahasa)
  periodKey: string; // Format YYYY-MM (netral bahasa)
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewTransactionInput {
  type: TransactionKind;
  amount: number;
  categoryKey: string;
  categoryLabel: Record<AppLanguage, string>;
  walletId: string;
  walletName: string;
  toWalletId?: string;
  toWalletName?: string;
  dateISO: string;
  note?: string;
}

export interface CategoryBudgetRule {
  categoryKey: string;
  categoryLabel: Record<AppLanguage, string>;
  limitAmount: number;
}

export interface MonthlyBudgetPlan {
  periodKey: string; // Format YYYY-MM
  totalLimit: number;
  categories: CategoryBudgetRule[];
  updatedAt: string;
}
