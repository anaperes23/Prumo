import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { Amount, AskBar, BackBar, PILL_OUTLINE } from "@/components/app/chrome";
import { useChoices } from "@/hooks/use-choices";
import { useAccount, useFinance, useLimit, usePlan } from "@/hooks/use-finance";
import { cutChoicesOptions } from "@/lib/features";
import { subscriptionsTotal } from "@/lib/finance/cuts";
import { formatMoney, formatReais } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/assinaturas")({
  head: () => ({
    meta: [
      { title: "Assinaturas — Prumo" },
      { name: "description", content: "O que você paga todo mês em assinaturas." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Subscriptions,
});

const GYM_CUT = "academia";

function Subscriptions() {
  const { userId } = useAccount();
  const finance = useFinance();
  const limit = useLimit(finance);
  const plan = usePlan(finance, limit);
  const { data: choices } = useSuspenseQuery(cutChoicesOptions(userId));
  const { choose, pending } = useChoices();
  const total = subscriptionsTotal(plan.subscriptions);
  const videos = plan.subscriptions.filter((item) => item.video);
  const gym = choices.find((choice) => choice.code === GYM_CUT)?.status;
  const gymCut = plan.cuts.find((cut) => cut.code === GYM_CUT);

  return (
    <>
      <BackBar to="/poupar" label="Poupar" />
      <main className="px-6">
        <p className="text-lg">Todo mês você paga</p>
        <p>
          <Amount value={formatMoney(total).replace(/^R\$\s*/u, "")} className="text-6xl" />
        </p>
        <p className="text-lg">
          em{" "}
          {plan.subscriptions.length === 1
            ? "1 assinatura"
            : `${String(plan.subscriptions.length)} assinaturas`}
          .
        </p>

        <ul className="mt-4 border-t border-foreground">
          {plan.subscriptions.map((item) => (
            <li key={item.merchant} className="border-b border-border py-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-semibold">{item.merchant}</span>
                  {item.tags.map((tag) => (
                    <span
                      key={tag.code}
                      className="rounded-full bg-alert px-2 py-0.5 text-xs font-semibold text-alert-foreground"
                    >
                      {tag.label}
                    </span>
                  ))}
                </span>
                <span className="money shrink-0 text-[15px]">{formatMoney(item.amount)}</span>
              </div>
              {item.category === "Academia" && gymCut !== undefined ? (
                <>
                  <p className="mt-2 text-[15px]">
                    O extrato mostra a cobrança, não o uso. Você ainda usa?
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={gym === "dispensado"}
                      disabled={pending}
                      onClick={() => {
                        choose({ code: GYM_CUT, status: "dispensado" });
                      }}
                      className={cn(
                        PILL_OUTLINE,
                        gym === "dispensado"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "",
                      )}
                    >
                      Uso
                    </button>
                    <button
                      type="button"
                      aria-pressed={gym === "plano"}
                      disabled={pending}
                      onClick={() => {
                        choose({ code: GYM_CUT, status: "plano" });
                      }}
                      className={cn(
                        PILL_OUTLINE,
                        gym === "plano" ? "border-primary bg-primary text-primary-foreground" : "",
                      )}
                    >
                      Não uso mais
                    </button>
                  </div>
                  {gym === "dispensado" ? (
                    <p className="mt-2 text-[13px] text-muted-foreground">
                      Anotado. Não sugiro esse corte de novo.
                    </p>
                  ) : null}
                  {gym === "plano" ? (
                    <p className="mt-2 text-[13px] text-muted-foreground">
                      Anotado. Cancelar a academia entrou no plano: {formatReais(gymCut.saving)} por
                      mês.
                    </p>
                  ) : null}
                </>
              ) : null}
            </li>
          ))}
        </ul>

        {plan.subscriptions.length === 0 ? (
          <p className="mt-4 text-[15px]">Não encontrei assinaturas no extrato do último mês.</p>
        ) : null}
        {videos.length > 1 ? (
          <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">
            Repetida: {String(videos.length)} serviços de vídeo somam{" "}
            {formatMoney(subscriptionsTotal(videos))} por mês. Qual você abriu por último?
          </p>
        ) : null}
      </main>
      <AskBar example="me lembra de cancelar o Max dia 10" />
    </>
  );
}
