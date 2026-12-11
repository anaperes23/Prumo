import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { Donut, INFLOW_COLOR, OUTFLOW_COLOR } from "@/components/prumo/charts";
import { BankBadge, Empty, Label, Money } from "@/components/prumo/ui";
import { todayInSaoPaulo } from "@/lib/core/dates";
import { formatCents, formatRatio, formatSignedCents } from "@/lib/core/money";
import { firstName, personName, useApp } from "@/lib/data/app-context";
import {
  cardColor,
  cardInk,
  currentMonth,
  monthName,
  shortDate,
  updatedLabel,
  useBalances,
  useCards,
  useMonthFlows,
  usePortfolio,
} from "@/lib/data/views";

export const Route = createFileRoute("/_authenticated/inicio")({
  head: () => ({ meta: [{ title: "Início — Prumo" }] }),
  component: Home,
});

const CARD = "glass flex flex-col gap-2 rounded-card p-3.5";

function short(cents: number, hidden: boolean): string {
  if (hidden) {
    return "•••";
  }
  return formatCents(cents).replace("R$ ", "").replace(/,00$/u, "");
}

function Home(): ReactElement {
  const app = useApp();
  const balances = useBalances();
  const month = currentMonth();
  const flows = useMonthFlows(month);
  const cards = useCards();
  const portfolio = usePortfolio();
  const day = portfolio.change("1D");
  const greeting =
    app.scope.kind === "user"
      ? `Visão de ${firstName(personName(app.sharing.people, app.scope.userId))}`
      : app.scope.kind === "together"
        ? "Visão de vocês dois"
        : `Olá, ${firstName(app.me.profile.display_name)}`;
  const noBanks = balances.items.length === 0;
  const billsCents = cards.reduce((sum, card) => sum + Math.max(0, card.billCents), 0);
  // Próximo vencimento sempre no futuro: se o da fatura mostrada já passou, vale o da aberta.
  const today = todayInSaoPaulo();
  const nextDueDate =
    cards
      .flatMap((card) => [card.due, card.openDue])
      .filter((due): due is string => due !== null && due >= today)
      .toSorted()[0] ?? null;
  const label = monthName(month).slice(0, 3);

  return (
    <div className="flex flex-col">
      <div className="px-5 pb-4">
        <h1 className="font-display text-[clamp(1.45rem,6.5vw,1.75rem)] font-semibold">
          {greeting}
        </h1>
        <p className="mt-1 text-sm text-claro">{updatedLabel(balances.lastUpdate)}</p>
      </div>

      <div className="flex flex-col gap-3 px-4">
        {noBanks ? (
          <Empty
            title="Nenhum banco conectado"
            text="Conecte um banco pelo Open Finance para ver saldos, cartões, entradas, saídas e investimentos."
            action={
              <Link to="/contas" className="text-sm font-semibold text-lima">
                Conectar banco
              </Link>
            }
          />
        ) : null}

        <div className="grid grid-cols-2 items-start gap-3">
          <div className="flex flex-col gap-3">
            <Link to="/contas" className={CARD}>
              {balances.bankBrands.length === 0 ? null : (
                <div className="flex">
                  {balances.bankBrands.slice(0, 5).map((brand, index) => (
                    <span key={brand.id} className={index === 0 ? "" : "-ml-2"}>
                      <BankBadge bank={brand} name={brand.name} size="xs" ring />
                    </span>
                  ))}
                </div>
              )}
              <Label>Saldo em contas</Label>
              <Money
                cents={balances.totalCents}
                hidden={app.hidden}
                className="text-[17px] font-semibold"
              />
              <Label>
                {balances.counted}{" "}
                {balances.counted === 1 ? "conta conectada" : "contas conectadas"}
              </Label>
            </Link>
            <Link to="/atividades" search={{ filtro: "entrada" }} className={CARD}>
              <Label>Entradas · {label}</Label>
              <span className="money text-[17px] font-semibold text-lima">
                {app.hidden ? "R$ •••" : `+${formatCents(flows.inCents)}`}
              </span>
              <div aria-hidden="true" className="flex h-1.5 gap-0.5">
                {flows.inflows.map((group) => (
                  <span
                    key={group.id}
                    className="rounded-sm"
                    style={{ flex: group.cents, background: INFLOW_COLOR[group.id] }}
                  />
                ))}
                {flows.inflows.length === 0 ? (
                  <span className="flex-1 rounded-sm bg-white/10" />
                ) : null}
              </div>
              <ul className="flex flex-col gap-1">
                {flows.inflows.map((group) => (
                  <li key={group.id} className="flex items-center gap-1.5 text-xs">
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: INFLOW_COLOR[group.id] }}
                    />
                    <span className="min-w-0 flex-1 truncate text-claro">{group.name}</span>
                    <span className="font-semibold">{short(group.cents, app.hidden)}</span>
                  </li>
                ))}
              </ul>
            </Link>
          </div>

          <Link to="/gastos" className="glass flex flex-col items-center gap-3 rounded-card p-3.5">
            <Label className="self-start">Saídas · {label}</Label>
            <Donut
              size={120}
              label="Gráfico de saídas por tipo"
              parts={flows.outflows.map((group) => ({
                key: group.id,
                cents: group.cents,
                color: OUTFLOW_COLOR[group.id],
              }))}
            >
              <span className="money font-display text-sm font-semibold">
                {app.hidden ? "R$ •••" : formatCents(flows.outCents)}
              </span>
            </Donut>
            <ul className="flex w-full flex-col gap-1.5">
              {flows.outflows.map((group) => (
                <li key={group.id} className="flex items-center gap-1.5 text-xs">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: OUTFLOW_COLOR[group.id] }}
                  />
                  <span className="min-w-0 flex-1 truncate text-claro">{group.name}</span>
                  <span className="font-semibold">{Math.round(group.share * 100)}%</span>
                </li>
              ))}
              {flows.outflows.length === 0 ? (
                <li className="text-xs text-suave">Nenhuma saída ainda.</li>
              ) : null}
            </ul>
          </Link>
        </div>

        {cards.length === 0 ? null : (
          <Link
            to="/cartoes"
            className="glass flex items-center justify-between gap-3 rounded-card px-4 py-3.5"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Label>
                Total em faturas · {cards.length} {cards.length === 1 ? "cartão" : "cartões"}
              </Label>
              <Money cents={billsCents} hidden={app.hidden} className="text-[19px] font-semibold" />
              {nextDueDate === null ? null : (
                <Label>Próximo vencimento {shortDate(nextDueDate)}</Label>
              )}
            </div>
            <div aria-hidden="true" className="flex w-[172px] shrink-0 flex-col">
              {cards.slice(0, 3).map((card, index) => (
                <div
                  key={card.account.id}
                  className="flex h-[26px] items-center justify-between gap-1.5 rounded-lg px-1.5 text-[10px] font-semibold shadow-soft"
                  style={{
                    background: cardColor(card),
                    color: cardInk(card),
                    marginTop: index === 0 ? 0 : -4,
                  }}
                >
                  <span className="flex min-w-0 items-center gap-1">
                    <BankBadge bank={card.bank} name={card.bankName} size="xs" />
                    <span className="truncate">{card.bankName}</span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap">
                    •••• {card.account.number_last4 ?? ""}
                  </span>
                </div>
              ))}
            </div>
          </Link>
        )}

        {portfolio.investments.length === 0 ? null : (
          <Link to="/investimentos" className="glass flex flex-col gap-2 rounded-card p-4">
            <Label>Investimentos</Label>
            <Money
              cents={portfolio.totalCents}
              hidden={app.hidden}
              className="text-[22px] font-semibold"
            />
            {day.deltaCents === null ? (
              <span className="text-[13px] text-suave">A variação aparece a partir de amanhã.</span>
            ) : (
              <span className="text-[13px]">
                <span className={day.deltaCents >= 0 ? "text-lima" : "text-coral"}>
                  {day.deltaCents >= 0 ? "↑" : "↓"}{" "}
                  {app.hidden ? "•••" : formatSignedCents(day.deltaCents)}
                  {day.ratio === null ? "" : ` (${formatRatio(day.ratio)})`}
                </span>{" "}
                <span className="text-suave">desde ontem</span>
              </span>
            )}
          </Link>
        )}
      </div>
    </div>
  );
}
