import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  BudgetPlanItem,
  BudgetSettingItem,
  CreateTransactionRequest,
  DashboardSummary,
  EnableBankingConnection,
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransactionType,
  SyncHistoryItem,
} from './models/finance-contract';
import { FinanceApiService } from './services/finance-api.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent implements OnInit {
  readonly title = 'Finanzas';

  private readonly financeApi = inject(FinanceApiService);

  summary: DashboardSummary = {
    totalIncome: 0,
    totalExpense: 0,
    balance: 0,
    monthlyTransactions: 0,
  };

  accounts: FinanceAccount[] = [];
  categories: FinanceCategory[] = [];
  transactions: FinanceTransaction[] = [];
  syncHistory: SyncHistoryItem[] = [];
  budgetPlan: BudgetPlanItem[] = [];
  budgetAlerts: Array<{ category: string; status: 'ok' | 'warning' | 'critical'; spent: number; planned: number; remaining: number }> = [];
  budgetSettings: BudgetSettingItem[] = [];
  selectedMonth = this.currentMonthIso();
  selectedCategoryId = 'all';
  selectedAccountId = 'all';
  isLoading = false;
  errorMessage = '';
  syncMessage = '';
  bankConnections: EnableBankingConnection[] = [];
  connectingBankKey: string | null = null;

  form = {
    accountId: '',
    categoryId: '',
    date: this.todayIso(),
    amount: 0,
    description: '',
    type: 'expense' as FinanceTransactionType,
    source: 'manual' as const,
  };

  ngOnInit(): void {
    void this.loadDashboard();
    void this.loadSyncHistory();
    void this.loadBudgetSettings();
    this.loadBankConnections();
    this.consumeBankConnectedRedirect();
  }

  loadBankConnections(): void {
    this.financeApi.getEnableBankingConnections().subscribe({
      next: (connections) => {
        this.bankConnections = connections;
      },
      error: () => {
        this.bankConnections = [];
      },
    });
  }

  connectBank(bankKey: string): void {
    this.connectingBankKey = bankKey;
    this.financeApi.getEnableBankingConnectUrl(bankKey).subscribe({
      next: (response) => {
        if (!response.configured || !response.authUrl) {
          this.connectingBankKey = null;
          this.syncMessage = response.error ?? 'No se pudo generar el enlace de conexión bancaria.';
          return;
        }

        this.syncMessage = 'Abriendo conexión segura con tu banco...';
        window.location.href = response.authUrl;
      },
      error: () => {
        this.connectingBankKey = null;
        this.syncMessage = 'No se pudo iniciar la conexión con Enable Banking.';
      },
    });
  }

  get connectedBanksCount(): number {
    return this.bankConnections.filter((connection) => connection.connected).length;
  }

  bankStatusLabel(connection: EnableBankingConnection): string {
    switch (connection.status) {
      case 'connected':
        return 'Conectado';
      case 'pending':
        return 'Conectando…';
      case 'error':
        return 'Error, reintenta';
      default:
        return 'No conectado';
    }
  }

  private consumeBankConnectedRedirect(): void {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('bank_connected');
    if (!result) {
      return;
    }

    const bankKey = params.get('bank');
    this.syncMessage = result === 'success'
      ? `Banco${bankKey ? ` ${bankKey}` : ''} conectado correctamente.`
      : 'No se pudo completar la conexión con el banco. Inténtalo de nuevo.';

    params.delete('bank_connected');
    params.delete('bank');
    const query = params.toString();
    const cleanUrl = `${window.location.pathname}${query ? `?${query}` : ''}`;
    window.history.replaceState({}, '', cleanUrl);
  }

  loadBudgetSettings(): void {
    this.financeApi.getFinanceBootstrap().subscribe({
      next: (bootstrap) => {
        this.budgetSettings = bootstrap.settings?.categories?.length
          ? bootstrap.settings.categories.map((item) => ({
              name: item.name,
              percentage: Number(item.percentage) || 0,
            }))
          : this.defaultBudgetSettings();

        this.loadBudgetPlan();
      },
      error: () => {
        this.budgetSettings = this.defaultBudgetSettings();
        this.loadBudgetPlan();
      },
    });
  }

  loadBudgetPlan(): void {
    this.financeApi.getBudgetPlan().subscribe({
      next: (plan) => {
        this.budgetPlan = plan.length > 0 ? plan : this.defaultBudgetPlan();
        this.loadBudgetAlerts();
      },
      error: () => {
        this.budgetPlan = this.defaultBudgetPlan();
        this.loadBudgetAlerts();
      },
    });
  }

  loadBudgetAlerts(): void {
    this.financeApi.getBudgetAlerts().subscribe({
      next: (alerts) => {
        this.budgetAlerts = alerts.length > 0 ? alerts : this.defaultBudgetAlerts();
      },
      error: () => {
        this.budgetAlerts = this.defaultBudgetAlerts();
      },
    });
  }

  saveBudgetSettings(): void {
    const payload = {
      salaryJesus: 0,
      salaryAlba: 0,
      monthStartDay: 1,
      categories: this.budgetSettings.filter((item) => item.name && item.percentage >= 0),
    };

    this.financeApi.updateBudgetSettings(payload).subscribe({
      next: () => {
        this.syncMessage = 'Presupuesto actualizado correctamente.';
        this.loadBudgetSettings();
      },
      error: () => {
        this.syncMessage = 'No se pudo guardar el presupuesto.';
      },
    });
  }

  async loadDashboard(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = '';

    try {
      const [summaryResult, transactionsResult, accountsResult, categoriesResult] = await Promise.allSettled([
        this.financeApi.getDashboardSummary(this.selectedMonth, this.selectedCategoryId).toPromise(),
        this.financeApi.getTransactions().toPromise(),
        this.financeApi.getAccounts().toPromise(),
        this.financeApi.getCategories().toPromise(),
      ]);

      const summary = summaryResult.status === 'fulfilled' && summaryResult.value ? summaryResult.value : this.deriveSummaryFromTransactions([]);
      const transactionList = transactionsResult.status === 'fulfilled' ? transactionsResult.value ?? [] : [];
      const accountList = accountsResult.status === 'fulfilled' ? accountsResult.value ?? [] : [];
      const categoryList = categoriesResult.status === 'fulfilled' ? categoriesResult.value ?? [] : [];

      this.accounts = accountList.length > 0 ? accountList : this.defaultAccounts();
      this.categories = categoryList.length > 0 ? categoryList : this.defaultCategories();
      this.transactions = transactionList.length > 0 ? transactionList : this.defaultTransactions();

      const filteredByMonth = this.transactions.filter((transaction) => transaction.date.startsWith(this.selectedMonth));
      const filteredTransactions = this.selectedCategoryId && this.selectedCategoryId !== 'all'
        ? filteredByMonth.filter((transaction) => transaction.categoryId === this.selectedCategoryId)
        : filteredByMonth;

      this.summary = Object.keys(summary).length > 0 ? summary : this.deriveSummaryFromTransactions(filteredTransactions);
      this.summary = this.ensureSummary(this.summary, filteredTransactions);
      this.syncFormSelections();
    } catch {
      this.accounts = this.defaultAccounts();
      this.categories = this.defaultCategories();
      this.transactions = this.defaultTransactions();
      this.summary = this.ensureSummary(this.deriveSummaryFromTransactions(this.transactions), this.transactions);
      this.errorMessage = 'El backend no está disponible; mostrando datos de respaldo.';
      this.syncFormSelections();
    } finally {
      this.isLoading = false;
    }
  }

  loadSyncHistory(): void {
    this.financeApi.getSyncHistory().subscribe({
      next: (history) => {
        this.syncHistory = history.length > 0 ? history : this.defaultSyncHistory();
      },
      error: () => {
        this.syncHistory = this.defaultSyncHistory();
      },
    });
  }

  triggerBankSync(): void {
    if (this.connectedBanksCount === 0) {
      this.syncMessage = 'Conecta al menos un banco real para importar movimientos.';
      return;
    }

    this.financeApi.triggerBankSync().subscribe({
      next: (response) => {
        this.syncMessage = response.message;
        this.loadSyncHistory();
        this.pollSyncResults();
      },
      error: () => {
        this.syncMessage = 'No se pudo contactar con la API de sincronización.';
      },
    });
  }

  private pollSyncResults(): void {
    let attempts = 0;
    const maxAttempts = 6;
    const intervalMs = 5000;

    const timer = setInterval(() => {
      attempts += 1;
      void this.loadDashboard();
      this.loadSyncHistory();
      this.loadBankConnections();

      if (attempts >= maxAttempts) {
        clearInterval(timer);
      }
    }, intervalMs);
  }

  submitTransaction(): void {
    const amount = Number(this.form.amount) || 0;
    const accountId = this.form.accountId || this.accounts[0]?.id || 'acc_default';
    const categoryId = this.form.categoryId || this.categories[0]?.id || 'cat_default';

    if (!accountId || !categoryId || amount <= 0) {
      this.errorMessage = 'Completa cuenta, categoría y un importe válido.';
      return;
    }

    const payload: CreateTransactionRequest = {
      accountId,
      categoryId,
      date: this.form.date || this.todayIso(),
      amount,
      description: this.form.description.trim() || 'Movimiento manual',
      type: this.form.type,
      source: this.form.source,
    };

    this.financeApi.createTransaction(payload).subscribe({
      next: (transaction) => {
        this.transactions = [transaction, ...this.transactions];
        this.summary = this.ensureSummary(this.deriveSummaryFromTransactions(this.transactions), this.transactions);
        this.errorMessage = '';
        this.resetForm();
      },
      error: () => {
        const fallback: FinanceTransaction = {
          id: `local-${Date.now()}`,
          accountId,
          categoryId,
          date: payload.date,
          amount: payload.amount,
          description: payload.description,
          type: payload.type,
          source: 'manual',
          createdAt: new Date().toISOString(),
        };

        this.transactions = [fallback, ...this.transactions];
        this.summary = this.ensureSummary(this.deriveSummaryFromTransactions(this.transactions), this.transactions);
        this.errorMessage = 'La API no respondió; el movimiento se guardó localmente.';
        this.resetForm();
      },
    });
  }

  get sortedTransactions(): FinanceTransaction[] {
    const byCategory = this.selectedCategoryId && this.selectedCategoryId !== 'all'
      ? this.transactions.filter((transaction) => transaction.categoryId === this.selectedCategoryId)
      : this.transactions;

    const byAccount = this.selectedAccountId && this.selectedAccountId !== 'all'
      ? byCategory.filter((transaction) => transaction.accountId === this.selectedAccountId)
      : byCategory;

    return [...byAccount.filter((transaction) => transaction.date.startsWith(this.selectedMonth))].sort((a, b) => b.date.localeCompare(a.date));
  }

  get groupedAccounts(): Array<{ bankName: string; accounts: FinanceAccount[] }> {
    const groups = new Map<string, FinanceAccount[]>();

    for (const account of this.accounts) {
      const label = account.bankName ?? 'Cuentas manuales';
      const list = groups.get(label) ?? [];
      list.push(account);
      groups.set(label, list);
    }

    return [...groups.entries()].map(([bankName, accountList]) => ({ bankName, accounts: accountList }));
  }

  onFiltersChanged(): void {
    void this.loadDashboard();
  }

  get totalIncomeDisplay(): number {
    return this.summary.totalIncome ?? 0;
  }

  get totalExpenseDisplay(): number {
    return this.summary.totalExpense ?? 0;
  }

  get balanceDisplay(): number {
    return this.summary.balance ?? 0;
  }

  formatMoney(value: number): string {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value) || 0);
  }

  formatDate(value: string): string {
    if (!value) {
      return 'Sin fecha';
    }

    const date = new Date(`${value}T12:00:00`);
    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(date);
  }

  getAccountName(accountId: string): string {
    return this.accounts.find((account) => account.id === accountId)?.name ?? 'Cuenta principal';
  }

  getCategoryName(categoryId: string): string {
    return this.categories.find((category) => category.id === categoryId)?.name ?? 'Sin categoría';
  }

  private syncFormSelections(): void {
    if (!this.form.accountId && this.accounts[0]) {
      this.form.accountId = this.accounts[0].id;
    }

    if (!this.form.categoryId && this.categories[0]) {
      this.form.categoryId = this.categories[0].id;
    }
  }

  private resetForm(): void {
    this.form = {
      accountId: this.accounts[0]?.id ?? '',
      categoryId: this.categories[0]?.id ?? '',
      date: this.todayIso(),
      amount: 0,
      description: '',
      type: 'expense',
      source: 'manual',
    };
  }

  private defaultSyncHistory(): SyncHistoryItem[] {
    return [
      {
        id: 'sync_default_1',
        provider: 'open-banking',
        status: 'success',
        syncAt: new Date().toISOString(),
      },
    ];
  }

  private defaultBudgetPlan(): BudgetPlanItem[] {
    return [
      { category: 'Nomina', type: 'income', planned: 2500, spent: 0, remaining: 2500 },
      { category: 'Supermercado', type: 'expense', planned: 500, spent: 120, remaining: 380 },
      { category: 'Internet', type: 'expense', planned: 120, spent: 50, remaining: 70 },
      { category: 'Luz', type: 'expense', planned: 90, spent: 40, remaining: 50 },
    ];
  }

  private defaultBudgetAlerts(): Array<{ category: string; status: 'ok' | 'warning' | 'critical'; spent: number; planned: number; remaining: number }> {
    return [
      { category: 'Supermercado', status: 'warning', spent: 120, planned: 500, remaining: 380 },
      { category: 'Internet', status: 'ok', spent: 50, planned: 120, remaining: 70 },
      { category: 'Luz', status: 'ok', spent: 40, planned: 90, remaining: 50 },
    ];
  }

  private defaultBudgetSettings(): BudgetSettingItem[] {
    return [
      { name: 'Nomina', percentage: 100 },
      { name: 'Supermercado', percentage: 30 },
      { name: 'Internet', percentage: 12 },
      { name: 'Luz', percentage: 10 },
    ];
  }

  private ensureSummary(summary: DashboardSummary, transactions: FinanceTransaction[]): DashboardSummary {
    const computed = this.deriveSummaryFromTransactions(transactions);
    return {
      totalIncome: Number(summary?.totalIncome) || computed.totalIncome,
      totalExpense: Number(summary?.totalExpense) || computed.totalExpense,
      balance: Number(summary?.balance) || computed.balance,
      monthlyTransactions: Number(summary?.monthlyTransactions) || transactions.length,
    };
  }

  private deriveSummaryFromTransactions(transactions: FinanceTransaction[]): DashboardSummary {
    const totalIncome = transactions
      .filter((transaction) => transaction.type === 'income')
      .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);

    const totalExpense = transactions
      .filter((transaction) => transaction.type === 'expense')
      .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);

    return {
      totalIncome,
      totalExpense,
      balance: totalIncome - totalExpense,
      monthlyTransactions: transactions.length,
    };
  }

  private defaultAccounts(): FinanceAccount[] {
    return [
      {
        id: 'acc_default',
        name: 'Cuenta principal',
        type: 'checking',
        balance: 0,
        currency: 'EUR',
        createdAt: new Date().toISOString(),
      },
    ];
  }

  private defaultCategories(): FinanceCategory[] {
    return [
      { id: 'cat_salary', name: 'Salario', type: 'income', color: '#16a34a' },
      { id: 'cat_food', name: 'Supermercado', type: 'expense', color: '#0ea5e9' },
      { id: 'cat_rent', name: 'Vivienda', type: 'expense', color: '#f59e0b' },
      { id: 'cat_transport', name: 'Transporte', type: 'expense', color: '#8b5cf6' },
    ];
  }

  private defaultTransactions(): FinanceTransaction[] {
    return [
      {
        id: 'txn_default_1',
        accountId: 'acc_default',
        categoryId: 'cat_salary',
        date: this.todayIso(),
        amount: 2500,
        description: 'Nomina',
        type: 'income',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'txn_default_2',
        accountId: 'acc_default',
        categoryId: 'cat_food',
        date: this.todayIso(),
        amount: 120.45,
        description: 'Compra supermercado',
        type: 'expense',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
    ];
  }

  private todayIso(): string {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  private currentMonthIso(): string {
    return new Date().toISOString().slice(0, 7);
  }
}

