import type { BankCard, ConnectedBank } from "@/lib/finance/banks";
import type { Transaction } from "@/lib/finance/transactions";
import { fromIsoDate, toIsoDate } from "@/lib/format";

export type SpendingLevel = "acima" | "dentro" | "abaixo";

// How far from the usual amount still counts as "dentro da média": 10% either way.
export const AVERAGE_TOLERANCE = 0.1;

export function spendingLevel(current: number, average: number): SpendingLevel {
  if (average <= 0) {
    return "dentro";
  }
  const difference = (current - average) / average;
  if (difference > AVERAGE_TOLERANCE) {
    return "acima";
  }
  if (difference < -AVERAGE_TOLERANCE) {
    return "abaixo";
  }
  return "dentro";
}

export function monthKeyOf(iso: string): string {
  return iso.slice(0, 7);
}

export function shiftMonth(monthKey: string, delta: number): string {
  const start = fromIsoDate(`${monthKey}-01`);
  return toIsoDate(new Date(start.getFullYear(), start.getMonth() + delta, 1)).slice(0, 7);
}

export function isSpending(entry: Transaction): boolean {
  return entry.kind === "gasto";
}

export function sumAmounts(entries: ReadonlyArray<Transaction>): number {
  const cents = entries.reduce((total, entry) => total + Math.round(entry.amount * 100), 0);
  return cents / 100;
}

// Spending in a month, optionally only up to a day of that month.
export function spentInMonth(
  entries: ReadonlyArray<Transaction>,
  monthKey: string,
  untilDay = 31,
): number {
  const limit = `${monthKey}-${String(untilDay).padStart(2, "0")}`;
  return sumAmounts(
    entries.filter(
      (entry) => isSpending(entry) && monthKeyOf(entry.date) === monthKey && entry.date <= limit,
    ),
  );
}

export interface SpendingSplit {
  // What left the account: Pix, debit, bills and withdrawals from the account statement.
  readonly account: number;
  // Purchases on the credit card, from the invoice.
  readonly card: number;
  // What the person wrote down by hand.
  readonly noted: number;
}

// A month's spending by where it was read: account statement, card invoice, or the person's notes.
export function spendingBySource(
  entries: ReadonlyArray<Transaction>,
  monthKey: string,
): SpendingSplit {
  const ofMonth = entries.filter(
    (entry) => isSpending(entry) && monthKeyOf(entry.date) === monthKey,
  );
  const from = (source: Transaction["source"]): number =>
    sumAmounts(ofMonth.filter((entry) => entry.source === source));
  return { account: from("conta"), card: from("fatura"), noted: from("anotado") };
}

export interface Comparison {
  readonly current: number;
  readonly average: number;
  readonly level: SpendingLevel;
  readonly differencePercent: number;
}

function compare(current: number, previous: ReadonlyArray<number>): Comparison {
  const average =
    previous.length === 0
      ? 0
      : previous.reduce((total, value) => total + value, 0) / previous.length;
  return {
    current,
    average,
    level: spendingLevel(current, average),
    differencePercent: average > 0 ? ((current - average) / average) * 100 : 0,
  };
}

// A month's spending, up to a day when given, against the same stretch of the three months before it.
export function compareMonth(
  entries: ReadonlyArray<Transaction>,
  monthKey: string,
  untilDay?: number,
): Comparison {
  const previous = [1, 2, 3].map((back) =>
    spentInMonth(entries, shiftMonth(monthKey, -back), untilDay),
  );
  return compare(spentInMonth(entries, monthKey, untilDay), previous);
}

export function compareWithUsual(entries: ReadonlyArray<Transaction>, today: Date): Comparison {
  return compareMonth(entries, toIsoDate(today).slice(0, 7), today.getDate());
}

export interface DayTotal {
  readonly date: string;
  readonly day: number;
  readonly total: number;
}

export function dailyTotals(
  entries: ReadonlyArray<Transaction>,
  monthKey: string,
): Array<DayTotal> {
  const start = fromIsoDate(`${monthKey}-01`);
  const days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  return Array.from({ length: days }, (_unused, index) => {
    const date = `${monthKey}-${String(index + 1).padStart(2, "0")}`;
    const ofDay = entries.filter((entry) => isSpending(entry) && entry.date === date);
    return { date, day: index + 1, total: sumAmounts(ofDay) };
  });
}

export interface MerchantTotal {
  readonly merchant: string;
  readonly total: number;
  readonly count: number;
}

export function topMerchants(entries: ReadonlyArray<Transaction>): Array<MerchantTotal> {
  const names = [
    ...new Set(entries.flatMap((entry) => (isSpending(entry) ? [entry.merchant] : []))),
  ];
  return names
    .map((merchant) => {
      const own = entries.filter((entry) => isSpending(entry) && entry.merchant === merchant);
      return { merchant, total: sumAmounts(own), count: own.length };
    })
    .toSorted((first, second) => second.total - first.total);
}

export interface CardSummary {
  readonly bank: ConnectedBank;
  readonly card: BankCard;
  // The total printed on the invoice, or the sum of its purchases when the file shows no total.
  readonly invoice: number;
  readonly comparison: Comparison;
  readonly dueDate: string | null;
  readonly daysToDue: number | null;
  // False once the due date has passed: the invoice no longer counts as a bill to pay.
  readonly open: boolean;
  readonly limit: number | null;
  readonly available: number | null;
  readonly usedPercent: number | null;
  readonly purchases: ReadonlyArray<Transaction>;
}

const MILLISECONDS_IN_DAY = 86_400_000;

function creditInMonth(
  entries: ReadonlyArray<Transaction>,
  bankCode: string,
  monthKey: string,
): number {
  return sumAmounts(
    entries.filter(
      (entry) =>
        isSpending(entry) &&
        entry.bankCode === bankCode &&
        entry.source === "fatura" &&
        monthKeyOf(entry.date) === monthKey,
    ),
  );
}

// The newest invoice sent for a bank's card: its purchases, total, due date and limit as the file
// shows them, against the card's purchases in the three months before, when those were sent too.
export function cardSummary(
  bank: ConnectedBank,
  card: BankCard,
  entries: ReadonlyArray<Transaction>,
  today: Date,
): CardSummary {
  const purchases = entries.filter(
    (entry) => isSpending(entry) && entry.uploadId === card.uploadId,
  );
  const invoice = card.invoiceTotal ?? sumAmounts(purchases);
  const monthKey = monthKeyOf(purchases.at(0)?.date ?? toIsoDate(today));
  const previous = [1, 2, 3].flatMap((back) => {
    const total = creditInMonth(entries, bank.code, shiftMonth(monthKey, -back));
    return total > 0 ? [total] : [];
  });
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const daysToDue =
    card.dueDate === null
      ? null
      : Math.round(
          (fromIsoDate(card.dueDate).getTime() - startOfToday.getTime()) / MILLISECONDS_IN_DAY,
        );
  return {
    bank,
    card,
    invoice,
    comparison: compare(invoice, previous),
    dueDate: card.dueDate,
    daysToDue,
    open: daysToDue === null || daysToDue >= 0,
    limit: card.limit,
    available: card.limit === null ? null : Math.max(0, card.limit - invoice),
    usedPercent: card.limit === null ? null : Math.min(100, (invoice / card.limit) * 100),
    purchases,
  };
}
