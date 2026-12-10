import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";

import { ScopeSwitcher } from "@/components/prumo/scope-switcher";
import { Empty, Glass, Label, Money, TopTabs } from "@/components/prumo/ui";
import { todayInSaoPaulo } from "@/lib/core/dates";
import type { Period } from "@/lib/core/investments";
import { cdiAccumulated, describeRate, investmentTypeName } from "@/lib/core/investments";
import { formatRatio, formatSignedCents } from "@/lib/core/money";
import { useApp } from "@/lib/data/app-context";
import { cdiOptions } from "@/lib/data/queries";
import { usePortfolio } from "@/lib/data/views";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/investimentos")({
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
    <div className="flex flex-col gap-4 px-4 pt-5">
      <div className="flex items-center justify-end">
        <ScopeSwitcher />
      </div>
      <TopTabs />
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
                CDI no período: {formatRatio(cdiRatio)} · sua carteira: {formatRatio(change.ratio)}
              </p>
            )}
          </Glass>

          <Glass className="flex flex-col gap-3">
            <Label>Seus investimentos</Label>
            {portfolio.investments.map((inv) => {
              const rate = describeRate(inv.rate, inv.rate_type, inv.fixed_annual_rate);
              return (
                <div key={inv.id} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{inv.name}</div>
                    <Label>
                      {investmentTypeName(inv.type)}
                      {rate === null ? "" : ` · ${rate}`}
                      {inv.issuer === null ? "" : ` · ${inv.issuer}`}
                    </Label>
                  </div>
                  <Money cents={inv.gross_cents} hidden={app.hidden} className="text-sm" />
                </div>
              );
            })}
          </Glass>
          <p className="px-1 text-xs text-suave">
            A variação desconta aportes e resgates. Investimentos atualizam até 3 vezes por dia.
          </p>
        </>
      )}
    </div>
  );
}
