export type FinanceTransactionType = 'income' | 'expense';
export type FinanceAccountType = 'checking' | 'savings' | 'credit';

export interface FinanceAccount {
  id: string;
  name: string;
  type: FinanceAccountType;
  balance: number;
  currency: string;
  createdAt: string;
  bankKey?: string;
  bankName?: string;
  externalAccountId?: string;
}

export interface FinanceCategory {
  id: string;
  name: string;
  type: FinanceTransactionType;
  color: string;
}

export interface FinanceTransaction {
  id: string;
  accountId: string;
  categoryId: string;
  date: string;
  amount: number;
  description: string;
  type: FinanceTransactionType;
  source: 'manual' | 'bank' | 'n8n';
  externalId?: string;
  createdAt: string;
}

export interface DashboardSummary {
  totalIncome: number;
  totalExpense: number;
  balance: number;
  monthlyTransactions: number;
}

export interface CreateAccountRequest {
  name: string;
  type: FinanceAccountType;
  balance: number;
  currency: string;
}

export interface CreateTransactionRequest {
  accountId: string;
  categoryId: string;
  date: string;
  amount: number;
  description: string;
  type: FinanceTransactionType;
  source?: 'manual' | 'bank' | 'n8n';
  externalId?: string;
}

export interface BankSyncResponse {
  status: 'running' | 'error';
  syncAt: string;
  message: string;
  banks: string[];
}

export type EnableBankingConnectionStatus = 'not_connected' | 'pending' | 'connected' | 'error';

export interface EnableBankingConnection {
  bankKey: string;
  bankName: string;
  status: EnableBankingConnectionStatus;
  connected: boolean;
  sessionCreatedAt: string | null;
  lastSyncAt: string | null;
  lastSyncStatus: 'success' | 'error' | null;
  lastSyncImported: number | null;
  lastSyncSkipped: number | null;
  lastSyncError: string | null;
  accountCount: number | null;
  lastExchangeError: string | null;
}

export interface EnableBankingConnectUrlResponse {
  configured: boolean;
  authUrl?: string;
  error?: string;
  bankKey?: string;
  bank?: string;
}

export interface TransactionsImportResponse {
  imported: number;
  skipped?: number;
  source: string;
}

export interface SyncHistoryItem {
  id: string;
  provider: string;
  status: string;
  syncAt: string;
}

export interface BudgetPlanItem {
  category: string;
  type: 'income' | 'expense';
  planned: number;
  spent: number;
  remaining: number;
}

export interface BudgetAlertItem {
  category: string;
  status: 'ok' | 'warning' | 'critical';
  spent: number;
  planned: number;
  remaining: number;
}

export interface BudgetSettingItem {
  name: string;
  percentage: number;
}
