import type { CardSummary } from "@/lib/finance/analysis";
import { isSpending, monthKeyOf, shiftMonth, sumAmounts } from "@/lib/finance/analysis";
import { everydayOn } from "@/lib/finance/outlook";
import type { Transaction } from "@/lib/finance/transactions";
import { fromIsoDate, toIsoDate } from "@/lib/format";

const MILLISECONDS_IN_DAY = 86_400_000;
const DEFAULT_INCOME_DAY = 5;

export interface DailyLimitInput {
  readonly balance: number;
  readonly expectedIncome: number;
  readonly billsDue: number;
  readonly reserved: number;
  readonly daysUntilIncome: number;
}

export interface DailyLimit {
  // What can be spent per day; never below zero.
  readonly amount: number;
  // True when the money left does not cover bills and reserved goals.
  readonly negative: boolean;
  // Balance plus expected income, minus bills and reserved goals.
  readonly available: number;
  readonly days: number;
}

// (saldo disponível + receitas previstas − contas a vencer − metas reservadas) ÷ dias até a próxima receita.
export function dailyLimit(input: DailyLimitInput): DailyLimit {
  const days = Math.max(1, Math.round(input.daysUntilIncome));
  const available = input.balance + input.expectedIncome - input.billsDue - input.reserved;
  const perDay = Math.floor((available / days) * 100) / 100;
  return { amount: Math.max(0, perDay), negative: perDay < 0, available, days };
}

function dayInMonth(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
}

// The next day the income arrives, always after today.
export function nextIncomeDate(today: Date, incomeDay: number): Date {
  const thisMonth = dayInMonth(today.getFullYear(), today.getMonth(), incomeDay);
  if (toIsoDate(thisMonth) > toIsoDate(today)) {
    return thisMonth;
  }
  return dayInMonth(today.getFullYear(), today.getMonth() + 1, incomeDay);
}

export function daysBetween(from: Date, to: Date): number {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end.getTime() - start.getTime()) / MILLISECONDS_IN_DAY);
}

export interface Scheduled {
  readonly label: string;
  readonly amount: number;
  readonly date: string;
}

// Last month's repeating entries, placed on the same day after today and before `until`.
function repeating(
  entries: ReadonlyArray<Transaction>,
  today: Date,
  until: Date,
  wanted: (entry: Transaction) => boolean,
): Array<Scheduled> {
  const todayIso = toIsoDate(today);
  const untilIso = toIsoDate(until);
  const lastMonth = shiftMonth(monthKeyOf(todayIso), -1);
  return entries
    .filter((entry) => entry.recurring && monthKeyOf(entry.date) === lastMonth && wanted(entry))
    .flatMap((entry) => {
      const day = fromIsoDate(entry.date).getDate();
      return [0, 1].map((ahead) => ({
        label: entry.merchant,
        amount: entry.amount,
        date: toIsoDate(dayInMonth(today.getFullYear(), today.getMonth() + ahead, day)),
      }));
    })
    .filter((item) => item.date > todayIso && item.date < untilIso)
    .toSorted((first, second) => first.date.localeCompare(second.date));
}

// Bills before the next income: repeating debit and Pix payments, plus card invoices falling due.
export function upcomingBills(
  entries: ReadonlyArray<Transaction>,
  cards: ReadonlyArray<CardSummary>,
  today: Date,
  until: Date,
): Array<Scheduled> {
  const todayIso = toIsoDate(today);
  const untilIso = toIsoDate(until);
  const invoices = cards.flatMap((card) =>
    card.invoice > 0 &&
    card.dueDate !== null &&
    card.dueDate > todayIso &&
    card.dueDate < untilIso
      ? [{ label: `Fatura ${card.bank.name}`, amount: card.invoice, date: card.dueDate }]
      : [],
  );
  const bills = repeating(
    entries,
    today,
    until,
    (entry) => isSpending(entry) && entry.method !== "Crédito",
  );
  return [...bills, ...invoices].toSorted((first, second) => first.date.localeCompare(second.date));
}

export function expectedIncomes(
  entries: ReadonlyArray<Transaction>,
  today: Date,
  until: Date,
): Array<Scheduled> {
  return repeating(entries, today, until, (entry) => entry.kind === "entrada");
}

export function spentOn(entries: ReadonlyArray<Transaction>, iso: string): number {
  return sumAmounts(entries.filter((entry) => isSpending(entry) && entry.date === iso));
}

function usualIncomeDay(entries: ReadonlyArray<Transaction>): number {
  const income = entries.find((entry) => entry.kind === "entrada" && entry.recurring);
  return income === undefined ? DEFAULT_INCOME_DAY : fromIsoDate(income.date).getDate();
}

function total(items: ReadonlyArray<Scheduled>): number {
  return items.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
}

export interface LimitSource {
  readonly banks: ReadonlyArray<Readonly<{ balance: number }>>;
  readonly entries: ReadonlyArray<Transaction>;
  readonly cards: ReadonlyArray<CardSummary>;
  readonly today: Date;
  readonly incomeDay: number | null;
  readonly reserved: number;
  // The amount per day the person chose; null keeps the calculated one.
  readonly fixedAmount?: number | null;
}

export interface LimitDetail {
  readonly limit: DailyLimit;
  // True when the amount is the one the person chose, not the calculated one.
  readonly fixed: boolean;
  readonly balance: number;
  readonly incomes: ReadonlyArray<Scheduled>;
  readonly bills: ReadonlyArray<Scheduled>;
  readonly reserved: number;
  readonly nextIncome: string;
  readonly spentToday: number;
  readonly leftToday: number;
}

// The day's limit worked out from the statement, with every part that went into it.
export function limitFor(source: LimitSource): LimitDetail {
  const incomeDay = source.incomeDay ?? usualIncomeDay(source.entries);
  const next = nextIncomeDate(source.today, incomeDay);
  const balance = source.banks.reduce((sum, bank) => sum + bank.balance, 0);
  const incomes = expectedIncomes(source.entries, source.today, next);
  const bills = upcomingBills(source.entries, source.cards, source.today, next);
  const calculated = dailyLimit({
    balance,
    expectedIncome: total(incomes),
    billsDue: total(bills),
    reserved: source.reserved,
    daysUntilIncome: daysBetween(source.today, next),
  });
  const fixedAmount = source.fixedAmount ?? null;
  const fixed = fixedAmount !== null && fixedAmount > 0;
  // A fixed amount replaces the calculated one for the day; the rest of the detail stays.
  const limit = fixed ? { ...calculated, amount: fixedAmount, negative: false } : calculated;
  // Fixed bills are already under "contas a pagar"; the day counts what the person chose to spend.
  const spentToday = sumAmounts(everydayOn(source.entries, toIsoDate(source.today)));
  return {
    limit,
    fixed,
    balance,
    incomes,
    bills,
    reserved: source.reserved,
    nextIncome: toIsoDate(next),
    spentToday,
    leftToday: Math.max(0, Math.round((limit.amount - spentToday) * 100) / 100),
  };
}
