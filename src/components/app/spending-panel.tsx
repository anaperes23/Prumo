import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import type { ReactElement } from "react";
import { useState } from "react";

import { LevelBadge, Section } from "@/components/app/bits";
import { TransactionDrawer, TransactionRow } from "@/components/app/transaction-row";
import type { Finance } from "@/hooks/use-finance";
import {
  compareMonth,
  dailyTotals,
  spendingBySource,
  isSpending,
  monthKeyOf,
  shiftMonth,
  sumAmounts,
  topMerchants,
} from "@/lib/finance/analysis";
import type { Transaction } from "@/lib/finance/transactions";
import { formatDay, formatMoney, formatMonth, formatPercent, toIsoDate } from "@/lib/format";
import type { SpendingSearch } from "@/lib/spending-search";
import { cn } from "@/lib/utils";

interface SpendingPanelProps {
  readonly finance: Finance;
  readonly search: SpendingSearch;
  readonly onChange: (changes: SpendingSearch) => void;
}

const METHODS = ["Crédito", "Débito", "Pix"];
const OLDEST_MONTH_BACK = 5;
const TOP_PLACES = 4;
const MONTH_PATTERN = /^\d{4}-\d{2}$/u;

function matches(entry: Transaction, text: string): boolean {
  const wanted = text.trim().toLowerCase();
  if (wanted === "") {
    return true;
  }
  return `${entry.merchant} ${entry.description} ${entry.category}`.toLowerCase().includes(wanted);
}

