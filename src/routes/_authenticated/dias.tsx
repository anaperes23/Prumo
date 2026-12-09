import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { Amount, AskBar, BackBar, Caps, Hero, LINK } from "@/components/app/chrome";
import { TransactionDrawer } from "@/components/app/transaction-row";
import { useFinance, useLimit, usePlan } from "@/hooks/use-finance";
import { sumAmounts } from "@/lib/finance/analysis";
import { findBank } from "@/lib/finance/banks";
import { everydayOn } from "@/lib/finance/outlook";
import type { Transaction } from "@/lib/finance/transactions";
import {
  formatDay,
  formatMoney,
  formatReais,
  formatShortDay,
  formatWeekday,
  formatWhole,
  fromIsoDate,
  toIsoDate,
} from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dias")({
  head: () => ({
    meta: [
      { title: "Seus dias — Prumo" },
      { name: "description", content: "O que você gastou em cada um dos últimos sete dias." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Days,
});

const WEEK = 7;
const CHART_HEIGHT = 96;
const MINIMUM_BAR = 4;

function Days() {
  const finance = useFinance();
  const limit = useLimit(finance);
  const plan = usePlan(finance, limit);
  const todayIso = toIsoDate(finance.today);
  const [day, setDay] = useState(todayIso);
  const [opened, setOpened] = useState<Transaction | null>(null);

  const days = Array.from({ length: WEEK }, (_unused, index) => {
    const date = new Date(
      finance.today.getFullYear(),
      finance.today.getMonth(),
      finance.today.getDate() - (WEEK - 1 - index),
    );
    const iso = toIsoDate(date);
    return { iso, total: sumAmounts(everydayOn(finance.entries, iso)) };
  });
  const perDay = limit.limit.amount;
  const top = Math.max(1, perDay, ...days.map((item) => item.total)) * 1.15;
  const purchases = everydayOn(finance.entries, day);
  const spent = sumAmounts(purchases);
  const difference = Math.round(spent - perDay);

  return (
    <>
      <BackBar to="/inicio" label="Início" />
      <h1 className="px-5 pb-3 text-[28px] leading-[34px] font-semibold">Seus dias</h1>
      <Hero>
        <p className="text-[15px]">{formatDay(day)}</p>
        <p>
          <Amount value={formatWhole(Math.round(spent))} className="text-[40px]" />
        </p>
        <p className="text-sm">
          {difference === 0
            ? "No limite do dia"
            : `${formatReais(Math.abs(difference))} ${difference > 0 ? "acima" : "abaixo"} do limite do dia`}
        </p>
        <div className="relative mt-8 flex items-end gap-1.5" style={{ height: CHART_HEIGHT }}>
          {days.map((item) => (
            <button
              key={item.iso}
              type="button"
              aria-pressed={item.iso === day}
              aria-label={`${formatDay(item.iso)}: ${formatMoney(item.total)}`}
              onClick={() => {
                setDay(item.iso);
              }}
              className="relative flex h-full flex-1 cursor-pointer items-end"
            >
              <span
                className={cn(
                  "relative block w-full rounded-t-md",
                  item.iso === day ? "bg-highlight" : "bg-primary-foreground",
                )}
                style={{
                  height: Math.max(MINIMUM_BAR, Math.round((item.total / top) * CHART_HEIGHT)),
                }}
              >
                <span className="money absolute inset-x-0 -top-5 text-center text-xs">
                  {formatWhole(Math.round(item.total))}
                </span>
              </span>
            </button>
          ))}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-foreground"
            style={{ bottom: Math.round((perDay / top) * CHART_HEIGHT) }}
          />
        </div>
        <div className="mt-1.5 flex gap-1.5 text-center text-xs">
          {days.map((item) => (
            <span key={item.iso} className={cn("flex-1", item.iso === day ? "font-bold" : "")}>
              {formatWeekday(item.iso)}
              <br />
              {String(fromIsoDate(item.iso).getDate())}
            </span>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-2 text-[13px]">
          <span className="w-5 border-t-2 border-dashed border-foreground" />
          Limite {formatReais(Math.round(perDay))} por dia · sua média,{" "}
          {formatReais(Math.round(plan.outlook.pace))}
        </p>
      </Hero>

      <main className="px-5 pt-5">
        <Caps className="mb-1">Gastos de {formatShortDay(day)}</Caps>
        {purchases.length === 0 ? (
          <p className="border-t border-border py-4 text-[15px]">Nenhum gasto do dia a dia.</p>
        ) : null}
        <ul>
          {purchases.map((entry) => (
            <li key={entry.id} className="border-t border-border">
              <button
                type="button"
                onClick={() => {
                  setOpened(entry);
                }}
                className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-3 text-left"
              >
                <span className="min-w-0">
                  <span className="block font-semibold">{entry.merchant}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {entry.category} · {findBank(entry.bankCode)?.name ?? "anotado"},{" "}
                    {entry.method.toLowerCase()}
                  </span>
                </span>
                <span className="money font-semibold">{formatMoney(entry.amount)}</span>
                <ChevronRight className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[13px] leading-relaxed text-muted-foreground">
          Contas fixas e assinaturas ficam fora desta conta: elas já estão em contas a pagar. Gastou
          algo que não aparece?{" "}
          <Link to="/assistente" search={{ pedido: "anote 30 de almoço hoje" }} className={LINK}>
            Peça para anotar.
          </Link>
        </p>
      </main>

      <TransactionDrawer
        entry={opened}
        onClose={() => {
          setOpened(null);
        }}
      />
      <AskBar example="anote 30 de almoço hoje" />
    </>
  );
}
