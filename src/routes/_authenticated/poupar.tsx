import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, ChevronRight, Plus } from "lucide-react";

import { Amount, AskBar, Hero, LINK, TopBar } from "@/components/app/chrome";
import { NoBanksYet } from "@/components/app/connect-banks";
import { useChoices } from "@/hooks/use-choices";
import { useFeatures, useFinance, useLimit, usePlan } from "@/hooks/use-finance";
import { useSwap } from "@/hooks/use-swap";
import { subscriptionsTotal } from "@/lib/finance/cuts";
import { formatMoney, formatReais, formatShortDay, formatWhole } from "@/lib/format";
import { isFeatureVisible } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/poupar")({
  head: () => ({
    meta: [
      { title: "Poupar — Prumo" },
      { name: "description", content: "Onde o seu extrato mostra espaço para poupar por mês." },
      { property: "og:title", content: "Poupar — Prumo" },
      {
        property: "og:description",
        content: "Onde o seu extrato mostra espaço para poupar por mês.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Saving,
});

function Saving() {
  const finance = useFinance();
  const features = useFeatures();
  const limit = useLimit(finance);
  const plan = usePlan(finance, limit);
  const swap = useSwap();
  const { choose, pending } = useChoices();
  const planned = new Set(plan.planned.map((cut) => cut.code));
  const swapSaving = swap !== null && swap.stage === "ofertas" ? swap.chosen.saving : 0;
  const until = formatShortDay(plan.plannedOutlook.lastsUntil);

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
      <Hero>
        <p className="text-lg">Dá para poupar</p>
        <p>
          <Amount value={formatWhole(plan.possible + swapSaving)} className="text-5xl" />{" "}
          <span className="text-lg">por mês</span>
        </p>
        <p className="mt-2 text-[15px]">
          {plan.plannedSaving > 0 ? (
            <>
              <strong className="font-semibold">
                No plano: {formatReais(plan.plannedSaving)} por mês.
              </strong>{" "}
              {plan.plannedOutlook.covers
                ? "Com isso, o dinheiro chega até a próxima entrada."
                : `O dinheiro dura até ${until}.`}
            </>
          ) : (
            "Toque no + para pôr um corte no plano e ver até onde o dinheiro vai."
          )}
        </p>
      </Hero>

      <main className="px-5 pt-3">
        {swap !== null && swapSaving > 0 ? (
          <Link
            to="/troca"
            className="flex items-center justify-between gap-3 border-b border-border py-3"
          >
            <span className="min-w-0">
              <span className="block font-semibold">Trocar empréstimo do {swap.loan.bankName}</span>
              <span className="block text-[13px] text-muted-foreground">
                Parcela de {formatReais(swap.installment)} para{" "}
                {formatReais(swap.chosen.installment)}
              </span>
            </span>
            <span className="money flex shrink-0 items-center gap-1 font-semibold">
              {formatReais(swapSaving)}
              <ChevronRight className="size-4" />
            </span>
          </Link>
        ) : null}

        {plan.open.length === 0 && swapSaving === 0 ? (
          <p className="rounded-card bg-card p-4 text-[15px]">
            Não achei cortes no extrato do último mês. Quando houver novos lançamentos, eu olho de
            novo.
          </p>
        ) : null}

        <ul>
          {plan.open.map((cut) => {
            const inPlan = planned.has(cut.code);
            return (
              <li
                key={cut.code}
                className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-border py-2.5"
              >
                <Link to="/corte/$codigo" params={{ codigo: cut.code }} className="min-w-0">
                  <span className="block font-semibold">{cut.name}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {cut.detail}
                  </span>
                </Link>
                <span className="money text-[15px]">{formatReais(cut.saving)}</span>
                <button
                  type="button"
                  aria-pressed={inPlan}
                  aria-label={inPlan ? `Tirar ${cut.name} do plano` : `Pôr ${cut.name} no plano`}
                  disabled={pending}
                  onClick={() => {
                    choose({ code: cut.code, status: inPlan ? null : "plano" });
                  }}
                  className={cn(
                    "grid size-11 cursor-pointer place-items-center rounded-full border border-primary",
                    inPlan ? "bg-primary text-primary-foreground" : "bg-card text-foreground",
                  )}
                >
                  {inPlan ? <Check className="size-4" /> : <Plus className="size-4" />}
                </button>
              </li>
            );
          })}
        </ul>

        {isFeatureVisible(features, "assinaturas") && plan.subscriptions.length > 0 ? (
          <Link to="/assinaturas" className={`${LINK} mt-4 inline-block text-[15px]`}>
            Ver as {String(plan.subscriptions.length)} assinaturas ·{" "}
            {formatMoney(subscriptionsTotal(plan.subscriptions))} por mês
          </Link>
        ) : null}

        <p className="mt-6 text-[13px] leading-relaxed text-muted-foreground">
          As sugestões saem do extrato do último mês, por regras fixas. Um corte conta quando a
          cobrança para de aparecer no extrato.
        </p>
      </main>

      <AskBar aboveTabs example="posso gastar 200 no sábado?" />
    </>
  );
}
