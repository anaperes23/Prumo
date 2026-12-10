import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { ReactElement } from "react";

import { z } from "zod";

import { AppHeader } from "@/components/prumo/app-header";
import { chartColor } from "@/components/prumo/charts";
import { Empty, Glass, Label, Money } from "@/components/prumo/ui";
import { todayInSaoPaulo } from "@/lib/core/dates";
import type { Period } from "@/lib/core/investments";
import {
  cdiAccumulated,
  describeRate,
  INVESTMENT_CLASSES,
  investmentTypeName,
  isInvestmentClass,
} from "@/lib/core/investments";
import { formatRatio, formatSignedCents } from "@/lib/core/money";
import { useApp } from "@/lib/data/app-context";
import { cdiOptions } from "@/lib/data/queries";
import { useInvestmentClasses, usePortfolio } from "@/lib/data/views";
import { cn } from "@/lib/utils";

const searchSchema = z.object({ classe: z.string().max(30).optional() });
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/investimentos")({
  validateSearch: (search): Search => {
    const parsed = searchSchema.safeParse(search);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({ meta: [{ title: "Investimentos — Prumo" }] }),
  component: Investments,
});

const PERIODS: ReadonlyArray<{ readonly id: Period; readonly label: string }> = [
  { id: "1D", label: "desde ontem" },
  { id: "1M", label: "no último mês" },
  { id: "6M", label: "nos últimos 6 meses" },
  { id: "12M", label: "nos últimos 12 meses" },
];

