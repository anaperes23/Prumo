import type { CategoryId } from "@/lib/core/categories";
import { categoryName, isCategoryId } from "@/lib/core/categories";
import { monthOf, sameDayPreviousMonth } from "@/lib/core/dates";

export interface DailySpend {
  readonly date: string;
  readonly categoryId: string;
  readonly amountCents: number;
}

export interface CategoryTotal {
  readonly id: CategoryId;
  readonly name: string;
  readonly cents: number;
  readonly share: number;
}

export interface MonthSummary {
  readonly month: string;
  readonly totalCents: number;
  // Mês anterior até o mesmo dia; null quando não há dado do mês anterior.
  readonly previousCents: number | null;
  readonly change: number | null;
  readonly categories: ReadonlyArray<CategoryTotal>;
}

const VISIBLE_CATEGORIES = 7;

// Resumo de um mês a partir do agregado diário. `today` limita o mês anterior ao mesmo dia.
export function summarizeMonth(
  rows: ReadonlyArray<DailySpend>,
  month: string,
  today: string,
): MonthSummary {
  const current = rows.filter((row) => monthOf(row.date) === month);
  const isCurrentMonth = monthOf(today) === month;
  const previousMonthRows = rows.filter(
    (row) => monthOf(row.date) === monthOf(sameDayPreviousMonth(`${month}-01`)),
  );
  const limit = isCurrentMonth ? sameDayPreviousMonth(today) : null;
  const previous = previousMonthRows.filter((row) => limit === null || row.date <= limit);

  const totals = new Map<CategoryId, number>();
  for (const row of current) {
    const id = isCategoryId(row.categoryId) ? row.categoryId : "outros";
    totals.set(id, (totals.get(id) ?? 0) + row.amountCents);
  }
  const totalCents = Array.from(totals.values()).reduce((sum, cents) => sum + cents, 0);
  const previousCents =
    previousMonthRows.length === 0 ? null : previous.reduce((sum, row) => sum + row.amountCents, 0);

  const sorted = Array.from(totals.entries())
    .filter(([, cents]) => cents > 0)
    .toSorted((a, b) => b[1] - a[1]);
  const head = sorted.slice(0, VISIBLE_CATEGORIES);
  const rest = sorted.slice(VISIBLE_CATEGORIES).reduce((sum, [, cents]) => sum + cents, 0);
  const listed: Array<[CategoryId, number]> = head.filter(([id]) => id !== "outros");
  const others =
    (totals.get("outros") ?? 0) * (head.some(([id]) => id === "outros") ? 1 : 0) + rest;
  if (others > 0) {
    listed.push(["outros", others]);
  }

  return {
    month,
    totalCents,
    previousCents,
    change:
      previousCents === null || previousCents === 0
        ? null
        : (totalCents - previousCents) / previousCents,
    categories: listed.map(([id, cents]) => ({
      id,
      name: categoryName(id),
      cents,
      share: totalCents === 0 ? 0 : cents / totalCents,
    })),
  };
}
