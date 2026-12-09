import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { Amount, AskBar, BackBar, Caps, CARD, Hero, MonthBars } from "@/components/app/chrome";
import { TransactionDrawer } from "@/components/app/transaction-row";
import { useFinance } from "@/hooks/use-finance";
import { monthKeyOf, sumAmounts } from "@/lib/finance/analysis";
import { findBank } from "@/lib/finance/banks";
import {
  averageOf,
  biggestRise,
  GROUPS,
  inGroup,
  inMonth,
  lastFullMonth,
  merchantLines,
  monthBars,
  readGroup,
} from "@/lib/finance/groups";
import type { Transaction } from "@/lib/finance/transactions";
import {
  formatMoney,
  formatMonthName,
  formatReais,
  formatWeekday,
  formatWhole,
  fromIsoDate,
  toIsoDate,
} from "@/lib/format";
import { cn } from "@/lib/utils";

const searchSchema = z.object({ mes: z.string().optional() });
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/categoria/$grupo")({
  validateSearch: (raw): Search => {
    const parsed = searchSchema.safeParse(raw);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({
    meta: [
      { title: "Categoria — Prumo" },
      { name: "description", content: "O histórico de um grupo de gastos e cada compra dele." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Category,
});

function paidWith(entry: Transaction): string {
  const bank = findBank(entry.bankCode)?.name;
  if (bank === undefined) {
    return entry.description;
  }
  return entry.method === "Pix" ? `Pix ${bank}` : `${bank}, ${entry.method.toLowerCase()}`;
}

function Category() {
  const { grupo } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const finance = useFinance();
  const [opened, setOpened] = useState<Transaction | null>(null);

  const group = readGroup(grupo);
  const entries = inGroup(finance.entries, group);
  const full = lastFullMonth(finance.today);
  const current = monthKeyOf(toIsoDate(finance.today));
  const last = inMonth(finance.entries, full).length === 0 ? current : full;
  const bars = monthBars(entries, last);
  const selected = bars.find((bar) => bar.monthKey === search.mes)?.monthKey ?? last;
  const month = inMonth(entries, selected);
  const total = sumAmounts(month);
  const average = averageOf(bars);
  const difference = Math.round(total - average);
  const lines = merchantLines(entries, selected);
  const largest = Math.max(1, ...lines.map((line) => line.total));
  const rise = biggestRise(lines);
  const monthName = formatMonthName(selected);

  return (
    <>
      <BackBar to="/raio-x" label="Raio-X" />
      <nav aria-label="Grupos" className="no-scrollbar mb-3 flex gap-2 overflow-x-auto px-5">
        {GROUPS.map((item) => (
          <Link
            key={item}
            to="/categoria/$grupo"
            params={{ grupo: item }}
            search={{ mes: selected }}
            replace
            className={cn(
              "flex h-11 shrink-0 items-center rounded-full px-4 text-[15px] font-semibold",
              item === group
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card",
            )}
          >
            {item}
          </Link>
        ))}
      </nav>

      <Hero>
        <p className="text-[15px]">
          {group} em {monthName}
        </p>
        <p>
          <Amount value={formatWhole(Math.round(total))} className="text-[40px]" />
        </p>
        <p className="text-sm">
          {month.length === 1 ? "1 compra" : `${String(month.length)} compras`}
          {month.length > 0 ? ` · ${formatReais(Math.round(total / month.length))} por compra` : ""}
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
              void navigate({
                to: ".",
                search: { mes: monthKey },
                replace: true,
                resetScroll: false,
              });
            }}
          />
        </div>
        <p className="mt-2 text-xs">Toque num mês para ver o que saiu nele.</p>
      </Hero>

      <main className="grid gap-5 px-5 pt-3">
        {rise === null ? null : (
          <section className={`${CARD} p-4`}>
            <Caps>Por que mudou</Caps>
            <p className="mt-1.5 text-[15px] leading-relaxed">
              A maior alta foi em {rise.merchant}: {formatMoney(rise.total)} em {monthName},{" "}
              {formatReais(Math.round(rise.total - rise.average))} acima da média dessa loja.
            </p>
          </section>
        )}

        {lines.length > 0 ? (
          <section>
            <Caps className="mb-1">Onde foi o dinheiro</Caps>
            <ul>
              {lines.map((line) => (
                <li key={line.merchant} className="border-t border-border py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0">
                      <span className="font-semibold">{line.merchant}</span>{" "}
                      <span className="text-[13px] text-muted-foreground">
                        {line.count === 1 ? "1 compra" : `${String(line.count)} compras`}
                      </span>
                    </span>
                    <span className="money shrink-0 text-[15px]">{formatMoney(line.total)}</span>
                  </div>
                  <div
                    className="mt-2 h-1 rounded-full bg-primary"
                    style={{ width: `${String(Math.max(4, (line.total / largest) * 100))}%` }}
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className={`${CARD} p-4 text-[15px]`}>
            Nenhuma compra de {group.toLowerCase()} em {monthName}.
          </p>
        )}

        {month.length > 0 ? (
          <section>
            <Caps className="mb-1">Compras de {monthName}</Caps>
            <ul>
              {month.map((entry) => (
                <li key={entry.id} className="border-t border-border">
                  <button
                    type="button"
                    onClick={() => {
                      setOpened(entry);
                    }}
                    className="grid w-full cursor-pointer grid-cols-[2.5rem_minmax(0,1fr)_auto_auto] items-center gap-3 py-3 text-left"
                  >
                    <span className="text-center">
                      <span className="money block text-lg leading-none font-semibold">
                        {String(fromIsoDate(entry.date).getDate())}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {formatWeekday(entry.date)}
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold">{entry.merchant}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {paidWith(entry)}
                      </span>
                    </span>
                    <span className="money font-semibold">{formatMoney(entry.amount)}</span>
                    <ChevronRight className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>

      <TransactionDrawer
        entry={opened}
        onClose={() => {
          setOpened(null);
        }}
      />
      <AskBar example="iFood é Lazer" />
    </>
  );
}
