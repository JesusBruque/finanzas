import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

type CategoryType = 'spending' | 'allocation' | 'reserve';

interface Category {
  name: string;
  percentage: number;
  type: CategoryType;
}

interface CategoryTemplate {
  name: string;
  defaultPercentage: number;
  type: CategoryType;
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

interface FixedExpense {
  id: string;
  name: string;
  category: string;
  amount: number;
  startDate: string;
  billingDay: number;
  durationMonths: number | null;
  isActive: boolean;
}

interface PeriodExpense extends Expense {
  isFixed: boolean;
  fixedExpenseId?: string;
}

interface UpcomingFixedCharge {
  id: string;
  fixedExpenseId: string;
  name: string;
  category: string;
  amount: number;
  date: string;
  isDueToday: boolean;
}

interface MonthlyComparisonPoint {
  key: string;
  label: string;
  amount: number;
  barHeight: number;
  isCurrent: boolean;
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
  fixedExpenses: FixedExpense[];
}

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule, DatePipe],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent implements OnInit {
  readonly title = 'Finanzas';
  private readonly storageKey = 'finanzas.v2';
  private readonly legacyStorageKey = 'finanzas.v1';
  private readonly categoryTemplates: CategoryTemplate[] = [
    {
      name: 'Vivienda',
      defaultPercentage: 35,
      type: 'spending',
      aliases: ['vivienda'],
      icon: '🏠',
      color: '#f4b400',
      subcategories: ['Hipoteca o alquiler', 'Suministros', 'Comunidad']
    },
    {
      name: 'Alimentacion',
      defaultPercentage: 15,
      type: 'spending',
      aliases: ['alimentacion', 'comida'],
      icon: '🛒',
      color: '#39b5e0',
      subcategories: ['Supermercado', 'Mercado', 'Comidas fuera']
    },
    {
      name: 'Ahorro e inversion',
      defaultPercentage: 15,
      type: 'allocation',
      aliases: ['ahorro', 'ahorro e inversion'],
      icon: '📈',
      color: '#f85d1b',
      subcategories: ['Colchon', 'Inversion', 'Objetivos']
    },
    {
      name: 'Imprevistos / Fondo de emergencia',
      defaultPercentage: 12.5,
      type: 'reserve',
      aliases: ['gastos hijos', 'imprevistos', 'fondo de emergencia', 'imprevistos / fondo de emergencia']
      ,
      icon: '🛟',
      color: '#78c850',
      subcategories: ['Salud', 'Hogar', 'Urgencias']
    },
    {
      name: 'Ocio y personal',
      defaultPercentage: 12.5,
      type: 'spending',
      aliases: ['ocio', 'ocio y personal'],
      icon: '🎉',
      color: '#b28dff',
      subcategories: ['Restaurantes', 'Escapadas', 'Caprichos']
    },
    {
      name: 'Transporte',
      defaultPercentage: 10,
      type: 'spending',
      aliases: ['transporte'],
      icon: '🚗',
      color: '#10a37f',
      subcategories: ['Gasolina', 'Parking', 'Mantenimiento']
    }
  ];
  private readonly customCategoryTemplate: CategoryTemplate = {
    name: 'Personalizada',
    defaultPercentage: 0,
    type: 'spending',
    aliases: [],
    icon: '🧩',
    color: '#8a9ca9',
    subcategories: ['Definida por ti']
  };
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
  configTab: 'general' | 'fixed' = 'general';

  categories: Category[] = this.categoryTemplates.map((template) => ({
    name: template.name,
    percentage: template.defaultPercentage,
    type: template.type,
  }));

  newCategoryName = '';
  newCategoryType: CategoryType = 'spending';

  expenses: Expense[] = [];

  fixedExpenses: FixedExpense[] = [];

  expenseDate = this.todayIso();
  expenseCategory = this.categories[0].name;
  expenseAmount = 0;
  expenseDescription = '';

  fixedExpenseName = '';
  fixedExpenseCategory = this.categories[0].name;
  fixedExpenseAmount = 0;
  fixedExpenseStartDate = this.todayIso();
  fixedExpenseBillingDay = new Date().getDate();
  fixedExpenseDurationType: 'indefinite' | 'finite' = 'indefinite';
  fixedExpenseDurationMonths = 12;

  selectedCategoryName = '';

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

  get periodExpenses(): PeriodExpense[] {
    const period = this.getCurrentPeriod();
    const today = new Date();
    const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);
    const regularExpenses = this.expenses
      .filter((expense) => {
        const expenseDate = this.parseIsoDate(expense.date);
        return expenseDate >= period.start && expenseDate <= period.end;
      })
      .map((expense) => ({ ...expense, isFixed: false }));

    const fixedExpenses = this.fixedExpenses
      .filter((item) => item.isActive)
      .map((item) => this.generateFixedExpenseForPeriod(item, period))
      .filter((expense): expense is PeriodExpense => expense !== null)
      .filter((expense) => this.parseIsoDate(expense.date) <= todayEnd);

    return [...regularExpenses, ...fixedExpenses];
  }

  get totalBudget(): number {
    return this.totalIncome;
  }

  get totalSpent(): number {
    return this.periodExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  }

  get totalSpendingSpent(): number {
    return this.spentByType('spending');
  }

  get totalAllocationSpent(): number {
    return this.spentByType('allocation');
  }

  get reserveTarget(): number {
    return this.budgetByType('reserve');
  }

  get reserveCurrent(): number {
    return Math.max(this.totalIncome - this.totalSpendingSpent - this.totalAllocationSpent, 0);
  }

  get reserveDifference(): number {
    return this.reserveCurrent - this.reserveTarget;
  }

  get monthlyComparison(): MonthlyComparisonPoint[] {
    const currentMonth = new Date();
    currentMonth.setDate(1);
    currentMonth.setHours(0, 0, 0, 0);
    const today = new Date();
    const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);

    const points = Array.from({ length: 12 }, (_value, index) => {
      const monthStart = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - (11 - index), 1, 0, 0, 0, 0);
      const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0, 23, 59, 59, 999);
      const effectiveEnd = this.isSameMonth(monthStart, today) ? todayEnd : monthEnd;
      const amount = this.totalForMonthRange(monthStart, effectiveEnd);

      return {
        key: `${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, '0')}`,
        label: this.formatMonthLabel(monthStart),
        amount,
        barHeight: amount,
        isCurrent: this.isSameMonth(monthStart, new Date()),
      };
    });

    const maxAmount = Math.max(...points.map((point) => point.amount), 1);

    return points.map((point) => ({
      ...point,
      barHeight: point.amount > 0 ? Math.max((point.amount / maxAmount) * 100, 4) : 0,
    }));
  }

  get totalRemaining(): number {
    return this.totalBudget - this.totalSpent;
  }

  get sortedPeriodExpenses(): PeriodExpense[] {
    return [...this.periodExpenses].sort((a, b) => b.date.localeCompare(a.date));
  }

  get selectedCategoryExpenses(): PeriodExpense[] {
    if (!this.selectedCategoryName) {
      return [];
    }

    return this.sortedPeriodExpenses.filter((expense) => expense.category === this.selectedCategoryName);
  }

  get selectedCategoryOverview(): { name: string; type: CategoryType; icon: string; color: string } | null {
    const category = this.categories.find((item) => item.name === this.selectedCategoryName);
    if (!category) {
      return null;
    }

    const template = this.getCategoryTemplate(category.name);
    return {
      name: category.name,
      type: category.type,
      icon: template.icon,
      color: template.color,
    };
  }

  get upcomingFixedCharges(): UpcomingFixedCharge[] {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
    const charges: UpcomingFixedCharge[] = [];

    for (const expense of this.fixedExpenses.filter((item) => item.isActive)) {
      const startDate = this.parseIsoDate(expense.startDate);
      const baseInstallment = Math.max(0, this.monthIndex(todayStart) - this.monthIndex(startDate) - 1);

      for (let installment = baseInstallment; installment <= baseInstallment + 8; installment += 1) {
        const paymentDate = this.getFixedOccurrenceDate(expense, installment);
        if (!paymentDate || paymentDate < todayStart) {
          continue;
        }

        charges.push({
          id: `${expense.id}-${this.toIsoDate(paymentDate)}`,
          fixedExpenseId: expense.id,
          name: expense.name,
          category: expense.category,
          amount: expense.amount,
          date: this.toIsoDate(paymentDate),
          isDueToday: this.toIsoDate(paymentDate) === this.todayIso(),
        });

        break;
      }
    }

    return charges
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 8);
  }

  trackByFixedExpense(_index: number, expense: FixedExpense): string {
    return expense.id;
  }

  trackByUpcomingCharge(_index: number, charge: UpcomingFixedCharge): string {
    return charge.id;
  }

  trackByMonthlyComparison(_index: number, point: MonthlyComparisonPoint): string {
    return point.key;
  }

  get categoryOverview(): Array<{
    name: string;
    type: CategoryType;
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
        type: category.type,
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

  selectCategory(categoryName: string): void {
    this.selectedCategoryName = this.selectedCategoryName === categoryName ? '' : categoryName;
  }

  isCategorySelected(categoryName: string): boolean {
    return this.selectedCategoryName === categoryName;
  }

  categoryTypeLabel(type: CategoryType): string {
    if (type === 'allocation') {
      return 'Aportacion';
    }

    if (type === 'reserve') {
      return 'Reserva';
    }

    return 'Gasto';
  }

  spentLabelForCategoryType(type: CategoryType): string {
    return type === 'spending' ? 'Gastado' : 'Aportado';
  }

  budgetFor(categoryName: string): number {
    const category = this.categories.find((item) => item.name === categoryName);
    if (!category) {
      return 0;
    }

    return this.totalIncome * (this.clamp(category.percentage, 0, 100) / 100);
  }

  budgetByType(type: CategoryType): number {
    return this.categories
      .filter((category) => category.type === type)
      .reduce((sum, category) => sum + this.budgetFor(category.name), 0);
  }

  spentFor(categoryName: string): number {
    return this.periodExpenses
      .filter((expense) => expense.category === categoryName)
      .reduce((sum, expense) => sum + expense.amount, 0);
  }

  spentByType(type: CategoryType): number {
    const categoryNames = new Set(this.categories.filter((category) => category.type === type).map((category) => category.name));
    return this.periodExpenses
      .filter((expense) => categoryNames.has(expense.category))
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
    this.configTab = 'general';
  }

  closeConfig(): void {
    this.isConfigOpen = false;
  }

  setConfigTab(tab: 'general' | 'fixed'): void {
    this.configTab = tab;
  }

  onSettingsChange(): void {
    this.salaryJesus = Math.max(Number(this.salaryJesus) || 0, 0);
    this.salaryAlba = Math.max(Number(this.salaryAlba) || 0, 0);
    this.monthStartDay = this.clamp(Math.round(this.monthStartDay || 1), 1, 31);
    this.categories = this.normalizeCategories(this.categories);
    this.fixedExpenses = this.normalizeFixedExpenses(this.fixedExpenses);

    this.ensureExpenseCategorySelection();
    this.ensureFixedExpenseCategorySelection();
    this.ensureSelectedCategory();
    this.saveLocalState();
    void this.syncSettings();
  }

  addCategory(): void {
    const cleanName = this.cleanCategoryName(this.newCategoryName);
    if (!cleanName) {
      return;
    }

    const normalized = this.normalizeText(cleanName);
    const alreadyExists = this.categories.some((category) => this.normalizeText(category.name) === normalized);
    if (alreadyExists) {
      this.newCategoryName = '';
      return;
    }

    this.categories = [...this.categories, { name: cleanName, percentage: 0, type: this.newCategoryType }];
    this.newCategoryName = '';
    this.newCategoryType = 'spending';
    this.ensureExpenseCategorySelection();
    this.ensureFixedExpenseCategorySelection();
    this.ensureSelectedCategory();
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
    if (id.startsWith('fixed-')) {
      return;
    }

    this.expenses = this.expenses.filter((expense) => expense.id !== id);
    this.saveLocalState();
    await this.deleteExpenseRemote(id);
  }

  addFixedExpense(): void {
    const normalizedName = this.fixedExpenseName.trim();
    if (!normalizedName || !this.fixedExpenseCategory || this.fixedExpenseAmount <= 0 || !this.fixedExpenseStartDate) {
      return;
    }

    const durationMonths = this.fixedExpenseDurationType === 'finite'
      ? this.clamp(Math.round(Number(this.fixedExpenseDurationMonths) || 1), 1, 360)
      : null;

    const expense: FixedExpense = {
      id: `fixed-${Date.now()}-${Math.round(Math.random() * 1_000_000)}`,
      name: normalizedName,
      category: this.normalizeCategoryName(this.fixedExpenseCategory),
      amount: Math.max(Number(this.fixedExpenseAmount) || 0, 0),
      startDate: this.fixedExpenseStartDate,
      billingDay: this.clamp(Math.round(Number(this.fixedExpenseBillingDay) || new Date().getDate()), 1, 31),
      durationMonths,
      isActive: true
    };

    this.fixedExpenses = [...this.fixedExpenses, expense];
    this.fixedExpenseName = '';
    this.fixedExpenseAmount = 0;
    this.fixedExpenseStartDate = this.todayIso();
    this.fixedExpenseBillingDay = new Date().getDate();
    this.fixedExpenseDurationType = 'indefinite';
    this.fixedExpenseDurationMonths = 12;
    this.ensureFixedExpenseCategorySelection();
    this.saveLocalState();
  }

  toggleFixedExpense(id: string): void {
    this.fixedExpenses = this.fixedExpenses.map((expense) =>
      expense.id === id ? { ...expense, isActive: !expense.isActive } : expense
    );
    this.saveLocalState();
  }

  deleteFixedExpense(id: string): void {
    this.fixedExpenses = this.fixedExpenses.filter((expense) => expense.id !== id);
    this.saveLocalState();
  }

  fixedExpenseDurationLabel(expense: FixedExpense): string {
    if (expense.durationMonths === null) {
      return 'Sin fecha fin';
    }

    return `${expense.durationMonths} meses`;
  }

  monthlyComparisonTotalLabel(point: MonthlyComparisonPoint): string {
    return this.formatMoney(point.amount);
  }

  private ensureExpenseCategorySelection(): void {
    if (!this.categories.some((category) => category.name === this.expenseCategory)) {
      this.expenseCategory = this.categories[0]?.name ?? '';
    }
  }

  private ensureSelectedCategory(): void {
    if (!this.selectedCategoryName || !this.categories.some((category) => category.name === this.selectedCategoryName)) {
      this.selectedCategoryName = this.categories[0]?.name ?? '';
    }
  }

  private ensureFixedExpenseCategorySelection(): void {
    if (!this.categories.some((category) => category.name === this.fixedExpenseCategory)) {
      this.fixedExpenseCategory = this.categories[0]?.name ?? '';
    }
  }

  private generateFixedExpenseForPeriod(expense: FixedExpense, period: { start: Date; end: Date }): PeriodExpense | null {
    const paymentDate = this.getFixedPaymentDateForPeriod(expense, period);
    if (!paymentDate) {
      return null;
    }

    return {
      id: `fixed-${expense.id}-${this.toIsoDate(paymentDate)}`,
      date: this.toIsoDate(paymentDate),
      category: expense.category,
      amount: expense.amount,
      description: `${expense.name} (fijo)`,
      isFixed: true,
      fixedExpenseId: expense.id,
    };
  }

  private getFixedPaymentDateForPeriod(expense: FixedExpense, period: { start: Date; end: Date }): Date | null {
    const startDate = this.parseIsoDate(expense.startDate);
    const baseInstallment = this.monthIndex(period.start) - this.monthIndex(startDate);

    for (const installment of [baseInstallment - 1, baseInstallment, baseInstallment + 1, baseInstallment + 2]) {
      if (installment < 0) {
        continue;
      }

      const paymentDate = this.getFixedOccurrenceDate(expense, installment);
      if (!paymentDate) {
        continue;
      }

      if (paymentDate >= period.start && paymentDate <= period.end) {
        return paymentDate;
      }
    }

    return null;
  }

  private getFixedOccurrenceDate(expense: FixedExpense, installment: number): Date | null {
    const startDate = this.parseIsoDate(expense.startDate);
    if (installment < 0) {
      return null;
    }

    if (expense.durationMonths !== null && installment >= expense.durationMonths) {
      return null;
    }

    const day = this.clamp(Math.round(Number(expense.billingDay) || startDate.getDate()), 1, 31);
    let date = this.dateWithClampedDay(startDate.getFullYear(), startDate.getMonth() + installment, day);

    if (installment === 0 && date < startDate) {
      date = startDate;
    }

    return date;
  }

  private totalForMonthRange(monthStart: Date, monthEnd: Date): number {
    const regularTotal = this.expenses
      .filter((expense) => {
        const expenseDate = this.parseIsoDate(expense.date);
        return expenseDate >= monthStart && expenseDate <= monthEnd;
      })
      .reduce((sum, expense) => sum + expense.amount, 0);

    const fixedTotal = this.fixedExpenses
      .filter((expense) => expense.isActive)
      .reduce((sum, expense) => {
        const paymentDate = this.getFixedPaymentDateForPeriod(expense, { start: monthStart, end: monthEnd });
        return paymentDate ? sum + expense.amount : sum;
      }, 0);

    return regularTotal + fixedTotal;
  }

  private formatMonthLabel(date: Date): string {
    return new Intl.DateTimeFormat('es-ES', { month: 'short', year: '2-digit' }).format(date);
  }

  private isSameMonth(left: Date, right: Date): boolean {
    return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth();
  }

  private monthIndex(date: Date): number {
    return date.getFullYear() * 12 + date.getMonth();
  }

  private toIsoDate(value: Date): string {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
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
    return this.categoryTemplates.find((template) => template.name === categoryName) ?? this.customCategoryTemplate;
  }

  private cleanCategoryName(value: string): string {
    return (value || '').replace(/\s+/g, ' ').trim();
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
      expenses: this.expenses,
      fixedExpenses: this.fixedExpenses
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

      this.fixedExpenses = this.normalizeFixedExpenses(Array.isArray(parsed.fixedExpenses) ? parsed.fixedExpenses : []);

      this.ensureExpenseCategorySelection();
      this.ensureFixedExpenseCategorySelection();
      this.ensureSelectedCategory();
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
      this.ensureSelectedCategory();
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
    const templateCategories = this.categoryTemplates.map((template) => {
      const match = input.find((category) => this.matchesCategoryAlias(category?.name, template));
      return {
        name: template.name,
        percentage: this.clamp(Number(match?.percentage) || template.defaultPercentage, 0, 100),
        type: template.type,
      };
    });

    const customCategories = input
      .filter((category) => {
        const cleanName = this.cleanCategoryName(category?.name ?? '');
        if (!cleanName) {
          return false;
        }

        return !this.categoryTemplates.some((template) => this.matchesCategoryAlias(cleanName, template));
      })
      .map((category) => ({
        name: this.cleanCategoryName(category.name),
        percentage: this.clamp(Number(category.percentage) || 0, 0, 100),
        type: this.normalizeCategoryType(category.type),
      }));

    const uniqueCustomCategories = customCategories.filter((category, index, list) => {
      const normalizedName = this.normalizeText(category.name);
      return list.findIndex((item) => this.normalizeText(item.name) === normalizedName) === index;
    });

    return [...templateCategories, ...uniqueCustomCategories];
  }

  private normalizeFixedExpenses(input: FixedExpense[]): FixedExpense[] {
    return input
      .filter((expense) => typeof expense?.category === 'string')
      .map((expense) => {
        const duration = expense.durationMonths === null
          ? null
          : this.clamp(Math.round(Number(expense.durationMonths) || 1), 1, 360);

        return {
          id: typeof expense.id === 'string' ? expense.id : `fixed-${Date.now()}-${Math.round(Math.random() * 1_000_000)}`,
          name: typeof expense.name === 'string' ? expense.name.trim() : '',
          category: this.normalizeCategoryName(expense.category),
          amount: Math.max(Number(expense.amount) || 0, 0),
          startDate: typeof expense.startDate === 'string' ? expense.startDate : this.todayIso(),
          billingDay: this.clamp(Math.round(Number(expense.billingDay) || this.parseIsoDate(typeof expense.startDate === 'string' ? expense.startDate : this.todayIso()).getDate()), 1, 31),
          durationMonths: duration,
          isActive: expense.isActive !== false,
        };
      })
      .filter((expense) => expense.name.length > 0 && expense.amount > 0);
  }

  private normalizeCategoryName(inputName: string): string {
    const cleanName = this.cleanCategoryName(inputName);
    if (!cleanName) {
      return this.categoryTemplates[0].name;
    }

    const match = this.categoryTemplates.find((template) => this.matchesCategoryAlias(inputName, template));
    if (match) {
      return match.name;
    }

    const customMatch = this.categories.find(
      (category) => this.normalizeText(category.name) === this.normalizeText(cleanName),
    );
    return customMatch?.name ?? cleanName;
  }

  private normalizeCategoryType(value: unknown): CategoryType {
    if (value === 'allocation' || value === 'reserve') {
      return value;
    }

    return 'spending';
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
