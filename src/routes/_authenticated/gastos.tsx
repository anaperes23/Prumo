import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { z } from "zod";
import type { ReactElement } from "react";

import { ScopeSwitcher } from "@/components/prumo/scope-switcher";
import { Empty, Glass, Label, Money } from "@/components/prumo/ui";
import { addMonths } from "@/lib/core/dates";
import { useApp } from "@/lib/data/app-context";
import {
  categoryColor,
  currentMonth,
  monthName,
  monthYear,
  useMonthSpending,
} from "@/lib/data/views";

const searchSchema = z.object({
  mes: z
    .string()
    .regex(/^\d{4}-\d{2}$/u)
    .optional(),
});
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/gastos")({
  validateSearch: (search): Search => {
    const parsed = searchSchema.safeParse(search);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({ meta: [{ title: "Gastos — Prumo" }] }),
  component: Spending,
});

const MONTHS_BACK = 12;

function Spending(): ReactElement {
  const app = useApp();
  const now = currentMonth();
  const { mes = now } = Route.useSearch();
  const navigate = Route.useNavigate();
  const summary = useMonthSpending(mes);
  const biggest = summary.categories[0]?.cents ?? 1;
  const months = Array.from({ length: MONTHS_BACK }, (_, index) => addMonths(now, -index));
  const previousName = monthName(addMonths(mes, -1)).slice(0, 3).toLowerCase();

  return (
    <div className="flex flex-col gap-4 px-4 pt-5">
      <div className="flex items-center justify-between gap-2 px-1">
        <h1 className="font-display text-[1.75rem] font-semibold">Gastos</h1>
        <ScopeSwitcher />
      </div>
      <label htmlFor="mes" className="sr-only">
        Mês
      </label>
      <select
        id="mes"
        value={mes}
        onChange={(event) => {
          void navigate({ search: { mes: event.target.value }, replace: true });
        }}
        className="glass h-11 w-fit rounded-full px-4 text-sm"
      >
        {months.map((month) => (
          <option key={month} value={month} className="bg-tinta">
            {monthYear(month)}
          </option>
        ))}
      </select>

      <Glass className="flex flex-col gap-3">
        <Label>{mes === now ? "Total do mês até hoje" : "Total do mês"}</Label>
        <div className="flex items-end justify-between gap-2">
          <Money
            cents={summary.totalCents}
            hidden={app.hidden}
            className="text-[28px] font-semibold"
          />
          {summary.change === null ? null : (
            <span className={summary.change > 0 ? "text-sm text-coral" : "text-sm text-lima"}>
              {summary.change > 0 ? "↑" : "↓"} {Math.round(Math.abs(summary.change) * 100)}% vs.{" "}
              {previousName}
            </span>
          )}
        </div>
        <div aria-hidden="true" className="flex gap-[3px]">
          {summary.categories.map((category, index) => (
            <span
              key={category.id}
              className={`h-3 rounded-[3px] ${categoryColor(index)}`}
              style={{ flex: category.cents }}
            />
          ))}
        </div>
        <p className="text-xs text-suave">
          Contas e cartões. Transferências entre suas contas, pagamento de fatura e investimentos
          ficam fora do total.
        </p>
      </Glass>

      {summary.categories.length === 0 ? (
        <Empty
          title="Sem gastos neste mês"
          text="Quando houver compras ou débitos, eles aparecem aqui por categoria."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {summary.categories.map((category, index) => (
            <li key={category.id}>
              <Link
                to="/gastos/$categoria"
                params={{ categoria: category.id }}
                search={{ mes }}
                className="glass flex items-center gap-3 rounded-card p-4"
              >
                <span
                  aria-hidden="true"
                  className={`size-2.5 shrink-0 rounded-full ${categoryColor(index)}`}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="font-medium">{category.name}</span>
                    <Money cents={category.cents} hidden={app.hidden} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-1 flex-1 rounded-full bg-white/10">
                      <span
                        className={`block h-1 rounded-full ${categoryColor(index)}`}
                        style={{ width: `${String((category.cents / biggest) * 100)}%` }}
                      />
                    </span>
                    <span className="w-9 text-right text-xs text-suave">
                      {Math.round(category.share * 100)}%
                    </span>
                  </div>
                </div>
                <ChevronRight className="size-4 text-suave" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
