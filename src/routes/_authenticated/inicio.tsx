import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { ReactElement } from "react";

import { agentLabel } from "@/components/prumo/agent-bar";
import { AppHeader } from "@/components/prumo/app-header";
import { chartColor, Donut } from "@/components/prumo/charts";
import { BankDot, Empty, Initial, Label, Money } from "@/components/prumo/ui";
import { formatCents, formatRatio, formatSignedCents, HIDDEN_VALUE } from "@/lib/core/money";
import { firstName, personName, useApp } from "@/lib/data/app-context";
import {
  currentMonth,
  monthName,
  shortDate,
  updatedLabel,
  useBalances,
  useCards,
  useMonthFlow,
  usePortfolio,
} from "@/lib/data/views";

export const Route = createFileRoute("/_authenticated/inicio")({
  head: () => ({ meta: [{ title: "Início — Prumo" }] }),
  component: Home,
});

const CARD = "glass flex flex-col gap-2 rounded-card p-4";

function Home(): ReactElement {
  const app = useApp();
  const balances = useBalances();
  const month = currentMonth();
  const flow = useMonthFlow(month);
  const cards = useCards();
  const portfolio = usePortfolio();
  const day = portfolio.change("1D");
  const agent = agentLabel(app.me.profile.agent);
  const greeting =
    app.scope.kind === "user"
      ? `Visão de ${firstName(personName(app.sharing.people, app.scope.userId))}`
      : app.scope.kind === "together"
        ? "Visão de vocês dois"
        : `Olá, ${firstName(app.me.profile.display_name)}`;
  const noBanks = balances.items.length === 0;
  const billsCents = cards.reduce((sum, card) => sum + card.openCents, 0);
  const nextDue = cards.flatMap((card) => (card.due === null ? [] : [card.due])).toSorted()[0];
  const outParts = flow.outflows.map((part, index) => ({ ...part, color: chartColor(index) }));

  return (
    <div className="flex flex-col">
      <AppHeader className="topo-violeta pb-7">
        <div>
          <h1 className="font-display text-[1.75rem] font-semibold">{greeting}</h1>
          <p className="mt-1 text-sm text-claro">{updatedLabel(balances.lastUpdate)}</p>
        </div>
      </AppHeader>

      <div className="-mt-2 flex flex-col gap-3 px-4">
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
              <Label>Saldo em contas</Label>
              <Money
                cents={balances.totalCents}
                hidden={app.hidden}
                className="text-[19px] font-semibold"
              />
              <Label>
                {balances.counted}{" "}
                {balances.counted === 1 ? "conta conectada" : "contas conectadas"}
              </Label>
            </Link>
            <Link to="/atividades" search={{ tipo: "entrada" }} className={CARD}>
              <Label>Entradas · {monthName(month).slice(0, 3)}</Label>
              <span className="money text-[19px] font-semibold text-lima">
                {app.hidden ? HIDDEN_VALUE : `+${formatCents(flow.inCents)}`}
              </span>
              {flow.inflows.length === 0 ? (
                <Label>Nenhuma entrada ainda</Label>
              ) : (
                <ul className="flex flex-col gap-1">
                  {flow.inflows.map((part) => (
                    <li key={part.id} className="flex justify-between gap-1 text-xs">
                      <span className="truncate text-suave">{part.name}</span>
                      <Money cents={part.cents} hidden={app.hidden} />
                    </li>
                  ))}
                </ul>
              )}
            </Link>
          </div>
          <Link to="/gastos" className={`${CARD} items-center`}>
            <Label className="self-start">Saídas · {monthName(month).slice(0, 3)}</Label>
            <Donut parts={outParts} size={120} label="Saídas do mês por tipo" />
            <Money
              cents={flow.outCents}
              hidden={app.hidden}
              className="text-[19px] font-semibold"
            />
            <ul className="flex w-full flex-col gap-1">
              {outParts.map((part) => (
                <li key={part.id} className="flex items-center gap-1.5 text-xs">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: part.color }}
                  />
                  <span className="flex-1 truncate text-suave">{part.name}</span>
                  <span>
                    {flow.outCents === 0 ? "0" : Math.round((part.cents / flow.outCents) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          </Link>
        </div>

        {cards.length === 0 ? null : (
          <Link to="/cartoes" className={CARD}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <Label>
                  Total em faturas · {cards.length} {cards.length === 1 ? "cartão" : "cartões"}
                </Label>
                <Money
                  cents={billsCents}
                  hidden={app.hidden}
                  className="text-[22px] font-semibold"
                />
              </div>
              <div className="text-right text-xs text-suave">
                Próximo vencimento
                <div className="font-semibold text-foreground">{shortDate(nextDue ?? null)}</div>
              </div>
            </div>
            <ul className="flex flex-col gap-2 pt-1">
              {cards.map((card) => (
                <li
                  key={card.account.id}
                  className="flex items-center gap-2.5 rounded-field bg-white/5 px-3 py-2"
                >
                  <BankDot name={card.bankName} logo={card.bankLogo} color={card.bankColor} />
                  <span className="flex-1 truncate text-sm">
                    {card.bankName} •••• {card.account.number_last4 ?? ""}
                  </span>
                  <Money cents={card.openCents} hidden={app.hidden} className="text-sm" />
                </li>
              ))}
            </ul>
          </Link>
        )}

        {portfolio.investments.length === 0 ? null : (
          <Link to="/investimentos" className={CARD}>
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

        <Link
          to="/chat"
          className="glass flex items-center gap-2.5 rounded-full py-1.5 pr-1.5 pl-2"
        >
          <Initial
            name={agent.name}
            color={agent.name === "Nick" ? "bg-coral" : "bg-lilas"}
            size="sm"
          />
          <span className="flex-1 text-sm text-suave">{agent.talk}</span>
          <span className="grid size-10 place-items-center rounded-full bg-lima text-tinta">
            <ArrowRight className="size-4" />
          </span>
        </Link>
      </div>
    </div>
  );
}