function Investments(): ReactElement {
  const app = useApp();
  const portfolio = usePortfolio();
  const classes = useInvestmentClasses();
  const { classe } = Route.useSearch();
  const navigate = Route.useNavigate();
  const chosen =
    classe !== undefined && isInvestmentClass(classe)
      ? classes.find((entry) => entry.id === classe)
      : undefined;
  const [period, setPeriod] = useState<Period>("1D");
  const change = portfolio.change(period);
  const label = PERIODS.find((entry) => entry.id === period)?.label ?? "";
  const { data: cdi } = useSuspenseQuery(cdiOptions(change.fromDate ?? todayInSaoPaulo()));
  const cdiRatio =
    change.fromDate === null
      ? null
      : cdiAccumulated(
          cdi.map((row) => ({ date: row.date, ratePercent: row.rate_percent })),
          change.fromDate,
          todayInSaoPaulo(),
        );
  const max = Math.max(1, ...portfolio.points.map((point) => point.grossCents));
  const chart = portfolio.points.slice(-60);

  return (
    <div className="flex flex-col gap-4">
      <AppHeader />
      <div className="flex flex-col gap-4 px-4">
        {portfolio.investments.length === 0 ? (
          <Empty
            title="Nenhum investimento"
            text="Investimentos dos bancos conectados aparecem aqui e atualizam até 3 vezes por dia."
          />
        ) : (
          <>
            <Glass className="flex flex-col gap-3">
              <Label>Valor investido hoje</Label>
              <Money
                cents={portfolio.totalCents}
                hidden={app.hidden}
                className="text-[28px] font-semibold"
              />
              {change.deltaCents === null ? (
                <span className="text-sm text-suave">
                  A variação aparece depois do primeiro dia de histórico.
                </span>
              ) : (
                <span className="text-sm">
                  <span className={change.deltaCents >= 0 ? "text-lima" : "text-coral"}>
                    {change.deltaCents >= 0 ? "↑" : "↓"}{" "}
                    {app.hidden ? "•••" : formatSignedCents(change.deltaCents)}
                    {change.ratio === null ? "" : ` (${formatRatio(change.ratio)})`}
                  </span>{" "}
                  <span className="text-suave">{label}</span>
                </span>
              )}
              {chart.length > 1 ? (
                <svg
                  viewBox={`0 0 ${String(chart.length - 1)} 40`}
                  preserveAspectRatio="none"
                  className="h-16 w-full"
                  aria-hidden="true"
                >
                  <polyline
                    points={chart
                      .map(
                        (point, index) =>
                          `${String(index)},${String(40 - (point.grossCents / max) * 36)}`,
                      )
                      .join(" ")}
                    fill="none"
                    className="stroke-lima"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              ) : null}
              <div role="group" aria-label="Período" className="flex gap-2">
                {PERIODS.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={entry.id === period}
                    onClick={() => {
                      setPeriod(entry.id);
                    }}
                    className={cn(
                      "h-11 min-w-14 cursor-pointer rounded-full px-3.5 text-sm",
                      entry.id === period
                        ? "bg-lima font-semibold text-tinta"
                        : "border border-white/30",
                    )}
                  >
                    {entry.id}
                  </button>
                ))}
              </div>
              {cdiRatio === null || change.ratio === null ? null : (
                <p className="text-xs text-suave">
                  CDI no período: {formatRatio(cdiRatio)} · sua carteira:{" "}
                  {formatRatio(change.ratio)}
                </p>
              )}
            </Glass>

            {chosen === undefined ? (
              <Glass className="flex flex-col gap-3">
                <Label>Por categoria</Label>
                <div aria-hidden="true" className="flex h-2.5 gap-[3px]">
                  {classes.map((entry) => (
                    <span
                      key={entry.id}
                      className="h-2.5 rounded-[3px]"
                      style={{
                        flex: entry.cents,
                        background: chartColor(
                          INVESTMENT_CLASSES.findIndex((one) => one.id === entry.id),
                        ),
                      }}
                    />
                  ))}
                </div>
                {classes.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      void navigate({ search: { classe: entry.id } });
                    }}
                    aria-label={`Ver detalhes de ${entry.name}`}
                    className="flex cursor-pointer items-center gap-3 border-b border-white/10 py-2 text-left last:border-b-0"
                  >
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{
                        background: chartColor(
                          INVESTMENT_CLASSES.findIndex((one) => one.id === entry.id),
                        ),
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{entry.name}</div>
                      <Label>
                        {entry.items.length}{" "}
                        {entry.items.length === 1 ? "investimento" : "investimentos"} ·{" "}
                        {Math.round(entry.share * 100)}%
                      </Label>
                    </div>
                    <Money cents={entry.cents} hidden={app.hidden} className="text-sm" />
                    <ChevronRight className="size-4 text-suave" />
                  </button>
                ))}
              </Glass>
            ) : (
              <Glass className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => {
                    void navigate({ search: {} });
                  }}
                  className="flex w-fit cursor-pointer items-center gap-1 text-sm font-semibold text-lima"
                >
                  <ChevronLeft className="size-4" /> Todas as categorias
                </button>
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <Label>{chosen.name}</Label>
                    <Money
                      cents={chosen.cents}
                      hidden={app.hidden}
                      className="font-display text-[22px] font-semibold"
                    />
                  </div>
                  <Label>{Math.round(chosen.share * 100)}% da carteira</Label>
                </div>
                {chosen.items.map((inv) => {
                  const rate = describeRate(inv.rate, inv.rate_type, inv.fixed_annual_rate);
                  return (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-2 border-t border-white/10 pt-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{inv.name}</div>
                        <Label>
                          {investmentTypeName(inv.type)}
                          {rate === null ? "" : ` · ${rate}`}
                          {inv.issuer === null ? "" : ` · ${inv.issuer}`}
                          {inv.due_date === null
                            ? ""
                            : ` · vence ${inv.due_date.split("-").toReversed().join("/")}`}
                        </Label>
                      </div>
                      <Money cents={inv.gross_cents} hidden={app.hidden} className="text-sm" />
                    </div>
                  );
                })}
              </Glass>
            )}
            <p className="px-1 text-xs text-suave">
              A variação desconta aportes e resgates. Investimentos atualizam até 3 vezes por dia.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
