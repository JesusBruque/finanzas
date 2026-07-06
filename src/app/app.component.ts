import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface Category {
  name: string;
  percentage: number;
}

interface CategoryTemplate {
  name: string;
  defaultPercentage: number;
  aliases: string[];
  icon: string;
  color: string;
  subcategories: string[];
}

interface Expense {
  id: string;
  date: string;
  category: string;
  amount: number;
  description: string;
}

interface BootstrapResponse {
  settings: {
    salaryJesus: number;
    salaryAlba: number;
    monthStartDay: number;
    categories: Category[];
  };
  expenses: Expense[];
}

interface AppConfigResponse {
  apiBaseUrl?: string;
}

interface FinanceState {
  salaryMe: number;
  salaryPartner: number;
  monthStartDay: number;
  categories: Category[];
  expenses: Expense[];
}

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule, DatePipe],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent implements OnInit {
  readonly title = 'Finanzas en pareja';
  private readonly storageKey = 'finanzas.v2';
  private readonly legacyStorageKey = 'finanzas.v1';
  private readonly categoryTemplates: CategoryTemplate[] = [
    {
      name: 'Vivienda',
      defaultPercentage: 35,
      aliases: ['vivienda'],
      icon: '🏠',
      color: '#f4b400',
      subcategories: ['Hipoteca o alquiler', 'Suministros', 'Comunidad']
    },
    {
      name: 'Alimentacion',
      defaultPercentage: 15,
      aliases: ['alimentacion', 'comida'],
      icon: '🛒',
      color: '#39b5e0',
      subcategories: ['Supermercado', 'Mercado', 'Comidas fuera']
    },
    {
      name: 'Ahorro e inversion',
      defaultPercentage: 15,
      aliases: ['ahorro', 'ahorro e inversion'],
      icon: '📈',
      color: '#f85d1b',
      subcategories: ['Colchon', 'Inversion', 'Objetivos']
    },
    {
      name: 'Imprevistos / Fondo de emergencia',
      defaultPercentage: 12.5,
      aliases: ['gastos hijos', 'imprevistos', 'fondo de emergencia', 'imprevistos / fondo de emergencia']
      ,
      icon: '🛟',
      color: '#78c850',
      subcategories: ['Salud', 'Hogar', 'Urgencias']
    },
    {
      name: 'Ocio y personal',
      defaultPercentage: 12.5,
      aliases: ['ocio', 'ocio y personal'],
      icon: '🎉',
      color: '#b28dff',
      subcategories: ['Restaurantes', 'Escapadas', 'Caprichos']
    },
    {
      name: 'Transporte',
      defaultPercentage: 10,
      aliases: ['transporte'],
      icon: '🚗',
      color: '#10a37f',
      subcategories: ['Gasolina', 'Parking', 'Mantenimiento']
    }
  ];
  private readonly currencyFormatter = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  private readonly percentFormatter = new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1
  });
  private apiBaseUrl = '';

  salaryJesus = 0;
  salaryAlba = 0;
  monthStartDay = 1;
  isConfigOpen = false;

  categories: Category[] = this.categoryTemplates.map((template) => ({
    name: template.name,
    percentage: template.defaultPercentage
  }));

  expenses: Expense[] = [];

  expenseDate = this.todayIso();
  expenseCategory = this.categories[0].name;
  expenseAmount = 0;
  expenseDescription = '';

  constructor() {
    this.loadLocalState();
  }

  async ngOnInit(): Promise<void> {
    await this.loadAppConfig();
    await this.loadRemoteState();
    this.saveLocalState();
  }

  get totalIncome(): number {
    return (Number(this.salaryJesus) || 0) + (Number(this.salaryAlba) || 0);
  }

  get totalPercent(): number {
    return this.categories.reduce((sum, category) => sum + this.clamp(category.percentage, 0, 100), 0);
  }

  get isPercentageValid(): boolean {
    return Math.abs(this.totalPercent - 100) < 0.01;
  }

  get periodStart(): Date {
    return this.getCurrentPeriod().start;
  }

  get periodEnd(): Date {
    return this.getCurrentPeriod().end;
  }

  get periodExpenses(): Expense[] {
    const period = this.getCurrentPeriod();
    return this.expenses.filter((expense) => {
      const expenseDate = this.parseIsoDate(expense.date);
      return expenseDate >= period.start && expenseDate <= period.end;
    });
  }

  get totalBudget(): number {
    return this.totalIncome;
  }

  get totalSpent(): number {
    return this.periodExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  }

  get totalRemaining(): number {
    return this.totalBudget - this.totalSpent;
  }

  get sortedPeriodExpenses(): Expense[] {
    return [...this.periodExpenses].sort((a, b) => b.date.localeCompare(a.date));
  }

  get categoryOverview(): Array<{
    name: string;
    percentage: number;
    target: number;
    spent: number;
    remaining: number;
    icon: string;
    color: string;
    subcategories: string[];
    spentPercent: number;
  }> {
    return this.categories.map((category) => {
      const template = this.getCategoryTemplate(category.name);
      const target = this.budgetFor(category.name);
      const spent = this.spentFor(category.name);
      const spentPercent = target > 0 ? Math.min((spent / target) * 100, 100) : 0;
      return {
        name: category.name,
        percentage: category.percentage,
        target,
        spent,
        remaining: target - spent,
        icon: template.icon,
        color: template.color,
        subcategories: template.subcategories,
        spentPercent
      };
    });
  }

  get allocationChartStyle(): string {
    let offset = 0;
    const stops = this.categories.map((category) => {
      const template = this.getCategoryTemplate(category.name);
      const start = offset;
      offset += category.percentage;
      return `${template.color} ${start}% ${offset}%`;
    });

    return `conic-gradient(${stops.join(', ')})`;
  }

  trackByCategory(_index: number, category: Category): string {
    return category.name;
  }

  trackByExpense(_index: number, expense: Expense): string {
    return expense.id;
  }

  budgetFor(categoryName: string): number {
    const category = this.categories.find((item) => item.name === categoryName);
    if (!category) {
      return 0;
    }

    return this.totalIncome * (this.clamp(category.percentage, 0, 100) / 100);
  }

  spentFor(categoryName: string): number {
    return this.periodExpenses
      .filter((expense) => expense.category === categoryName)
      .reduce((sum, expense) => sum + expense.amount, 0);
  }

  remainingFor(categoryName: string): number {
    return this.budgetFor(categoryName) - this.spentFor(categoryName);
  }

  progressFor(categoryName: string): number {
    const budget = this.budgetFor(categoryName);
    if (budget <= 0) {
      return 0;
    }

    return Math.min((this.spentFor(categoryName) / budget) * 100, 100);
  }

  totalProgress(): number {
    if (this.totalBudget <= 0) {
      return 0;
    }

    return Math.min((this.totalSpent / this.totalBudget) * 100, 100);
  }

  formatMoney(value: number): string {
    return this.currencyFormatter.format(Number(value) || 0);
  }

  formatPercent(value: number): string {
    return `${this.percentFormatter.format(Number(value) || 0)}%`;
  }

  categoryProgressStyle(color: string, spentPercent: number): string {
    const safePercent = this.clamp(spentPercent, 0, 100);
    return `conic-gradient(${color} 0% ${safePercent}%, #efe6d9 ${safePercent}% 100%)`;
  }

  openConfig(): void {
    this.isConfigOpen = true;
  }

  closeConfig(): void {
    this.isConfigOpen = false;
  }

  onSettingsChange(): void {
    this.salaryJesus = Math.max(Number(this.salaryJesus) || 0, 0);
    this.salaryAlba = Math.max(Number(this.salaryAlba) || 0, 0);
    this.monthStartDay = this.clamp(Math.round(this.monthStartDay || 1), 1, 31);
    this.categories = this.normalizeCategories(this.categories);

    this.ensureExpenseCategorySelection();
    this.saveLocalState();
    void this.syncSettings();
  }

  async addExpense(): Promise<void> {
    if (!this.expenseDate || !this.expenseCategory || this.expenseAmount <= 0) {
      return;
    }

    const expense: Expense = {
      id: `local-${Date.now()}-${Math.round(Math.random() * 1_000_000)}`,
      date: this.expenseDate,
      category: this.expenseCategory,
      amount: Number(this.expenseAmount),
      description: this.expenseDescription.trim()
    };

    this.expenses = [...this.expenses, expense];
    this.expenseAmount = 0;
    this.expenseDescription = '';
    this.expenseDate = this.todayIso();
    this.saveLocalState();

    const remoteExpense = await this.createExpenseRemote(expense);
    if (remoteExpense) {
      this.expenses = this.expenses.map((item) => item.id === expense.id ? remoteExpense : item);
      this.saveLocalState();
    }
  }

  async deleteExpense(id: string): Promise<void> {
    this.expenses = this.expenses.filter((expense) => expense.id !== id);
    this.saveLocalState();
    await this.deleteExpenseRemote(id);
  }

  private ensureExpenseCategorySelection(): void {
    if (!this.categories.some((category) => category.name === this.expenseCategory)) {
      this.expenseCategory = this.categories[0]?.name ?? '';
    }
  }

  private getCurrentPeriod(): { start: Date; end: Date } {
    const now = new Date();
    const startDay = this.clamp(Math.round(this.monthStartDay || 1), 1, 31);

    const thisMonthStart = this.dateWithClampedDay(now.getFullYear(), now.getMonth(), startDay);
    const start = now >= thisMonthStart
      ? thisMonthStart
      : this.dateWithClampedDay(now.getFullYear(), now.getMonth() - 1, startDay);
    const end = this.dateWithClampedDay(start.getFullYear(), start.getMonth() + 1, startDay);
    end.setMilliseconds(end.getMilliseconds() - 1);

    return { start, end };
  }

  private dateWithClampedDay(year: number, month: number, requestedDay: number): Date {
    const maxDay = new Date(year, month + 1, 0).getDate();
    const safeDay = this.clamp(requestedDay, 1, maxDay);
    return new Date(year, month, safeDay, 0, 0, 0, 0);
  }

  private parseIsoDate(value: string): Date {
    return new Date(`${value}T12:00:00`);
  }

  private getCategoryTemplate(categoryName: string): CategoryTemplate {
    return this.categoryTemplates.find((template) => template.name === categoryName) ?? this.categoryTemplates[0];
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
  }

  private todayIso(): string {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private saveLocalState(): void {
    const state: FinanceState = {
      salaryMe: this.salaryJesus,
      salaryPartner: this.salaryAlba,
      monthStartDay: this.monthStartDay,
      categories: this.categories,
      expenses: this.expenses
    };

    localStorage.setItem(this.storageKey, JSON.stringify(state));
  }

  private loadLocalState(): void {
    const raw = localStorage.getItem(this.storageKey) ?? localStorage.getItem(this.legacyStorageKey);
    if (!raw) {
      return;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<FinanceState>;
      this.salaryJesus = Number(parsed.salaryMe) || 0;
      this.salaryAlba = Number(parsed.salaryPartner) || 0;
      this.monthStartDay = this.clamp(Math.round(Number(parsed.monthStartDay) || 1), 1, 31);

      this.categories = this.normalizeCategories(Array.isArray(parsed.categories) ? parsed.categories : []);

      if (Array.isArray(parsed.expenses)) {
        this.expenses = parsed.expenses
          .filter((expense) => typeof expense?.id === 'string' && typeof expense?.category === 'string')
          .map((expense) => ({
            id: expense.id,
            date: typeof expense.date === 'string' ? expense.date : this.todayIso(),
            category: this.normalizeCategoryName(expense.category),
            amount: Number(expense.amount) || 0,
            description: typeof expense.description === 'string' ? expense.description : ''
          }));
      }

      this.ensureExpenseCategorySelection();
    } catch {
      localStorage.removeItem(this.storageKey);
      localStorage.removeItem(this.legacyStorageKey);
    }
  }

  private async loadAppConfig(): Promise<void> {
    try {
      const response = await fetch('/app-config.json', { cache: 'no-store' });
      if (!response.ok) {
        this.apiBaseUrl = this.defaultApiBaseUrl();
        return;
      }

      const config = await response.json() as AppConfigResponse;
      this.apiBaseUrl = config.apiBaseUrl?.trim() || this.defaultApiBaseUrl();
    } catch {
      this.apiBaseUrl = this.defaultApiBaseUrl();
    }
  }

  private async loadRemoteState(): Promise<void> {
    if (!this.apiBaseUrl) {
      return;
    }

    try {
      const response = await fetch(`${this.apiBaseUrl}/bootstrap`, { cache: 'no-store' });
      if (!response.ok) {
        return;
      }

      const payload = await response.json() as BootstrapResponse;
      this.salaryJesus = Number(payload.settings?.salaryJesus) || 0;
      this.salaryAlba = Number(payload.settings?.salaryAlba) || 0;
      this.monthStartDay = this.clamp(Math.round(Number(payload.settings?.monthStartDay) || 1), 1, 31);
      this.categories = this.normalizeCategories(Array.isArray(payload.settings?.categories) ? payload.settings.categories : []);
      this.expenses = Array.isArray(payload.expenses)
        ? payload.expenses.map((expense) => ({
            id: expense.id,
            date: typeof expense.date === 'string' ? expense.date : this.todayIso(),
            category: this.normalizeCategoryName(expense.category),
            amount: Number(expense.amount) || 0,
            description: typeof expense.description === 'string' ? expense.description : '',
          }))
        : [];
      this.ensureExpenseCategorySelection();
    } catch {
      // Keep local cache if backend is unavailable.
    }
  }

  private async syncSettings(): Promise<void> {
    if (!this.apiBaseUrl) {
      return;
    }

    try {
      await fetch(`${this.apiBaseUrl}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          salaryJesus: this.salaryJesus,
          salaryAlba: this.salaryAlba,
          monthStartDay: this.monthStartDay,
          categories: this.categories,
        }),
      });
    } catch {
      // Local cache stays as fallback.
    }
  }

  private async createExpenseRemote(expense: Expense): Promise<Expense | null> {
    if (!this.apiBaseUrl) {
      return null;
    }

    try {
      const response = await fetch(`${this.apiBaseUrl}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: expense.date,
          category: expense.category,
          amount: expense.amount,
          description: expense.description,
        }),
      });
      if (!response.ok) {
        return null;
      }

      const saved = await response.json() as Expense;
      return {
        id: saved.id,
        date: saved.date,
        category: this.normalizeCategoryName(saved.category),
        amount: Number(saved.amount) || 0,
        description: saved.description ?? '',
      };
    } catch {
      return null;
    }
  }

  private async deleteExpenseRemote(id: string): Promise<void> {
    if (!this.apiBaseUrl || id.startsWith('local-')) {
      return;
    }

    try {
      await fetch(`${this.apiBaseUrl}/expenses/${id}`, { method: 'DELETE' });
    } catch {
      // Ignore remote deletion errors and keep local state.
    }
  }

  private normalizeCategories(input: Category[]): Category[] {
    return this.categoryTemplates.map((template) => {
      const match = input.find((category) => this.matchesCategoryAlias(category?.name, template));
      return {
        name: template.name,
        percentage: this.clamp(Number(match?.percentage) || template.defaultPercentage, 0, 100)
      };
    });
  }

  private normalizeCategoryName(inputName: string): string {
    const match = this.categoryTemplates.find((template) => this.matchesCategoryAlias(inputName, template));
    return match?.name ?? this.categoryTemplates[0].name;
  }

  private matchesCategoryAlias(inputName: string | undefined, template: CategoryTemplate): boolean {
    if (!inputName) {
      return false;
    }

    const normalized = this.normalizeText(inputName);
    return [template.name, ...template.aliases].some((alias) => this.normalizeText(alias) === normalized);
  }

  private normalizeText(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  private defaultApiBaseUrl(): string {
    const hostname = globalThis.location?.hostname ?? '';
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:3000/api/finance';
    }

    return 'https://finanzas-back.onrender.com/api/finance';
  }
}
