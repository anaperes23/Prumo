import { isSpending, monthKeyOf, shiftMonth, sumAmounts } from "@/lib/finance/analysis";
import type { Transaction } from "@/lib/finance/transactions";
import { toIsoDate } from "@/lib/format";

// The seven groups the spending screen shows; every category of the app falls into one.
export const GROUPS = [
  "Moradia",
  "Mercado",
  "Transporte",
  "Delivery",
  "Lazer",
  "Assinaturas",
  "Outros",
] as const;
export type Group = (typeof GROUPS)[number];

const MEMBERS: ReadonlyArray<readonly [Group, ReadonlyArray<string>]> = [
  ["Moradia", ["Moradia", "Contas de casa", "Celular e internet"]],
  ["Mercado", ["Mercado", "Padaria e café"]],
  ["Transporte", ["Transporte", "Combustível"]],
  ["Delivery", ["Delivery"]],
  ["Lazer", ["Lazer", "Restaurantes", "Viagem"]],
  ["Assinaturas", ["Assinaturas", "Academia"]],
];

export function groupOf(category: string): Group {
  return MEMBERS.find(([, categories]) => categories.includes(category))?.[0] ?? "Outros";
}

export function readGroup(text: string): Group {
  return GROUPS.find((group) => group === text) ?? "Outros";
}

export type Source = "tudo" | "cartao" | "conta";

// "Cartão" is what was bought on credit; "Conta" is what left the account by debit or Pix.
export function fromSource(
  entries: ReadonlyArray<Transaction>,
  source: Source,
): Array<Transaction> {
  return entries.filter((entry) => {
    if (!isSpending(entry)) {
      return false;
    }
    if (source === "cartao") {
      return entry.method === "Crédito";
    }
    return source === "tudo" || entry.method !== "Crédito";
  });
}

export function inGroup(entries: ReadonlyArray<Transaction>, group: Group): Array<Transaction> {
  return entries.filter((entry) => isSpending(entry) && groupOf(entry.category) === group);
}

export function inMonth(entries: ReadonlyArray<Transaction>, monthKey: string): Array<Transaction> {
  return entries.filter((entry) => isSpending(entry) && monthKeyOf(entry.date) === monthKey);
}

// The last month that is already over.
export function lastFullMonth(today: Date): string {
  return shiftMonth(monthKeyOf(toIsoDate(today)), -1);
}

export interface MonthBar {
  readonly monthKey: string;
  readonly total: number;
}

export const HISTORY_MONTHS = 6;

// Spending of each of the six months that end in `lastKey`, oldest first.
export function monthBars(entries: ReadonlyArray<Transaction>, lastKey: string): Array<MonthBar> {
  return Array.from({ length: HISTORY_MONTHS }, (_unused, index) => {
    const monthKey = shiftMonth(lastKey, index - (HISTORY_MONTHS - 1));
    return { monthKey, total: sumAmounts(inMonth(entries, monthKey)) };
  });
}

export function averageOf(bars: ReadonlyArray<MonthBar>): number {
  if (bars.length === 0) {
    return 0;
  }
  return Math.round(bars.reduce((sum, bar) => sum + bar.total, 0) / bars.length);
}

export interface GroupTotal {
  readonly group: Group;
  readonly total: number;
  // Difference against the month before; positive means it grew.
  readonly change: number;
}

export function groupTotals(
  entries: ReadonlyArray<Transaction>,
  monthKey: string,
): Array<GroupTotal> {
  const before = shiftMonth(monthKey, -1);
  // Without anything sent for the month before there is nothing to compare against.
  const known = inMonth(entries, before).length > 0;
  return GROUPS.flatMap((group): Array<GroupTotal> => {
    const own = inGroup(entries, group);
    const total = sumAmounts(inMonth(own, monthKey));
    if (total <= 0) {
      return [];
    }
    const change = known ? Math.round(total - sumAmounts(inMonth(own, before))) : 0;
    return [{ group, total, change }];
  }).toSorted((first, second) => second.total - first.total);
}

// The group that grew the most in reais against the month before.
export function biggestGroupRise(totals: ReadonlyArray<GroupTotal>): GroupTotal | null {
  const [top] = totals
    .filter((item) => item.change > 0)
    .toSorted((first, second) => second.change - first.change);
  return top ?? null;
}

export interface MerchantLine {
  readonly merchant: string;
  readonly total: number;
  readonly count: number;
  // What this shop took on average in the five months before.
  readonly average: number;
}

const MONTHS_BEFORE = 5;

export function merchantLines(
  entries: ReadonlyArray<Transaction>,
  monthKey: string,
): Array<MerchantLine> {
  const month = inMonth(entries, monthKey);
  const names = [...new Set(month.map((entry) => entry.merchant))];
  // Without anything sent for the months before, a shop's average is what it took this month.
  const known = Array.from({ length: MONTHS_BEFORE }, (_unused, index) =>
    inMonth(entries, shiftMonth(monthKey, -(index + 1))),
  ).some((earlier) => earlier.length > 0);
  return names
    .map((merchant) => {
      const own = entries.filter((entry) => isSpending(entry) && entry.merchant === merchant);
      const now = inMonth(own, monthKey);
      const earlier = Array.from({ length: MONTHS_BEFORE }, (_unused, index) =>
        sumAmounts(inMonth(own, shiftMonth(monthKey, -(index + 1)))),
      );
      return {
        merchant,
        total: sumAmounts(now),
        count: now.length,
        average: known
          ? Math.round(earlier.reduce((sum, value) => sum + value, 0) / MONTHS_BEFORE)
          : sumAmounts(now),
      };
    })
    .toSorted((first, second) => second.total - first.total);
}

// The shop whose total grew the most over its own average.
export function biggestRise(lines: ReadonlyArray<MerchantLine>): MerchantLine | null {
  const [top] = lines
    .filter((line) => line.total - line.average > 0)
    .toSorted((first, second) => second.total - second.average - (first.total - first.average));
  return top ?? null;
}
