import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { z } from "zod";
import { useState } from "react";
import type { ReactElement } from "react";

import { CashFlow, OUTFLOW_COLOR, sliceColor } from "@/components/prumo/charts";
import { Empty, Glass, Label, Money } from "@/components/prumo/ui";
import { addMonths } from "@/lib/core/dates";
import { formatCents } from "@/lib/core/money";
import type { GroupTotal, OutflowGroupId } from "@/lib/core/flows";
import { useApp } from "@/lib/data/app-context";
import { cn } from "@/lib/utils";
import type { OutflowItem } from "@/lib/data/views";
import {
  currentMonth,
  shortDate,
  monthName,
  monthYear,
  useMonthFlows,
  useOpeningBalance,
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
  head: () => ({ meta: [{ title: "Saídas — Prumo" }] }),
  component: Spending,
});

const MONTHS_BACK = 12;

function Spending(): ReactElement {
  const app = useApp();
  const now = currentMonth();
  const { mes = now } = Route.useSearch();
  const navigate = Route.useNavigate();
  const flows = useMonthFlows(mes);
  const opening = useOpeningBalance(mes);
  const ending = Math.max(0, opening) + flows.inCents - flows.outCents;
  const months = Array.from({ length: MONTHS_BACK }, (_, index) => addMonths(now, -index));
  const biggest = flows.monthCategories[0]?.cents ?? 1;
  const money = (cents: number): string => (app.hidden ? "R$ •••" : formatCents(cents));

  return (
    <div className="flex flex-col gap-4 px-4">
      <div className="flex items-center justify-between gap-2 px-1">
        <h1 className="font-display text-[clamp(1.45rem,6.5vw,1.75rem)] font-semibold">Saídas</h1>
        <label htmlFor="mes" className="sr-only">
          Mês
        </label>
        <select
          id="mes"
          value={mes}
          onChange={(event) => {
            void navigate({ search: { mes: event.target.value }, replace: true });
          }}
          className="glass h-11 rounded-full px-4 text-sm"
        >
          {months.map((month) => (
            <option key={month} value={month} className="bg-tinta">
              {monthYear(month)}
            </option>
          ))}
        </select>
      </div>

      <Glass className="flex flex-col gap-3">
        <div className="text-[11px] font-semibold tracking-wider text-suave uppercase">
          Fluxo de caixa · {monthName(mes)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Figure
            label="Já estava em conta"
            value={money(Math.max(0, opening))}
            tone="text-lilas"
          />
          <Figure label="Entrou (Pix, salário…)" value={money(flows.inCents)} tone="text-lima" />
          <Figure label="Saiu" value={money(flows.outCents)} tone="text-coral" />
          <Figure
            label={ending >= 0 ? "Ficou em conta" : "Faltou"}
            value={money(Math.abs(ending))}
            tone={ending >= 0 ? "text-foreground" : "text-coral"}
          />
        </div>
        {flows.inCents === 0 && flows.outCents === 0 ? (
          <p className="text-sm text-suave">Ainda não há entradas nem saídas neste mês.</p>
        ) : (
          <>
            <CashFlow
              flows={flows}
              hidden={app.hidden}
              monthName={monthName(mes)}
              openingCents={opening}
            />
            <p className="text-xs text-suave">
              Arraste para o lado para ver as categorias dos gastos do mês →
            </p>
          </>
        )}
      </Glass>

      <Glass className="flex flex-col gap-1">
        <Label className="pb-1">Por tipo de saída</Label>
        {flows.outflows.length === 0 ? (
          <p className="text-sm text-suave">Nenhuma saída neste mês.</p>
        ) : null}
        {flows.outflows.map((group) => (
          <OutflowGroupRow
            key={group.id}
            group={group}
            items={flows.outflowItems.filter((item) => item.group === group.id)}
            hidden={app.hidden}
          />
        ))}
        <p className="pt-2 text-xs text-suave">
          Dinheiro que saiu das suas contas correntes, inclusive o pagamento das faturas. As compras
          no cartão estão em Cartões e entram aqui quando a fatura é paga. Transferências entre suas
          contas ficam fora.
        </p>
      </Glass>

      {flows.monthCategories.length === 0 ? (
        <Empty
          title="Sem gastos do mês"
          text="Quando houver compras ou débitos, eles aparecem aqui por categoria."
        />
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-[15px] font-semibold">Gastos do mês por categoria</h2>
          <p className="px-1 text-xs text-suave">
            Compras no cartão (no dia da compra) e débitos da conta. Pagamento de fatura,
            transferências e aportes não entram, para nada contar duas vezes.
          </p>
          <ul className="flex flex-col gap-2">
            {flows.monthCategories.map((category, index) => (
              <li key={category.id}>
                <Link
                  to="/gastos/$categoria"
                  params={{ categoria: category.id }}
                  search={{ mes }}
                  className="glass flex items-center gap-3 rounded-card p-4"
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ background: sliceColor(index) }}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="font-medium">{category.name}</span>
                      <Money cents={category.cents} hidden={app.hidden} />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-1 flex-1 rounded-full bg-white/10">
                        <span
                          className="block h-1 rounded-full"
                          style={{
                            width: `${String((category.cents / biggest) * 100)}%`,
                            background: sliceColor(index),
                          }}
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
          <Link to="/conversa" className="px-1 text-sm font-semibold text-lima">
            Mudar a categoria de uma compra com o agente
          </Link>
        </section>
      )}
    </div>
  );
}

function Figure({
  label,
  value,
  tone,
}: Readonly<{ label: string; value: string; tone: string }>): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Label>{label}</Label>
      <span className={`money truncate font-display text-[15px] font-semibold ${tone}`}>
        {value}
      </span>
    </div>
  );
}

// Tipo de saída que abre no toque e mostra o que está somado nele, agrupado pelo rótulo.
function OutflowGroupRow({
  group,
  items,
  hidden,
}: Readonly<{
  group: GroupTotal<OutflowGroupId>;
  items: ReadonlyArray<OutflowItem>;
  hidden: boolean;
}>): ReactElement {
  const [open, setOpen] = useState(false);
  const labels = Array.from(new Set(items.map((item) => item.child)));
  return (
    <div className="border-b border-white/10 last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
        className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left"
      >
        <span
          aria-hidden="true"
          className="size-3 shrink-0 rounded-full"
          style={{ background: OUTFLOW_COLOR[group.id] }}
        />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-medium">{group.name}</div>
          <Label>{group.note}</Label>
        </div>
        <span className="text-xs text-suave">{Math.round(group.share * 100)}%</span>
        <Money cents={group.cents} hidden={hidden} className="text-[15px] font-semibold" />
        <ChevronDown
          aria-hidden="true"
          className={cn("size-4 shrink-0 text-suave transition-transform", open && "rotate-180")}
        />
      </button>
      {open ? (
        <div className="flex flex-col gap-3 pb-3 pl-6">
          {labels.map((label) => {
            const part = items.filter((item) => item.child === label);
            return (
              <div key={label} className="flex flex-col gap-1">
                {labels.length > 1 ? (
                  <div className="flex justify-between text-xs font-semibold text-claro">
                    <span>{label}</span>
                    <Money
                      cents={part.reduce((sum, item) => sum + item.cents, 0)}
                      hidden={hidden}
                    />
                  </div>
                ) : null}
                {part.map((item) => (
                  <div key={item.tx.id} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="truncate">{item.tx.merchant_name ?? item.tx.description}</div>
                      <Label>{shortDate(item.tx.local_date)}</Label>
                    </div>
                    <Money cents={item.cents} hidden={hidden} className="shrink-0" />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
