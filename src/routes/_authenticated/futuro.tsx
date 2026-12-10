import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { AskBar, Caps, Hero, LINK, PILL, TopBar } from "@/components/app/chrome";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Finance } from "@/hooks/use-finance";
import { useAccount, useFeatures, useFinance, useLimit, usePlan } from "@/hooks/use-finance";
import { useInvestments } from "@/hooks/use-accounts";
import { supabase } from "@/integrations/supabase/client";
import type { GoalRow } from "@/lib/features";
import { check, goalsOptions } from "@/lib/features";
import { arrivalMonth, monthLeftover, monthsBetween } from "@/lib/finance/goals";
import { assetKindOf } from "@/lib/finance/live";
import { summarizePortfolio } from "@/lib/finance/investments";
import type { Position } from "@/lib/finance/investments";
import {
  formatMonth,
  formatMonthName,
  formatReais,
  parseMoney,
} from "@/lib/format";
import { isFeatureVisible } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

const searchSchema = z.object({ aba: z.string().optional(), meta: z.string().optional() });
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/futuro")({
  validateSearch: (raw): Search => {
    const parsed = searchSchema.safeParse(raw);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({
    meta: [
      { title: "Futuro — Prumo" },
      { name: "description", content: "Sua carteira de investimentos e as suas metas." },
      { property: "og:title", content: "Futuro — Prumo" },
      { property: "og:description", content: "Sua carteira de investimentos e as suas metas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Future,
});

const CHIP = "flex h-11 items-center rounded-full px-5 text-[15px] font-semibold";
const MAXIMUM_NAME = 60;

function Portfolio(): ReactElement {
  const { userId } = useAccount();
  const { data } = useInvestments(userId);
  const positions: Array<Position> = data.map((row) => ({
    id: row.id,
    bankCode: "outro",
    name: row.name ?? "Investimento",
    detail: row.type ?? "",
    kind: assetKindOf(row.type ?? ""),
    invested: (row.amount_original_cents ?? row.balance_cents ?? 0) / 100,
    current: (row.balance_cents ?? 0) / 100,
    monthPercent: 0,
  }));
  if (positions.length === 0) {
    return (
      <div className="mx-5 rounded-card border border-border bg-card p-6 shadow-soft">
        <h2 className="text-xl font-semibold">Nenhum investimento por aqui ainda</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
          Conecte o banco de novo para a Pluggy gravar a carteira. Ela aparece nesta tela.
        </p>
      </div>
    );
  }
  const summary = summarizePortfolio(positions);
  return (
    <div className="mx-5 grid gap-3">
      <div className="rounded-card bg-primary p-4 text-primary-foreground">
        <p className="text-sm">Carteira</p>
        <p className="money text-3xl font-semibold">{formatReais(Math.round(summary.current))}</p>
        <p className="mt-1 text-sm">
          aplicado {formatReais(Math.round(summary.invested))} · resultado {formatReais(Math.round(summary.result))}
        </p>
      </div>
      <ul className="grid gap-2">
        {positions.map((position) => (
          <li key={position.id} className="rounded-card border border-border bg-card p-3">
            <div className="flex justify-between gap-3">
              <span className="font-semibold">{position.name}</span>
              <span className="money shrink-0">{formatReais(Math.round(position.current))}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {position.kind} · aplicado {formatReais(Math.round(position.invested))}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface GoalFormProps {
  readonly onDone: () => void;
}

function GoalForm({ onDone }: GoalFormProps): ReactElement {
  const { userId } = useAccount();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [monthly, setMonthly] = useState("");
  const targetValue = parseMoney(target);
  const monthlyValue = monthly.trim() === "" ? 0 : parseMoney(monthly);
  const valid =
    name.trim() !== "" && targetValue !== null && targetValue > 0 && monthlyValue !== null;

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("money_goals").insert({
        name: name.trim().slice(0, MAXIMUM_NAME),
        target: targetValue ?? 0,
        monthly: monthlyValue ?? 0,
      });
      check(error);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: goalsOptions(userId).queryKey });
      toast.success("Meta criada");
      onDone();
    },
    onError: () => {
      toast.error("Não foi possível criar a meta. Tente de novo.");
    },
  });

  return (
    <form
      className="grid gap-3 rounded-card bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) {
          create.mutate();
        }
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="goal-name">Nome da meta</Label>
        <Input
          id="goal-name"
          placeholder="Viagem"
          className="h-12 rounded-field"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="goal-target">Quanto quer juntar</Label>
          <Input
            id="goal-target"
            inputMode="decimal"
            placeholder="6.000,00"
            className="h-12 rounded-field"
            value={target}
            onChange={(event) => {
              setTarget(event.target.value);
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="goal-monthly">Quanto guarda por mês</Label>
          <Input
            id="goal-monthly"
            inputMode="decimal"
            placeholder="300,00"
            className="h-12 rounded-field"
            value={monthly}
            onChange={(event) => {
              setMonthly(event.target.value);
            }}
          />
        </div>
      </div>
      <p className="text-[13px] text-muted-foreground">
        O valor por mês entra na conta do seu limite do dia. O Prumo só registra: quem guarda o
        dinheiro é você, no seu banco.
      </p>
      <button type="submit" className={PILL} disabled={!valid || create.isPending}>
        Criar meta
      </button>
    </form>
  );
}

function Goals({ finance, chosen }: Readonly<{ finance: Finance; chosen: string }>): ReactElement {
  const { userId } = useAccount();
  const queryClient = useQueryClient();
  const limit = useLimit(finance);
  const plan = usePlan(finance, limit);
  const { data: goals } = useSuspenseQuery(goalsOptions(userId));
  const [creating, setCreating] = useState(false);
  const goal = goals.find((item) => item.id === chosen) ?? goals.at(0);

  const change = useMutation({
    mutationFn: async (
      input: Readonly<{ goal: GoalRow; saved: number; month: string | null; done: string }>,
    ) => {
      const { error } = await supabase
        .from("money_goals")
        .update({ saved: Math.max(0, input.saved), leftover_month: input.month })
        .eq("id", input.goal.id);
      check(error);
      return input;
    },
    onSuccess: async (input) => {
      await queryClient.invalidateQueries({ queryKey: goalsOptions(userId).queryKey });
      toast.success(input.done);
    },
    onError: () => {
      toast.error("Não foi possível salvar. Tente de novo.");
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("money_goals").delete().eq("id", id);
      check(error);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: goalsOptions(userId).queryKey });
      toast.success("Meta apagada");
    },
    onError: () => {
      toast.error("Não foi possível apagar a meta.");
    },
  });

  if (goal === undefined) {
    return (
      <div className="grid gap-3 px-5">
        <Hero className="mx-0">
          <p className="text-lg">Você ainda não tem metas.</p>
          <p className="mt-1 text-[15px]">
            Crie uma e veja em que mês você chega lá, no ritmo que escolher.
          </p>
        </Hero>
        <GoalForm
          onDone={() => {
            setCreating(false);
          }}
        />
      </div>
    );
  }

  const arrival = arrivalMonth(goal, finance.today);
  const [topCut] = plan.open;
  const faster = topCut === undefined ? null : arrivalMonth(goal, finance.today, topCut.saving);
  const earlier = arrival === null || faster === null ? 0 : monthsBetween(faster, arrival);
  const leftover = monthLeftover(finance.entries, plan.monthKey);
  const offered = goals.some((item) => item.leftover_month === plan.monthKey);
  const reached = goal.saved >= goal.target;

  return (
    <>
      {goals.length > 1 ? (
        <nav aria-label="Metas" className="no-scrollbar mb-3 flex gap-2 overflow-x-auto px-5">
          {goals.map((item) => (
            <Link
              key={item.id}
              to="/futuro"
              search={{ aba: "metas", meta: item.id }}
              replace
              className={cn(
                "flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold",
                item.id === goal.id ? "bg-primary text-primary-foreground" : "bg-card",
              )}
            >
              {item.name}
            </Link>
          ))}
        </nav>
      ) : null}
      <Hero>
        {reached ? (
          <p className="text-xl">{goal.name}: você chegou ao valor da meta.</p>
        ) : (
          <>
            <p className="text-xl leading-snug">
              {goal.name}:{" "}
              {arrival === null
                ? "escolha quanto guardar por mês para ver quando você chega."
                : "no ritmo atual, você chega em"}
            </p>
            {arrival === null ? null : (
              <p className="money mt-1 text-4xl leading-tight font-bold">
                {formatMonth(arrival).toLowerCase()}
              </p>
            )}
          </>
        )}
        {!reached && topCut !== undefined && faster !== null && earlier > 0 ? (
          <p className="mt-3 rounded-field bg-highlight px-3 py-2.5 text-[15px] font-semibold text-highlight-foreground">
            Poupando em {topCut.name.toLowerCase()}: {formatMonth(faster).toLowerCase()},{" "}
            {earlier === 1 ? "1 mês" : `${String(earlier)} meses`} antes.
          </p>
        ) : null}
      </Hero>

      <div className="px-5 pt-4">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, Math.round((goal.saved / goal.target) * 100))}
          aria-label={`Guardado para ${goal.name}`}
          className="h-3.5 overflow-hidden rounded-xs border border-foreground bg-card"
        >
          <div
            className="h-full bg-primary"
            style={{ width: `${String(Math.min(100, (goal.saved / goal.target) * 100))}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between gap-3 text-[15px] text-muted-foreground">
          <span className="money">
            {formatReais(Math.round(goal.saved))} de {formatReais(Math.round(goal.target))}
          </span>
          <span className="money">{formatReais(Math.round(goal.monthly))} por mês</span>
        </div>

        {leftover > 0 && !reached ? (
          <section className="mt-6 border-t border-foreground pt-4">
            <Caps>Sobra do mês</Caps>
            {offered ? (
              <p className="mt-2 text-[17px]">
                Guardado. A sobra de {formatMonthName(plan.monthKey)} já entrou em uma meta.{" "}
                {goal.leftover_month === plan.monthKey ? (
                  <button
                    type="button"
                    disabled={change.isPending}
                    onClick={() => {
                      change.mutate({
                        goal,
                        saved: goal.saved - leftover,
                        month: null,
                        done: "Desfeito",
                      });
                    }}
                    className={`${LINK} cursor-pointer`}
                  >
                    Desfazer
                  </button>
                ) : null}
              </p>
            ) : (
              <>
                <p className="mt-2 text-[17px]">
                  {formatMonth(plan.monthKey).split(" ").at(0)} fechou com sobra de{" "}
                  {formatReais(leftover)}. Quer guardar?
                </p>
                <button
                  type="button"
                  className={`${PILL} mt-3`}
                  disabled={change.isPending}
                  onClick={() => {
                    change.mutate({
                      goal,
                      saved: goal.saved + leftover,
                      month: plan.monthKey,
                      done: `Anotado: ${formatReais(leftover)} em ${goal.name}`,
                    });
                  }}
                >
                  Guardar {formatReais(leftover)} em {goal.name}
                </button>
                <p className="mt-2 text-[13px] text-muted-foreground">
                  O Prumo só registra: a transferência é você quem faz no seu banco.
                </p>
              </>
            )}
          </section>
        ) : null}

        <div className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-4">
          <button
            type="button"
            onClick={() => {
              setCreating(!creating);
            }}
            className={`${LINK} h-11 cursor-pointer`}
          >
            {creating ? "Fechar" : "Criar outra meta"}
          </button>
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => {
              remove.mutate(goal.id);
            }}
            className="h-11 cursor-pointer text-sm font-semibold underline underline-offset-4"
          >
            Apagar esta meta
          </button>
        </div>
        {creating ? (
          <div className="mt-2">
            <GoalForm
              onDone={() => {
                setCreating(false);
              }}
            />
          </div>
        ) : null}
      </div>
    </>
  );
}

function Future() {
  const finance = useFinance();
  const features = useFeatures();
  const search = Route.useSearch();
  const investments = isFeatureVisible(features, "investimentos");
  const goals = isFeatureVisible(features, "metas");
  const onGoals = goals && (search.aba === "metas" || !investments);

  return (
    <>
      <TopBar />
      {investments && goals ? (
        <nav aria-label="Futuro" className="mb-3 flex gap-2 px-5">
          <Link
            to="/futuro"
            search={{ aba: "investimentos" }}
            replace
            className={cn(CHIP, onGoals ? "bg-card" : "bg-foreground text-primary-foreground")}
          >
            Investimentos
          </Link>
          <Link
            to="/futuro"
            search={{ aba: "metas" }}
            replace
            className={cn(CHIP, onGoals ? "bg-foreground text-primary-foreground" : "bg-card")}
          >
            Metas
          </Link>
        </nav>
      ) : null}
      {onGoals ? <Goals finance={finance} chosen={search.meta ?? ""} /> : null}
      {!onGoals && investments ? <Portfolio /> : null}
      <AskBar aboveTabs example="crie uma meta de 3 mil até julho" />
    </>
  );
}
