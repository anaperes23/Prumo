import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { z } from "zod";
import type { ReactElement } from "react";

import { AppHeader } from "@/components/prumo/app-header";
import { CashFlowChart, chartColor } from "@/components/prumo/charts";
import { Empty, Glass, Label, Money } from "@/components/prumo/ui";
import { addMonths } from "@/lib/core/dates";
import { OUTFLOW_KINDS } from "@/lib/core/flows";
import type { SankeyLink, SankeyNode } from "@/lib/core/sankey";
import { useApp } from "@/lib/data/app-context";
import { currentMonth, monthYear, useMonthFlow } from "@/lib/data/views";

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
  component: Outflows,
});

const MONTHS_BACK = 12;

function Outflows(): ReactElement {
  const app = useApp();
  const now = currentMonth();
  const { mes = now } = Route.useSearch();
  const navigate = Route.useNavigate();
  const flow = useMonthFlow(mes);
  const months = Array.from({ length: MONTHS_BACK }, (_, index) => addMonths(now, -index));

  // Entradas → tipos de saída (+ o que sobrou) → categorias dos gastos do mês.
  const entradas: SankeyNode = {
    id: "in",
    name: "Entradas",
    cents: flow.inCents,
    color: "var(--lima)",
  };
  const middle: Array<SankeyNode> = flow.outflows.map((part, index) => ({
    id: part.id,
    name: part.name,
    cents: part.cents,
    color: chartColor(index),
  }));
  if (flow.leftCents > 0) {
    middle.push({ id: "left", name: "Sobrou", cents: flow.leftCents, color: "var(--lima)" });
  }
  const mesColor = middle.find((node) => node.id === "mes")?.color ?? chartColor(0);
  const right: Array<SankeyNode> = flow.categories.map((part, index) => ({
    id: `cat-${part.id}`,
    name: part.name,
    cents: part.cents,
    color: index === 0 ? mesColor : chartColor(index + 2),
  }));
  const links: Array<SankeyLink> = [
    ...middle.map((node) => ({ from: "in", to: node.id, cents: node.cents })),
    ...right.map((node) => ({ from: "mes", to: node.id, cents: node.cents })),
  ];
  // Quando saiu mais do que entrou, o gráfico começa pelas saídas.
  const chartTotal = Math.max(flow.inCents, flow.outCents);
  const columns = flow.inCents >= flow.outCents ? [[entradas], middle, right] : [middle, right];
  const visibleLinks =
    flow.inCents >= flow.outCents ? links : links.filter((link) => link.from !== "in");

  return (
    <div className="flex flex-col gap-4">
      <AppHeader />
      <div className="flex flex-col gap-4 px-4">
        <div className="flex items-center justify-between gap-2 px-1">
          <h1 className="font-display text-[1.75rem] font-semibold">Saídas</h1>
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
        </div>

        <Glass className="flex flex-col gap-3 px-0">
          <div className="flex flex-col gap-2 px-4">
            <Label className="tracking-wider uppercase">Fluxo de caixa</Label>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label>Entrou</Label>
                <Money
                  cents={flow.inCents}
                  hidden={app.hidden}
                  className="font-display font-semibold text-lima"
                />
              </div>
              <div>
                <Label>Saiu</Label>
                <Money
                  cents={flow.outCents}
                  hidden={app.hidden}
                  className="font-display font-semibold text-coral"
                />
              </div>
              <div>
                <Label>{flow.leftCents >= 0 ? "Sobrou" : "Faltou"}</Label>
                <Money
                  cents={Math.abs(flow.leftCents)}
                  hidden={app.hidden}
                  className="font-display font-semibold"
                />
              </div>
            </div>
          </div>
          {chartTotal === 0 ? (
            <p className="px-4 text-sm text-suave">Sem movimentação neste mês.</p>
          ) : (
            <>
              <div
                role="region"
                aria-label="Fluxo de caixa, arraste para o lado"
                tabIndex={0}
                className="no-scrollbar overflow-x-auto px-4"
              >
                <CashFlowChart
                  columns={columns}
                  links={visibleLinks}
                  totalCents={chartTotal}
                  hidden={app.hidden}
                  label={`Fluxo de caixa de ${monthYear(mes)}`}
                />
              </div>
              <p className="px-4 text-xs text-suave">
                Arraste para o lado para ver as categorias dos gastos do mês →
              </p>
            </>
          )}
        </Glass>

        <Glass className="flex flex-col py-1">
          <Label className="pt-3 pb-1">Por tipo de saída</Label>
          {OUTFLOW_KINDS.map((kind) => {
            const cents = flow.outflows.find((part) => part.id === kind.id)?.cents ?? 0;
            return (
              <div
                key={kind.id}
                className="flex items-center gap-2.5 border-b border-white/10 py-3 last:border-b-0"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[15px]">{kind.name}</span>
                  <Label>{kind.note}</Label>
                </div>
                <span className="text-[13px] text-suave">
                  {flow.outCents === 0 ? 0 : Math.round((cents / flow.outCents) * 100)}%
                </span>
                <Money
                  cents={cents}
                  hidden={app.hidden}
                  className="min-w-24 text-right font-display font-semibold"
                />
              </div>
            );
          })}
        </Glass>

        {flow.categories.length === 0 ? (
          <Empty
            title="Sem gastos neste mês"
            text="Quando houver compras ou débitos, eles aparecem aqui por categoria."
          />
        ) : (
          <div className="flex flex-col gap-2">
            <Label className="px-1">Gastos do mês por categoria</Label>
            {flow.categories.map((category, index) => (
              <Link
                key={category.id}
                to="/gastos/$categoria"
                params={{ categoria: category.id }}
                search={{ mes }}
                className="glass flex items-center gap-3 rounded-card p-4"
              >
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ background: index === 0 ? mesColor : chartColor(index + 2) }}
                />
                <span className="flex-1 text-sm font-medium">{category.name}</span>
                <Money cents={category.cents} hidden={app.hidden} className="text-sm" />
                <ChevronRight className="size-4 text-suave" />
              </Link>
            ))}
          </div>
        )}
        <p className="px-1 text-xs text-suave">
          Contas e cartões dos bancos conectados. Transferências entre suas contas e pagamento de
          fatura ficam fora.
        </p>
      </div>
    </div>
  );
}