// Every entry of a month: the daily chart, where most money went and the full list.
export function SpendingPanel({
  finance,
  search: given,
  onChange: update,
}: SpendingPanelProps): ReactElement {
  const { mes = "", dia = "", busca = "", forma = "" } = given;
  const search = { mes, dia, busca, forma };
  const [opened, setOpened] = useState<Transaction | null>(null);

  const currentMonth = monthKeyOf(toIsoDate(finance.today));
  const oldestMonth = shiftMonth(currentMonth, -OLDEST_MONTH_BACK);
  const wantedMonth = MONTH_PATTERN.test(search.mes) ? search.mes : currentMonth;
  const monthKey =
    wantedMonth > currentMonth || wantedMonth < oldestMonth ? currentMonth : wantedMonth;
  const isCurrent = monthKey === currentMonth;

  const ofMonth = finance.entries.filter((entry) => monthKeyOf(entry.date) === monthKey);
  const spent = ofMonth.filter((entry) => isSpending(entry));
  const received = sumAmounts(ofMonth.filter((entry) => entry.kind === "entrada"));
  const comparison = compareMonth(
    finance.entries,
    monthKey,
    isCurrent ? finance.today.getDate() : undefined,
  );
  const split = spendingBySource(finance.entries, monthKey);
  const days = dailyTotals(ofMonth, monthKey);
  const highest = Math.max(1, ...days.map((day) => day.total));
  const places = topMerchants(spent).slice(0, TOP_PLACES);
  const largestPlace = places.at(0)?.total ?? 1;

  const visible = ofMonth.filter(
    (entry) =>
      (search.dia === "" || entry.date === search.dia) &&
      (search.forma === "" || entry.method === search.forma) &&
      matches(entry, search.busca),
  );
  const dates = [...new Set(visible.map((entry) => entry.date))];
  const filtered = search.dia !== "" || search.forma !== "" || search.busca.trim() !== "";

  return (
    <>
      <header className="px-5">
        <h2 className="text-lg font-bold">Seus gastos</h2>
        <div className="mt-4 flex items-center justify-between gap-2 rounded-full bg-muted p-1">
          <button
            type="button"
            aria-label="Mês anterior"
            disabled={monthKey <= oldestMonth}
            onClick={() => {
              update({ mes: shiftMonth(monthKey, -1), dia: "" });
            }}
            className="grid size-10 cursor-pointer place-items-center rounded-full bg-card disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="size-5" />
          </button>
          <p className="text-sm font-bold">{formatMonth(monthKey)}</p>
          <button
            type="button"
            aria-label="Próximo mês"
            disabled={isCurrent}
            onClick={() => {
              update({ mes: shiftMonth(monthKey, 1), dia: "" });
            }}
            className="grid size-10 cursor-pointer place-items-center rounded-full bg-card disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-7 pt-5">
        <section className="mx-5 rounded-card bg-primary p-5 text-primary-foreground">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-primary-foreground/70">
                {isCurrent ? "Você gastou até hoje" : "Você gastou no mês"}
              </p>
              <p className="money text-[2.1rem] leading-tight font-bold">
                {formatMoney(comparison.current)}
              </p>
            </div>
            <LevelBadge level={comparison.level} />
          </div>
          <p className="mt-2 text-xs text-primary-foreground/75">
            Sua média {isCurrent ? "para esse ponto do mês" : "dos 3 meses anteriores"} é{" "}
            {formatMoney(comparison.average)} ({formatPercent(comparison.differencePercent)}).
          </p>
          <dl className="mt-3 grid gap-1 border-t border-primary-foreground/20 pt-3 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-primary-foreground/75">Saiu da conta-corrente</dt>
              <dd className="money font-semibold">{formatMoney(split.account)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-primary-foreground/75">Compras no cartão de crédito</dt>
              <dd className="money font-semibold">{formatMoney(split.card)}</dd>
            </div>
            {split.noted > 0 ? (
              <div className="flex justify-between gap-3">
                <dt className="text-primary-foreground/75">Anotado por você</dt>
                <dd className="money font-semibold">{formatMoney(split.noted)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-primary-foreground/75">Entrou na conta-corrente</dt>
              <dd className="money font-semibold">{formatMoney(received)}</dd>
            </div>
          </dl>

          <div
            role="group"
            aria-label="Gastos por dia"
            className="mt-5 flex h-28 items-end gap-[3px]"
          >
            {days.map((day) => {
              const selected = search.dia === day.date;
              return (
                <button
                  key={day.date}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`Dia ${String(day.day)}: ${formatMoney(day.total)}`}
                  onClick={() => {
                    update({ dia: selected ? "" : day.date });
                  }}
                  className="group flex h-full flex-1 cursor-pointer items-end"
                >
                  <span
                    className={cn(
                      "w-full rounded-t-sm transition-colors",
                      selected
                        ? "bg-highlight"
                        : "bg-primary-foreground/30 group-hover:bg-primary-foreground/60",
                    )}
                    style={{ height: `${String(Math.max(4, (day.total / highest) * 100))}%` }}
                  />
                </button>
              );
            })}
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] text-primary-foreground/60">
            <span>dia 1</span>
            <span>toque em um dia para ver o que saiu</span>
            <span>dia {String(days.length)}</span>
          </div>
        </section>

        {places.length > 0 ? (
          <Section title="Onde mais saiu dinheiro">
            <ul className="grid gap-2">
              {places.map((place) => (
                <li key={place.merchant}>
                  <button
                    type="button"
                    onClick={() => {
                      update({ busca: place.merchant, dia: "" });
                    }}
                    className="relative grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 overflow-hidden rounded-card border border-border bg-card px-4 py-3 text-left"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 bg-accent"
                      style={{ width: `${String((place.total / largestPlace) * 100)}%` }}
                    />
                    <span className="relative min-w-0">
                      <span className="block truncate text-sm font-semibold">{place.merchant}</span>
                      <span className="block text-xs text-muted-foreground">
                        {place.count === 1 ? "1 vez" : `${String(place.count)} vezes`}
                      </span>
                    </span>
                    <span className="money relative text-sm font-bold">
                      {formatMoney(place.total)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Section title="Tudo o que entrou e saiu">
          <label className="relative block">
            <span className="sr-only">Buscar um gasto</span>
            <Search className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              placeholder="Buscar por loja ou pelo que comprou"
              value={search.busca}
              onChange={(event) => {
                update({ busca: event.target.value });
              }}
              className="h-12 w-full rounded-field border border-input bg-card pr-4 pl-11 text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
            <button
              type="button"
              aria-pressed={search.forma === ""}
              onClick={() => {
                update({ forma: "" });
              }}
              className={cn(
                "h-9 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold",
                search.forma === "" ? "bg-primary text-primary-foreground" : "bg-muted",
              )}
            >
              Tudo
            </button>
            {METHODS.map((method) => (
              <button
                key={method}
                type="button"
                aria-pressed={search.forma === method}
                onClick={() => {
                  update({ forma: method });
                }}
                className={cn(
                  "h-9 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold",
                  search.forma === method ? "bg-primary text-primary-foreground" : "bg-muted",
                )}
              >
                {method}
              </button>
            ))}
            {filtered ? (
              <button
                type="button"
                onClick={() => {
                  update({ dia: "", busca: "", forma: "" });
                }}
                className="flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full px-3 text-sm font-semibold text-foreground"
              >
                <X className="size-4" />
                Limpar filtros
              </button>
            ) : null}
          </div>

          {dates.length === 0 ? (
            <p className="mt-6 rounded-card bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
              Nenhum lançamento encontrado com esses filtros.
            </p>
          ) : (
            <div className="mt-5 grid gap-5">
              {dates.map((date) => {
                const ofDay = visible.filter((entry) => entry.date === date);
                const total = sumAmounts(ofDay.filter((entry) => isSpending(entry)));
                return (
                  <div key={date}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 border-b border-border pb-2">
                      <h3 className="text-sm font-bold">{formatDay(date)}</h3>
                      <span className="money text-xs text-muted-foreground">
                        saíram {formatMoney(total)}
                      </span>
                    </div>
                    <ul className="-mx-2">
                      {ofDay.map((entry) => (
                        <li key={entry.id}>
                          <TransactionRow entry={entry} onOpen={setOpened} />
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </Section>
      </div>

      <TransactionDrawer
        entry={opened}
        onClose={() => {
          setOpened(null);
        }}
      />
    </>
  );
}
