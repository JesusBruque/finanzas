import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import {
  BankSyncResponse,
  BudgetAlertItem,
  BudgetPlanItem,
  BudgetSettingItem,
  CreateAccountRequest,
  CreateTransactionRequest,
  DashboardSummary,
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
  SyncHistoryItem,
  TransactionsImportResponse,
} from '../models/finance-contract';

@Injectable({
  providedIn: 'root',
})
export class FinanceApiService {
  private readonly http = inject(HttpClient);
  private readonly apiOrigin = this.resolveApiOrigin();
  private readonly baseUrl = `${this.apiOrigin}/api`;
  private readonly financeBaseUrl = `${this.apiOrigin}/finance`;

  getAccounts(): Observable<FinanceAccount[]> {
    return this.http.get<FinanceAccount[]>(`${this.baseUrl}/accounts`);
  }

  createAccount(payload: CreateAccountRequest): Observable<FinanceAccount> {
    return this.http.post<FinanceAccount>(`${this.baseUrl}/accounts`, payload);
  }

  getCategories(): Observable<FinanceCategory[]> {
    return this.http.get<FinanceCategory[]>(`${this.baseUrl}/categories`);
  }

  getTransactions(): Observable<FinanceTransaction[]> {
    return this.http.get<FinanceTransaction[]>(`${this.baseUrl}/transactions`);
  }

  createTransaction(payload: CreateTransactionRequest): Observable<FinanceTransaction> {
    return this.http.post<FinanceTransaction>(`${this.baseUrl}/transactions`, payload);
  }

  getDashboardSummary(month?: string, categoryId?: string): Observable<DashboardSummary> {
    const params: Record<string, string> = {};
    if (month) params['month'] = month;
    if (categoryId && categoryId !== 'all') params['categoryId'] = categoryId;
    return this.http.get<DashboardSummary>(`${this.baseUrl}/dashboard`, { params });
  }

  getFinanceBootstrap(): Observable<{ settings: { categories: BudgetSettingItem[] } }> {
    return this.http.get<{ settings: { categories: BudgetSettingItem[] } }>(`${this.financeBaseUrl}/bootstrap`);
  }

  getBudgetPlan(): Observable<BudgetPlanItem[]> {
    return this.http.get<BudgetPlanItem[]>(`${this.baseUrl}/budget-plan`);
  }

  getBudgetAlerts(): Observable<BudgetAlertItem[]> {
    return this.http.get<BudgetAlertItem[]>(`${this.baseUrl}/budget-alerts`);
  }

  updateBudgetSettings(payload: { salaryJesus: number; salaryAlba: number; monthStartDay: number; categories: BudgetSettingItem[] }): Observable<{ categories: BudgetSettingItem[] }> {
    return this.http.put<{ categories: BudgetSettingItem[] }>(`${this.financeBaseUrl}/settings`, payload);
  }

  triggerBankSync(payload: { provider?: string } = {}): Observable<BankSyncResponse> {
    return this.http.post<BankSyncResponse>(`${this.baseUrl}/bank-sync`, payload);
  }

  getEnableBankingConnectUrl(): Observable<{ configured: boolean; authUrl?: string; error?: string }> {
    return this.http.get<{ configured: boolean; authUrl?: string; error?: string }>(`${this.baseUrl}/enablebanking/connect-url`);
  }

  getEnableBankingSessionStatus(): Observable<{ latestSessionId: string | null }> {
    return this.http.get<{ latestSessionId: string | null }>(`${this.baseUrl}/enablebanking/session-status`);
  }

  importTransactions(payload: { source?: string; transactions?: CreateTransactionRequest[] } = {}): Observable<TransactionsImportResponse> {
    return this.http.post<TransactionsImportResponse>(`${this.baseUrl}/transactions/import`, payload);
  }

  getSyncHistory(): Observable<SyncHistoryItem[]> {
    return this.http.get<SyncHistoryItem[]>(`${this.baseUrl}/sync-history`);
  }

  private resolveApiOrigin(): string {
    return 'https://finanzas-back-yzbs.onrender.com';
  }
}
