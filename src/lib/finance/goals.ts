import { isSpending, monthKeyOf, shiftMonth, sumAmounts } from "@/lib/finance/analysis";
import type { Transaction } from "@/lib/finance/transactions";
import { toIsoDate } from "@/lib/format";

export interface Goal {
  readonly name: string;
  readonly target: number;
  readonly saved: number;
  readonly monthly: number;
}

// Months left = what is missing ÷ what is saved per month, rounded up. Null when nothing is saved.
export function monthsToGoal(goal: Goal, extraMonthly = 0): number | null {
  const missing = goal.target - goal.saved;
  if (missing <= 0) {
    return 0;
  }
  const perMonth = goal.monthly + extraMonthly;
  return perMonth > 0 ? Math.ceil(missing / perMonth) : null;
}

// The month the goal is reached at this pace, as "AAAA-MM".
export function arrivalMonth(goal: Goal, today: Date, extraMonthly = 0): string | null {
  const months = monthsToGoal(goal, extraMonthly);
  return months === null ? null : shiftMonth(monthKeyOf(toIsoDate(today)), months);
}

function monthNumber(monthKey: string): number {
  const [year = "0", month = "1"] = monthKey.split("-");
  return Number(year) * 12 + Number(month);
}

export function monthsBetween(fromKey: string, toKey: string): number {
  return monthNumber(toKey) - monthNumber(fromKey);
}

// What to save each month to reach the target by the deadline month, rounded up to whole reais.
export function monthlyFor(target: number, deadlineKey: string, today: Date): number {
  const months = Math.max(1, monthsBetween(monthKeyOf(toIsoDate(today)), deadlineKey));
  return Math.ceil(target / months);
}

// What came in minus what went out in a month; never below zero.
export function monthLeftover(entries: ReadonlyArray<Transaction>, monthKey: string): number {
  const month = entries.filter((entry) => monthKeyOf(entry.date) === monthKey);
  const income = sumAmounts(month.filter((entry) => entry.kind === "entrada"));
  const spent = sumAmounts(month.filter((entry) => isSpending(entry)));
  return Math.max(0, Math.round(income - spent));
}

// What the daily limit sets aside: the goals' monthly amounts, or the reserve told before.
export function reservedFor(goals: ReadonlyArray<Goal>, profileReserve: number): number {
  if (goals.length === 0) {
    return profileReserve;
  }
  return (
    goals.reduce(
      (sum, goal) => sum + (goal.saved < goal.target ? Math.round(goal.monthly * 100) : 0),
      0,
    ) / 100
  );
}
