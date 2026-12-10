import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { ReactElement } from "react";

import { ScopeSwitcher } from "@/components/prumo/scope-switcher";
import { Badge, Empty, Initial, Label, Money, TopTabs } from "@/components/prumo/ui";
import { formatRatio, formatSignedCents } from "@/lib/core/money";
import { firstName, personName, useApp } from "@/lib/data/app-context";
import {
  categoryColor,
  currentMonth,
  monthName,
  shortDate,
  updatedLabel,
  useBalances,
  useCards,
  useMonthSpending,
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
  const spending = useMonthSpending(month);
  const cards = useCards();
  const portfolio = usePortfolio();
  const day = portfolio.change("1D");
  const agentName = app.me.profile.agent === "nick" ? "Nick" : "Julia";
  const greeting =
    app.scope.kind === "user"
      ? `Visão de ${firstName(personName(app.sharing.people, app.scope.userId))}`
      : app.scope.kind === "together"
        ? "Visão de vocês dois"
        : `Olá, ${firstName(app.me.profile.display_name)}`;
  const card = cards[0];
  const noBanks = balances.items.length === 0;

  return (
    <div className="flex flex-col">
      <header className="topo-violeta flex flex-col gap-4 px-5 pt-5 pb-7">
        <div className="flex items-center justify-between gap-2">
          <Link to="/perfil" aria-label="Perfil">
            <Initial name={app.me.profile.display_name ?? "P"} color="bg-lima" />
          </Link>
          <ScopeSwitcher />
        </div>
        <TopTabs />
        <div>
          <h1 className="font-display text-[1.75rem] font-semibold">{greeting}</h1>
          <p className="mt-1 text-sm text-claro">{updatedLabel(balances.lastUpdate)}</p>
        </div>
      </header>

      <div className="-mt-2 flex flex-col gap-3 px-4">
        {noBanks ? (
          <Empty
            title="Nenhum banco conectado"
            text="Conecte um banco pelo Open Finance para ver saldos, cartões, gastos e investimentos."
            action={
              <Link to="/contas" className="text-sm font-semibold text-lima">
                Conectar banco
              </Link>
            }
          />
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Link to="/contas" className={CARD}>
            <Label>Saldo em contas</Label>
            <Money
              cents={balances.totalCents}
              hidden={app.hidden}
              className="text-[19px] font-semibold"
            />
            <Label>
              {balances.counted} {balances.counted === 1 ? "conta conectada" : "contas conectadas"}
            </Label>
          </Link>
          <Link to="/gastos" className={CARD}>
            <div aria-hidden="true" className="flex h-[22px] items-center gap-[3px]">
              {spending.categories.slice(0, 4).map((category, index) => (
                <span
                  key={category.id}
                  className={`h-2 rounded-sm ${categoryColor(index)}`}
                  style={{ flex: category.cents }}
                />
              ))}
              {spending.categories.length === 0 ? (
                <span className="h-2 flex-1 rounded-sm bg-white/10" />
              ) : null}
            </div>
            <Label>Gastos · {monthName(month)}</Label>
            <Money
              cents={spending.totalCents}
              hidden={app.hidden}
              className="text-[19px] font-semibold"
            />
            <Label>
              {spending.categories.length}{" "}
              {spending.categories.length === 1 ? "categoria" : "categorias"}
            </Label>
          </Link>
        </div>

        {card === undefined ? null : (
          <Link to="/cartoes" className="glass flex items-center justify-between rounded-card p-4">
            <div className="flex flex-col gap-1.5">
              <Label>Fatura atual · {card.bankName}</Label>
              <Money
                cents={card.openCents}
                hidden={app.hidden}
                className="text-[19px] font-semibold"
              />
              <Label>
                Fecha {shortDate(card.closing)} · vence {shortDate(card.due)}
              </Label>
            </div>
            <Badge tone="neutro">Aberta</Badge>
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

        <div className="glass flex flex-col gap-3 rounded-card p-4">
          <div className="flex items-center gap-2.5">
            <Initial
              name={agentName}
              color={agentName === "Nick" ? "bg-coral" : "bg-lilas"}
              size="sm"
            />
            <div className="text-sm font-semibold">
              Pergunte {agentName === "Nick" ? "ao Nick" : "à Julia"}
            </div>
          </div>
          <p className="text-[13px] leading-relaxed text-claro">
            {insight(spending.change, spending.categories[0]?.name ?? null)}
          </p>
          <Link to="/gastos" className="flex items-center gap-1 text-sm font-semibold text-lima">
            Ver gastos <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

// Frase do agente a partir dos números do mês (sem IA: só o que os dados dizem).
function insight(change: number | null, top: string | null): string {
  if (top === null) {
    return "Assim que as transações chegarem, eu mostro para onde seu dinheiro está indo.";
  }
  if (change === null) {
    return `Neste mês, ${top} é onde você mais gastou até agora.`;
  }
  const percent = Math.round(Math.abs(change) * 100);
  if (change > 0) {
    return `Você gastou ${String(percent)}% a mais que no mesmo dia do mês passado. ${top} lidera os gastos.`;
  }
  return `Você gastou ${String(percent)}% a menos que no mesmo dia do mês passado. Bom ritmo!`;
}
