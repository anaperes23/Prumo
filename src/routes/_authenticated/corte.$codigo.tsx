import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";

import { Amount, BackBar, Caps, LINK, PILL, ROW } from "@/components/app/chrome";
import { useChoices } from "@/hooks/use-choices";
import { useAccount, useFinance, useLimit, usePlan } from "@/hooks/use-finance";
import { profileOptions } from "@/lib/account";
import { daysBetween } from "@/lib/finance/daily-limit";
import { outlookWith, paceWithSaving } from "@/lib/finance/outlook";
import { formatReais, formatShortDay, formatWhole, fromIsoDate } from "@/lib/format";
import { readSecretary, toSecretary } from "@/lib/secretary";

export const Route = createFileRoute("/_authenticated/corte/$codigo")({
  head: () => ({
    meta: [
      { title: "Detalhe do corte — Prumo" },
      { name: "description", content: "Por que o Prumo sugeriu este corte e o que ele muda." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CutDetail,
});

function CutDetail() {
  const { codigo } = Route.useParams();
  const { userId } = useAccount();
  const { data: profile } = useSuspenseQuery(profileOptions(userId));
  const finance = useFinance();
  const limit = useLimit(finance);
  const plan = usePlan(finance, limit);
  const navigate = useNavigate();
  const { choose, pending } = useChoices(() => {
    void navigate({ to: "/poupar" });
  });
  const cut = plan.cuts.find((item) => item.code === codigo);
  const secretary = readSecretary(profile.secretary);

  if (cut === undefined) {
    return (
      <>
        <BackBar to="/poupar" label="Poupar" />
        <p className="px-5 pt-4 text-base">
          Este corte não aparece mais no seu extrato do último mês.
        </p>
      </>
    );
  }

  const inPlan = plan.planned.some((item) => item.code === cut.code);
  const { outlook } = plan;
  const after = outlookWith(
    outlook.free,
    outlook.days,
    paceWithSaving(outlook.pace, cut.saving),
    finance.today,
  );
  const gained = daysBetween(fromIsoDate(outlook.lastsUntil), fromIsoDate(after.lastsUntil));

  return (
    <div className="flex min-h-[calc(100dvh-6rem)] flex-col">
      <BackBar to="/poupar" label="Poupar" />
      <main className="flex flex-1 flex-col px-6">
        <h1 className="text-[32px] leading-tight font-semibold">{cut.name}</h1>
        <p className="mt-2 text-lg">{cut.lead}</p>
        <p>
          <Amount value={formatWhole(cut.saving)} className="text-6xl text-primary" />
        </p>
        <p className="text-lg">a mais no seu mês.</p>

        <Caps className="mt-6 mb-2">Por que sugeri</Caps>
        <dl>
          {cut.facts.map((fact) => (
            <div key={fact.label} className={ROW}>
              <dt>{fact.label}</dt>
              <dd className="money text-right">{fact.value}</dd>
            </div>
          ))}
        </dl>
        {cut.group === null ? null : (
          <Link
            to="/categoria/$grupo"
            params={{ grupo: cut.group }}
            className={`${LINK} mt-1 border-t border-border pt-3`}
          >
            Ver as compras
          </Link>
        )}

        <Caps className="mt-7 mb-2">O que muda</Caps>
        <p>
          Seu ritmo vai de {formatReais(Math.round(outlook.pace))} para{" "}
          {formatReais(Math.round(after.pace))} por dia.
        </p>
        <p className="mt-1">
          {after.covers
            ? "Com isso, o dinheiro chega até a próxima entrada."
            : `O dinheiro dura até ${formatShortDay(after.lastsUntil)}${gained > 0 ? `, ${gained === 1 ? "um dia" : `${String(gained)} dias`} a mais` : ""}.`}
        </p>

        <div className="mt-auto grid gap-2 pt-8">
          <button
            type="button"
            className={PILL}
            disabled={pending}
            onClick={() => {
              choose({ code: cut.code, status: inPlan ? null : "plano" });
            }}
          >
            {inPlan ? "Tirar do plano" : "Pôr no plano"}
          </button>
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                choose({ code: cut.code, status: "dispensado" });
              }}
              className="h-11 cursor-pointer font-semibold underline underline-offset-4"
            >
              Não faz sentido
            </button>
            <Link to="/assistente" search={{}} className={`${LINK} flex h-11 items-center`}>
              Pedir {toSecretary(secretary.code)}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
