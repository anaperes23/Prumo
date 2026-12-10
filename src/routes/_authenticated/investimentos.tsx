import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { ReactElement } from "react";

import { sliceColor } from "@/components/prumo/charts";
import { Empty, Glass, Label, Money } from "@/components/prumo/ui";
import { todayInSaoPaulo } from "@/lib/core/dates";
import type { InvestmentCategoryId, Period } from "@/lib/core/investments";
import { cdiAccumulated, describeRate, investmentSubtypeName } from "@/lib/core/investments";
import { formatRatio, formatSignedCents } from "@/lib/core/money";
import { useApp } from "@/lib/data/app-context";
import { cdiOptions } from "@/lib/data/queries";
import type { InvestmentGroup } from "@/lib/data/views";
import { groupInvestments, usePortfolio } from "@/lib/data/views";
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
  const groups = groupInvestments(portfolio.investments);
  const [open, setOpen] = useState<InvestmentCategoryId | null>(null);
  const selected = groups.find((group) => group.id === open) ?? null;

  return (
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
                CDI no período: {formatRatio(cdiRatio)} · sua carteira: {formatRatio(change.ratio)}
              </p>
            )}
          </Glass>

          {open === null ? (
            <Glass className="flex flex-col gap-2.5">
              <Label>Por categoria</Label>
              <div aria-hidden="true" className="flex h-2.5 gap-[3px]">
                {groups.map((group, position) => (
                  <span
                    key={group.id}
                    className="rounded-[3px]"
                    style={{ flex: group.cents, background: sliceColor(position) }}
                  />
                ))}
              </div>
              <ul className="flex flex-col">
                {groups.map((group, position) => (
                  <li key={group.id} className="border-b border-white/10 last:border-b-0">
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(group.id);
                      }}
                      aria-label={`Ver detalhes de ${group.name}`}
                      className="flex min-h-[60px] w-full cursor-pointer items-center gap-2.5 py-2.5 text-left"
                    >
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ background: sliceColor(position) }}
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-[15px]">{group.name}</span>
                        <Label>
                          {group.investments.length}{" "}
                          {group.investments.length === 1 ? "investimento" : "investimentos"} ·{" "}
                          {Math.round(group.share * 100)}%
                        </Label>
                      </span>
                      <Money
                        cents={group.cents}
                        hidden={app.hidden}
                        className="text-sm font-semibold"
                      />
                      <ChevronRight className="size-4 text-suave" />
                    </button>
                  </li>
                ))}
              </ul>
            </Glass>
          ) : (
            <CategoryDetail
              group={selected}
              color={sliceColor(
                Math.max(
                  0,
                  groups.findIndex((group) => group.id === open),
                ),
              )}
              hidden={app.hidden}
              onBack={() => {
                setOpen(null);
              }}
            />
          )}
          <p className="px-1 text-xs text-suave">
            A variação desconta aportes e resgates. Investimentos atualizam até 3 vezes por dia.
          </p>
        </>
      )}
    </div>
  );
}

function CategoryDetail({
  group,
  color,
  hidden,
  onBack,
}: Readonly<{
  group: InvestmentGroup | null;
  color: string;
  hidden: boolean;
  onBack: () => void;
}>): ReactElement {
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={onBack}
        className="flex h-11 w-fit cursor-pointer items-center gap-1.5 rounded-full border border-white/30 pr-3.5 pl-2 text-sm"
      >
        <ChevronLeft className="size-[18px]" />
        Todas as categorias
      </button>
      {group === null ? null : (
        <>
          <div className="flex flex-col gap-1 px-1">
            <span className="flex items-center gap-2 text-sm text-suave">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full"
                style={{ background: color }}
              />
              {group.name} · {Math.round(group.share * 100)}% da carteira
            </span>
            <Money cents={group.cents} hidden={hidden} className="text-[30px] font-semibold" />
          </div>
          <Glass className="flex flex-col py-1">
            {group.investments.map((inv) => {
              const rate = describeRate(inv.rate, inv.rate_type, inv.fixed_annual_rate);
              const sub = [investmentSubtypeName(inv.subtype), rate, inv.issuer]
                .filter((part) => part !== null && part !== "")
                .join(" · ");
              return (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-2 border-b border-white/10 py-3 last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm">{inv.name}</div>
                    <Label>{sub === "" ? "Investimento" : sub}</Label>
                  </div>
                  <Money
                    cents={inv.gross_cents}
                    hidden={hidden}
                    className="text-sm font-semibold"
                  />
                </div>
              );
            })}
          </Glass>
          <p className="px-1 text-xs text-suave">Os valores vêm dos bancos conectados.</p>
        </>
      )}
    </div>
  );
}
