import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { z } from "zod";

import { Amount, AskBar, Hero, LINK, MonthBars, TopBar } from "@/components/app/chrome";
import { NoBanksYet } from "@/components/app/connect-banks";
import { useFeatures, useFinance } from "@/hooks/use-finance";
import { monthKeyOf, sumAmounts } from "@/lib/finance/analysis";
import type { Source } from "@/lib/finance/groups";
import {
  averageOf,
  fromSource,
  groupTotals,
  inMonth,
  lastFullMonth,
  monthBars,
} from "@/lib/finance/groups";
import { formatMoney, formatMonthName, formatReais, formatWhole, toIsoDate } from "@/lib/format";
import { isFeatureVisible } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

const searchSchema = z.object({ fonte: z.string().optional(), mes: z.string().optional() });
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/raio-x")({
  validateSearch: (raw): Search => {
    const parsed = searchSchema.safeParse(raw);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({
    meta: [
      { title: "Raio-X — Prumo" },
      { name: "description", content: "Para onde foi o dinheiro de cada mês, grupo por grupo." },
      { property: "og:title", content: "Raio-X — Prumo" },
      {
        property: "og:description",
        content: "Para onde foi o dinheiro de cada mês, grupo por grupo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Spending,
});

const SOURCES: ReadonlyArray<readonly [Source, string]> = [
  ["tudo", "Tudo"],
  ["cartao", "Cartão"],
  ["conta", "Conta"],
];

function readSource(text: string | undefined): Source {
  return SOURCES.find(([code]) => code === text)?.[0] ?? "tudo";
}

function Spending() {
  const finance = useFinance();
  const features = useFeatures();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const source = readSource(search.fonte);
  const entries = fromSource(finance.entries, source);

  // The chart ends in the last month that is over, unless only this month has anything yet.
  const full = lastFullMonth(finance.today);
  const current = monthKeyOf(toIsoDate(finance.today));
  const last = inMonth(finance.entries, full).length === 0 ? current : full;
  const bars = monthBars(entries, last);
  const selected = bars.find((bar) => bar.monthKey === search.mes)?.monthKey ?? last;
  const total = sumAmounts(inMonth(entries, selected));
  const average = averageOf(bars);
  const difference = Math.round(total - average);
  const groups = groupTotals(entries, selected);
  const largest = Math.max(1, ...groups.map((item) => item.total));

  function update(changes: Search): void {
    void navigate({
      to: ".",
      search: (previous) => ({ ...previous, ...changes }),
      replace: true,
      resetScroll: false,
    });
  }

  if (finance.banks.length === 0 && finance.cards.length === 0) {
    return (
      <>
        <TopBar />
        <NoBanksYet />
      </>
    );
  }

  return (
    <>
      <TopBar />
      <div
        role="group"
        aria-label="De onde saiu"
        className="mx-5 mb-3 grid grid-cols-3 overflow-hidden rounded-full border border-primary bg-card"
      >
        {SOURCES.map(([code, label]) => (
          <button
            key={code}
            type="button"
            aria-pressed={source === code}
            onClick={() => {
              update({ fonte: code });
            }}
            className={cn(
              "h-11 cursor-pointer text-[15px] font-semibold",
              source === code ? "bg-primary text-primary-foreground" : "",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <Hero>
        <p className="text-[15px]">Em {formatMonthName(selected)} saíram</p>
        <p>
          <Amount value={formatWhole(Math.round(total))} className="text-[40px]" />
        </p>
        <p className="text-sm">
          {difference === 0
            ? "Igual à sua média de 6 meses"
            : `${formatReais(Math.abs(difference))} ${difference > 0 ? "acima" : "abaixo"} da sua média de 6 meses`}
        </p>
        <div className="pt-5">
          <MonthBars
            bars={bars}
            selected={selected}
            average={average}
            onSelect={(monthKey) => {
              update({ mes: monthKey });
            }}
          />
        </div>
      </Hero>

      <main className="px-5 pt-3">
        {groups.length === 0 ? (
          <p className="rounded-card bg-card p-4 text-[15px]">
            Nenhum gasto em {formatMonthName(selected)}.
          </p>
        ) : null}
        <ul>
          {groups.map((item) => (
            <li key={item.group} className="border-t border-border">
              <Link
                to="/categoria/$grupo"
                params={{ grupo: item.group }}
                search={{ mes: selected }}
                className="block py-3"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0">
                    <span className="font-semibold">{item.group}</span>
                    {item.change > 0 ? (
                      <span className="ml-1.5 text-[13px] text-muted-foreground">
                        subiu {formatReais(item.change)}
                      </span>
                    ) : null}
                  </span>
                  <span className="money flex shrink-0 items-center gap-1.5 text-[15px]">
                    {formatMoney(item.total)}
                    <ChevronRight className="size-4" />
                  </span>
                </span>
                <span
                  className="mt-2 block h-1 rounded-full bg-primary"
                  style={{ width: `${String(Math.max(4, (item.total / largest) * 100))}%` }}
                />
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-6">
          <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Contas e cartões</h2>
          {finance.banks.filter((bank) => bank.hasAccount).map((bank) => {
            const bankEntries = finance.entries.filter((entry) => entry.bankCode === bank.code && entry.source === "conta");
            const cameIn = bankEntries.filter((entry) => entry.kind === "entrada").reduce((sum, entry) => sum + entry.amount, 0);
            const wentOut = bankEntries.filter((entry) => entry.kind === "gasto").reduce((sum, entry) => sum + entry.amount, 0);
            return (
              <div key={bank.code} className="mb-3 rounded-card border border-border bg-card p-3">
                <div className="flex justify-between">
                  <span className="font-semibold">{bank.name}</span>
                  <span className="money">{formatMoney(bank.balance)}</span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  entrou {formatMoney(cameIn)} · saiu {formatMoney(wentOut)}
                </div>
                {bankEntries.length > 0 ? (
                  <ul className="mt-2 border-t border-border pt-2 text-sm">
                    {bankEntries.slice(0, 5).map((entry) => (
                      <li key={entry.id} className="flex justify-between py-1">
                        <span className="truncate">{entry.description}</span>
                        <span className="money shrink-0">
                          {entry.kind === "entrada" ? "+" : "−"} {formatMoney(entry.amount)}
                        </span>
                      </li>
                    ))}
                    {bankEntries.length > 5 ? <li className="text-xs text-muted-foreground">+{bankEntries.length - 5} lançamentos</li> : null}
                  </ul>
                ) : null}
              </div>
            );
          })}
          {finance.cards.map((card) => {
            const cardEntries = finance.entries.filter((entry) => entry.uploadId === card.card.uploadId);
            return (
              <Link key={card.card.uploadId} to="/cartoes" className="mb-3 block rounded-card border border-border bg-card p-3">
                <div className="flex justify-between">
                  <span className="font-semibold">{card.card.name}</span>
                  <span className="money">{formatMoney(card.invoice)}</span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">Cartão de crédito · fatura atual</div>
                {cardEntries.length > 0 ? (
                  <ul className="mt-2 border-t border-border pt-2 text-sm">
                    {cardEntries.slice(0, 5).map((entry) => (
                      <li key={entry.id} className="flex justify-between py-1">
                        <span className="truncate">{entry.description}</span>
                        <span className="money shrink-0">{formatMoney(entry.amount)}</span>
                      </li>
                    ))}
                    {cardEntries.length > 5 ? <li className="text-xs text-muted-foreground">+{cardEntries.length - 5} compras</li> : null}
                  </ul>
                ) : null}
              </Link>
            );
          })}
        </div>

        <div className="mt-4 flex justify-between gap-4 border-t border-border pt-4 text-[15px]">
          <Link to="/gastos" search={{ mes: selected }} className={LINK}>
            Extrato completo
          </Link>
          {isFeatureVisible(features, "cartoes") || isFeatureVisible(features, "contas") ? (
            <Link to="/cartoes" className={LINK}>
              Cartões e contas
            </Link>
          ) : null}
        </div>
      </main>
      <AskBar aboveTabs example="por que o mercado subiu?" />
    </>
  );
}
