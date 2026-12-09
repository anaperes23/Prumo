import { isSpending, sumAmounts } from "@/lib/finance/analysis";
import type { LimitDetail } from "@/lib/finance/daily-limit";
import type { Transaction } from "@/lib/finance/transactions";
import { formatMoney, formatReais, toIsoDate } from "@/lib/format";

// The pace is measured over the 30 days before today.
export const PACE_DAYS = 30;

// Bills that repeat every month are already in "contas a pagar", so they stay out of the pace.
const FIXED_CATEGORIES: ReadonlySet<string> = new Set([
  "Moradia",
  "Contas de casa",
  "Celular e internet",
  "Assinaturas",
  "Academia",
  "Tarifas",
]);

// Day-to-day spending: what the person decides each day, not the month's fixed bills.
export function isEveryday(entry: Transaction): boolean {
  return isSpending(entry) && !entry.recurring && !FIXED_CATEGORIES.has(entry.category);
}

function shiftDays(today: Date, days: number): Date {
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

// Average day-to-day spending per day, over the 30 days before today.
export function dailyPace(entries: ReadonlyArray<Transaction>, today: Date): number {
  const from = toIsoDate(shiftDays(today, -PACE_DAYS));
  const until = toIsoDate(today);
  const total = sumAmounts(
    entries.filter((entry) => isEveryday(entry) && entry.date >= from && entry.date < until),
  );
  return round(total / PACE_DAYS);
}

export function everydayOn(entries: ReadonlyArray<Transaction>, iso: string): Array<Transaction> {
  return entries.filter((entry) => isEveryday(entry) && entry.date === iso);
}

export interface Outlook {
  readonly pace: number;
  // Money free until the next income, never below zero.
  readonly free: number;
  readonly days: number;
  // True when, at this pace, the money reaches the next income.
  readonly covers: boolean;
  // The last day the money covers at this pace.
  readonly lastsUntil: string;
  // What is missing to reach the next income at this pace.
  readonly shortfall: number;
  // What is left over on the day of the next income at this pace.
  readonly leftover: number;
}

// Free money ÷ pace gives how many days it lasts; pace × days − free gives what is missing.
export function outlookWith(free: number, days: number, pace: number, today: Date): Outlook {
  const room = Math.max(0, free);
  const covered = pace > 0 ? Math.floor(room / pace) : days;
  const covers = covered >= days;
  return {
    pace,
    free: room,
    days,
    covers,
    lastsUntil: toIsoDate(shiftDays(today, Math.min(covered, days))),
    shortfall: covers ? 0 : Math.round(pace * days - room),
    leftover: covers ? Math.round(room - pace * days) : 0,
  };
}

export function outlookFor(detail: LimitDetail, pace: number, today: Date): Outlook {
  return outlookWith(detail.limit.available, detail.limit.days, pace, today);
}

// A monthly saving lowers the pace by saving ÷ 30 per day.
export function paceWithSaving(pace: number, monthlySaving: number): number {
  return Math.max(0, round(pace - monthlySaving / PACE_DAYS));
}

export type NoteCode = "falta" | "sobra" | "video" | "alta";

export interface Note {
  readonly code: NoteCode;
  readonly headline: string;
  readonly text: string;
}

export interface NoteInput {
  readonly outlook: Outlook;
  // Day of the month the next income arrives.
  readonly incomeDay: number;
  readonly videoCount: number;
  readonly videoTotal: number;
  // The group that grew the most against the month before, when one did.
  readonly rise: Readonly<{ group: string; amount: number; previousMonth: string }> | null;
}

// The assistant's short notes on Início; every figure comes from the calculations above.
export function buildNotes(input: NoteInput): Array<Note> {
  const notes: Array<Note> = [];
  if (input.outlook.covers) {
    notes.push({
      code: "sobra",
      headline: formatReais(input.outlook.leftover),
      text: `sobram no dia ${String(input.incomeDay)}, no seu ritmo`,
    });
  } else {
    notes.push({
      code: "falta",
      headline: formatReais(input.outlook.shortfall),
      text: `faltam para chegar ao dia ${String(input.incomeDay)}`,
    });
  }
  if (input.videoCount > 1) {
    notes.push({
      code: "video",
      headline: `${String(input.videoCount)} vídeos`,
      text: `somam ${formatMoney(input.videoTotal)} por mês`,
    });
  }
  if (input.rise !== null && input.rise.amount > 0) {
    notes.push({
      code: "alta",
      headline: `+ ${formatReais(input.rise.amount)}`,
      text: `em ${input.rise.group.toLowerCase()}, comparado a ${input.rise.previousMonth}`,
    });
  }
  return notes;
}
